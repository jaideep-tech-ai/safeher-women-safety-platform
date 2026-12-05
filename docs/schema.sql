-- Women Safety & Emergency Assistance Platform (SafeHer)
-- Portable Relational Schema (SQLite / PostgreSQL reference)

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
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  notify_on_sos INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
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
  verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
  assigned_volunteer_id INTEGER REFERENCES volunteers(id) ON DELETE SET NULL,
  triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
  acknowledged_at TEXT,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS alert_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  accuracy_m REAL DEFAULT 12,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alert_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  event_type TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteer_declines (
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  volunteer_id INTEGER NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  reason TEXT DEFAULT '',
  declined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (alert_id, volunteer_id)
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
  created_at TEXT DEFAULT (datetime('now'))
);
