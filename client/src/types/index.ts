export type Role = 'USER' | 'ADMIN';
export type PermissionLevel = 'VIEW' | 'DOWNLOAD';
export type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'UPLOAD'
  | 'SHARE'
  | 'REVOKE'
  | 'VIEW'
  | 'DOWNLOAD'
  | 'DELETE'
  | 'FAILED_ACCESS_ATTEMPT';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface OwnedDocument {
  id: string;
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  activeShareCount: number;
}

export interface SharedDocument {
  id: string;
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  ownerId: string;
  owner: {
    id: string;
    fullName: string;
    email: string;
  };
  permissionLevel: PermissionLevel;
  sharedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentPermissionRecord {
  id: string;
  documentId: string;
  grantedUserId: string;
  grantedUser: {
    id: string;
    fullName: string;
    email: string;
  };
  grantedBy: {
    id: string;
    fullName: string;
    email: string;
  };
  permissionLevel: PermissionLevel;
  isActive: boolean;
  createdAt: string;
  revokedAt: string | null;
}

export interface AuditLogEntry {
  id: string;
  sequenceNumber: string;
  actorUserId: string | null;
  actor: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  action: AuditAction;
  documentId: string | null;
  documentFilename: string | null;
  targetUserId: string | null;
  targetUser: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  createdAt: string;
  metadata: Record<string, unknown>;
  previousHash: string;
  currentHash: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  lastHash: string | null;
  firstInvalidSequence: string | null;
  issues: Array<{
    sequenceNumber: string;
    eventId: string;
    reason: string;
  }>;
  verifiedAt: string;
}

export interface AdminStats {
  totalUsers: number;
  totalDocuments: number;
  activeShares: number;
  totalAuditEvents: number;
  failedAccessAttempts24h: number;
  recentSecurityEvents: AuditLogEntry[];
}
