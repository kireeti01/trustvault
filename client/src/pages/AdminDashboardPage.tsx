import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  FileText,
  History,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ActionBadge } from '../components/ActionBadge';
import {
  fetchAdminStats,
  verifyAuditLogIntegrity,
} from '../services/adminService';
import { AdminStats, AuditVerificationResult } from '../types';
import {
  extractApiErrorMessage,
  formatDateTime,
  truncateHash,
} from '../utils/format';

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, verifyRes] = await Promise.all([
        fetchAdminStats(),
        verifyAuditLogIntegrity(),
      ]);
      setStats(statsRes);
      setVerification(verifyRes);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load admin security telemetry'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleRunVerification = async () => {
    setVerifying(true);
    setError(null);
    try {
      const result = await verifyAuditLogIntegrity();
      setVerification(result);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Verification check failed'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Admin Security Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform-wide security telemetry, denied access monitoring, and cryptographic audit verification.
          </p>
        </div>

        <button
          type="button"
          disabled={verifying}
          onClick={handleRunVerification}
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-navy-800 disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4 text-blue-400" />
          {verifying ? 'Verifying Hash Chain...' : 'Verify Audit Chain'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Audit Verification Card */}
      {verification && (
        <div
          className={`rounded-2xl border p-6 shadow-sm ${
            verification.valid
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-rose-300 bg-rose-50'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {verification.valid ? (
                <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-600" />
              ) : (
                <AlertOctagon className="mt-0.5 h-6 w-6 text-rose-600" />
              )}
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {verification.valid
                    ? 'Audit Hash Chain Integrity Verified'
                    : 'TAMPERING DETECTED IN AUDIT CHAIN'}
                </h2>
                <p className="mt-1 text-xs text-slate-700">
                  Verified {verification.verifiedEntries} of {verification.totalEntries} sequential
                  entries at {formatDateTime(verification.verifiedAt)}.
                </p>
                {verification.lastHash && (
                  <p className="mt-1 font-mono text-xs text-slate-600">
                    Chain Head Hash: {verification.lastHash}
                  </p>
                )}
              </div>
            </div>
          </div>

          {!verification.valid && verification.issues.length > 0 && (
            <div className="mt-4 space-y-2 rounded-xl border border-rose-200 bg-white p-4">
              {verification.issues.map((issue, idx) => (
                <div key={`${issue.eventId}-${idx}`} className="text-xs text-rose-800">
                  <span className="font-mono font-bold">Seq #{issue.sequenceNumber}</span>:{' '}
                  {issue.reason}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Platform Stats */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Users', value: stats?.totalUsers, icon: Users },
          { label: 'Total Documents', value: stats?.totalDocuments, icon: FileText },
          { label: 'Active Shares', value: stats?.activeShares, icon: Share2 },
          { label: 'Audit Events', value: stats?.totalAuditEvents, icon: History },
          {
            label: 'Failed Access (24h)',
            value: stats?.failedAccessAttempts24h,
            icon: AlertOctagon,
            alert: (stats?.failedAccessAttempts24h ?? 0) > 0,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-2xl border bg-white p-5 shadow-sm ${
                card.alert ? 'border-rose-200' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <Icon
                  className={`h-4 w-4 ${card.alert ? 'text-rose-600' : 'text-blue-600'}`}
                />
              </div>
              <p
                className={`mt-3 text-2xl font-bold ${
                  card.alert ? 'text-rose-700' : 'text-navy-900'
                }`}
              >
                {loading ? '—' : card.value ?? 0}
              </p>
            </div>
          );
        })}
      </div>

      {/* Recent Security Events */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-navy-900">
            Recent High-Sensitivity Security Events
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading security feed...</div>
        ) : !stats || stats.recentSecurityEvents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No security events recorded.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {stats.recentSecurityEvents.map((evt) => (
              <div
                key={evt.id}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400">#{evt.sequenceNumber}</span>
                  <ActionBadge action={evt.action} />
                  <div>
                    <p className="font-medium text-slate-900">
                      {evt.actor?.email || 'Anonymous'} —{' '}
                      {evt.documentFilename || evt.documentId || 'Auth / Endpoint'}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      Hash: {truncateHash(evt.currentHash, 12, 8)}
                    </p>
                  </div>
                </div>
                <span className="text-slate-500">{formatDateTime(evt.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
