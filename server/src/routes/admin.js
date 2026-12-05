import { Router } from 'express';
import { getEnrichedAlert } from '../utils/alertHelpers.js';
import { eventBus } from '../utils/events.js';

export function createAdminRouter(db, { authenticate, requireRole }) {
  const router = Router();
  router.use(authenticate);
  router.use(requireRole('admin'));

  // KPI metrics & analytics
  router.get('/kpis', (_req, res) => {
    const totalUsers = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'user'").get().cnt;
    const totalVolunteers = db.prepare('SELECT COUNT(*) AS cnt FROM volunteers').get().cnt;
    const verifiedVolunteers = db
      .prepare("SELECT COUNT(*) AS cnt FROM volunteers WHERE verification_status = 'verified'")
      .get().cnt;
    const pendingVolunteers = db
      .prepare("SELECT COUNT(*) AS cnt FROM volunteers WHERE verification_status = 'pending'")
      .get().cnt;

    const mau = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE datetime(last_active_at) >= datetime('now', '-30 days')")
      .get().cnt;

    const alertStats = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status IN ('active', 'acknowledged', 'en_route', 'arrived') THEN 1 ELSE 0 END) AS open_count,
           SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
           SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
           SUM(CASE WHEN assigned_volunteer_id IS NOT NULL THEN 1 ELSE 0 END) AS responded_count,
           AVG(CASE
             WHEN acknowledged_at IS NOT NULL
             THEN (julianday(acknowledged_at) - julianday(triggered_at)) * 86400.0
             ELSE NULL
           END) AS avg_response_sec
         FROM alerts`
      )
      .get();

    const totalAlerts = alertStats.total || 0;
    const nonCancelled = Math.max(totalAlerts - (alertStats.cancelled_count || 0), 0);
    const resolvedCount = alertStats.resolved_count || 0;
    const closedNonCancelled = resolvedCount; // active ones are still in progress
    const openCount = alertStats.open_count || 0;

    const successfulAssistanceRate =
      nonCancelled > 0
        ? Number(((resolvedCount / Math.max(nonCancelled - openCount, 1)) * 100).toFixed(1))
        : 100;

    const volunteerResponseRate =
      nonCancelled > 0
        ? Number((((alertStats.responded_count || 0) / nonCancelled) * 100).toFixed(1))
        : 100;

    const avgResponseTimeSeconds =
      alertStats.avg_response_sec !== null && alertStats.avg_response_sec !== undefined
        ? Math.max(1, Math.round(alertStats.avg_response_sec))
        : 0;

    const byCategory = db
      .prepare('SELECT category, COUNT(*) AS count FROM alerts GROUP BY category ORDER BY count DESC')
      .all();

    const byStatus = db
      .prepare('SELECT status, COUNT(*) AS count FROM alerts GROUP BY status ORDER BY count DESC')
      .all();

    const safetyZonesCount = db.prepare('SELECT COUNT(*) AS cnt FROM safety_resources WHERE is_active = 1').get().cnt;

    res.json({
      kpis: {
        registeredUsers: totalUsers,
        totalVolunteers,
        verifiedVolunteers,
        pendingVolunteers,
        emergencyAlertsTriggered: totalAlerts,
        openAlerts: openCount,
        resolvedAlerts: resolvedCount,
        avgResponseTimeSeconds,
        successfulAssistanceRate: Math.min(100, successfulAssistanceRate),
        volunteerResponseRate: Math.min(100, volunteerResponseRate),
        monthlyActiveUsers: mau,
        activeSafetyZones: safetyZonesCount
      },
      breakdowns: {
        byCategory,
        byStatus
      }
    });
  });

  // Monitor all alerts (coordination only — omits sensitive private medical notes unless needed)
  router.get('/alerts', (_req, res) => {
    const rows = db.prepare('SELECT id FROM alerts ORDER BY triggered_at DESC, id DESC LIMIT 100').all();
    const alerts = rows.map((r) => getEnrichedAlert(db, r.id, { includeMedical: false }));
    res.json({ alerts });
  });

  // List registered users
  router.get('/users', (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.role, u.city, u.last_active_at, u.created_at,
                (SELECT COUNT(*) FROM emergency_contacts ec WHERE ec.user_id = u.id) AS contacts_count,
                (SELECT COUNT(*) FROM alerts a WHERE a.user_id = u.id) AS alerts_count
         FROM users u
         ORDER BY u.created_at DESC`
      )
      .all();
    res.json({ users });
  });

  // List all volunteers & support teams
  router.get('/volunteers', (_req, res) => {
    const volunteers = db
      .prepare(
        `SELECT v.*, u.name, u.email, u.phone, u.city
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         ORDER BY CASE v.verification_status WHEN 'pending' THEN 0 WHEN 'verified' THEN 1 ELSE 2 END, v.id DESC`
      )
      .all();
    res.json({ volunteers });
  });

  // Verify, reject, or suspend a volunteer/responder
  router.patch('/volunteers/:id/verify', (req, res) => {
    const volunteerId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['verified', 'rejected', 'suspended', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid verification status.' });
    }
    const existing = db.prepare('SELECT * FROM volunteers WHERE id = ?').get(volunteerId);
    if (!existing) {
      return res.status(404).json({ error: 'Volunteer not found.' });
    }

    const nextAvailability = status === 'verified' ? 'available' : 'offline';
    db.prepare(
      `UPDATE volunteers
       SET verification_status = ?,
           availability = CASE WHEN ? = 'verified' AND availability = 'offline' THEN 'available' ELSE ? END,
           verified_by = ?,
           verified_at = datetime('now')
       WHERE id = ?`
    ).run(status, status, nextAvailability, req.user.id, volunteerId);

    const updated = db
      .prepare(
        `SELECT v.*, u.name, u.email, u.phone, u.city
         FROM volunteers v JOIN users u ON u.id = v.user_id WHERE v.id = ?`
      )
      .get(volunteerId);

    eventBus.broadcast('volunteer_updated', { volunteer: updated }, (u) => u.role === 'admin' || u.id === updated.user_id);
    res.json({ volunteer: updated });
  });

  // Safety zones & resources CRUD
  router.get('/resources', (_req, res) => {
    const resources = db.prepare('SELECT * FROM safety_resources ORDER BY id DESC').all();
    res.json({ resources });
  });

  router.post('/resources', (req, res) => {
    const { name, type, lat, lng, address, phone, hours = '24/7', description = '', isActive = true } = req.body || {};
    if (!name || !type || lat === undefined || lng === undefined || !address || !phone) {
      return res.status(400).json({ error: 'Name, type, coordinates, address, and phone are required.' });
    }
    const validTypes = ['safe_zone', 'support_team', 'hospital', 'police_helpdesk', 'shelter'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: `Type must be one of: ${validTypes.join(', ')}` });
    }
    const resInsert = db
      .prepare(
        `INSERT INTO safety_resources (name, type, lat, lng, address, phone, hours, description, is_active, verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        String(name).trim(),
        type,
        Number(lat),
        Number(lng),
        String(address).trim(),
        String(phone).trim(),
        String(hours).trim(),
        String(description).trim(),
        isActive ? 1 : 0
      );
    const resource = db.prepare('SELECT * FROM safety_resources WHERE id = ?').get(resInsert.lastInsertRowid);
    res.status(201).json({ resource });
  });

  router.put('/resources/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM safety_resources WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Safety resource not found.' });
    }
    const { name, type, lat, lng, address, phone, hours, description, isActive } = req.body || {};
    db.prepare(
      `UPDATE safety_resources
       SET name = ?, type = ?, lat = ?, lng = ?, address = ?, phone = ?, hours = ?, description = ?, is_active = ?
       WHERE id = ?`
    ).run(
      name !== undefined ? String(name).trim() : existing.name,
      type !== undefined ? type : existing.type,
      lat !== undefined ? Number(lat) : existing.lat,
      lng !== undefined ? Number(lng) : existing.lng,
      address !== undefined ? String(address).trim() : existing.address,
      phone !== undefined ? String(phone).trim() : existing.phone,
      hours !== undefined ? String(hours).trim() : existing.hours,
      description !== undefined ? String(description).trim() : existing.description,
      isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active,
      id
    );
    const resource = db.prepare('SELECT * FROM safety_resources WHERE id = ?').get(id);
    res.json({ resource });
  });

  router.delete('/resources/:id', (req, res) => {
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM safety_resources WHERE id = ?').run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Safety resource not found.' });
    }
    res.json({ deleted: true, id });
  });

  // Export incident & performance report (CSV or JSON)
  router.get('/reports/export', (req, res) => {
    const format = (req.query.format || 'csv').toString().toLowerCase();
    const rows = db
      .prepare(
        `SELECT a.id, a.triggered_at, a.acknowledged_at, a.resolved_at,
                a.severity, a.category, a.status, a.address_label,
                a.current_lat, a.current_lng,
                u.name AS user_name,
                vu.name AS responder_name,
                v.badge_code AS responder_badge
         FROM alerts a
         JOIN users u ON u.id = a.user_id
         LEFT JOIN volunteers v ON v.id = a.assigned_volunteer_id
         LEFT JOIN users vu ON vu.id = v.user_id
         ORDER BY a.triggered_at DESC`
      )
      .all();

    if (format === 'json') {
      res.setHeader('Content-Disposition', 'attachment; filename="safeher-incident-report.json"');
      return res.json({ generatedAt: new Date().toISOString(), totalIncidents: rows.length, incidents: rows });
    }

    const headers = [
      'Alert ID',
      'User Name',
      'Severity',
      'Category',
      'Status',
      'Location Label',
      'Latitude',
      'Longitude',
      'Responder',
      'Responder Badge',
      'Triggered At',
      'Acknowledged At',
      'Resolved At'
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) =>
        [
          r.id,
          r.user_name,
          r.severity,
          r.category,
          r.status,
          r.address_label,
          r.current_lat,
          r.current_lng,
          r.responder_name || 'Unassigned',
          r.responder_badge || '',
          r.triggered_at,
          r.acknowledged_at || '',
          r.resolved_at || ''
        ]
          .map(escapeCsv)
          .join(',')
      )
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="safeher-incident-report.csv"');
    res.send(lines.join('\n'));
  });

  return router;
}
