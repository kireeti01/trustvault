import React from 'react';
import { AuditAction } from '../types';

const ACTION_STYLES: Record<AuditAction, string> = {
  LOGIN: 'bg-blue-50 text-blue-700 border-blue-200',
  LOGOUT: 'bg-slate-100 text-slate-700 border-slate-200',
  UPLOAD: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SHARE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  REVOKE: 'bg-amber-50 text-amber-800 border-amber-200',
  VIEW: 'bg-sky-50 text-sky-700 border-sky-200',
  DOWNLOAD: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
  FAILED_ACCESS_ATTEMPT: 'bg-red-100 text-red-800 border-red-300 font-semibold',
};

export const ActionBadge: React.FC<{ action: AuditAction }> = ({ action }) => {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        ACTION_STYLES[action] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {action.replace(/_/g, ' ')}
    </span>
  );
};
