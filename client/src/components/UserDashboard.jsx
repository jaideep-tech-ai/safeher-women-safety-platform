import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartPulse,
  History,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  VolumeX,
  XCircle
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import SafetyMap from './SafetyMap.jsx';

const CATEGORIES = [
  'Unsafe Travel',
  'Following / Stalking',
  'Late Night Stranded',
  'Medical Distress',
  'General Distress'
];

const STATUS_STEPS = ['active', 'acknowledged', 'en_route', 'arrived', 'resolved'];

const STATUS_LABELS = {
  active: 'SOS Broadcasted',
  acknowledged: 'Responder Accepted',
  en_route: 'Responder En Route',
  arrived: 'Responder Arrived',
  resolved: 'Safe / Resolved',
  cancelled: 'Cancelled'
};

export default function UserDashboard({ lastEvent }) {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState('sos'); // 'sos' | 'safe-zones' | 'profile' | 'history'
  const [coords, setCoords] = useState({ lat: 12.9748, lng: 77.6081 });
  const [geoStatus, setGeoStatus] = useState('Using city grid coordinates (click map or Locate Me to update)');

  const [category, setCategory] = useState('Unsafe Travel');
  const [severity, setSeverity] = useState('critical');
  const [silentMode, setSilentMode] = useState(false);
  const [sosNote, setSosNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');

  const [alerts, setAlerts] = useState([]);
  const [resources, setResources] = useState([]);
  const [responders, setResponders] = useState([]);
  const [contacts, setContacts] = useState([]);

  const [contactForm, setContactForm] = useState({ name: '', relationship: '', phone: '', email: '' });
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    city: user?.city || 'Bengaluru',
    bloodType: user?.safetyProfile?.bloodType || '',
    allergies: user?.safetyProfile?.allergies || '',
    emergencyNote: user?.safetyProfile?.emergencyNote || '',
    homeArea: user?.safetyProfile?.homeArea || '',
    shareMedicalOnSos: user?.safetyProfile?.shareMedicalOnSos !== false
  });

  const activeAlert = useMemo(
    () => alerts.find((a) => ['active', 'acknowledged', 'en_route', 'arrived'].includes(a.status)) || null,
    [alerts]
  );

  const loadData = useCallback(async () => {
    try {
      const [alertsRes, nearbyRes, contactsRes] = await Promise.all([
        apiRequest('/alerts'),
        apiRequest(`/resources/nearby?lat=${coords.lat}&lng=${coords.lng}`),
        apiRequest('/contacts')
      ]);
      setAlerts(alertsRes.alerts || []);
      setResources(nearbyRes.resources || []);
      setResponders(nearbyRes.responders || []);
      setContacts(contactsRes.contacts || []);
    } catch (err) {
      console.error(err);
    }
  }, [coords.lat, coords.lng]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Refresh immediately when an SSE alert event arrives
  useEffect(() => {
    if (lastEvent) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const detectBrowserGps = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Browser GPS unavailable; click map to set location.');
      return;
    }
    setGeoStatus('Acquiring GPS lock...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5))
        });
        setGeoStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m)`);
      },
      () => {
        setGeoStatus('GPS permission declined — using simulated coordinates (click map to move).');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleTriggerSos = async () => {
    setBusy(true);
    setBannerMsg('');
    try {
      const res = await apiRequest('/alerts/sos', {
        method: 'POST',
        body: {
          lat: coords.lat,
          lng: coords.lng,
          severity,
          category,
          silentMode,
          message: sosNote || `${category} — Immediate assistance requested.`,
          addressLabel: `${user?.city || 'Bengaluru'} (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
        }
      });
      setBannerMsg(
        `SOS Alert #${res.alert.id} active! Notified ${res.notifiedContacts?.length ?? res.alert.notifiedContactsCount} emergency contact(s) & nearby verified responders.`
      );
      setSosNote('');
      await loadData();
    } catch (err) {
      setBannerMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendLocationPing = async (nextCoords = null) => {
    if (!activeAlert) return;
    const target = nextCoords || {
      lat: Number((activeAlert.currentLat + (Math.random() - 0.35) * 0.002).toFixed(5)),
      lng: Number((activeAlert.currentLng + (Math.random() - 0.35) * 0.002).toFixed(5))
    };
    setCoords(target);
    try {
      await apiRequest(`/alerts/${activeAlert.id}/location`, {
        method: 'POST',
        body: { lat: target.lat, lng: target.lng, accuracyM: 8 }
      });
      await loadData();
    } catch (err) {
      setBannerMsg(err.message);
    }
  };

  const handleCloseAlert = async (action) => {
    if (!activeAlert) return;
    setBusy(true);
    try {
      await apiRequest(`/alerts/${activeAlert.id}/${action}`, { method: 'POST', body: {} });
      setBannerMsg(action === 'resolve' ? 'Marked safe and incident closed.' : 'SOS alert cancelled.');
      await loadData();
    } catch (err) {
      setBannerMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/contacts', { method: 'POST', body: contactForm });
      setContactForm({ name: '', relationship: '', phone: '', email: '' });
      await loadData();
    } catch (err) {
      setBannerMsg(err.message);
    }
  };

  const handleDeleteContact = async (id) => {
    await apiRequest(`/contacts/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/profile', {
        method: 'PUT',
        body: {
          name: profileForm.name,
          phone: profileForm.phone,
          city: profileForm.city,
          safetyProfile: {
            bloodType: profileForm.bloodType,
            allergies: profileForm.allergies,
            emergencyNote: profileForm.emergencyNote,
            homeArea: profileForm.homeArea,
            shareMedicalOnSos: profileForm.shareMedicalOnSos
          }
        }
      });
      await refreshUser();
      setBannerMsg('Encrypted safety profile updated.');
    } catch (err) {
      setBannerMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'sos', label: 'Emergency SOS & Map', Icon: AlertTriangle },
            { id: 'safe-zones', label: `Safe Zones (${resources.length})`, Icon: ShieldCheck },
            { id: 'profile', label: `Safety Profile & Contacts (${contacts.length})`, Icon: HeartPulse },
            { id: 'history', label: `Alert History (${alerts.length})`, Icon: History }
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                tab === id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={detectBrowserGps}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Navigation className="w-3.5 h-3.5 text-rose-600" />
          Locate Me ({coords.lat.toFixed(3)}, {coords.lng.toFixed(3)})
        </button>
      </div>

      {bannerMsg && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-center justify-between gap-3">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg('')} className="text-xs font-bold text-indigo-700 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: PANIC-FRIENDLY SOS & LIVE MAP */}
      {tab === 'sos' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left SOS Control Column */}
          <div className="lg:col-span-5 space-y-5">
            {!activeAlert ? (
              <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 text-center space-y-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full">
                    <Shield className="w-3.5 h-3.5" /> Panic-Friendly Quick Dispatch
                  </span>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-2">
                    Need Immediate Assistance?
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">{geoStatus}</p>
                </div>

                {/* Tactile One-Click SOS Button */}
                <div className="py-3 flex justify-center">
                  <button
                    disabled={busy}
                    onClick={handleTriggerSos}
                    className="sos-pulse w-44 h-44 rounded-full bg-gradient-to-br from-rose-600 via-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 active:scale-95 text-white flex flex-col items-center justify-center shadow-2xl shadow-rose-600/40 border-4 border-rose-200 transition cursor-pointer disabled:opacity-60"
                  >
                    <span className="font-display text-4xl font-extrabold tracking-tight">SOS</span>
                    <span className="text-xs font-semibold uppercase tracking-widest mt-1 text-rose-100">
                      {busy ? 'Sending...' : 'Tap for Help'}
                    </span>
                  </button>
                </div>

                {/* Quick Situation Selector */}
                <div className="text-left space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Situation Type</label>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            category === cat
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Urgency</label>
                      <select
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                      >
                        <option value="critical">Critical (Immediate)</option>
                        <option value="high">High Priority</option>
                        <option value="moderate">Moderate / Escort</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => setSilentMode((s) => !s)}
                        className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          silentMode
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        Silent SOS: {silentMode ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={sosNote}
                    onChange={(e) => setSosNote(e.target.value)}
                    placeholder="Optional quick note (e.g. landmark, cab number)..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
            ) : (
              /* Active Emergency Live Tracker */
              <div className="rounded-3xl bg-rose-50 border-2 border-rose-500 shadow-lg p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-bold animate-pulse">
                      LIVE EMERGENCY #{activeAlert.id}
                    </span>
                    <h2 className="font-display text-xl font-bold text-rose-950 mt-2">
                      {activeAlert.category}
                    </h2>
                    <p className="text-xs text-rose-800 mt-0.5">{activeAlert.message}</p>
                  </div>
                  <div className="text-right text-xs text-rose-900 font-semibold">
                    {activeAlert.notifiedContactsCount} Contacts Alerted
                  </div>
                </div>

                {/* Progress Stepper */}
                <div className="bg-white rounded-2xl p-4 border border-rose-200 space-y-2">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Response Progress</div>
                  <div className="grid grid-cols-5 gap-1">
                    {STATUS_STEPS.map((st, idx) => {
                      const activeIdx = STATUS_STEPS.indexOf(activeAlert.status);
                      const done = idx <= activeIdx;
                      return (
                        <div key={st} className="text-center">
                          <div className={`h-2 rounded-full ${done ? 'bg-rose-600' : 'bg-slate-200'}`} />
                          <div className={`text-[10px] mt-1 font-semibold ${done ? 'text-rose-900' : 'text-slate-400'}`}>
                            {STATUS_LABELS[st].split(' ')[0]}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-xs font-semibold text-indigo-700 pt-1">
                    Current Status: {STATUS_LABELS[activeAlert.status]}
                  </div>
                </div>

                {/* Assigned Responder */}
                {activeAlert.assignedVolunteer ? (
                  <div className="bg-white rounded-2xl p-4 border border-emerald-300 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-emerald-700">Assigned Responder</div>
                      <div className="font-bold text-slate-900">{activeAlert.assignedVolunteer.name}</div>
                      <div className="text-xs text-slate-600">
                        {activeAlert.assignedVolunteer.organization} • {activeAlert.assignedVolunteer.badgeCode}
                      </div>
                      {activeAlert.assignedVolunteer.distanceKm !== null && (
                        <div className="text-xs font-semibold text-indigo-700 mt-0.5">
                          Approx. {activeAlert.assignedVolunteer.distanceKm} km away
                        </div>
                      )}
                    </div>
                    <a
                      href={`tel:${activeAlert.assignedVolunteer.phone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                  </div>
                ) : (
                  <div className="bg-white/80 rounded-2xl p-3.5 border border-rose-200 text-xs text-rose-900 font-medium">
                    Notifying nearby verified volunteers &amp; support teams... Keep live location active.
                  </div>
                )}

                {/* Controls */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => handleSendLocationPing()}
                    className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Ping Live Location
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleCloseAlert('resolve')}
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    I Am Safe (Resolve)
                  </button>
                </div>
                <button
                  disabled={busy}
                  onClick={() => handleCloseAlert('cancel')}
                  className="w-full py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel False Alarm
                </button>
              </div>
            )}

            {/* Quick Nearby Responders Summary */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Nearby Verified Responders</h3>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  {responders.length} Online
                </span>
              </div>
              {responders.slice(0, 3).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs py-1.5 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-slate-800">{r.name}</div>
                    <div className="text-slate-500">{r.organization}</div>
                  </div>
                  <span className="font-bold text-indigo-700">{r.distanceKm} km</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Interactive Map + Timeline */}
          <div className="lg:col-span-7 space-y-5">
            <SafetyMap
              center={[coords.lat, coords.lng]}
              userPosition={coords}
              alerts={activeAlert ? [activeAlert] : []}
              resources={resources}
              responders={responders}
              breadcrumb={activeAlert?.locations || []}
              heightClass="h-[380px] sm:h-[440px]"
              onMapClick={(pt) => {
                setCoords(pt);
                if (activeAlert) {
                  handleSendLocationPing(pt);
                }
              }}
            />

            {activeAlert && (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-rose-600" /> Live Incident Audit Trail
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {activeAlert.events.map((ev) => (
                    <div key={ev.id} className="text-xs flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0">
                      <span className="text-slate-800 font-medium">{ev.note}</span>
                      <span className="text-slate-400 shrink-0">{ev.created_at}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: NEARBY SAFE ZONES & SUPPORT TEAMS */}
      {tab === 'safe-zones' && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((r) => (
            <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {r.type.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-bold text-indigo-700">{r.distanceKm} km away</span>
                </div>
                <h3 className="font-display font-bold text-slate-900 mt-2.5">{r.name}</h3>
                <p className="text-xs text-slate-600 mt-1">{r.description}</p>
                <p className="text-xs text-slate-500 mt-2 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                  {r.address}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Hours: {r.hours}</span>
                <a
                  href={`tel:${r.phone}`}
                  className="inline-flex items-center gap-1 font-bold text-rose-600 hover:text-rose-700"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {r.phone}
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: ENCRYPTED SAFETY PROFILE & TRUSTED EMERGENCY CONTACTS */}
      {tab === 'profile' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">Personal Safety Profile</h3>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                AES-256 Encrypted
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
                <input
                  type="text"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Blood Type</label>
                <input
                  type="text"
                  value={profileForm.bloodType}
                  onChange={(e) => setProfileForm({ ...profileForm, bloodType: e.target.value })}
                  placeholder="e.g. O+"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Home / Commute Area</label>
                <input
                  type="text"
                  value={profileForm.homeArea}
                  onChange={(e) => setProfileForm({ ...profileForm, homeArea: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Medical Allergies / Conditions</label>
              <input
                type="text"
                value={profileForm.allergies}
                onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Emergency Responder Note</label>
              <textarea
                rows={2}
                value={profileForm.emergencyNote}
                onChange={(e) => setProfileForm({ ...profileForm, emergencyNote: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={profileForm.shareMedicalOnSos}
                onChange={(e) => setProfileForm({ ...profileForm, shareMedicalOnSos: e.target.checked })}
              />
              Automatically share medical essentials with assigned verified responder during active SOS
            </label>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
            >
              Save Encrypted Profile
            </button>
          </form>

          {/* Trusted Emergency Contacts */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-rose-600" /> Trusted Emergency Contacts
            </h3>

            <form onSubmit={handleAddContact} className="grid sm:grid-cols-2 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <input
                type="text"
                required
                placeholder="Contact Name"
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Relationship (Mother, Friend)"
                value={contactForm.relationship}
                onChange={(e) => setContactForm({ ...contactForm, relationship: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="tel"
                required
                placeholder="Phone Number"
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 py-2 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Contact
              </button>
            </form>

            <div className="space-y-2.5">
              {contacts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {c.name} <span className="text-xs text-slate-500 font-normal">({c.relationship})</span>
                    </div>
                    <div className="text-xs text-slate-600">{c.phone}</div>
                  </div>
                  <button
                    onClick={() => handleDeleteContact(c.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Remove contact"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {contacts.length === 0 && (
                <p className="text-xs text-slate-500 italic">No emergency contacts added yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ALERT HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Alert</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Responder</th>
                  <th className="px-4 py-3">Triggered At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">#{a.id}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{a.category}</div>
                      <div className="text-xs text-slate-500">{a.addressLabel}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                        {STATUS_LABELS[a.status] || a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {a.assignedVolunteer ? `${a.assignedVolunteer.name} (${a.assignedVolunteer.badgeCode})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{a.triggeredAt}</td>
                  </tr>
                ))}
                {alerts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      No emergency alerts triggered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
