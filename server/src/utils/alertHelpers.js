import { decryptData, haversineKm } from './crypto.js';

/**
 * Fetch and format an alert with assigned volunteer details, breadcrumb trail,
 * timeline events, and optional emergency medical info for authorized viewers.
 */
export function getEnrichedAlert(db, alertId, { includeMedical = false, viewerLat = null, viewerLng = null } = {}) {
  const row = db
    .prepare(
      `SELECT a.*,
              u.name AS user_name,
              u.phone AS user_phone,
              u.city AS user_city,
              u.encrypted_safety_profile,
              v.id AS vol_id,
              v.badge_code AS vol_badge_code,
              v.volunteer_type AS vol_type,
              v.organization AS vol_organization,
              v.current_lat AS vol_lat,
              v.current_lng AS vol_lng,
              vu.name AS vol_name,
              vu.phone AS vol_phone
       FROM alerts a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN volunteers v ON v.id = a.assigned_volunteer_id
       LEFT JOIN users vu ON vu.id = v.user_id
       WHERE a.id = ?`
    )
    .get(alertId);

  if (!row) return null;

  const locations = db
    .prepare('SELECT id, lat, lng, accuracy_m, recorded_at FROM alert_locations WHERE alert_id = ? ORDER BY id ASC')
    .all(alertId);

  const events = db
    .prepare('SELECT id, actor_role, event_type, note, created_at FROM alert_events WHERE alert_id = ? ORDER BY id ASC')
    .all(alertId);

  const contactsCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM emergency_contacts WHERE user_id = ? AND notify_on_sos = 1')
    .get(row.user_id).cnt;

  let safetySummary = null;
  if (includeMedical) {
    const profile = decryptData(row.encrypted_safety_profile);
    if (profile && profile.shareMedicalOnSos !== false) {
      safetySummary = {
        bloodType: profile.bloodType || 'Not specified',
        allergies: profile.allergies || 'None reported',
        emergencyNote: profile.emergencyNote || ''
      };
    }
  }

  const distanceKm =
    viewerLat !== null && viewerLng !== null
      ? haversineKm(Number(viewerLat), Number(viewerLng), row.current_lat, row.current_lng)
      : null;

  const responderDistanceKm =
    row.vol_lat !== null && row.vol_lng !== null
      ? haversineKm(row.vol_lat, row.vol_lng, row.current_lat, row.current_lng)
      : null;

  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    userPhone: row.user_phone,
    userCity: row.user_city,
    severity: row.severity,
    category: row.category,
    message: row.message,
    silentMode: Boolean(row.silent_mode),
    status: row.status,
    initialLat: row.initial_lat,
    initialLng: row.initial_lng,
    currentLat: row.current_lat,
    currentLng: row.current_lng,
    addressLabel: row.address_label,
    triggeredAt: row.triggered_at,
    acknowledgedAt: row.acknowledged_at,
    resolvedAt: row.resolved_at,
    notifiedContactsCount: contactsCount,
    distanceKm,
    safetySummary,
    assignedVolunteer: row.vol_id
      ? {
          id: row.vol_id,
          name: row.vol_name,
          phone: row.vol_phone,
          badgeCode: row.vol_badge_code,
          volunteerType: row.vol_type,
          organization: row.vol_organization,
          lat: row.vol_lat,
          lng: row.vol_lng,
          distanceKm: responderDistanceKm
        }
      : null,
    locations,
    events
  };
}
