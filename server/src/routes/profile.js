import { Router } from 'express';
import { decryptData, encryptData } from '../utils/crypto.js';

export function createProfileRouter(db, { authenticate }) {
  const router = Router();
  router.use(authenticate);

  router.get('/profile', (req, res) => {
    const user = db
      .prepare('SELECT id, name, email, phone, role, city, encrypted_safety_profile, created_at FROM users WHERE id = ?')
      .get(req.user.id);
    const safetyProfile = decryptData(user.encrypted_safety_profile) || {};
    res.json({
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        city: user.city,
        safetyProfile
      }
    });
  });

  router.put('/profile', (req, res) => {
    const { name, phone, city, safetyProfile } = req.body || {};
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const currentSafety = decryptData(existing.encrypted_safety_profile) || {};
    const updatedSafety = {
      ...currentSafety,
      ...(safetyProfile || {})
    };

    db.prepare(
      `UPDATE users
       SET name = ?, phone = ?, city = ?, encrypted_safety_profile = ?
       WHERE id = ?`
    ).run(
      name ? String(name).trim() : existing.name,
      phone ? String(phone).trim() : existing.phone,
      city ? String(city).trim() : existing.city,
      encryptData(updatedSafety),
      req.user.id
    );

    const updated = db
      .prepare('SELECT id, name, email, phone, role, city, encrypted_safety_profile FROM users WHERE id = ?')
      .get(req.user.id);
    res.json({
      profile: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        role: updated.role,
        city: updated.city,
        safetyProfile: decryptData(updated.encrypted_safety_profile)
      }
    });
  });

  // Trusted Emergency Contacts CRUD
  router.get('/contacts', (req, res) => {
    const contacts = db
      .prepare('SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY id ASC')
      .all(req.user.id);
    res.json({ contacts });
  });

  router.post('/contacts', (req, res) => {
    const { name, relationship, phone, email = '', notifyOnSos = true } = req.body || {};
    if (!name || !relationship || !phone) {
      return res.status(400).json({ error: 'Contact name, relationship, and phone are required.' });
    }
    const result = db
      .prepare(
        `INSERT INTO emergency_contacts (user_id, name, relationship, phone, email, notify_on_sos)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user.id,
        String(name).trim(),
        String(relationship).trim(),
        String(phone).trim(),
        String(email).trim(),
        notifyOnSos ? 1 : 0
      );
    const contact = db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ contact });
  });

  router.put('/contacts/:id', (req, res) => {
    const contactId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM emergency_contacts WHERE id = ? AND user_id = ?')
      .get(contactId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Emergency contact not found.' });
    }
    const { name, relationship, phone, email, notifyOnSos } = req.body || {};
    db.prepare(
      `UPDATE emergency_contacts
       SET name = ?, relationship = ?, phone = ?, email = ?, notify_on_sos = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      name !== undefined ? String(name).trim() : existing.name,
      relationship !== undefined ? String(relationship).trim() : existing.relationship,
      phone !== undefined ? String(phone).trim() : existing.phone,
      email !== undefined ? String(email).trim() : existing.email,
      notifyOnSos !== undefined ? (notifyOnSos ? 1 : 0) : existing.notify_on_sos,
      contactId,
      req.user.id
    );
    const updated = db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(contactId);
    res.json({ contact: updated });
  });

  router.delete('/contacts/:id', (req, res) => {
    const contactId = Number(req.params.id);
    const result = db
      .prepare('DELETE FROM emergency_contacts WHERE id = ? AND user_id = ?')
      .run(contactId, req.user.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Emergency contact not found.' });
    }
    res.json({ deleted: true, id: contactId });
  });

  return router;
}
