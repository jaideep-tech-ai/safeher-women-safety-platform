import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Download,
  MapPin,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  XCircle
} from 'lucide-react';
import { apiRequest, downloadReport } from '../api/client.js';
import SafetyMap from './SafetyMap.jsx';

export default function AdminDashboard({ lastEvent }) {
  const [tab, setTab] = useState('overview'); // 'overview' | 'volunteers' | 'resources' | 'users'
  const [kpis, setKpis] = useState(null);
  const [breakdowns, setBreakdowns] = useState({ byCategory: [], byStatus: [] });
  const [alerts, setAlerts] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [resources, setResources] = useState([]);
  const [users, setUsers] = useState([]);
  const [banner, setBanner] = useState('');

  const [resourceForm, setResourceForm] = useState({
    name: '',
    type: 'safe_zone',
    lat: '12.9716',
    lng: '77.5946',
    address: '',
    phone: '',
    hours: '24/7',
    description: ''
  });

  const loadAll = useCallback(async () => {
    try {
      const [kpiRes, alertsRes, volsRes, resRes, usersRes] = await Promise.all([
        apiRequest('/admin/kpis'),
        apiRequest('/admin/alerts'),
        apiRequest('/admin/volunteers'),
        apiRequest('/admin/resources'),
        apiRequest('/admin/users')
      ]);
      setKpis(kpiRes.kpis);
      setBreakdowns(kpiRes.breakdowns || { byCategory: [], byStatus: [] });
      setAlerts(alertsRes.alerts || []);
      setVolunteers(volsRes.volunteers || []);
      setResources(resRes.resources || []);
      setUsers(usersRes.users || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (lastEvent) {
      loadAll();
    }
  }, [lastEvent, loadAll]);

  const handleVerifyVolunteer = async (id, status) => {
    try {
      await apiRequest(`/admin/volunteers/${id}/verify`, {
        method: 'PATCH',
        body: { status }
      });
      setBanner(`Volunteer #${id} status updated to ${status.toUpperCase()}.`);
      await loadAll();
    } catch (err) {
      setBanner(err.message);
    }
  };

  const handleAddResource = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/resources', {
        method: 'POST',
        body: {
          ...resourceForm,
          lat: Number(resourceForm.lat),
          lng: Number(resourceForm.lng)
        }
      });
      setResourceForm({
        name: '',
        type: 'safe_zone',
        lat: '12.9716',
        lng: '77.5946',
        address: '',
        phone: '',
        hours: '24/7',
        description: ''
      });
      setBanner('Safety zone / resource added.');
      await loadAll();
    } catch (err) {
      setBanner(err.message);
    }
  };

  const handleToggleResource = async (r) => {
    await apiRequest(`/admin/resources/${r.id}`, {
      method: 'PUT',
      body: { isActive: !r.is_active }
    });
    await loadAll();
  };

  const handleDeleteResource = async (id) => {
    await apiRequest(`/admin/resources/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const openAlerts = alerts.filter((a) => ['active', 'acknowledged', 'en_route', 'arrived'].includes(a.status));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: `Live Operations & KPIs`, Icon: BarChart3 },
            { id: 'volunteers', label: `Volunteers (${volunteers.length})`, Icon: ShieldCheck },
            { id: 'resources', label: `Safety Zones (${resources.length})`, Icon: MapPin },
            { id: 'users', label: `Users (${users.length})`, Icon: Users }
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

        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadReport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" /> Export CSV Report
          </button>
          <button
            onClick={() => downloadReport('json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" /> JSON
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-center justify-between">
          <span>{banner}</span>
          <button onClick={() => setBanner('')} className="text-xs font-bold text-indigo-700 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Grid (All 6 Platform KPIs) */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {[
            { label: 'Registered Users', val: kpis.registeredUsers, sub: `MAU: ${kpis.monthlyActiveUsers}`, accent: 'text-slate-900' },
            { label: 'Alerts Triggered', val: kpis.emergencyAlertsTriggered, sub: `${kpis.openAlerts} currently open`, accent: 'text-rose-600' },
            { label: 'Avg Response Time', val: `${kpis.avgResponseTimeSeconds}s`, sub: 'Trigger → Accept', accent: 'text-indigo-600' },
            { label: 'Assistance Success', val: `${kpis.successfulAssistanceRate}%`, sub: `${kpis.resolvedAlerts} resolved`, accent: 'text-emerald-600' },
            { label: 'Volunteer Response', val: `${kpis.volunteerResponseRate}%`, sub: `${kpis.verifiedVolunteers} verified`, accent: 'text-violet-600' },
            { label: 'Monthly Active Users', val: kpis.monthlyActiveUsers, sub: `${kpis.activeSafetyZones} safe zones`, accent: 'text-sky-600' }
          ].map((card) => (
            <div key={card.label} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{card.label}</div>
              <div className={`font-display text-2xl font-extrabold mt-1 ${card.accent}`}>{card.val}</div>
              <div className="text-xs text-slate-500 mt-1">{card.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: OVERVIEW, LIVE COORDINATION MAP & BREAKDOWNS */}
      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-rose-600" /> Real-Time Coordination Map
                </h3>
                <span className="text-xs font-semibold text-slate-500">Coordination-Only View</span>
              </div>
              <SafetyMap
                alerts={openAlerts.length > 0 ? openAlerts : alerts.slice(0, 3)}
                resources={resources.filter((r) => r.is_active)}
                responders={volunteers
                  .filter((v) => v.verification_status === 'verified' && v.availability !== 'offline')
                  .map((v) => ({
                    id: v.id,
                    name: v.name,
                    badgeCode: v.badge_code,
                    volunteerType: v.volunteer_type,
                    organization: v.organization,
                    availability: v.availability,
                    lat: v.current_lat,
                    lng: v.current_lng
                  }))}
                heightClass="h-[360px]"
              />
            </div>

            {/* Category & Status Analytics */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Alerts by Category</h4>
                {breakdowns.byCategory.map((item) => {
                  const pct = Math.round((item.count / Math.max(alerts.length, 1)) * 100);
                  return (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-700">
                        <span>{item.category}</span>
                        <span>{item.count} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-rose-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Incidents by Status</h4>
                {breakdowns.byStatus.map((item) => {
                  const pct = Math.round((item.count / Math.max(alerts.length, 1)) * 100);
                  return (
                    <div key={item.status} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 capitalize">
                        <span>{item.status.replace('_', ' ')}</span>
                        <span>{item.count} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Live Incidents Feed */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" /> Emergency Alert Monitor
              </h3>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700">
                {openAlerts.length} Open
              </span>
            </div>
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {alerts.map((a) => {
                const isOpen = ['active', 'acknowledged', 'en_route', 'arrived'].includes(a.status);
                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                      isOpen ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        #{a.id} • {a.userName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                          a.status === 'active'
                            ? 'bg-rose-600 text-white'
                            : isOpen
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {a.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-700">
                      {a.category} — {a.addressLabel}
                    </div>
                    <div className="flex items-center justify-between text-slate-500">
                      <span>
                        Responder: {a.assignedVolunteer ? `${a.assignedVolunteer.name}` : 'Awaiting dispatch'}
                      </span>
                      <span>{a.triggeredAt}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VOLUNTEER VERIFICATION & MANAGEMENT */}
      {tab === 'volunteers' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Responder</th>
                  <th className="px-4 py-3">Organization &amp; Skills</th>
                  <th className="px-4 py-3">ID Ref</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {volunteers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{v.name}</div>
                      <div className="text-xs text-slate-500">
                        {v.badge_code} • {v.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-800">{v.organization}</div>
                      <div className="text-slate-500">{v.skills}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-700">
                      {v.id_document_ref || 'Not submitted'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                          v.verification_status === 'verified'
                            ? 'bg-emerald-50 text-emerald-700'
                            : v.verification_status === 'pending'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {v.verification_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {v.verification_status !== 'verified' && (
                          <button
                            onClick={() => handleVerifyVolunteer(v.id, 'verified')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                          </button>
                        )}
                        {v.verification_status !== 'suspended' && (
                          <button
                            onClick={() => handleVerifyVolunteer(v.id, 'suspended')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-rose-100 text-slate-800 hover:text-rose-800 text-xs font-bold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Suspend
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SAFETY ZONES & RESOURCES CRUD */}
      {tab === 'resources' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddResource} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" /> Add Safety Zone / Resource
            </h3>
            <input
              type="text"
              required
              placeholder="Resource Name"
              value={resourceForm.name}
              onChange={(e) => setResourceForm({ ...resourceForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={resourceForm.type}
              onChange={(e) => setResourceForm({ ...resourceForm, type: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="safe_zone">Safe Zone</option>
              <option value="support_team">Support Team Hub</option>
              <option value="hospital">Hospital / Emergency Care</option>
              <option value="police_helpdesk">Public Helpdesk</option>
              <option value="shelter">Women Safe Shelter</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.0001"
                required
                placeholder="Latitude"
                value={resourceForm.lat}
                onChange={(e) => setResourceForm({ ...resourceForm, lat: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                step="0.0001"
                required
                placeholder="Longitude"
                value={resourceForm.lng}
                onChange={(e) => setResourceForm({ ...resourceForm, lng: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Street Address"
              value={resourceForm.address}
              onChange={(e) => setResourceForm({ ...resourceForm, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Contact Phone"
                value={resourceForm.phone}
                onChange={(e) => setResourceForm({ ...resourceForm, phone: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Hours (e.g. 24/7)"
                value={resourceForm.hours}
                onChange={(e) => setResourceForm({ ...resourceForm, hours: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Description..."
              value={resourceForm.description}
              onChange={(e) => setResourceForm({ ...resourceForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Publish Safe Zone
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {resources.map((r) => (
              <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{r.name}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {r.type.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{r.address} • {r.phone} • {r.hours}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggleResource(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      r.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {r.is_active ? 'Active' : 'Disabled'}
                  </button>
                  <button
                    onClick={() => handleDeleteResource(r.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: USERS DIRECTORY */}
      {tab === 'users' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">City &amp; Phone</th>
                  <th className="px-4 py-3">Contacts</th>
                  <th className="px-4 py-3">Alerts</th>
                  <th className="px-4 py-3">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold uppercase text-slate-700">{u.role}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.city} • {u.phone}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{u.contacts_count}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{u.alerts_count}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{u.last_active_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
