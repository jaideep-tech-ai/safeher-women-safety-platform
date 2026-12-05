import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  MapPin,
  Users,
  Lock,
  ArrowRight,
  UserCheck,
  ShieldCheck,
  Sparkles,
  PhoneCall
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_LABELS = {
  user: 'Woman User',
  volunteer: 'Volunteer / Responder',
  admin: 'Platform Admin'
};

export default function AuthView() {
  const { login, demoLogin, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'user',
    city: 'Bengaluru',
    volunteerType: 'volunteer',
    organization: 'Community Safety Network',
    skills: 'First Aid, Safe Escort',
    idDocumentRef: ''
  });

  useEffect(() => {
    apiRequest('/auth/demo-accounts', { token: null })
      .then((res) => setDemoAccounts(res.accounts || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        await register(form);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (email) => {
    setError('');
    setBusy(true);
    try {
      await demoLogin(email);
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-rose-950 text-white flex flex-col">
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 lg:py-12 grid lg:grid-cols-12 gap-8 items-start flex-1">
        {/* Left Hero & Capabilities */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-200 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            Real-Time Women Safety &amp; Emergency Assistance
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Immediate Help, <span className="text-rose-400">Live Location</span> &amp; Verified Responders.
          </h1>

          <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-xl">
            SafeHer connects women in distress with nearby verified volunteers, support teams, safe zones, and trusted emergency contacts within seconds — engineered for zero-friction panic usability.
          </p>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <PhoneCall className="w-5 h-5 text-rose-400 mb-2" />
              <h3 className="font-semibold text-sm">One-Click Panic SOS</h3>
              <p className="text-xs text-slate-300 mt-1">
                Instant distress broadcast with silent option, bypassing manual phone calls.
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <MapPin className="w-5 h-5 text-emerald-400 mb-2" />
              <h3 className="font-semibold text-sm">Live GPS &amp; Safe Zones</h3>
              <p className="text-xs text-slate-300 mt-1">
                Continuous coordinate breadcrumbs and nearby 24/7 verified safe havens.
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <Users className="w-5 h-5 text-violet-400 mb-2" />
              <h3 className="font-semibold text-sm">Verified Volunteer Network</h3>
              <p className="text-xs text-slate-300 mt-1">
                Admin-vetted responders accept nearby requests and track arrival status.
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
              <Lock className="w-5 h-5 text-sky-400 mb-2" />
              <h3 className="font-semibold text-sm">Encrypted Safety Profiles</h3>
              <p className="text-xs text-slate-300 mt-1">
                AES-256-GCM encrypted medical details &amp; role-based access control.
              </p>
            </div>
          </div>

          {/* 1-Click Demo Sandbox */}
          <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                <Sparkles className="w-4 h-4" />
                Instant Role Sandbox (1-Click Sign In)
              </div>
              <span className="text-[11px] text-slate-300">Demo Password: Safety@2026</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.email}
                  disabled={busy}
                  onClick={() => handleDemo(acc.email)}
                  className="text-left rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-white/15 hover:border-rose-400/50 px-3.5 py-2.5 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{acc.name}</div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {ROLE_LABELS[acc.role]}
                      {acc.verification_status ? ` • ${acc.verification_status}` : ''}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-rose-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sign In / Registration Card */}
        <div className="lg:col-span-6 bg-white text-slate-900 rounded-3xl shadow-2xl p-6 sm:p-8 border border-slate-200">
          <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Role</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, role: 'user' }))}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        form.role === 'user'
                          ? 'border-rose-500 bg-rose-50 text-rose-900'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <ShieldCheck className="w-4 h-4 text-rose-600" />
                        Woman User
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">SOS, contacts &amp; safe zones</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, role: 'volunteer' }))}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        form.role === 'volunteer'
                          ? 'border-violet-500 bg-violet-50 text-violet-900'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <UserCheck className="w-4 h-4 text-violet-600" />
                        Volunteer / Team
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">Respond to nearby alerts</p>
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Kavya Reddy"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91-98450-12345"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {mode === 'register' && form.role === 'volunteer' && (
              <div className="rounded-2xl bg-violet-50 border border-violet-200 p-4 space-y-3">
                <div className="text-xs font-bold text-violet-900 uppercase tracking-wider">
                  Responder Verification Details
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Responder Type</label>
                    <select
                      value={form.volunteerType}
                      onChange={(e) => setForm({ ...form, volunteerType: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="volunteer">Individual Volunteer</option>
                      <option value="support_team">Support Team / NGO Unit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Govt / NGO ID Ref</label>
                    <input
                      type="text"
                      required
                      value={form.idDocumentRef}
                      onChange={(e) => setForm({ ...form, idDocumentRef: e.target.value })}
                      placeholder="ID-2026-XXXX"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Organization &amp; Skills</label>
                  <input
                    type="text"
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    placeholder="Organization name"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm mb-2"
                  />
                  <input
                    type="text"
                    value={form.skills}
                    onChange={(e) => setForm({ ...form, skills: e.target.value })}
                    placeholder="First Aid, Safe Escort, Crisis Support"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-lg shadow-rose-600/20 transition disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In to SafeHer' : 'Register & Continue'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
