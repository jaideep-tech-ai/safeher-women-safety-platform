import { Router } from 'express';
import { haversineKm } from '../utils/crypto.js';

export function createResourcesRouter(db, { authenticate }) {
  const router = Router();
  router.use(authenticate);

  // Return nearby safety zones, support teams, hospitals, shelters + active verified volunteers (privacy-safe)
  router.get('/nearby', (req, res) => {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : 12.9716;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : 77.5946;

    const resources = db
      .prepare('SELECT * FROM safety_resources WHERE is_active = 1 ORDER BY id ASC')
      .all()
      .map((r) => ({
        ...r,
        distanceKm: haversineKm(lat, lng, r.lat, r.lng)
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    const responders = db
      .prepare(
        `SELECT v.id, v.badge_code, v.volunteer_type, v.organization, v.skills,
                v.availability, v.current_lat, v.current_lng, v.response_count,
                u.name
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         WHERE v.verification_status = 'verified' AND v.availability != 'offline'`
      )
      .all()
      .map((v) => ({
        id: v.id,
        name: v.name,
        badgeCode: v.badge_code,
        volunteerType: v.volunteer_type,
        organization: v.organization,
        skills: v.skills,
        availability: v.availability,
        lat: v.current_lat,
        lng: v.current_lng,
        responseCount: v.response_count,
        distanceKm: haversineKm(lat, lng, v.current_lat, v.current_lng)
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    res.json({ resources, responders });
  });

  return router;
}
