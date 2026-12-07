import { AuditAction, PermissionLevel } from '@prisma/client';
import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must not exceed 120 characters'),
  email: z.string().trim().email('Please provide a valid email address').max(255),
  password: passwordPolicySchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export const shareDocumentSchema = z.object({
  email: z.string().trim().email('Please provide a valid recipient email').max(255),
  permissionLevel: z.nativeEnum(PermissionLevel, {
    errorMap: () => ({ message: 'Permission level must be VIEW or DOWNLOAD' }),
  }),
});

export const uuidParamSchema = z.string().uuid('Invalid resource identifier');

export const auditQuerySchema = z.object({
  action: z.nativeEnum(AuditAction).optional(),
  documentId: z.string().uuid().optional(),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});
