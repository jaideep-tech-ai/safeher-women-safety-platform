import { Router } from 'express';
import { decryptData, encryptData, hashPassword, signToken, verifyPassword } from '../utils/crypto.js';

export function createAuthRouter(db, { authenticate }) {
  const router = Router();

  function formatUserResponse(userRow) {
    const safetyProfile = decryptData(userRow.encrypted_safety_profile) || {
      bloodType: '',
      allergies: '',
      emergencyNote: '',
      homeArea: '',
      shareMedicalOnSos: true
    };
    let volunteerProfile = null;
    if (userRow.role === 'volunteer') {
      volunteerProfile = db
        .prepare(
          `SELECT id, badge_code, volunteer_type, organization, skills, id_document_ref,
                  verification_status, availability, current_lat, current_lng, radius_km, response_count, verified_at
           FROM volunteers WHERE user_id = ?`
        )
        .get(userRow.id);
    }
    return {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      role: userRow.role,
      city: userRow.city,
      createdAt: userRow.created_at,
      safetyProfile,
      volunteerProfile
    };
  }

  // Public registration (user or volunteer)
  router.post('/register', (req, res) => {
    const {
      name,
      email,
      password,
      phone,
      role = 'user',
      city = 'Bengaluru',
      volunteerType = 'volunteer',
      organization = 'Community Safety Network',
      skills = 'First Aid, Escort',
      idDocumentRef = '',
      lat = 12.9716,
      lng = 77.5946
    } = req.body || {};

    if (!name || !email || !password || !phone) {
      return res.status(400).json({ error: 'Name, email, phone, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!['user', 'volunteer'].includes(role)) {
      return res.status(400).json({ error: 'Self-registration is available for user or volunteer roles only.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = hashPassword(String(password));
    const encryptedProfile = encryptData({
      bloodType: '',
      allergies: '',
      emergencyNote: '',
      homeArea: city,
      shareMedicalOnSos: true
    });

    const insertRes = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, phone, role, city, encrypted_safety_profile)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(String(name).trim(), normalizedEmail, passwordHash, String(phone).trim(), role, String(city).trim(), encryptedProfile);

    const userId = Number(insertRes.lastInsertRowid);

    if (role === 'volunteer') {
      const badgeCode = `SH-${volunteerType === 'support_team' ? 'TEAM' : 'VOL'}-${100 + userId}`;
      db.prepare(
        `INSERT INTO volunteers (user_id, badge_code, volunteer_type, organization, skills, id_document_ref, verification_status, availability, current_lat, current_lng)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', 'offline', ?, ?)`
      ).run(
        userId,
        badgeCode,
        volunteerType === 'support_team' ? 'support_team' : 'volunteer',
        String(organization).trim(),
        String(skills).trim(),
        String(idDocumentRef).trim(),
        Number(lat) || 12.9716,
        Number(lng) || 77.5946
      );
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const token = signToken({ sub: userRow.id, role: userRow.role, email: userRow.email });

    res.status(201).json({
      token,
      user: formatUserResponse(userRow)
    });
  });

  // Standard email + password login
  router.post('/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!userRow || !verifyPassword(String(password), userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(userRow.id);
    const token = signToken({ sub: userRow.id, role: userRow.role, email: userRow.email });
    res.json({ token, user: formatUserResponse(userRow) });
  });

  // Expose demo sandbox accounts for instant evaluation without exposing passwords in client bundle
  router.get('/demo-accounts', (_req, res) => {
    const accounts = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, v.volunteer_type, v.verification_status, v.organization
         FROM users u
         LEFT JOIN volunteers v ON v.user_id = u.id
         WHERE u.email IN (
           'priya@safeher.org',
           'aisha@safeher.org',
           'volunteer@safeher.org',
           'support@safeher.org',
           'pending.volunteer@safeher.org',
           'admin@safeher.org'
         )
         ORDER BY CASE u.role WHEN 'user' THEN 1 WHEN 'volunteer' THEN 2 ELSE 3 END, u.id`
      )
      .all();
    res.json({ accounts });
  });

  // 1-click demo role login for seeded showcase accounts only
  router.post('/demo-login', (req, res) => {
    const { email } = req.body || {};
    const allowed = new Set([
      'priya@safeher.org',
      'aisha@safeher.org',
      'volunteer@safeher.org',
      'support@safeher.org',
      'pending.volunteer@safeher.org',
      'admin@safeher.org'
    ]);
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!allowed.has(normalizedEmail)) {
      return res.status(400).json({ error: 'Demo login is only enabled for seeded demo accounts.' });
    }
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!userRow) {
      return res.status(404).json({ error: 'Demo account not found.' });
    }
    db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(userRow.id);
    const token = signToken({ sub: userRow.id, role: userRow.role, email: userRow.email });
    res.json({ token, user: formatUserResponse(userRow) });
  });

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: formatUserResponse(req.user) });
  });

  return router;
}
