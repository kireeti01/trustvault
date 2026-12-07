import { api } from './api';
import { AuditFilterParams } from './documentService';
import { AdminStats, AuditLogEntry, AuditVerificationResult } from '../types';

export async function fetchAdminStats(): Promise<AdminStats> {
  const res = await api.get<{ stats: AdminStats }>('/admin/stats');
  return res.data.stats;
}

export async function fetchAdminAuditLogs(
  filters?: AuditFilterParams & { limit?: number; offset?: number }
): Promise<{ logs: AuditLogEntry[]; total: number }> {
  const params: Record<string, string | number> = {};
  if (filters?.action) params.action = filters.action;
  if (filters?.documentId) params.documentId = filters.documentId;
  if (filters?.fromDate) params.fromDate = new Date(filters.fromDate).toISOString();
  if (filters?.toDate) {
    const end = new Date(filters.toDate);
    end.setHours(23, 59, 59, 999);
    params.toDate = end.toISOString();
  }
  if (filters?.limit) params.limit = filters.limit;
  if (filters?.offset !== undefined) params.offset = filters.offset;

  const res = await api.get<{ logs: AuditLogEntry[]; total: number }>('/admin/audit', { params });
  return res.data;
}

export async function verifyAuditLogIntegrity(): Promise<AuditVerificationResult> {
  const res = await api.get<{ verification: AuditVerificationResult }>('/admin/audit/verify');
  return res.data.verification;
}
