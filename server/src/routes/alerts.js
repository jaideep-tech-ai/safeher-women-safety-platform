import { Router } from 'express';
import { getEnrichedAlert } from '../utils/alertHelpers.js';
import { haversineKm } from '../utils/crypto.js';
import { eventBus } from '../utils/events.js';

export function createAlertsRouter(db, { authenticate, requireRole }) {
  const router = Router();
  router.use(authenticate);

  // Trigger 1-click SOS emergency alert
  router.post('/sos', requireRole('user', 'admin'), (req, res) => {
    const {
      lat,
      lng,
      severity = 'critical',
      category = 'General Distress',
      message = '',
      silentMode = false,
      addressLabel = 'Live GPS Location'
    } = req.body || {};

    const numLat = Number(lat);
    const numLng = Number(lng);
    if (Number.isNaN(numLat) || Number.isNaN(numLng) || numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) {
      return res.status(400).json({ error: 'Valid GPS coordinates (lat, lng) are required to trigger SOS.' });
    }

    const validSeverity = ['critical', 'high', 'moderate'].includes(severity) ? severity : 'critical';

    // Close/reuse guard: check if user already has an open alert
    const openAlert = db
      .prepare("SELECT id FROM alerts WHERE user_id = ? AND status IN ('active', 'acknowledged', 'en_route', 'arrived') LIMIT 1")
      .get(req.user.id);
    if (openAlert) {
      const existing = getEnrichedAlert(db, openAlert.id, { includeMedical: true });
      return res.status(200).json({ alert: existing, reusedExisting: true });
    }

    const insertRes = db
      .prepare(
        `INSERT INTO alerts (user_id, severity, category, message, silent_mode, status, initial_lat, initial_lng, current_lat, current_lng, address_label)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`
      )
      .run(
        req.user.id,
        validSeverity,
        String(category).trim() || 'General Distress',
        String(message).trim(),
        silentMode ? 1 : 0,
        numLat,
        numLng,
        numLat,
        numLng,
        String(addressLabel).trim() || 'Live GPS Location'
      );

    const alertId = Number(insertRes.lastInsertRowid);

    db.prepare('INSERT INTO alert_locations (alert_id, lat, lng, accuracy_m) VALUES (?, ?, ?, ?)').run(
      alertId,
      numLat,
      numLng,
      10
    );

    const contacts = db
      .prepare('SELECT id, name, relationship, phone FROM emergency_contacts WHERE user_id = ? AND notify_on_sos = 1')
      .all(req.user.id);

    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      req.user.role,
      'sos_triggered',
      `SOS triggered (${category}). ${contacts.length} emergency contact(s) & nearby verified responders alerted.`
    );

    // Count nearby verified available volunteers
    const nearbyVolunteers = db
      .prepare("SELECT id, current_lat, current_lng, radius_km FROM volunteers WHERE verification_status = 'verified' AND availability = 'available'")
      .all()
      .filter((v) => {
        const d = haversineKm(v.current_lat, v.current_lng, numLat, numLng);
        return d !== null && d <= Math.max(v.radius_km, 15);
      });

    const alert = getEnrichedAlert(db, alertId, { includeMedical: true });

    // Broadcast immediately via SSE to verified volunteers, admins, and the user
    eventBus.broadcast(
      'sos_created',
      { alert, nearbyVolunteerCount: nearbyVolunteers.length },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === req.user.id
    );

    res.status(201).json({
      alert,
      notifiedContacts: contacts,
      nearbyVolunteerCount: nearbyVolunteers.length
    });
  });

  // Get current user's alert history (and active alert if any)
  router.get('/', (req, res) => {
    const rows = db
      .prepare('SELECT id FROM alerts WHERE user_id = ? ORDER BY triggered_at DESC, id DESC LIMIT 50')
      .all(req.user.id);
    const alerts = rows.map((r) => getEnrichedAlert(db, r.id, { includeMedical: true }));
    res.json({ alerts });
  });

  // Get single alert details (authorized for owner, assigned/verified volunteer, or admin)
  router.get('/:id', (req, res) => {
    const alertId = Number(req.params.id);
    const alertRow = db.prepare('SELECT user_id, assigned_volunteer_id FROM alerts WHERE id = ?').get(alertId);
    if (!alertRow) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    const isOwner = alertRow.user_id === req.user.id;
    const isAdmin = req.user.role === 'admin';
    const isVolunteer = req.user.role === 'volunteer';
    if (!isOwner && !isAdmin && !isVolunteer) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const alert = getEnrichedAlert(db, alertId, { includeMedical: isOwner || isVolunteer || isAdmin });
    res.json({ alert });
  });

  // Stream live location updates while alert is open
  router.post('/:id/location', (req, res) => {
    const alertId = Number(req.params.id);
    const { lat, lng, accuracyM = 10, addressLabel } = req.body || {};
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (Number.isNaN(numLat) || Number.isNaN(numLng)) {
      return res.status(400).json({ error: 'Valid lat and lng are required.' });
    }

    const existing = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(alertId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (['resolved', 'cancelled'].includes(existing.status)) {
      return res.status(400).json({ error: 'Cannot update location on a closed alert.' });
    }

    db.prepare(
      `UPDATE alerts
       SET current_lat = ?, current_lng = ?, address_label = COALESCE(?, address_label)
       WHERE id = ?`
    ).run(numLat, numLng, addressLabel ? String(addressLabel).trim() : null, alertId);

    db.prepare('INSERT INTO alert_locations (alert_id, lat, lng, accuracy_m) VALUES (?, ?, ?, ?)').run(
      alertId,
      numLat,
      numLng,
      Number(accuracyM) || 10
    );

    const alert = getEnrichedAlert(db, alertId, { includeMedical: true });
    eventBus.broadcast(
      'alert_updated',
      { alert, reason: 'location_ping' },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === req.user.id
    );

    res.json({ alert });
  });

  // Cancel accidental SOS
  router.post('/:id/cancel', (req, res) => {
    const alertId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(alertId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (['resolved', 'cancelled'].includes(existing.status)) {
      return res.status(400).json({ error: 'Alert is already closed.' });
    }

    db.prepare("UPDATE alerts SET status = 'cancelled', resolved_at = datetime('now') WHERE id = ?").run(alertId);
    if (existing.assigned_volunteer_id) {
      db.prepare("UPDATE volunteers SET availability = 'available' WHERE id = ?").run(existing.assigned_volunteer_id);
    }
    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      req.user.role,
      'cancelled',
      req.body?.note ? String(req.body.note).trim() : 'User cancelled SOS alert (marked safe / false alarm).'
    );

    const alert = getEnrichedAlert(db, alertId, { includeMedical: true });
    eventBus.broadcast(
      'alert_updated',
      { alert, reason: 'cancelled' },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === req.user.id
    );
    res.json({ alert });
  });

  // User marks themselves safe / resolves emergency
  router.post('/:id/resolve', (req, res) => {
    const alertId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(alertId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (['resolved', 'cancelled'].includes(existing.status)) {
      return res.status(400).json({ error: 'Alert is already closed.' });
    }

    db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?").run(alertId);
    if (existing.assigned_volunteer_id) {
      db.prepare("UPDATE volunteers SET availability = 'available' WHERE id = ?").run(existing.assigned_volunteer_id);
    }
    db.prepare('INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note) VALUES (?, ?, ?, ?, ?)').run(
      alertId,
      req.user.id,
      req.user.role,
      'resolved',
      req.body?.note ? String(req.body.note).trim() : 'User confirmed they are safe and closed the emergency.'
    );

    const alert = getEnrichedAlert(db, alertId, { includeMedical: true });
    eventBus.broadcast(
      'alert_updated',
      { alert, reason: 'resolved' },
      (u) => u.role === 'admin' || u.role === 'volunteer' || u.id === req.user.id
    );
    res.json({ alert });
  });

  return router;
}
