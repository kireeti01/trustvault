import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Filter, History, Lock, RefreshCw } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { ActionBadge } from '../components/ActionBadge';
import { useAuth } from '../context/AuthContext';
import { fetchAdminAuditLogs, verifyAuditLogIntegrity } from '../services/adminService';
import {
  fetchDocumentAuditLogs,
  fetchMyAuditLogs,
  fetchOwnedDocuments,
} from '../services/documentService';
import {
  AuditAction,
  AuditLogEntry,
  AuditVerificationResult,
  OwnedDocument,
} from '../types';
import {
  extractApiErrorMessage,
  formatDateTime,
  truncateHash,
} from '../utils/format';

const ALL_ACTIONS: AuditAction[] = [
  'LOGIN',
  'LOGOUT',
  'UPLOAD',
  'SHARE',
  'REVOKE',
  'VIEW',
  'DOWNLOAD',
  'DELETE',
  'FAILED_ACCESS_ATTEMPT',
];

export const AuditLogsPage: React.FC = () => {
  const { id: routeDocId } = useParams<{ id?: string }>();
  const { user } = useAuth();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [ownedDocs, setOwnedDocs] = useState<OwnedDocument[]>([]);
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionFilter, setActionFilter] = useState<AuditAction | ''>('');
  const [docFilter, setDocFilter] = useState<string>(routeDocId || '');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  useEffect(() => {
    if (routeDocId) setDocFilter(routeDocId);
  }, [routeDocId]);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters = {
        action: actionFilter || undefined,
        documentId: routeDocId ? undefined : docFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      };

      if (routeDocId) {
        const docLogs = await fetchDocumentAuditLogs(routeDocId, filters);
        setLogs(docLogs);
      } else if (user?.role === 'ADMIN') {
        const [adminRes, verifyRes, docs] = await Promise.all([
          fetchAdminAuditLogs(filters),
          verifyAuditLogIntegrity(),
          fetchOwnedDocuments(),
        ]);
        setLogs(adminRes.logs);
        setVerification(verifyRes);
        setOwnedDocs(docs);
      } else {
        const [myLogs, docs] = await Promise.all([
          fetchMyAuditLogs(filters),
          fetchOwnedDocuments(),
        ]);
        setLogs(myLogs);
        setOwnedDocs(docs);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load audit records'));
    } finally {
      setLoading(false);
    }
  }, [actionFilter, docFilter, fromDate, toDate, routeDocId, user?.role]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            {routeDocId ? 'Document Audit Trail' : 'Tamper-Evident Audit Logs'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Append-only cryptographic ledger. Records cannot be edited or deleted through the platform.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAudit()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Verification Status Banner */}
      {verification ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
            verification.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              {verification.valid
                ? `SHA-256 Chain Verified (${verification.verifiedEntries}/${verification.totalEntries} events intact)`
                : `Integrity Alert: Chain verification failed at sequence #${verification.firstInvalidSequence}`}
            </span>
          </div>
          {verification.lastHash && (
            <span className="font-mono text-xs opacity-80">
              Head: {truncateHash(verification.lastHash, 12, 10)}
            </span>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          <Lock className="h-4 w-4 shrink-0 text-blue-600" />
          <span>
            Each row is SHA-256 hash-chained to the previous event and protected by PostgreSQL append-only triggers.
          </span>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Filter className="h-3.5 w-3.5" />
            Action
          </label>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as AuditAction | '')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
          >
            <option value="">All Actions</option>
            {ALL_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {!routeDocId && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Document</label>
            <select
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">All Accessible Documents</option>
              {ownedDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.originalFilename}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Read-only Audit Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading audit ledger...</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <History className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">No matching audit entries</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Seq</th>
                  <th className="px-4 py-3.5">Action</th>
                  <th className="px-4 py-3.5">Actor</th>
                  <th className="px-4 py-3.5">Document</th>
                  <th className="px-4 py-3.5">Target User</th>
                  <th className="px-4 py-3.5">Timestamp</th>
                  <th className="px-4 py-3.5">Event Hash (SHA-256)</th>
                  <th className="px-4 py-3.5">Integrity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-mono font-semibold text-slate-500">
                      #{log.sequenceNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <ActionBadge action={log.action} />
                    </td>
                    <td className="px-4 py-3.5">
                      {log.actor ? (
                        <div>
                          <p className="font-medium text-slate-900">{log.actor.fullName}</p>
                          <p className="text-[11px] text-slate-500">{log.actor.email}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Anonymous / System</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {log.documentFilename ? (
                        <span className="font-medium text-slate-800">{log.documentFilename}</span>
                      ) : log.documentId ? (
                        <span className="font-mono text-[11px] text-slate-500">
                          {truncateHash(log.documentId, 8, 4)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {log.targetUser ? (
                        <span>{log.targetUser.email}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600" title={log.currentHash}>
                      {truncateHash(log.currentHash, 10, 8)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Chained
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
