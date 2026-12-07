# TrustVault AI Engineering & Security Prompt Log

This log documents key architectural and security engineering decisions during the development of TrustVault on **2026-12-07**, highlighting subtle vulnerabilities or flaws caught during review and how each was corrected.

> **Repository:** [`https://github.com/kireeti01/trustvault`](https://github.com/kireeti01/trustvault) — Local commit SHAs below match `git log` in this repository.

---

### Entry 1 — 2026-12-07: Immutable Audit Log Schema & Foreign Key Integrity

- **Prompt Given to AI:**
  *"Design the PostgreSQL Prisma schema and initial SQL migration for `User`, `Session`, `Document`, `DocumentPermission`, and an append-only `AuditLog` with hash chaining."*
- **AI-Generated Solution:**
  Initial relational design linked `AuditLog.documentId` to `Document.id` with a standard foreign key (`ON DELETE CASCADE` or `ON DELETE SET NULL`), and relied on `createdAt` ordering for hash chaining.
- **What Was Wrong or Insecure:**
  1. Adding `ON DELETE CASCADE` to `AuditLog.documentId` would silently erase historical `UPLOAD`, `SHARE`, and `VIEW` audit logs when an owner deletes a document (`DELETE /api/documents/:id`).
  2. Adding `ON DELETE SET NULL` would mutate `document_id` to `NULL` on existing rows, which would both be blocked by append-only triggers and invalidate previously computed SHA-256 hashes.
  3. Ordering the hash chain solely by `createdAt` can become ambiguous under concurrent transactions occurring within the same millisecond.
- **How It Was Corrected:**
  - Removed destructive foreign key cascades on `AuditLog.documentId` and `AuditLog.targetUserId` (keeping both indexed as immutable UUID snapshots alongside `filename` metadata).
  - Added a strictly monotonic `sequenceNumber` (`BIGINT UNIQUE`) serialized by PostgreSQL `pg_advisory_xact_lock(78249103)` inside every audit write transaction.
  - Added PostgreSQL `BEFORE UPDATE OR DELETE` triggers (`trg_audit_logs_no_update`, `trg_audit_logs_no_delete`) in the initial migration.
- **Relevant Commit:** [`0482a29`](https://github.com/kireeti01/trustvault/commit/0482a29) — `chore: initialize TrustVault project structure, Prisma schema, and append-only audit triggers`

---

### Entry 2 — 2026-12-07: Deterministic SHA-256 Hash Chaining Across PostgreSQL JSONB

- **Prompt Given to AI:**
  *"Implement `recordAuditEvent` and `verifyAuditChain` using SHA-256 hash chaining over canonical event fields in PostgreSQL."*
- **AI-Generated Solution:**
  Computing SHA-256 directly over `JSON.stringify(metadata)` and letting PostgreSQL `DEFAULT CURRENT_TIMESTAMP` populate `createdAt`.
- **What Was Wrong or Insecure:**
  1. PostgreSQL `JSONB` reorders object keys by key length and lexicographical order upon storage, causing `JSON.stringify(row.metadata)` on read to differ from the original insertion string and triggering false-positive hash verification failures.
  2. Timestamp truncation mismatches between application `Date` precision and database defaults can also break hash recomputation.
- **How It Was Corrected:**
  - Implemented recursive key-sorting `canonicalizeJson()` in `server/src/utils/crypto.ts` used identically during both `recordAuditEvent` and `verifyAuditChain`.
  - Passed explicit JavaScript `Date` instances (`TIMESTAMPTZ(3)`) into `computeAuditHash()` so `createdAt.toISOString()` round-trips deterministically.
- **Relevant Commit:** [`4e04e0d`](https://github.com/kireeti01/trustvault/commit/4e04e0d) — `feat(server): implement auth, HMAC CSRF, centralized authorization, private storage, and SHA-256 audit ledger`

---

### Entry 3 — 2026-12-07: Cross-Origin CSRF Protection (Vercel Frontend + Render API)

- **Prompt Given to AI:**
  *"Implement cookie-based session authentication with CSRF protection that works both locally and when deployed across separate Vercel and Render origins."*
- **AI-Generated Solution:**
  Classic double-submit cookie pattern where the client reads a `tv_csrf` cookie via `document.cookie` and echoes it in `X-CSRF-Token`.
- **What Was Wrong or Insecure:**
  When the React SPA is hosted on `*.vercel.app` and the Express API is hosted on `*.onrender.com`, browser same-origin rules prevent JavaScript on Vercel from reading cookies set by Render, breaking double-submit CSRF headers in production. Meanwhile, storing tokens in `localStorage` violates security hygiene.
- **How It Was Corrected:**
  - Derived the CSRF token server-side via `HMAC-SHA256(CSRF_SECRET, session.id)` (`generateCsrfToken` / `verifyCsrfToken` using `crypto.timingSafeEqual`).
  - Returned `csrfToken` in JSON from `/api/auth/login`, `/api/auth/register`, and `/api/auth/me`, stored strictly in React in-memory state (`client/src/services/api.ts`), and validated on every mutating request alongside `Origin` checks against `CORS_ORIGIN`.
- **Relevant Commits:** [`4e04e0d`](https://github.com/kireeti01/trustvault/commit/4e04e0d) and [`ad62611`](https://github.com/kireeti01/trustvault/commit/ad62611)

---

### Entry 4 — 2026-12-07: Centralized Authorization, Immediate Revocation & Concurrency Control

- **Prompt Given to AI:**
  *"Build the centralized authorization service, immediate permission revocation, and permission sharing logic supporting concurrent requests."*
- **AI-Generated Solution:**
  Checking permissions with standard `findFirst` queries and upserting a single `(documentId, grantedUserId)` row.
- **What Was Wrong or Insecure:**
  1. Upserting a single row overwrites historical share/revocation timestamps, and concurrent `SHARE` + `REVOKE` requests on the same document can race on unique constraints.
  2. Allowing an `ADMIN` role blanket `SHARE` or content-read access would enable administrative privilege abuse against private user documents.
- **How It Was Corrected:**
  - Replaced unique constraints with a PostgreSQL partial unique index (`WHERE is_active = true`) so revoked grants remain immutable history while enforcing at most one active grant per `(document_id, granted_user_id)`.
  - Added `SELECT ... FOR UPDATE` row locking on the parent `documents` row inside `shareDocument`, `revokeDocumentPermission`, and `deleteDocument` transactions.
  - Restricted `SHARE` strictly to `isOwner` and `DOWNLOAD` strictly to `isOwner || DOWNLOAD`, logging every denial as `FAILED_ACCESS_ATTEMPT`.
- **Relevant Commits:** [`0482a29`](https://github.com/kireeti01/trustvault/commit/0482a29), [`4e04e0d`](https://github.com/kireeti01/trustvault/commit/4e04e0d), and [`8344bff`](https://github.com/kireeti01/trustvault/commit/8344bff)

---

### Entry 5 — 2026-12-07: File Upload Hardening & Dependency Security

- **Prompt Given to AI:**
  *"Configure secure file upload handling for PDF, DOC, DOCX, TXT, PNG, and JPG documents and stream them safely for inline viewing."*
- **AI-Generated Solution:**
  Using `multer@^1.4.5` with filename extension and `req.file.mimetype` checks.
- **What Was Wrong or Insecure:**
  1. `npm install` flagged `multer@1.4.5-lts.2` as deprecated with known DoS vulnerabilities patched in Multer 2.x.
  2. Relying solely on client-supplied file extensions and MIME headers allows an attacker to upload an HTML/JS payload disguised as `evil.pdf`.
- **How It Was Corrected:**
  - Upgraded `multer` to `^2.0.0`.
  - Implemented `validateUploadedFile()` (`server/src/utils/fileValidation.ts`) verifying extension, MIME type, AND binary magic-byte signatures (`%PDF-`, PNG header, JPEG SOI, OLE DOC header, DOCX PK zip header, UTF-8 text without NUL bytes).
  - Enforced `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `Content-Security-Policy: default-src 'none'; sandbox` on `/api/documents/:id/view`.
- **Relevant Commits:** [`4e04e0d`](https://github.com/kireeti01/trustvault/commit/4e04e0d) and [`8344bff`](https://github.com/kireeti01/trustvault/commit/8344bff)
