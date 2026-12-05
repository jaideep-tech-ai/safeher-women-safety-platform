import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Initialize SQLite database with full schema and foreign keys enabled.
 */
export function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'volunteer', 'admin')),
      city TEXT DEFAULT 'Bengaluru',
      encrypted_safety_profile TEXT,
      last_active_at TEXT DEFAULT (datetime('now')),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS emergency_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      notify_on_sos INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS volunteers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      badge_code TEXT NOT NULL,
      volunteer_type TEXT NOT NULL DEFAULT 'volunteer' CHECK (volunteer_type IN ('volunteer', 'support_team')),
      organization TEXT DEFAULT 'Community Safety Network',
      skills TEXT DEFAULT 'First Aid, Escort, Crisis Support',
      id_document_ref TEXT DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
      availability TEXT NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'on_mission', 'offline')),
      current_lat REAL NOT NULL DEFAULT 12.9716,
      current_lng REAL NOT NULL DEFAULT 77.5946,
      radius_km REAL NOT NULL DEFAULT 8.0,
      response_count INTEGER NOT NULL DEFAULT 0,
      verified_by INTEGER,
      verified_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      severity TEXT NOT NULL DEFAULT 'critical' CHECK (severity IN ('critical', 'high', 'moderate')),
      category TEXT NOT NULL DEFAULT 'General Distress',
      message TEXT DEFAULT '',
      silent_mode INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'en_route', 'arrived', 'resolved', 'cancelled')),
      initial_lat REAL NOT NULL,
      initial_lng REAL NOT NULL,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      address_label TEXT DEFAULT 'Live GPS Coordinates',
      assigned_volunteer_id INTEGER,
      triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
      acknowledged_at TEXT,
      resolved_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_volunteer_id) REFERENCES volunteers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS alert_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      accuracy_m REAL DEFAULT 12,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alert_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER NOT NULL,
      actor_id INTEGER,
      actor_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS volunteer_declines (
      alert_id INTEGER NOT NULL,
      volunteer_id INTEGER NOT NULL,
      reason TEXT DEFAULT '',
      declined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (alert_id, volunteer_id),
      FOREIGN KEY (alert_id) REFERENCES alerts(id) ON DELETE CASCADE,
      FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS safety_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('safe_zone', 'support_team', 'hospital', 'police_helpdesk', 'shelter')),
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      hours TEXT NOT NULL DEFAULT '24/7',
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
    CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);
    CREATE INDEX IF NOT EXISTS idx_alert_locations_alert ON alert_locations(alert_id);
    CREATE INDEX IF NOT EXISTS idx_volunteers_status ON volunteers(verification_status, availability);
  `);

  return db;
}
