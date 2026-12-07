import React, { useCallback, useEffect, useState } from 'react';
import { FileText, History, Share2, ShieldCheck, Upload, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionBadge } from '../components/ActionBadge';
import { UploadModal } from '../components/UploadModal';
import { useAuth } from '../context/AuthContext';
import {
  fetchMyAuditLogs,
  fetchOwnedDocuments,
  fetchSharedDocuments,
} from '../services/documentService';
import { AuditLogEntry, OwnedDocument, SharedDocument } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [owned, setOwned] = useState<OwnedDocument[]>([]);
  const [shared, setShared] = useState<SharedDocument[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ownedDocs, sharedDocs, logs] = await Promise.all([
        fetchOwnedDocuments(),
        fetchSharedDocuments(),
        fetchMyAuditLogs(),
      ]);
      setOwned(ownedDocs);
      setShared(sharedDocs);
      setRecentLogs(logs.slice(0, 8));
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load dashboard overview'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sharedWithOthersCount = owned.filter((d) => d.activeShareCount > 0).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Welcome back, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Overview of your encrypted documents, active collaborator shares, and audit trail.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          <Upload className="h-4 w-4" />
          Upload Document
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/documents"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Owned Documents
            </span>
            <FileText className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-navy-900">
            {loading ? '—' : owned.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Private vault items you control</p>
        </Link>

        <Link
          to="/documents"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Shared With Others
            </span>
            <Users className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-navy-900">
            {loading ? '—' : sharedWithOthersCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Owned docs with active grants</p>
        </Link>

        <Link
          to="/shared"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Shared With You
            </span>
            <Share2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-navy-900">
            {loading ? '—' : shared.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Collaborator documents granted to you</p>
        </Link>

        <Link
          to="/audit"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Security Posture
            </span>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-lg font-bold text-emerald-700">Zero-Trust Active</p>
          <p className="mt-1 text-xs text-slate-500">Live DB authz &amp; SHA-256 ledger</p>
        </Link>
      </div>

      {/* Recent Activities */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold text-navy-900">Recent Security Activity</h2>
          </div>
          <Link to="/audit" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
            View Full Audit Trail
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading recent activity...</div>
        ) : recentLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No audit activity yet. Upload a document to begin your tamper-evident log.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <ActionBadge action={log.action} />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {log.documentFilename || 'Account Session Event'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Actor: {log.actor?.email || 'System / Anonymous'}
                      {log.targetUser ? ` → Target: ${log.targetUser.email}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-slate-500">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => void loadData()}
      />
    </div>
  );
};
