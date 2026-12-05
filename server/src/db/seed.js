import { encryptData, hashPassword } from '../utils/crypto.js';

/**
 * Populate realistic initial data only if the database has no users yet.
 * Coordinates are centered around Bengaluru metro core for realistic map clustering,
 * while users can trigger SOS from any live browser GPS coordinate or click the map.
 */
export function seedDatabase(db) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (existing.cnt > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, phone, role, city, encrypted_safety_profile, last_active_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertContact = db.prepare(`
    INSERT INTO emergency_contacts (user_id, name, relationship, phone, email, notify_on_sos)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertVolunteer = db.prepare(`
    INSERT INTO volunteers (user_id, badge_code, volunteer_type, organization, skills, id_document_ref, verification_status, availability, current_lat, current_lng, radius_km, response_count, verified_by, verified_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertResource = db.prepare(`
    INSERT INTO safety_resources (name, type, lat, lng, address, phone, hours, description, is_active, verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAlert = db.prepare(`
    INSERT INTO alerts (user_id, severity, category, message, silent_mode, status, initial_lat, initial_lng, current_lat, current_lng, address_label, assigned_volunteer_id, triggered_at, acknowledged_at, resolved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAlertLocation = db.prepare(`
    INSERT INTO alert_locations (alert_id, lat, lng, accuracy_m, recorded_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertAlertEvent = db.prepare(`
    INSERT INTO alert_events (alert_id, actor_id, actor_role, event_type, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const nowIso = (offsetMinutes = 0) =>
    new Date(Date.now() + offsetMinutes * 60000).toISOString().replace('T', ' ').slice(0, 19);

  const demoPasswordHash = hashPassword('Safety@2026');

  // 1. Admin
  const adminId = Number(
    insertUser.run(
      'Meera Krishnan',
      'admin@safeher.org',
      demoPasswordHash,
      '+91-98000-10001',
      'admin',
      'Bengaluru',
      encryptData({ bloodType: 'O+', allergies: 'None', emergencyNote: 'Platform Coordinator' }),
      nowIso(-5),
      nowIso(-43200)
    ).lastInsertRowid
  );

  // 2. Women Users
  const priyaId = Number(
    insertUser.run(
      'Priya Sharma',
      'priya@safeher.org',
      demoPasswordHash,
      '+91-98450-22110',
      'user',
      'Bengaluru',
      encryptData({
        bloodType: 'B+',
        allergies: 'Penicillin',
        emergencyNote: 'Commutes via MG Road Metro around 9 PM daily.',
        homeArea: 'Indiranagar 100ft Road',
        shareMedicalOnSos: true
      }),
      nowIso(-2),
      nowIso(-20000)
    ).lastInsertRowid
  );

  const aishaId = Number(
    insertUser.run(
      'Aisha Verma',
      'aisha@safeher.org',
      demoPasswordHash,
      '+91-98450-33221',
      'user',
      'Bengaluru',
      encryptData({
        bloodType: 'O-',
        allergies: 'None',
        emergencyNote: 'Asthma inhaler in handbag.',
        homeArea: 'Koramangala 4th Block',
        shareMedicalOnSos: true
      }),
      nowIso(-60),
      nowIso(-18000)
    ).lastInsertRowid
  );

  const snehaId = Number(
    insertUser.run(
      'Sneha Iyer',
      'sneha@safeher.org',
      demoPasswordHash,
      '+91-98450-44332',
      'user',
      'Bengaluru',
      encryptData({
        bloodType: 'A+',
        allergies: 'Sulfa drugs',
        emergencyNote: 'Late-shift software engineer.',
        homeArea: 'HSR Layout Sector 2',
        shareMedicalOnSos: true
      }),
      nowIso(-180),
      nowIso(-15000)
    ).lastInsertRowid
  );

  // Emergency Contacts for Priya & Aisha
  insertContact.run(priyaId, 'Ritu Sharma', 'Mother', '+91-98450-90001', 'ritu.sharma@example.com', 1);
  insertContact.run(priyaId, 'Arjun Sharma', 'Brother', '+91-98450-90002', 'arjun.sharma@example.com', 1);
  insertContact.run(priyaId, 'Neha Kapoor', 'Trusted Friend', '+91-98450-90003', 'neha.k@example.com', 1);
  insertContact.run(aishaId, 'Farhan Verma', 'Spouse', '+91-98450-90004', 'farhan.v@example.com', 1);
  insertContact.run(snehaId, 'Lakshmi Iyer', 'Mother', '+91-98450-90005', 'lakshmi.i@example.com', 1);

  // 3. Volunteers & Support Teams
  const ananyaUserId = Number(
    insertUser.run(
      'Ananya Rao',
      'volunteer@safeher.org',
      demoPasswordHash,
      '+91-99001-55110',
      'volunteer',
      'Bengaluru',
      encryptData({ bloodType: 'A+', emergencyNote: 'Certified First Responder' }),
      nowIso(-1),
      nowIso(-28000)
    ).lastInsertRowid
  );

  const ananyaVolId = Number(
    insertVolunteer.run(
      ananyaUserId,
      'SH-VOL-104',
      'volunteer',
      'SheShield Rapid Volunteers',
      'First Aid, Self-Defense Escort, De-escalation',
      'GOV-ID-KA-8821',
      'verified',
      'available',
      12.9762,
      77.6033,
      10.0,
      19,
      adminId,
      nowIso(-27000)
    ).lastInsertRowid
  );

  const kavitaUserId = Number(
    insertUser.run(
      'Dr. Kavita Nair',
      'support@safeher.org',
      demoPasswordHash,
      '+91-99001-66220',
      'volunteer',
      'Bengaluru',
      encryptData({ bloodType: 'O+', emergencyNote: 'Mobile Crisis Support Lead' }),
      nowIso(-3),
      nowIso(-35000)
    ).lastInsertRowid
  );

  const kavitaVolId = Number(
    insertVolunteer.run(
      kavitaUserId,
      'SH-TEAM-201',
      'support_team',
      'Pink Patrol Support Unit',
      'Medical Trauma, Counseling, Safe Transport',
      'NGO-REG-BLR-4410',
      'verified',
      'available',
      12.9615,
      77.6387,
      12.0,
      34,
      adminId,
      nowIso(-34000)
    ).lastInsertRowid
  );

  const rohanUserId = Number(
    insertUser.run(
      'Rohan Deshmukh',
      'pending.volunteer@safeher.org',
      demoPasswordHash,
      '+91-99001-77330',
      'volunteer',
      'Bengaluru',
      encryptData({ bloodType: 'B+', emergencyNote: 'Applicant awaiting verification' }),
      nowIso(-30),
      nowIso(-120)
    ).lastInsertRowid
  );

  insertVolunteer.run(
    rohanUserId,
    'SH-VOL-319',
    'volunteer',
    'Koramangala Citizen Watch',
    'Night Escort, Two-Wheeler Rapid Dispatch',
    'DL-KA05-20240091',
    'pending',
    'offline',
    12.9352,
    77.6245,
    6.0,
    0,
    null,
    null
  );

  // 4. Safety Resources & Safe Zones
  const resources = [
    [
      'MG Road Metro Safe Haven Booth',
      'safe_zone',
      12.9756,
      77.6066,
      'MG Road Metro Concourse, Gate B, Bengaluru',
      '+91-80-2296-9200',
      '24/7',
      'Well-lit staffed metro transit safety kiosk with CCTV and female security staff.',
      1,
      1
    ],
    [
      'Indiranagar Women Support Hub',
      'support_team',
      12.9784,
      77.6408,
      '100 Feet Road, HAL 2nd Stage, Indiranagar',
      '+91-80-2528-4411',
      '24/7',
      'Trained crisis counselors, emergency transit support, and rapid volunteer dispatch.',
      1,
      1
    ],
    [
      'St. Martha’s Emergency Care Center',
      'hospital',
      12.9675,
      77.5869,
      'Nrupathunga Road, Sampangi Rama Nagar',
      '+91-80-2227-5081',
      '24/7',
      '24-hour trauma and women medical assistance desk.',
      1,
      1
    ],
    [
      'Cubbon Park Women Helpdesk',
      'police_helpdesk',
      12.9764,
      77.5929,
      'Kasturba Road Entrance, Cubbon Park',
      '112 / +91-80-2294-2555',
      '24/7',
      'Public women assistance desk & emergency shelter point.',
      1,
      1
    ],
    [
      'Koramangala Sakhi Safe Shelter',
      'shelter',
      12.9345,
      77.6266,
      '80 Feet Road, 4th Block, Koramangala',
      '+91-80-2553-8890',
      '24/7',
      'Verified overnight refuge, legal aid referral, and medical support.',
      1,
      1
    ],
    [
      'HSR 24x7 Pharmacy & Safe Point',
      'safe_zone',
      12.9121,
      77.6446,
      '27th Main Road, HSR Layout Sector 1',
      '+91-80-2258-7740',
      '24/7',
      'Partnered commercial safe zone with security guard and phone charging.',
      1,
      1
    ]
  ];
  for (const r of resources) {
    insertResource.run(...r);
  }

  // 5. Sample Alerts (Historical Resolved + 1 Active Demonstration Alert for Volunteer/Admin)
  // Historical alert 1 (Resolved in 95s)
  const alert1Id = Number(
    insertAlert.run(
      aishaId,
      'critical',
      'Following / Stalking',
      'Someone has been following me from the bus stop toward 4th Block.',
      0,
      'resolved',
      12.9362,
      77.6201,
      12.9348,
      77.6259,
      'Koramangala 4th Block, 80ft Rd',
      kavitaVolId,
      nowIso(-1440),
      nowIso(-1438),
      nowIso(-1418)
    ).lastInsertRowid
  );
  insertAlertLocation.run(alert1Id, 12.9362, 77.6201, 10, nowIso(-1440));
  insertAlertLocation.run(alert1Id, 12.9348, 77.6259, 8, nowIso(-1430));
  insertAlertEvent.run(alert1Id, aishaId, 'user', 'sos_triggered', 'SOS triggered: Following / Stalking', nowIso(-1440));
  insertAlertEvent.run(alert1Id, kavitaUserId, 'volunteer', 'accepted', 'Pink Patrol Support Unit accepted request', nowIso(-1438));
  insertAlertEvent.run(alert1Id, kavitaUserId, 'volunteer', 'resolved', 'User safely escorted to Koramangala Sakhi Safe Shelter', nowIso(-1418));

  // Historical alert 2 (Resolved in 120s)
  const alert2Id = Number(
    insertAlert.run(
      snehaId,
      'high',
      'Late Night Stranded',
      'Cab cancelled midway near Silk Board junction, feeling unsafe.',
      0,
      'resolved',
      12.9177,
      77.6238,
      12.9125,
      77.6441,
      'HSR Sector 1 / Outer Ring Rd',
      ananyaVolId,
      nowIso(-720),
      nowIso(-718),
      nowIso(-695)
    ).lastInsertRowid
  );
  insertAlertLocation.run(alert2Id, 12.9177, 77.6238, 14, nowIso(-720));
  insertAlertLocation.run(alert2Id, 12.9125, 77.6441, 9, nowIso(-705));
  insertAlertEvent.run(alert2Id, snehaId, 'user', 'sos_triggered', 'SOS triggered: Late Night Stranded', nowIso(-720));
  insertAlertEvent.run(alert2Id, ananyaUserId, 'volunteer', 'accepted', 'Volunteer Ananya Rao accepted request', nowIso(-718));
  insertAlertEvent.run(alert2Id, snehaId, 'user', 'resolved', 'Reached HSR Safe Point safely', nowIso(-695));

  // Historical alert 3 (Cancelled false alarm)
  const alert3Id = Number(
    insertAlert.run(
      priyaId,
      'moderate',
      'Unsafe Travel',
      'Accidental tap while testing route.',
      0,
      'cancelled',
      12.9781,
      77.6382,
      12.9781,
      77.6382,
      'Indiranagar 12th Main',
      null,
      nowIso(-300),
      null,
      nowIso(-299)
    ).lastInsertRowid
  );
  insertAlertLocation.run(alert3Id, 12.9781, 77.6382, 12, nowIso(-300));
  insertAlertEvent.run(alert3Id, priyaId, 'user', 'cancelled', 'User marked false alarm / cancelled', nowIso(-299));

  // Active Demo Alert (so Volunteer & Admin dashboards immediately show live coordination!)
  const alert4Id = Number(
    insertAlert.run(
      aishaId,
      'critical',
      'Unsafe Travel',
      'Driver deviated from route near Trinity Circle — requesting nearby responder.',
      0,
      'active',
      12.9729,
      77.6194,
      12.9735,
      77.6182,
      'Trinity Circle / MG Road East',
      null,
      nowIso(-4),
      null,
      null
    ).lastInsertRowid
  );
  insertAlertLocation.run(alert4Id, 12.9729, 77.6194, 11, nowIso(-4));
  insertAlertLocation.run(alert4Id, 12.9735, 77.6182, 9, nowIso(-2));
  insertAlertEvent.run(alert4Id, aishaId, 'user', 'sos_triggered', 'SOS triggered: Unsafe Travel (Live GPS active)', nowIso(-4));
}
