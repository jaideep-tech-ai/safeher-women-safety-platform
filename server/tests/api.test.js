import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { encryptData, decryptData } from '../src/utils/crypto.js';

let server;
let baseUrl;
let dbRef;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

describe('Women Safety & Emergency Assistance Platform API', () => {
  before(async () => {
    const { app, db } = createApp({ dbPath: ':memory:', seed: true });
    dbRef = db;
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    dbRef.close();
  });

  it('encrypts and decrypts safety profile data using AES-256-GCM', () => {
    const secret = { bloodType: 'AB-', allergies: 'Latex', emergencyNote: 'Carry inhaler' };
    const cipher = encryptData(secret);
    assert.ok(!cipher.includes('Latex'));
    const plain = decryptData(cipher);
    assert.deepEqual(plain, secret);
  });

  it('registers a new woman user, updates encrypted profile, and manages emergency contacts', async () => {
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Divya Menon',
        email: 'divya@example.com',
        password: 'StrongPassword123',
        phone: '+91-99887-76655',
        role: 'user',
        city: 'Bengaluru'
      }
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    const token = reg.data.token;

    const profUpdate = await api('/api/profile', {
      method: 'PUT',
      token,
      body: {
        safetyProfile: {
          bloodType: 'O+',
          allergies: 'Peanuts',
          emergencyNote: 'Evening metro commuter',
          shareMedicalOnSos: true
        }
      }
    });
    assert.equal(profUpdate.status, 200);
    assert.equal(profUpdate.data.profile.safetyProfile.bloodType, 'O+');

    const contactAdd = await api('/api/contacts', {
      method: 'POST',
      token,
      body: { name: 'Kiran Menon', relationship: 'Father', phone: '+91-99887-00001' }
    });
    assert.equal(contactAdd.status, 201);
    const contactId = contactAdd.data.contact.id;

    const contactsList = await api('/api/contacts', { token });
    assert.equal(contactsList.data.contacts.length, 1);

    const delRes = await api(`/api/contacts/${contactId}`, { method: 'DELETE', token });
    assert.equal(delRes.status, 200);
  });

  it('enforces RBAC: users cannot access admin KPIs or volunteer endpoints', async () => {
    const userLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'priya@safeher.org' }
    });
    const userToken = userLogin.data.token;

    const adminRes = await api('/api/admin/kpis', { token: userToken });
    assert.equal(adminRes.status, 403);

    const volRes = await api('/api/volunteers/nearby-alerts', { token: userToken });
    assert.equal(volRes.status, 403);
  });

  it('executes full end-to-end SOS -> Volunteer Accept -> En Route -> Arrived -> Resolved lifecycle', async () => {
    const priyaLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'priya@safeher.org' }
    });
    const priyaToken = priyaLogin.data.token;

    const volLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'volunteer@safeher.org' }
    });
    const volToken = volLogin.data.token;

    // 1. Priya triggers SOS
    const sosRes = await api('/api/alerts/sos', {
      method: 'POST',
      token: priyaToken,
      body: {
        lat: 12.975,
        lng: 77.605,
        severity: 'critical',
        category: 'Unsafe Travel',
        message: 'Need immediate assistance near MG Road',
        addressLabel: 'MG Road Metro Gate'
      }
    });
    assert.equal(sosRes.status, 201);
    const alertId = sosRes.data.alert.id;
    assert.equal(sosRes.data.alert.status, 'active');
    assert.equal(sosRes.data.notifiedContacts.length, 3);

    // 2. Priya streams a live location update
    const locRes = await api(`/api/alerts/${alertId}/location`, {
      method: 'POST',
      token: priyaToken,
      body: { lat: 12.9754, lng: 77.6061, accuracyM: 7 }
    });
    assert.equal(locRes.status, 200);
    assert.equal(locRes.data.alert.locations.length, 2);

    // 3. Verified volunteer sees alert nearby & accepts it
    const nearbyRes = await api('/api/volunteers/nearby-alerts', { token: volToken });
    assert.equal(nearbyRes.status, 200);
    assert.ok(nearbyRes.data.alerts.some((a) => a.id === alertId));

    const acceptRes = await api(`/api/volunteers/alerts/${alertId}/accept`, {
      method: 'POST',
      token: volToken
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.alert.status, 'acknowledged');
    assert.equal(acceptRes.data.alert.assignedVolunteer.name, 'Ananya Rao');

    // 4. Volunteer updates status: en_route -> arrived -> resolved
    const enRoute = await api(`/api/volunteers/alerts/${alertId}/status`, {
      method: 'PATCH',
      token: volToken,
      body: { status: 'en_route', lat: 12.9752, lng: 77.604 }
    });
    assert.equal(enRoute.data.alert.status, 'en_route');

    const arrived = await api(`/api/volunteers/alerts/${alertId}/status`, {
      method: 'PATCH',
      token: volToken,
      body: { status: 'arrived' }
    });
    assert.equal(arrived.data.alert.status, 'arrived');

    const resolved = await api(`/api/volunteers/alerts/${alertId}/status`, {
      method: 'PATCH',
      token: volToken,
      body: { status: 'resolved', note: 'Priya safely escorted to metro desk.' }
    });
    assert.equal(resolved.data.alert.status, 'resolved');
  });

  it('prevents unverified volunteers from accepting alerts until admin verifies them', async () => {
    const pendingLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'pending.volunteer@safeher.org' }
    });
    const pendingToken = pendingLogin.data.token;

    // Seeded active alert id=4
    const nearby = await api('/api/volunteers/nearby-alerts', { token: pendingToken });
    const activeAlert = nearby.data.alerts.find((a) => a.status === 'active');
    assert.ok(activeAlert);

    const blockedAccept = await api(`/api/volunteers/alerts/${activeAlert.id}/accept`, {
      method: 'POST',
      token: pendingToken
    });
    assert.equal(blockedAccept.status, 403);

    // Admin verifies volunteer
    const adminLogin = await api('/api/auth/demo-login', {
      method: 'POST',
      body: { email: 'admin@safeher.org' }
    });
    const adminToken = adminLogin.data.token;

    const vols = await api('/api/admin/volunteers', { token: adminToken });
    const pendingVol = vols.data.volunteers.find((v) => v.email === 'pending.volunteer@safeher.org');
    assert.ok(pendingVol);

    const verifyRes = await api(`/api/admin/volunteers/${pendingVol.id}/verify`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'verified' }
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.volunteer.verification_status, 'verified');

    // Admin KPIs and CSV export
    const kpiRes = await api('/api/admin/kpis', { token: adminToken });
    assert.equal(kpiRes.status, 200);
    assert.ok(kpiRes.data.kpis.registeredUsers >= 3);
    assert.ok(kpiRes.data.kpis.emergencyAlertsTriggered >= 4);

    const csvRes = await api('/api/admin/reports/export?format=csv', { token: adminToken });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.data.includes('Alert ID'));
  });
});
