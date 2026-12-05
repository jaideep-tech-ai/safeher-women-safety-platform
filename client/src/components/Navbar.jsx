import React from 'react';
import { ShieldAlert, LogOut, Radio, ShieldCheck, User, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_BADGE = {
  user: { label: 'Protected User', bg: 'bg-rose-50 text-rose-700 border-rose-200', Icon: User },
  volunteer: { label: 'Volunteer / Responder', bg: 'bg-violet-50 text-violet-700 border-violet-200', Icon: UserCheck },
  admin: { label: 'Command Admin', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', Icon: ShieldCheck }
};

export default function Navbar({ sseConnected }) {
  const { user, logout } = useAuth();
  const roleInfo = ROLE_BADGE[user?.role] || ROLE_BADGE.user;
  const RoleIcon = roleInfo.Icon;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-indigo-700 text-white flex items-center justify-center shadow-sm">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display font-bold text-slate-900 leading-tight flex items-center gap-2">
              SafeHer
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Radio className={`w-3 h-3 ${sseConnected ? 'animate-pulse text-emerald-600' : 'text-emerald-500'}`} />
                {sseConnected ? 'Live Dispatch Connected' : 'Live Sync Active'}
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              Women Safety &amp; Emergency Assistance Platform
            </p>
          </div>
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${roleInfo.bg}`}>
              <RoleIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{roleInfo.label}</span>
              <span className="sm:hidden capitalize">{user.role}</span>
            </span>
            <div className="text-right hidden md:block">
              <div className="text-sm font-semibold text-slate-800 leading-tight">{user.name}</div>
              <div className="text-xs text-slate-500">{user.email}</div>
            </div>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 transition cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
