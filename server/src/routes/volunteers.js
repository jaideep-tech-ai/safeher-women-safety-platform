import { Router } from 'express';
import { getEnrichedAlert } from '../utils/alertHelpers.js';
import { eventBus } from '../utils/events.js';

export function createVolunteersRouter(db, { authenticate, requireRole }) {
  const router = Router();
  router.use(authenticate);
  router.use(requireRole('volunteer', 'admin'));

  function getVolunteerForUser(userId) {
    return db.prepare('SELECT * FROM volunteers WHERE user_id = ?').get(userId);
  }

  // Get volunteer profile & verification status
  router.get('/profile', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }
    res.json({ volunteer: vol });
  });

  // Update volunteer availability, patrol coordinates, radius, or skills
  router.put('/status', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }
    const { availability, currentLat, currentLng, radiusKm, skills } = req.body || {};

    if (availability && !['available', 'on_mission', 'offline'].includes(availability)) {
      return res.status(400).json({ error: 'Invalid availability status.' });
    }
    if (availability === 'available' && vol.verification_status !== 'verified') {
      return res.status(403).json({ error: 'Only verified volunteers can go online as available.' });
    }

    db.prepare(
      `UPDATE volunteers
       SET availability = COALESCE(?, availability),
           current_lat = COALESCE(?, current_lat),
           current_lng = COALESCE(?, current_lng),
           radius_km = COALESCE(?, radius_km),
           skills = COALESCE(?, skills)
       WHERE id = ?`
    ).run(
      availability || null,
      currentLat !== undefined ? Number(currentLat) : null,
      currentLng !== undefined ? Number(currentLng) : null,
      radiusKm !== undefined ? Number(radiusKm) : null,
      skills !== undefined ? String(skills).trim() : null,
      vol.id
    );

    const updated = getVolunteerForUser(req.user.id);
    eventBus.broadcast('volunteer_updated', { volunteer: updated }, (u) => u.role === 'admin' || u.id === req.user.id);
    res.json({ volunteer: updated });
  });

  // List nearby active alerts & alerts assigned to this volunteer
  router.get('/nearby-alerts', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }

    const openRows = db
      .prepare(
        `SELECT a.id
         FROM alerts a
         LEFT JOIN volunteer_declines vd ON vd.alert_id = a.id AND vd.volunteer_id = ?
         WHERE (
           (a.status = 'active' AND vd.alert_id IS NULL)
           OR a.assigned_volunteer_id = ?
         )
         ORDER BY CASE WHEN a.assigned_volunteer_id = ? THEN 0 ELSE 1 END, a.triggered_at DESC`
      )
      .all(vol.id, vol.id, vol.id);

    const historyRows = db
      .prepare(
        `SELECT id FROM alerts
         WHERE assigned_volunteer_id = ? AND status IN ('resolved', 'cancelled')
         ORDER BY resolved_at DESC LIMIT 20`
      )
      .all(vol.id);

    const isVerified = vol.verification_status === 'verified';
    const alerts = openRows
      .map((r) =>
        getEnrichedAlert(db, r.id, {
          includeMedical: isVerified,
          viewerLat: vol.current_lat,
          viewerLng: vol.current_lng
        })
      )
      .filter((a) => a && (a.assignedVolunteer?.id === vol.id || a.distanceKm === null || a.distanceKm <= Math.max(vol.radius_km, 25)));

    const pastMissions = historyRows.map((r) =>
      getEnrichedAlert(db, r.id, {
        includeMedical: false,
        viewerLat: vol.current_lat,
        viewerLng: vol.current_lng
      })
    );

    res.json({ volunteer: vol, alerts, pastMissions });
  });

  // Accept an active emergency alert
  router.post('/alerts/:id/accept', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }
    if (vol.verification_status !== 'verified') {
      return res.status(403).json({ error: 'Your volunteer account must be verified by an Admin before accepting alerts.' });
    }

    const alertId = Number(req.params.id);
    const alertRow = db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
    if (!alertRow) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (alertRow.status !== 'active' || alertRow.assigned_volunteer_id !== null) {
      return res.status(409).json({ error: 'Alert has already been claimed or closed.' });
    }

    db.prepare(
      `UPDATE alerts
       SET status = 'acknowledged',
           assigned_volunteer_id = ?,
           acknowledged_at = datetime('now')
       WHERE id = ? AND status = 'active'`
    ).run(vol.id, alertId);

    db.prepare("UPDATE volunteers SET availability = 'on_mission', response_count = response_count + 1 WHERE id = ?").run(vol.id);

    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      'volunteer',
      'accepted',
      `${req.user.name} (${vol.organization}) accepted the SOS request and is coordinating response.`
    );

    const alert = getEnrichedAlert(db, alertId, {
      includeMedical: true,
      viewerLat: vol.current_lat,
      viewerLng: vol.current_lng
    });

    eventBus.broadcast(
      'alert_updated',
      { alert, reason: 'accepted' },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === alert.userId
    );

    res.json({ alert });
  });

  // Decline an emergency alert (keeps alert open for other responders)
  router.post('/alerts/:id/decline', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }
    const alertId = Number(req.params.id);
    const alertRow = db.prepare('SELECT id FROM alerts WHERE id = ?').get(alertId);
    if (!alertRow) {
      return res.status(404).json({ error: 'Alert not found.' });
    }

    db.prepare('INSERT OR REPLACE INTO volunteer_declines (alert_id, volunteer_id, reason) VALUES (?, ?, ?)').run(
      alertId,
      vol.id,
      req.body?.reason ? String(req.body.reason).trim() : 'Unavailable'
    );

    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      'volunteer',
      'declined',
      `Responder ${req.user.name} declined; alert remains open for nearby responders.`
    );

    res.json({ declined: true, alertId });
  });

  // Update response progress (en_route -> arrived -> resolved)
  router.patch('/alerts/:id/status', (req, res) => {
    const vol = getVolunteerForUser(req.user.id);
    if (!vol) {
      return res.status(404).json({ error: 'Volunteer profile not found.' });
    }
    const alertId = Number(req.params.id);
    const { status, note, lat, lng } = req.body || {};
    const allowed = ['en_route', 'arrived', 'resolved'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
    }

    const alertRow = db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
    if (!alertRow) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (alertRow.assigned_volunteer_id !== vol.id) {
      return res.status(403).json({ error: 'Only the assigned responder can update mission status.' });
    }

    if (lat !== undefined && lng !== undefined) {
      db.prepare('UPDATE volunteers SET current_lat = ?, current_lng = ? WHERE id = ?').run(Number(lat), Number(lng), vol.id);
    }

    if (status === 'resolved') {
      db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?").run(alertId);
      db.prepare("UPDATE volunteers SET availability = 'available' WHERE id = ?").run(vol.id);
    } else {
      db.prepare('UPDATE alerts SET status = ? WHERE id = ?').run(status, alertId);
    }

    const defaultNotes = {
      en_route: `${req.user.name} is en route to the user's live location.`,
      arrived: `${req.user.name} has arrived at the scene.`,
      resolved: `${req.user.name} marked the emergency as safely resolved.`
    };

    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      'volunteer',
      status,
      note ? String(note).trim() : defaultNotes[status]
    );

    const alert = getEnrichedAlert(db, alertId, { includeMedical: true });
    eventBus.broadcast(
      'alert_updated',
      { alert, reason: status },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === alert.userId
    );

    res.json({ alert });
  });

  return router;
}
