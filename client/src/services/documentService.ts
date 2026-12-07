import { api } from './api';
import {
  AuditAction,
  AuditLogEntry,
  DocumentPermissionRecord,
  OwnedDocument,
  PermissionLevel,
  SharedDocument,
} from '../types';

export async function fetchOwnedDocuments(): Promise<OwnedDocument[]> {
  const res = await api.get<{ documents: OwnedDocument[] }>('/documents/owned');
  return res.data.documents;
}

export async function fetchSharedDocuments(): Promise<SharedDocument[]> {
  const res = await api.get<{ documents: SharedDocument[] }>('/documents/shared');
  return res.data.documents;
}

export async function uploadDocumentFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<OwnedDocument> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await api.post<{ document: OwnedDocument }>('/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });
  return res.data.document;
}

export async function deleteOwnedDocument(documentId: string): Promise<void> {
  await api.delete(`/documents/${documentId}`);
}

export async function shareDocumentWithUser(
  documentId: string,
  email: string,
  permissionLevel: PermissionLevel
): Promise<DocumentPermissionRecord> {
  const res = await api.post<{ permission: DocumentPermissionRecord }>(
    `/documents/${documentId}/share`,
    { email, permissionLevel }
  );
  return res.data.permission;
}

export async function fetchDocumentPermissions(
  documentId: string
): Promise<DocumentPermissionRecord[]> {
  const res = await api.get<{ permissions: DocumentPermissionRecord[] }>(
    `/documents/${documentId}/permissions`
  );
  return res.data.permissions;
}

export async function revokeUserPermission(documentId: string, userId: string): Promise<void> {
  await api.delete(`/documents/${documentId}/share/${userId}`);
}

export async function fetchDocumentViewBlob(documentId: string): Promise<{
  blob: Blob;
  mimeType: string;
}> {
  const res = await api.get<Blob>(`/documents/${documentId}/view`, {
    responseType: 'blob',
  });
  return {
    blob: res.data,
    mimeType: String(res.headers['content-type'] || res.data.type || 'application/octet-stream'),
  };
}

export async function downloadDocumentFile(
  documentId: string,
  fallbackFilename: string
): Promise<void> {
  const res = await api.get<Blob>(`/documents/${documentId}/download`, {
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export interface AuditFilterParams {
  action?: AuditAction | '';
  documentId?: string;
  fromDate?: string;
  toDate?: string;
}

function buildAuditParams(filters?: AuditFilterParams): Record<string, string> {
  const params: Record<string, string> = {};
  if (!filters) return params;
  if (filters.action) params.action = filters.action;
  if (filters.documentId) params.documentId = filters.documentId;
  if (filters.fromDate) params.fromDate = new Date(filters.fromDate).toISOString();
  if (filters.toDate) {
    const end = new Date(filters.toDate);
    end.setHours(23, 59, 59, 999);
    params.toDate = end.toISOString();
  }
  return params;
}

export async function fetchMyAuditLogs(filters?: AuditFilterParams): Promise<AuditLogEntry[]> {
  const res = await api.get<{ logs: AuditLogEntry[] }>('/documents/audit/mine', {
    params: buildAuditParams(filters),
  });
  return res.data.logs;
}

export async function fetchDocumentAuditLogs(
  documentId: string,
  filters?: AuditFilterParams
): Promise<AuditLogEntry[]> {
  const res = await api.get<{ logs: AuditLogEntry[] }>(`/documents/${documentId}/audit`, {
    params: buildAuditParams(filters),
  });
  return res.data.logs;
}
