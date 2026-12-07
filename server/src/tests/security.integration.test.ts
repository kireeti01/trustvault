import fs from 'node:fs/promises';
import path from 'node:path';
import { Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { prisma } from '../config/prisma.js';
import { verifyAuditChain } from '../services/auditService.js';
import { hashPassword, sha256Hex } from '../utils/crypto.js';

const app = createApp();

interface TestSessionContext {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  userId: string;
  email: string;
}

const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF');
const STRONG_PASS = 'TrustVault!2026';

async function resetTestDatabase(): Promise<void> {
  // Disable append-only triggers only in controlled test harness cleanup
  await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" DISABLE TRIGGER trg_audit_logs_no_update');
  await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" DISABLE TRIGGER trg_audit_logs_no_delete');
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_logs", "document_permissions", "documents", "sessions", "users" CASCADE'
  );
  await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" ENABLE TRIGGER trg_audit_logs_no_update');
  await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" ENABLE TRIGGER trg_audit_logs_no_delete');
}

async function registerAndAuthenticate(
  fullName: string,
  email: string
): Promise<TestSessionContext> {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    fullName,
    email,
    password: STRONG_PASS,
  });
  expect(res.status).toBe(201);
  expect(res.body.user.email).toBe(email.toLowerCase());
  expect(res.body.user.passwordHash).toBeUndefined();
  expect(res.body.csrfToken).toBeTruthy();

  return {
    agent,
    csrfToken: res.body.csrfToken,
    userId: res.body.user.id,
    email: res.body.user.email,
  };
}

async function uploadSamplePdf(
  ctx: TestSessionContext,
  filename = 'confidential-report.pdf'
): Promise<string> {
  const res = await ctx.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', ctx.csrfToken)
    .attach('file', VALID_PDF_BUFFER, {
      filename,
      contentType: 'application/pdf',
    });

  expect(res.status).toBe(201);
  expect(res.body.document.id).toBeTruthy();
  expect(res.body.document.storageKey).toBeUndefined();
  return res.body.document.id;
}

describe('TrustVault Security, Authorization & Audit Integration Tests', () => {
  beforeAll(async () => {
    await resetTestDatabase();
  });

  beforeEach(async () => {
    await resetTestDatabase();
    await fs.rm(path.resolve(process.cwd(), 'storage_private_test'), {
      recursive: true,
      force: true,
    });
  });

  afterAll(async () => {
    await resetTestDatabase();
    await fs.rm(path.resolve(process.cwd(), 'storage_private_test'), {
      recursive: true,
      force: true,
    });
    await prisma.$disconnect();
  });

  it('TEST 1: Bob attempts to access Alice’s private document -> Denied (403)', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice, 'alice-secret.pdf');

    const metaRes = await bob.agent.get(`/api/documents/${docId}`);
    expect(metaRes.status).toBe(403);
    expect(metaRes.body.document).toBeUndefined();

    const viewRes = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(403);
    expect(viewRes.text).not.toContain('%PDF-1.4');

    const dlRes = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(403);
    expect(dlRes.text).not.toContain('%PDF-1.4');
  });

  it('TEST 2: Bob changes document ID in direct API requests (IDOR / UUID manipulation) -> Denied', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');

    const aliceDocA = await uploadSamplePdf(alice, 'alice-doc-a.pdf');
    const aliceDocB = await uploadSamplePdf(alice, 'alice-doc-b.pdf');

    // Share doc A with Bob, leave doc B private
    await alice.agent
      .post(`/api/documents/${aliceDocA}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'VIEW' })
      .expect(201);

    // Bob switches document ID to doc B
    const idorDocB = await bob.agent.get(`/api/documents/${aliceDocB}/view`);
    expect(idorDocB.status).toBe(403);

    // Non-existent UUID
    const randomUuid = '11111111-2222-4333-8444-555555555555';
    const missingRes = await bob.agent.get(`/api/documents/${randomUuid}/view`);
    expect(missingRes.status).toBe(404);

    // Malformed ID
    const malformedRes = await bob.agent.get('/api/documents/not-a-valid-uuid/view');
    expect(malformedRes.status).toBe(404);
  });

  it('TEST 3: Alice shares with Bob using VIEW permission -> Bob can view, cannot download', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    const shareRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'VIEW' });
    expect(shareRes.status).toBe(201);

    const sharedList = await bob.agent.get('/api/documents/shared');
    expect(sharedList.status).toBe(200);
    expect(sharedList.body.documents).toHaveLength(1);
    expect(sharedList.body.documents[0].permissionLevel).toBe('VIEW');

    const viewRes = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-disposition']).toContain('inline');
    expect(viewRes.headers['cache-control']).toContain('no-store');
    expect(Buffer.compare(viewRes.body, VALID_PDF_BUFFER)).toBe(0);

    const dlRes = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(403);
  });

  it('TEST 4: Alice shares with Bob using DOWNLOAD permission -> Bob can view and download', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201);

    const viewRes = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);

    const dlRes = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect(Buffer.compare(dlRes.body, VALID_PDF_BUFFER)).toBe(0);
  });

  it('TEST 5 & TEST 6: Immediate revocation blocks subsequent view, download, and copied URLs', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201);

    // Confirm Bob has access prior to revocation
    const copiedViewUrl = `/api/documents/${docId}/view`;
    const copiedDownloadUrl = `/api/documents/${docId}/download`;
    await bob.agent.get(copiedViewUrl).expect(200);
    await bob.agent.get(copiedDownloadUrl).expect(200);

    // Alice revokes Bob immediately
    const revokeRes = await alice.agent
      .delete(`/api/documents/${docId}/share/${bob.userId}`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(revokeRes.status).toBe(200);

    // Bob loses view, download, metadata, and shared listing immediately
    await bob.agent.get(copiedViewUrl).expect(403);
    await bob.agent.get(copiedDownloadUrl).expect(403);
    await bob.agent.get(`/api/documents/${docId}`).expect(403);

    const sharedAfter = await bob.agent.get('/api/documents/shared').expect(200);
    expect(sharedAfter.body.documents).toHaveLength(0);
  });

  it('TEST 7: Bob tries to share Alice’s document with Charlie -> Denied (403)', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const charlie = await registerAndAuthenticate('Charlie Day', 'charlie@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    // Even when Bob has DOWNLOAD permission, Bob is NOT the owner
    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201);

    const bobShareAttempt = await bob.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ email: charlie.email, permissionLevel: 'VIEW' });

    expect(bobShareAttempt.status).toBe(403);

    // Confirm Charlie still has no access
    await charlie.agent.get(`/api/documents/${docId}/view`).expect(403);
  });

  it('TEST 8: Bob tries to revoke Charlie’s permission on Alice’s document -> Denied (403)', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const charlie = await registerAndAuthenticate('Charlie Day', 'charlie@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: charlie.email, permissionLevel: 'VIEW' })
      .expect(201);

    const bobRevokeAttempt = await bob.agent
      .delete(`/api/documents/${docId}/share/${charlie.userId}`)
      .set('X-CSRF-Token', bob.csrfToken);

    expect(bobRevokeAttempt.status).toBe(403);

    // Charlie still retains view access
    await charlie.agent.get(`/api/documents/${docId}/view`).expect(200);
  });

  it('TEST 9: Bob tries to delete Alice’s document -> Denied (403)', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201);

    const bobDeleteAttempt = await bob.agent
      .delete(`/api/documents/${docId}`)
      .set('X-CSRF-Token', bob.csrfToken);

    expect(bobDeleteAttempt.status).toBe(403);

    // Document still exists and Alice can view it
    await alice.agent.get(`/api/documents/${docId}/view`).expect(200);
  });

  it('TEST 10: Audit modification rejected by API (no endpoints) and PostgreSQL triggers', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    const logEntry = await prisma.auditLog.findFirstOrThrow();

    // Ordinary user is blocked from admin audit namespace (403) and document audit has no mutation routes (404)
    await alice.agent
      .patch(`/api/admin/audit/${logEntry.id}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ action: 'LOGIN' })
      .expect(403);

    await alice.agent
      .delete(`/api/documents/${docId}/audit/${logEntry.id}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .expect(404);

    // Even an ADMIN cannot edit or delete audit entries (no endpoint exists -> 404)
    const adminPassHash = await hashPassword(STRONG_PASS);
    await prisma.user.create({
      data: {
        fullName: 'Security Admin',
        email: 'admin-audit-test@trustvault.test',
        passwordHash: adminPassHash,
        role: Role.ADMIN,
      },
    });
    const adminAgent = request.agent(app);
    const adminLogin = await adminAgent
      .post('/api/auth/login')
      .send({ email: 'admin-audit-test@trustvault.test', password: STRONG_PASS })
      .expect(200);

    await adminAgent
      .patch(`/api/admin/audit/${logEntry.id}`)
      .set('X-CSRF-Token', adminLogin.body.csrfToken)
      .send({ action: 'LOGIN' })
      .expect(404);

    await adminAgent
      .delete(`/api/admin/audit/${logEntry.id}`)
      .set('X-CSRF-Token', adminLogin.body.csrfToken)
      .expect(404);

    // Database triggers reject direct UPDATE and DELETE
    await expect(
      prisma.$executeRaw`UPDATE "audit_logs" SET "action" = 'DELETE' WHERE "id" = ${logEntry.id}::uuid`
    ).rejects.toThrow(/append-only/i);

    await expect(
      prisma.$executeRaw`DELETE FROM "audit_logs" WHERE "id" = ${logEntry.id}::uuid`
    ).rejects.toThrow(/append-only/i);
  });

  it('TEST 11: Controlled audit tampering in DB causes verifyAuditChain() and admin verify API to fail', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const docId = await uploadSamplePdf(alice);
    await alice.agent.get(`/api/documents/${docId}/view`).expect(200);

    // Create an ADMIN user directly in test DB to call admin verify endpoint
    const adminPassHash = await hashPassword(STRONG_PASS);
    await prisma.user.create({
      data: {
        fullName: 'Security Admin',
        email: 'admin@trustvault.test',
        passwordHash: adminPassHash,
        role: Role.ADMIN,
      },
    });
    const adminAgent = request.agent(app);
    await adminAgent
      .post('/api/auth/login')
      .send({ email: 'admin@trustvault.test', password: STRONG_PASS })
      .expect(200);

    // Chain is initially valid
    const beforeVerify = await adminAgent.get('/api/admin/audit/verify').expect(200);
    expect(beforeVerify.body.verification.valid).toBe(true);

    // Simulate privileged DB tampering on sequence #2
    const targetRow = await prisma.auditLog.findUniqueOrThrow({
      where: { sequenceNumber: 2n },
    });

    await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" DISABLE TRIGGER trg_audit_logs_no_update');
    await prisma.$executeRaw`UPDATE "audit_logs" SET "metadata" = '{"tampered":true}'::jsonb WHERE "id" = ${targetRow.id}::uuid`;
    await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" ENABLE TRIGGER trg_audit_logs_no_update');

    const verification = await verifyAuditChain();
    expect(verification.valid).toBe(false);
    expect(verification.firstInvalidSequence).toBe('2');

    const apiVerify = await adminAgent.get('/api/admin/audit/verify').expect(200);
    expect(apiVerify.body.verification.valid).toBe(false);
    expect(apiVerify.body.verification.issues.length).toBeGreaterThan(0);
  });

  it('TEST 12: Every security-relevant operation produces exactly one corresponding audit event', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test'); // +1 LOGIN (register)
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test'); // +1 LOGIN (register)

    const docId = await uploadSamplePdf(alice); // +1 UPLOAD
    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201); // +1 SHARE

    await bob.agent.get(`/api/documents/${docId}/view`).expect(200); // +1 VIEW
    await bob.agent.get(`/api/documents/${docId}/download`).expect(200); // +1 DOWNLOAD

    await alice.agent
      .delete(`/api/documents/${docId}/share/${bob.userId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .expect(200); // +1 REVOKE

    await alice.agent
      .delete(`/api/documents/${docId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .expect(200); // +1 DELETE

    await bob.agent.post('/api/auth/logout').set('X-CSRF-Token', bob.csrfToken).expect(200); // +1 LOGOUT

    const counts = await prisma.auditLog.groupBy({
      by: ['action'],
      _count: { action: true },
    });

    const map = Object.fromEntries(counts.map((c) => [c.action, c._count.action]));
    expect(map.LOGIN).toBe(2);
    expect(map.UPLOAD).toBe(1);
    expect(map.SHARE).toBe(1);
    expect(map.VIEW).toBe(1);
    expect(map.DOWNLOAD).toBe(1);
    expect(map.REVOKE).toBe(1);
    expect(map.DELETE).toBe(1);
    expect(map.LOGOUT).toBe(1);

    const chain = await verifyAuditChain();
    expect(chain.valid).toBe(true);
    expect(chain.totalEntries).toBe(9);
  });

  it('TEST 13: Failed unauthorized access attempts are recorded without leaking content', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice, 'top-secret.pdf');

    const denied = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(denied.status).toBe(403);
    expect(denied.text).not.toContain('top-secret.pdf');
    expect(denied.text).not.toContain('%PDF-1.4');
    expect(denied.text).not.toContain('vault/');

    const failedLogs = await prisma.auditLog.findMany({
      where: {
        action: 'FAILED_ACCESS_ATTEMPT',
        actorUserId: bob.userId,
        documentId: docId,
      },
    });

    expect(failedLogs).toHaveLength(1);
    expect(failedLogs[0].metadata).toMatchObject({
      requestedAction: 'DOWNLOAD',
      reason: 'unauthorized_document_access',
    });
  });

  it('TEST 14: Expired, revoked, or invalid sessions cannot access documents', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    // 1. Unauthenticated request
    await request(app).get(`/api/documents/${docId}/view`).expect(401);

    // 2. Forged cookie
    await request(app)
      .get(`/api/documents/${docId}/view`)
      .set('Cookie', ['tv_session=forged-invalid-session-token-123456'])
      .expect(401);

    // 3. Expired session in DB
    const expiredRawToken = 'expired-test-token-value-1234567890';
    await prisma.session.create({
      data: {
        userId: alice.userId,
        tokenHash: sha256Hex(expiredRawToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await request(app)
      .get(`/api/documents/${docId}/view`)
      .set('Cookie', [`tv_session=${expiredRawToken}`])
      .expect(401);

    // 4. Logged-out session cannot be reused
    await alice.agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', alice.csrfToken)
      .expect(200);
    await alice.agent.get(`/api/documents/${docId}/view`).expect(401);
  });

  it('TEST 15: Parallel revocation and document access behave consistently and preserve audit chain integrity', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const bob = await registerAndAuthenticate('Bob Vance', 'bob@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.email, permissionLevel: 'DOWNLOAD' })
      .expect(201);

    // Fire concurrent revocation + multiple parallel access requests
    const [revokeRes, ...accessResults] = await Promise.all([
      alice.agent
        .delete(`/api/documents/${docId}/share/${bob.userId}`)
        .set('X-CSRF-Token', alice.csrfToken),
      bob.agent.get(`/api/documents/${docId}/view`),
      bob.agent.get(`/api/documents/${docId}/download`),
      bob.agent.get(`/api/documents/${docId}/view`),
      bob.agent.get(`/api/documents/${docId}/download`),
    ]);

    expect(revokeRes.status).toBe(200);
    for (const res of accessResults) {
      expect([200, 403]).toContain(res.status);
    }

    // After revocation settles, EVERY request must be strictly denied
    await bob.agent.get(`/api/documents/${docId}/view`).expect(403);
    await bob.agent.get(`/api/documents/${docId}/download`).expect(403);

    // Hash chain must remain unbroken despite concurrent transactions
    const verification = await verifyAuditChain();
    expect(verification.valid).toBe(true);
  });

  it('SECURITY BONUS: CSRF token enforcement, magic-byte file upload validation, Admin RBAC, and login rate limiting', async () => {
    const alice = await registerAndAuthenticate('Alice Mercer', 'alice@trustvault.test');
    const docId = await uploadSamplePdf(alice);

    // Missing CSRF token on state-changing request -> 403
    const noCsrfRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .send({ email: 'nobody@trustvault.test', permissionLevel: 'VIEW' });
    expect(noCsrfRes.status).toBe(403);

    // Spoofed PDF containing HTML/JS script instead of %PDF- header -> 400
    const spoofedRes = await alice.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', alice.csrfToken)
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.pdf',
        contentType: 'application/pdf',
      });
    expect(spoofedRes.status).toBe(400);

    // Ordinary user cannot access admin endpoints -> 403
    await alice.agent.get('/api/admin/stats').expect(403);
    await alice.agent.get('/api/admin/audit').expect(403);
    await alice.agent.get('/api/admin/audit/verify').expect(403);

    // Login rate limiting enforcement
    const rateLimitedApp = createApp({ loginRateLimitMax: 2 });
    const rlAgent = request.agent(rateLimitedApp);
    await rlAgent.post('/api/auth/login').send({ email: alice.email, password: 'WrongPassword1!' }).expect(401);
    await rlAgent.post('/api/auth/login').send({ email: alice.email, password: 'WrongPassword1!' }).expect(401);
    await rlAgent.post('/api/auth/login').send({ email: alice.email, password: 'WrongPassword1!' }).expect(429);
  });
});
