import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileText, Lock, Share2 } from 'lucide-react';
import {
  DocumentViewerModal,
  ViewableDocumentItem,
} from '../components/DocumentViewerModal';
import {
  downloadDocumentFile,
  fetchSharedDocuments,
} from '../services/documentService';
import { SharedDocument } from '../types';
import {
  extractApiErrorMessage,
  formatBytes,
  formatDateTime,
  friendlyMimeLabel,
} from '../utils/format';

export const SharedWithMePage: React.FC = () => {
  const [documents, setDocuments] = useState<SharedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewerTarget, setViewerTarget] = useState<ViewableDocumentItem | null>(null);

  const loadShared = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchSharedDocuments();
      setDocuments(list);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load shared documents'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShared();
  }, [loadShared]);

  const handleDownload = async (doc: SharedDocument) => {
    if (doc.permissionLevel !== 'DOWNLOAD') return;
    try {
      await downloadDocumentFile(doc.id, doc.originalFilename);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Download denied by server'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">Shared With Me</h1>
        <p className="mt-1 text-sm text-slate-600">
          Documents granted to your account. Permissions are re-verified on the server on every request.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading shared documents...</div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center">
            <Share2 className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No documents shared with you yet
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              When another TrustVault user shares a document with your email, it will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Document</th>
                  <th className="px-4 py-3.5">Owner</th>
                  <th className="px-4 py-3.5">Type &amp; Size</th>
                  <th className="px-4 py-3.5">Permission Level</th>
                  <th className="px-4 py-3.5">Date Shared</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => {
                  const canDownload = doc.permissionLevel === 'DOWNLOAD';
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                          <span className="max-w-xs truncate">{doc.originalFilename}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-800">{doc.owner.fullName}</p>
                        <p className="text-xs text-slate-500">{doc.owner.email}</p>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        {friendlyMimeLabel(doc.mimeType)} • {formatBytes(doc.fileSize)}
                      </td>
                      <td className="px-4 py-4">
                        {canDownload ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            <Download className="h-3 w-3" />
                            VIEW &amp; DOWNLOAD
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                            <Lock className="h-3 w-3" />
                            VIEW ONLY
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500">
                        {formatDateTime(doc.sharedAt)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setViewerTarget({
                                id: doc.id,
                                originalFilename: doc.originalFilename,
                                mimeType: doc.mimeType,
                                canDownload,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>

                          {canDownload && (
                            <button
                              type="button"
                              onClick={() => void handleDownload(doc)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DocumentViewerModal
        document={viewerTarget}
        onClose={() => setViewerTarget(null)}
      />
    </div>
  );
};
