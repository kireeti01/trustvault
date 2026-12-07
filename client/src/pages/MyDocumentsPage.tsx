import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  History,
  Lock,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  DocumentViewerModal,
  ViewableDocumentItem,
} from '../components/DocumentViewerModal';
import { ManagePermissionsModal } from '../components/ManagePermissionsModal';
import { ShareModal } from '../components/ShareModal';
import { UploadModal } from '../components/UploadModal';
import {
  deleteOwnedDocument,
  downloadDocumentFile,
  fetchOwnedDocuments,
} from '../services/documentService';
import { OwnedDocument } from '../types';
import {
  extractApiErrorMessage,
  formatBytes,
  formatDateTime,
  friendlyMimeLabel,
} from '../utils/format';

export const MyDocumentsPage: React.FC = () => {
  const [documents, setDocuments] = useState<OwnedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<OwnedDocument | null>(null);
  const [manageTarget, setManageTarget] = useState<OwnedDocument | null>(null);
  const [viewerTarget, setViewerTarget] = useState<ViewableDocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnedDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOwnedDocuments();
      setDocuments(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load owned documents'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const handleDownload = async (doc: OwnedDocument) => {
    try {
      await downloadDocumentFile(doc.id, doc.originalFilename);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to download document'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteOwnedDocument(deleteTarget.id);
      setDeleteTarget(null);
      await loadDocs();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to delete document'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">My Documents</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage confidential files you own, share granular permissions, or revoke access instantly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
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

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading your vault...</div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">No documents uploaded yet</h3>
            <p className="mt-1 text-xs text-slate-500">
              Upload a PDF, Word doc, text file, or image to store it privately in TrustVault.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload First Document
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Filename</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Size</th>
                  <th className="px-4 py-3.5">Uploaded</th>
                  <th className="px-4 py-3.5">Sharing Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                        <span className="max-w-xs truncate">{doc.originalFilename}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                        {friendlyMimeLabel(doc.mimeType)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{formatBytes(doc.fileSize)}</td>
                    <td className="px-4 py-4 text-xs text-slate-500">
                      {formatDateTime(doc.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      {doc.activeShareCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setManageTarget(doc)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Users className="h-3 w-3" />
                          Shared ({doc.activeShareCount})
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                          <Lock className="h-3 w-3" />
                          Private
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="View document"
                          onClick={() =>
                            setViewerTarget({
                              id: doc.id,
                              originalFilename: doc.originalFilename,
                              mimeType: doc.mimeType,
                              canDownload: true,
                            })
                          }
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Download original file"
                          onClick={() => void handleDownload(doc)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Share document"
                          onClick={() => setShareTarget(doc)}
                          className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Manage permissions"
                          onClick={() => setManageTarget(doc)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                        >
                          <Users className="h-4 w-4" />
                        </button>
                        <Link
                          to={`/documents/${doc.id}/audit`}
                          title="View audit history"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                        >
                          <History className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          title="Delete document"
                          onClick={() => setDeleteTarget(doc)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => void loadDocs()}
      />

      <ShareModal
        document={shareTarget}
        onClose={() => setShareTarget(null)}
        onShared={() => void loadDocs()}
      />

      <ManagePermissionsModal
        document={manageTarget}
        onClose={() => setManageTarget(null)}
        onChanged={() => void loadDocs()}
      />

      <DocumentViewerModal
        document={viewerTarget}
        onClose={() => setViewerTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Document Permanently?"
        description={
          deleteTarget
            ? `Deleting "${deleteTarget.originalFilename}" will permanently remove the stored file and revoke all collaborator permissions. Audit history remains preserved.`
            : ''
        }
        confirmLabel="Delete Permanently"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
