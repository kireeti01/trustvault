import React, { useCallback, useEffect, useState } from 'react';
import { ShieldOff, Users, X } from 'lucide-react';
import {
  fetchDocumentPermissions,
  revokeUserPermission,
} from '../services/documentService';
import { DocumentPermissionRecord, OwnedDocument } from '../types';
import { extractApiErrorMessage, formatDateTime } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface ManagePermissionsModalProps {
  document: OwnedDocument | null;
  onClose: () => void;
  onChanged: () => void;
}

export const ManagePermissionsModal: React.FC<ManagePermissionsModalProps> = ({
  document,
  onClose,
  onChanged,
}) => {
  const [permissions, setPermissions] = useState<DocumentPermissionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<DocumentPermissionRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadPermissions = useCallback(async () => {
    if (!document) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchDocumentPermissions(document.id);
      setPermissions(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load permissions'));
    } finally {
      setLoading(false);
    }
  }, [document]);

  useEffect(() => {
    if (document) {
      void loadPermissions();
    }
  }, [document, loadPermissions]);

  if (!document) return null;

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    setError(null);
    try {
      await revokeUserPermission(document.id, revokeTarget.grantedUserId);
      setRevokeTarget(null);
      await loadPermissions();
      onChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to revoke access'));
    } finally {
      setRevoking(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Manage Permissions</h2>
                <p className="max-w-[360px] truncate text-xs text-slate-500">
                  {document.originalFilename}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="mt-5 max-h-80 overflow-y-auto">
            {loading ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Loading active access grants...
              </div>
            ) : permissions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">No active shared users</p>
                <p className="mt-1 text-xs text-slate-500">
                  This document is currently private to you only.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {permissions.map((perm) => (
                  <div
                    key={perm.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {perm.grantedUser.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {perm.grantedUser.email} • Shared {formatDateTime(perm.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                          perm.permissionLevel === 'DOWNLOAD'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {perm.permissionLevel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevokeTarget(perm)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Done
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Access Immediately?"
        description={
          revokeTarget
            ? `Revoking ${revokeTarget.grantedUser.email} will immediately block all future view and download requests on "${document.originalFilename}".`
            : ''
        }
        confirmLabel="Revoke Access"
        danger
        loading={revoking}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
};
