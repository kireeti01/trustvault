# TrustVault Threat Model & Security Analysis

This document analyzes the primary security threats targeted by TrustVault, explains the server-side mitigations implemented in code, references exact code locations and automated integration tests, and candidly documents residual risks and trust assumptions.

---

## 1. Insecure Direct Object Reference (IDOR)

- **Attack Scenario:** An authenticated attacker (e.g., Bob) intercepts or guesses another user's document UUID (`GET /api/documents/:id`, `/view`, `/download`, or `DELETE /api/documents/:id`) and substitutes it into direct API calls.
- **Impact:** Unauthorized disclosure, modification, or deletion of confidential documents owned by other users.
- **Prevention Mechanism:**
  - Every `/api/documents/:id*` endpoint invokes the centralized `authorizeDocumentAccess()` service (`server/src/services/authorizationService.ts`), which validates UUID syntax and queries PostgreSQL for both `Document.ownerId` and an active `DocumentPermission` matching `(documentId, actor.id, isActive = true)`.
  - Unauthorized requests return `403 Forbidden` (or `404 Not Found` if non-existent) without leaking filename, owner, storage key, or document bytes, and record a `FAILED_ACCESS_ATTEMPT` audit event.
- **Code Locations:** `server/src/services/authorizationService.ts`, `server/src/routes/documentRoutes.ts`.
- **Automated Test Proving Defense:** `TEST 1` and `TEST 2` in `server/src/tests/security.integration.test.ts`.

---

## 2. Unauthorized Access (Unauthenticated & Cross-Tenant)

- **Attack Scenario:** Unauthenticated callers, users with forged cookies, or users without an active share attempt to access protected endpoints or read private documents.
- **Impact:** Confidentiality breach and data exfiltration.
- **Prevention Mechanism:**
  - `authenticate` middleware (`server/src/middleware/auth.ts`) hashes the `tv_session` cookie with SHA-256 and validates against the `sessions` table (`revokedAt IS NULL` and `expiresAt > NOW()`).
  - Every newly uploaded document is private by default with `ownerId` derived exclusively from `req.user.id` (never from request body/query).
- **Code Locations:** `server/src/middleware/auth.ts`, `server/src/services/authService.ts`, `server/src/services/documentService.ts`.
- **Automated Test Proving Defense:** `TEST 1`, `TEST 13`, and `TEST 14` in `server/src/tests/security.integration.test.ts`.

---

## 3. Permission Escalation (VIEW vs DOWNLOAD & Owner-Only Actions)

- **Attack Scenario:** A collaborator granted `VIEW`-only permission calls `GET /api/documents/:id/download`, or a shared recipient attempts to call `POST /api/documents/:id/share`, `DELETE /api/documents/:id/share/:userId`, or `DELETE /api/documents/:id`.
- **Impact:** Unauthorized file exfiltration or privilege escalation over another user's document.
- **Prevention Mechanism:**
  - `isOperationAllowed()` in `server/src/services/authorizationService.ts` maps each operation to strict capability requirements:
    - `VIEW` / `METADATA`: Owner, `VIEW`, or `DOWNLOAD`.
    - `DOWNLOAD`: Owner or `DOWNLOAD` only (`VIEW` is strictly rejected with `403`).
    - `SHARE`: Strictly `isOwner` only.
    - `REVOKE` / `DELETE` / `AUDIT` / `LIST_PERMISSIONS`: `isOwner` or `ADMIN`.
  - `/view` serves `Content-Disposition: inline` with `Content-Security-Policy: default-src 'none'; sandbox`; `/download` is the only endpoint returning `Content-Disposition: attachment`.
- **Code Locations:** `server/src/services/authorizationService.ts`, `server/src/controllers/documentController.ts`.
- **Automated Test Proving Defense:** `TEST 3`, `TEST 4`, `TEST 7`, `TEST 8`, and `TEST 9` in `server/src/tests/security.integration.test.ts`.

---

## 4. Revocation Bypass

- **Attack Scenario:** After an owner revokes a recipient's access, the recipient replays previously copied `/view` or `/download` URLs, cached browser responses, or previously issued links.
- **Impact:** Continued unauthorized access to confidential documents after revocation.
- **Prevention Mechanism:**
  - TrustVault never issues permanent public URLs or long-lived signed storage URLs.
  - All document content is streamed through authenticated Express endpoints (`/view`, `/download`) that re-query PostgreSQL (`isActive = true`) on every single request.
  - Responses include `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0` to discourage browser/proxy caching.
  - Revocation updates `isActive = false` and `revokedAt = NOW()` atomically inside a transaction with row locking (`FOR UPDATE`).
- **Code Locations:** `server/src/services/permissionService.ts`, `server/src/services/authorizationService.ts`, `server/src/controllers/documentController.ts`.
- **Automated Test Proving Defense:** `TEST 5` and `TEST 6` in `server/src/tests/security.integration.test.ts`.

---

## 5. Public Storage URL Exposure

- **Attack Scenario:** An attacker discovers or guesses an object storage path in Supabase Storage or local storage to bypass application authorization.
- **Impact:** Direct object download bypassing authentication, permission checks, and audit logging.
- **Prevention Mechanism:**
  - Production uses a **private** Supabase Storage bucket accessed solely via `SUPABASE_SERVICE_ROLE_KEY` on the backend. Neither `getPublicUrl()` nor `createSignedUrl()` is ever called.
  - Storage keys use `vault/<uuid>/<random-16-bytes-hex><ext>` and are never returned in any API DTO (`storageKey` is excluded from all Prisma selects and JSON responses).
  - Local development storage (`storage_private/`) is outside any static-file middleware and checks `path.relative()` against directory traversal.
- **Code Locations:** `server/src/services/storageService.ts`, `server/src/services/documentService.ts`.
- **Automated Test Proving Defense:** `TEST 1` and `TEST 13` verify `storageKey` / `vault/` paths are never exposed in responses.

---

## 6. Session Hijacking & Session Fixation

- **Attack Scenario:** An attacker steals a session token via XSS (`localStorage`), injects a pre-known session ID prior to login (session fixation), or reuses an expired/logged-out token.
- **Impact:** Full account takeover.
- **Prevention Mechanism:**
  - Opaque 256-bit random session tokens are stored in `HttpOnly`, `SameSite`, and `Secure` (in production) cookies (`tv_session`).
  - Only the SHA-256 hash (`tokenHash`) is persisted in PostgreSQL (`sessions`), protecting against credential reuse if the table is exposed.
  - Login and registration always mint a new `Session` row (preventing session fixation).
  - Logout sets `revokedAt` immediately in PostgreSQL.
- **Code Locations:** `server/src/services/authService.ts`, `server/src/controllers/authController.ts`, `server/src/middleware/auth.ts`.
- **Automated Test Proving Defense:** `TEST 14` in `server/src/tests/security.integration.test.ts`.

---

## 7. Cross-Site Request Forgery (CSRF)

- **Attack Scenario:** A malicious third-party website induces a logged-in user's browser (carrying the `tv_session` cookie) to submit a state-changing request (`POST /share`, `DELETE /documents/:id`).
- **Impact:** Unauthorized sharing, revocation, or document deletion on behalf of the victim.
- **Prevention Mechanism:**
  - `verifyCsrf` middleware (`server/src/middleware/auth.ts`) validates `Origin` against `CORS_ORIGIN` and requires an `X-CSRF-Token` header computed as `HMAC-SHA256(CSRF_SECRET, session.id)` verified with `crypto.timingSafeEqual`.
  - The CSRF token is delivered in auth JSON responses and held strictly in React memory (`client/src/services/api.ts`), never in `localStorage` or cross-origin readable cookies.
- **Code Locations:** `server/src/middleware/auth.ts`, `server/src/utils/crypto.ts`, `client/src/services/api.ts`.
- **Automated Test Proving Defense:** `SECURITY BONUS` test in `server/src/tests/security.integration.test.ts` confirms state-changing requests without `X-CSRF-Token` fail with `403`.

---

## 8. SQL Injection

- **Attack Scenario:** Malicious SQL payloads injected via email, filename, query filters, or document IDs.
- **Impact:** Arbitrary database read/write or authentication bypass.
- **Prevention Mechanism:**
  - All database queries use Prisma ORM parameterized queries or Prisma tagged template literals (`$executeRaw\`...\``), which bind parameters safely.
  - All user inputs are validated by strict Zod schemas (`server/src/validators/schemas.ts`), including UUID validation on route parameters.
- **Code Locations:** `server/src/validators/schemas.ts`, `server/src/services/*`.
- **Automated Test Proving Defense:** `TEST 2` (malformed document ID handling) and Zod schema validation across test cases.

---

## 9. Malicious File Upload Attacks

- **Attack Scenario:** An attacker uploads an HTML/JS payload or executable disguised as `.pdf` or `.png`, uses path-traversal filenames (`../../etc/passwd.pdf`), or exhausts memory with oversized uploads.
- **Impact:** Stored XSS, MIME confusion, path traversal, or Denial of Service.
- **Prevention Mechanism:**
  - Extension allowlist (`.pdf`, `.doc`, `.docx`, `.txt`, `.png`, `.jpg`, `.jpeg`), MIME allowlist, AND **binary magic-byte signature verification** (`validateUploadedFile` in `server/src/utils/fileValidation.ts`).
  - Filename sanitization strips directory segments and control characters; storage keys ignore the user filename entirely.
  - `multer` enforces `MAX_FILE_SIZE_BYTES` (10 MB default) and single-file limit; `/view` sets `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Code Locations:** `server/src/utils/fileValidation.ts`, `server/src/middleware/upload.ts`.
- **Automated Test Proving Defense:** `SECURITY BONUS` test rejects a spoofed `.pdf` containing `<script>alert(1)</script>` with `400`.

---

## 10. Audit Log Tampering

- **Attack Scenario:** A malicious user calls an API endpoint to alter/delete audit records, or an attacker with SQL access attempts `UPDATE` / `DELETE` on `audit_logs` to cover tracks.
- **Impact:** Loss of forensic non-repudiation and compliance integrity.
- **Prevention Mechanism:**
  - Zero `PUT`, `PATCH`, or `DELETE` audit endpoints exist in the API.
  - PostgreSQL `BEFORE UPDATE OR DELETE` triggers (`trg_audit_logs_no_update`, `trg_audit_logs_no_delete` in `prisma/migrations/20261207000001_init/migration.sql`) abort any mutation attempt with SQLSTATE `42501`.
  - Each row is assigned a strictly monotonic `sequenceNumber` (serialized via `pg_advisory_xact_lock`) and linked via `currentHash = SHA256(sequenceNumber, id, actorUserId, action, documentId, targetUserId, createdAt, canonicalMetadata, previousHash)`.
  - `verifyAuditChain()` (`server/src/services/auditService.ts`) detects missing sequences, reordered rows, broken `previousHash` links, or modified fields/metadata.
- **Trust Assumptions & Honest Limitations:**
  - **Limitation:** A cryptographic hash chain alone *cannot* stop an attacker who possesses full PostgreSQL `SUPERUSER` or table-owner privileges: such an attacker could disable triggers (`ALTER TABLE ... DISABLE TRIGGER`), alter historical rows, and recompute every subsequent hash from that row to the chain head.
  - **Mitigation:** Production deployments should run the application under a least-privilege PostgreSQL role (`docs/database_hardening.sql`) that has only `SELECT, INSERT` on `audit_logs` (no `UPDATE`, `DELETE`, `TRUNCATE`, `TRIGGER`, or `ALTER` privileges) and periodically anchor/ship the latest `currentHash` head externally (e.g., immutable WORM log sink or external syslog) so full chain recomputation is detectable.
- **Code Locations:** `prisma/migrations/20261207000001_init/migration.sql`, `server/src/services/auditService.ts`, `docs/database_hardening.sql`.
- **Automated Test Proving Defense:** `TEST 10` and `TEST 11` in `server/src/tests/security.integration.test.ts`.

---

## 11. Race Conditions (Concurrent Revocation & Audit Serialization)

- **Attack Scenario:** Concurrent `VIEW`/`DOWNLOAD` requests execute simultaneously with `REVOKE`, or concurrent operations append audit entries at the same timestamp, causing duplicate active permissions or forked hash chains.
- **Impact:** Stale permission grant surviving revocation, or broken audit chain integrity.
- **Prevention Mechanism:**
  - `shareDocument`, `revokeDocumentPermission`, and `deleteDocument` acquire a row-level `SELECT ... FOR UPDATE` lock on the `documents` row inside `prisma.$transaction`.
  - `recordAuditEvent` acquires a transaction-scoped PostgreSQL advisory lock (`pg_advisory_xact_lock(78249103)`) before reading the latest `sequenceNumber` and `currentHash`, serializing hash chain appends cleanly.
- **Code Locations:** `server/src/services/permissionService.ts`, `server/src/services/auditService.ts`.
- **Automated Test Proving Defense:** `TEST 15` in `server/src/tests/security.integration.test.ts`.

---

## 12. Admin Privilege Escalation

- **Attack Scenario:** An ordinary `USER` sends `role: "ADMIN"` during registration, calls `/api/admin/*` endpoints directly, or an `ADMIN` tries to silently grant themselves access to another user's private files.
- **Impact:** Full platform takeover or unauthorized exposure of confidential user files.
- **Prevention Mechanism:**
  - `registerSchema` (`server/src/validators/schemas.ts`) rejects/ignores client-supplied role fields, and `registerUser` hardcodes `role: Role.USER`. Admin accounts can only be provisioned via privileged backend scripts (`server/src/utils/seedAdmin.ts`) or direct DB administration.
  - All `/api/admin/*` routes enforce `authenticate` + `requireRole(Role.ADMIN)` on the server.
  - By design, `ADMIN` cannot `VIEW`, `DOWNLOAD`, or `SHARE` private documents belonging to other users unless explicitly shared with them; `ADMIN` authority is scoped to platform security statistics, global audit inspection, chain verification, and emergency `REVOKE`/`DELETE` (all logged to `audit_logs`).
- **Code Locations:** `server/src/services/authService.ts`, `server/src/middleware/auth.ts`, `server/src/services/authorizationService.ts`, `server/src/routes/adminRoutes.ts`.
- **Automated Test Proving Defense:** `SECURITY BONUS` test verifies `USER` requests to `/api/admin/*` return `403`.
