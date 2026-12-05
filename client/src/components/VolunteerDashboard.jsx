import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import SafetyMap from './SafetyMap.jsx';

export default function VolunteerDashboard({ lastEvent }) {
  const [volunteer, setVolunteer] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [pastMissions, setPastMissions] = useState([]);
  const [resources, setResources] = useState([]);
  const [statusNote, setStatusNote] = useState('');
  const [banner, setBanner] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest('/volunteers/nearby-alerts');
      setVolunteer(res.volunteer);
      setAlerts(res.alerts || []);
      setPastMissions(res.pastMissions || []);

      if (res.volunteer) {
        const resNearby = await apiRequest(
          `/resources/nearby?lat=${res.volunteer.current_lat}&lng=${res.volunteer.current_lng}`
        );
        setResources(resNearby.resources || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const activeMission = useMemo(
    () =>
      alerts.find(
        (a) =>
          a.assignedVolunteer &&
          volunteer &&
          a.assignedVolunteer.id === volunteer.id &&
          ['acknowledged', 'en_route', 'arrived'].includes(a.status)
      ) || null,
    [alerts, volunteer]
  );

  const incomingAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'active'),
    [alerts]
  );

  const handleToggleAvailability = async (nextAvailability) => {
    try {
      await apiRequest('/volunteers/status', {
        method: 'PUT',
        body: { availability: nextAvailability }
      });
      setBanner(`Status updated to ${nextAvailability.replace('_', ' ').toUpperCase()}.`);
      await loadData();
    } catch (err) {
      setBanner(err.message);
    }
  };

  const handleUpdateLocation = async (pt) => {
    try {
      await apiRequest('/volunteers/status', {
        method: 'PUT',
        body: { currentLat: pt.lat, currentLng: pt.lng }
      });
      setBanner(`Patrol GPS updated to ${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}.`);
      await loadData();
    } catch (err) {
      setBanner(err.message);
    }
  };

  const handleAccept = async (alertId) => {
    setBusyId(alertId);
    setBanner('');
    try {
      await apiRequest(`/volunteers/alerts/${alertId}/accept`, { method: 'POST' });
      setBanner(`Mission #${alertId} accepted. User and Admin notified.`);
      await loadData();
    } catch (err) {
      setBanner(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (alertId) => {
    setBusyId(alertId);
    try {
      await apiRequest(`/volunteers/alerts/${alertId}/decline`, {
        method: 'POST',
        body: { reason: 'Currently unavailable / too far' }
      });
      setBanner(`Alert #${alertId} declined; remains visible to other responders.`);
      await loadData();
    } catch (err) {
      setBanner(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateMissionStatus = async (alertId, nextStatus) => {
    setBusyId(alertId);
    try {
      await apiRequest(`/volunteers/alerts/${alertId}/status`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          note: statusNote || undefined
        }
      });
      setStatusNote('');
      setBanner(`Mission #${alertId} updated to ${nextStatus.replace('_', ' ').toUpperCase()}.`);
      await loadData();
    } catch (err) {
      setBanner(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (!volunteer) {
    return (
      <div className="max-w-7xl mx-auto p-8 text-center text-slate-500">
        Loading responder console...
      </div>
    );
  }

  const isVerified = volunteer.verification_status === 'verified';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Verification & Availability Top Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-bold text-lg text-slate-900">
              Responder Console • {volunteer.badge_code}
            </span>
            {isVerified ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified {volunteer.volunteer_type.replace('_', ' ')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <AlertCircle className="w-3.5 h-3.5" /> Verification: {volunteer.verification_status.toUpperCase()}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {volunteer.organization} • Skills: {volunteer.skills} • Completed Missions: {volunteer.response_count}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Duty Status:</span>
          {['available', 'offline'].map((st) => (
            <button
              key={st}
              disabled={!isVerified || Boolean(activeMission)}
              onClick={() => handleToggleAvailability(st)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer disabled:opacity-50 ${
                volunteer.availability === st
                  ? st === 'available'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {!isVerified && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Pending Admin Verification:</strong> You can view nearby alert summaries, but accepting live SOS requests is locked until an Admin approves your credentials ({volunteer.id_document_ref || 'ID pending'}).
          </div>
        </div>
      )}

      {banner && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-center justify-between">
          <span>{banner}</span>
          <button onClick={() => setBanner('')} className="text-xs font-bold text-indigo-700 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Mission or Incoming Alerts */}
        <div className="lg:col-span-5 space-y-5">
          {activeMission && (
            <div className="rounded-3xl bg-violet-50 border-2 border-violet-500 p-5 shadow-md space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-700 text-white text-xs font-bold">
                    ACTIVE MISSION #{activeMission.id}
                  </span>
                  <h3 className="font-display font-bold text-lg text-slate-900 mt-2">
                    {activeMission.userName} • {activeMission.category}
                  </h3>
                  <p className="text-xs text-slate-700 mt-0.5">{activeMission.message}</p>
                </div>
                <a
                  href={`tel:${activeMission.userPhone}`}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" /> Call User
                </a>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-violet-200 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Location:</span>
                  <span className="font-semibold text-slate-900">{activeMission.addressLabel}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Distance:</span>
                  <span className="font-bold text-violet-700">{activeMission.distanceKm ?? '—'} km</span>
                </div>
                {activeMission.safetySummary && (
                  <div className="pt-2 border-t border-slate-100 text-rose-900">
                    <div className="font-bold flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5 text-rose-600" /> Medical Essentials:
                    </div>
                    <div>
                      Blood: <b>{activeMission.safetySummary.bloodType}</b> • Allergies:{' '}
                      <b>{activeMission.safetySummary.allergies}</b>
                    </div>
                    {activeMission.safetySummary.emergencyNote && (
                      <div className="text-slate-600 mt-0.5">{activeMission.safetySummary.emergencyNote}</div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional responder update note..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <button
                    disabled={busyId === activeMission.id || activeMission.status === 'en_route'}
                    onClick={() => handleUpdateMissionStatus(activeMission.id, 'en_route')}
                    className="py-2 px-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    En Route
                  </button>
                  <button
                    disabled={busyId === activeMission.id || activeMission.status === 'arrived'}
                    onClick={() => handleUpdateMissionStatus(activeMission.id, 'arrived')}
                    className="py-2 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Arrived
                  </button>
                  <button
                    disabled={busyId === activeMission.id}
                    onClick={() => handleUpdateMissionStatus(activeMission.id, 'resolved')}
                    className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Incoming Nearby Alerts Feed */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                Nearby Emergency Alerts
              </h3>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700">
                {incomingAlerts.length} Waiting
              </span>
            </div>

            {incomingAlerts.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                No unassigned SOS alerts in your coverage radius right now.
              </div>
            ) : (
              <div className="space-y-3">
                {incomingAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-600 text-white">
                          {a.severity} • #{a.id}
                        </span>
                        <h4 className="font-bold text-slate-900 mt-1.5">{a.category}</h4>
                        <p className="text-xs text-slate-700">{a.userName} • {a.addressLabel}</p>
                      </div>
                      <span className="text-xs font-bold text-rose-700 inline-flex items-center gap-1 shrink-0">
                        <Navigation className="w-3.5 h-3.5" />
                        {a.distanceKm ?? '—'} km
                      </span>
                    </div>

                    {a.message && (
                      <p className="text-xs text-slate-700 bg-white/80 rounded-lg p-2 border border-rose-100">
                        “{a.message}”
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        disabled={!isVerified || busyId === a.id || Boolean(activeMission)}
                        onClick={() => handleAccept(a.id)}
                        className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Accept Request
                      </button>
                      <button
                        disabled={busyId === a.id}
                        onClick={() => handleDecline(a.id)}
                        className="py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Map & Past Missions */}
        <div className="lg:col-span-7 space-y-5">
          <SafetyMap
            center={[volunteer.current_lat, volunteer.current_lng]}
            userPosition={{ lat: volunteer.current_lat, lng: volunteer.current_lng }}
            alerts={alerts}
            resources={resources}
            breadcrumb={activeMission?.locations || []}
            heightClass="h-[380px] sm:h-[440px]"
            onMapClick={handleUpdateLocation}
          />

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" /> Completed Missions ({pastMissions.length})
            </h3>
            <div className="space-y-2">
              {pastMissions.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <span className="font-bold text-slate-900">#{m.id} {m.category}</span>
                    <span className="text-slate-500 ml-2">User: {m.userName}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {m.status}
                  </span>
                </div>
              ))}
              {pastMissions.length === 0 && (
                <p className="text-xs text-slate-500 italic">No closed missions yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
