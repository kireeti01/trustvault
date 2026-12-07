import React, { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Download, Eye, Share2, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { shareDocumentWithUser } from '../services/documentService';
import { OwnedDocument, PermissionLevel } from '../types';
import { extractApiErrorMessage } from '../utils/format';

const shareSchema = z.object({
  email: z.string().trim().email('Enter a valid registered user email address'),
  permissionLevel: z.enum(['VIEW', 'DOWNLOAD']),
});

type ShareFormData = z.infer<typeof shareSchema>;

interface ShareModalProps {
  document: OwnedDocument | null;
  onClose: () => void;
  onShared: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ document, onClose, onShared }) => {
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ShareFormData>({
    resolver: zodResolver(shareSchema),
    defaultValues: {
      email: '',
      permissionLevel: 'VIEW',
    },
  });

  if (!document) return null;

  const selectedLevel = watch('permissionLevel');

  const handleClose = () => {
    setServerError(null);
    setSuccessMessage(null);
    reset();
    onClose();
  };

  const onSubmit = async (data: ShareFormData) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      await shareDocumentWithUser(
        document.id,
        data.email,
        data.permissionLevel as PermissionLevel
      );
      setSuccessMessage(
        `Granted ${data.permissionLevel} access to ${data.email} and recorded in the audit ledger.`
      );
      reset({ email: '', permissionLevel: data.permissionLevel });
      onShared();
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Unable to share document'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Share Document</h2>
              <p className="max-w-[260px] truncate text-xs text-slate-500">
                {document.originalFilename}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Recipient Email
            </label>
            <input
              type="email"
              placeholder="colleague@company.com"
              {...register('email')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Permission Level
            </label>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  selectedLevel === 'VIEW'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  value="VIEW"
                  {...register('permissionLevel')}
                  className="sr-only"
                />
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Eye className="h-4 w-4 text-blue-600" />
                  View Only
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  In-app preview only. Download blocked by server.
                </p>
              </label>

              <label
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  selectedLevel === 'DOWNLOAD'
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  value="DOWNLOAD"
                  {...register('permissionLevel')}
                  className="sr-only"
                />
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Download className="h-4 w-4 text-emerald-600" />
                  Download
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Can preview and download original file.
                </p>
              </label>
            </div>
          </div>

          {serverError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {serverError}
            </div>
          )}

          {successMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Granting...' : 'Confirm Share'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
