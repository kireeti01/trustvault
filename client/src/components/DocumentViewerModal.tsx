import React, { useEffect, useState } from 'react';
import { Download, FileText, Lock, X } from 'lucide-react';
import {
  downloadDocumentFile,
  fetchDocumentViewBlob,
} from '../services/documentService';
import { extractApiErrorMessage } from '../utils/format';

export interface ViewableDocumentItem {
  id: string;
  originalFilename: string;
  mimeType: string;
  canDownload: boolean;
}

interface DocumentViewerModalProps {
  document: ViewableDocumentItem | null;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  document,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!document) return;
    let active = true;
    let createdUrl: string | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      setObjectUrl(null);
      setTextContent(null);

      try {
        const { blob, mimeType } = await fetchDocumentViewBlob(document.id);
        if (!active) return;

        if (mimeType.startsWith('text/plain')) {
          const text = await blob.text();
          if (active) setTextContent(text);
        } else {
          createdUrl = URL.createObjectURL(blob);
          if (active) setObjectUrl(createdUrl);
        }
      } catch (err) {
        if (active) {
          setError(extractApiErrorMessage(err, 'Access denied or unable to render document'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [document]);

  if (!document) return null;

  const handleDownload = async () => {
    if (!document.canDownload) return;
    setDownloading(true);
    try {
      await downloadDocumentFile(document.id, document.originalFilename);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Download denied'));
    } finally {
      setDownloading(false);
    }
  };

  const isPdf = document.mimeType === 'application/pdf';
  const isImage = document.mimeType.startsWith('image/');
  const isText = document.mimeType === 'text/plain';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-sm">
      <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-navy-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 overflow-hidden">
            <FileText className="h-5 w-5 shrink-0 text-blue-400" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{document.originalFilename}</p>
              <p className="text-xs text-slate-300">
                {document.canDownload
                  ? 'Authorized: View & Download'
                  : 'Authorized: View Only (Downloads disabled)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {document.canDownload ? (
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading ? 'Downloading...' : 'Download'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-300">
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                View Only
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-navy-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-auto bg-slate-100 p-4"
          onContextMenu={(e) => {
            if (!document.canDownload) e.preventDefault();
          }}
        >
          {loading ? (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-2.5">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                <p className="text-sm text-slate-600">Streaming verified document...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center">
              <div className="max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
                <p className="text-sm font-semibold text-rose-700">Unable to Display Document</p>
                <p className="mt-1.5 text-xs text-slate-600">{error}</p>
              </div>
            </div>
          ) : isText && textContent !== null ? (
            <pre className="min-h-full whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-6 font-mono text-sm leading-relaxed text-slate-800 shadow-sm">
              {textContent}
            </pre>
          ) : isImage && objectUrl ? (
            <div className="flex h-full items-center justify-center">
              <img
                src={objectUrl}
                alt={document.originalFilename}
                draggable={document.canDownload}
                className="max-h-full max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-md"
              />
            </div>
          ) : isPdf && objectUrl ? (
            <iframe
              src={document.canDownload ? objectUrl : `${objectUrl}#toolbar=0`}
              title={document.originalFilename}
              className="h-full w-full rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                <FileText className="mx-auto h-10 w-10 text-blue-600" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {document.originalFilename}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Browser inline preview is unavailable for binary Office formats ({document.mimeType}).
                </p>
                {document.canDownload ? (
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download File
                  </button>
                ) : (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Your access level is View Only; downloading this file is disabled by server policy.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
