import React, { useRef, useState } from 'react';
import { FileUp, Lock, UploadCloud, X } from 'lucide-react';
import { uploadDocumentFile } from '../services/documentService';
import { OwnedDocument } from '../types';
import { extractApiErrorMessage, formatBytes } from '../utils/format';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (doc: OwnedDocument) => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.doc,.docx,.txt,.png,.jpg,.jpeg';

export const UploadModal: React.FC<UploadModalProps> = ({ open, onClose, onUploaded }) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    if (uploading) return;
    setSelectedFile(null);
    setProgress(0);
    setError(null);
    onClose();
  };

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    setProgress(0);

    try {
      const doc = await uploadDocumentFile(selectedFile, setProgress);
      setSelectedFile(null);
      setProgress(0);
      onUploaded(doc);
      onClose();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to upload document'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Upload Confidential Document</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Private by default. Stored in isolated object storage with SHA-256 integrity verification.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
            dragActive
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-slate-50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-800">
            Drop a document here, or <span className="text-blue-600">browse files</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supported: PDF, DOC, DOCX, TXT, PNG, JPG (max 10 MB)
          </p>
        </div>

        {selectedFile && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <FileUp className="h-5 w-5 shrink-0 text-blue-600" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)}</p>
              </div>
            </div>
            {!uploading && (
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="text-xs font-medium text-slate-500 hover:text-rose-600"
              >
                Remove
              </button>
            )}
          </div>
        )}

        {uploading && (
          <div className="mt-4">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Encrypting & storing securely...</span>
              <span>{progress}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 text-emerald-600" />
            Private owner-only access by default
          </span>
          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={uploading}
              onClick={resetAndClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleUpload}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
