import React from 'react';
import { KeyRound, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/format';

export const SettingsPage: React.FC = () => {
  const { user, sessionExpiresAt, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your verified server-authenticated identity and active session details.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-white">
            <UserIcon className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-navy-900">{user?.fullName}</h2>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Account ID
            </dt>
            <dd className="mt-1 font-mono text-xs text-slate-800">{user?.id}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Server Role
            </dt>
            <dd className="mt-1">
              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                {user?.role}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Member Since
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {user?.createdAt ? formatDateTime(user.createdAt) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Session Expiration
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {sessionExpiresAt ? formatDateTime(sessionExpiresAt) : 'Active HTTP-only session'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-5 w-5 text-blue-600" />
          <div>
            <h3 className="text-sm font-semibold text-navy-900">Session Security</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Your session token is stored exclusively in an HTTP-only cookie and verified against
              PostgreSQL on every request. Signing out immediately invalidates your server session
              record and appends a LOGOUT event to the audit chain.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            <LogOut className="h-4 w-4" />
            Invalidate Session &amp; Logout
          </button>
        </div>
      </div>
    </div>
  );
};
