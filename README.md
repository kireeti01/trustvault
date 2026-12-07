# TrustVault

**Your Documents. Your Permissions. Your Control.**

TrustVault is a security-first confidential document-sharing platform built with React, TypeScript, Tailwind CSS, Express.js, PostgreSQL, Prisma ORM, and private object storage. Every authorization check, permission boundary, immediate revocation, and SHA-256 hash-chained audit record is enforced on the backend.

## Live Deployment

- **Live App (Vercel):** https://trustvault-khaki.vercel.app
- **Backend API (Render):** https://trustvault-2-erlj.onrender.com ([Health Check](https://trustvault-2-erlj.onrender.com/api/health))

---

## Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, React Router, Axios, React Hook Form, Zod
- **Backend:** Node.js, Express.js, TypeScript, Argon2id (`argon2`), Helmet, Express Rate Limit, Multer 2, Zod
- **Database:** PostgreSQL, Prisma ORM, custom SQL migration triggers (`BEFORE UPDATE OR DELETE` append-only protection on `audit_logs`)
- **Storage:** Private Supabase Storage bucket (`@supabase/supabase-js`) in production; isolated local private storage (`storage_private/`) for local dev/testing
- **Testing:** Vitest + Supertest against a real PostgreSQL test database

---

## Core Security Features

1. **Server-Enforced Authorization (G1):** Centralized `authorizeDocumentAccess` service checks session validity, document existence, ownership, and active database permissions on every request.
2. **Immediate Revocation (G2):** Zero permanent public links or long-lived signed URLs. Documents stream through authenticated backend endpoints (`/view`, `/download`) with `Cache-Control: no-store`. Revoking a share immediately blocks all subsequent requests.
3. **Granular Permission Enforcement (G3):** `VIEW` users can preview files inline (`Content-Disposition: inline`) and are blocked (`403`) from `/download`. `DOWNLOAD` users can both view and download (`Content-Disposition: attachment`).
4. **Owner-Only Sharing & Management (G4):** Only document owners can grant shares; only owners (or explicitly authorized admins for emergency governance) can revoke permissions, delete documents, or inspect document audit trails.
5. **Tamper-Evident Audit Ledger (G5):** Append-only `audit_logs` table protected by PostgreSQL triggers, advisory-lock serialized writes (`pg_advisory_xact_lock`), canonical SHA-256 hash chaining, and an integrity verification endpoint (`GET /api/admin/audit/verify`).

---

## Architecture Overview

```text
React SPA (Vercel)
   │  HTTPS + HttpOnly Cookie (tv_session) + X-CSRF-Token (in-memory HMAC)
   ▼
Express REST API (Render)
   ├── Helmet + CORS + Rate Limiter
   ├── Auth Middleware (SHA-256 token lookup in PostgreSQL sessions)
   ├── CSRF Middleware (HMAC-SHA256 verification)
   ├── Centralized Authorization Service (Document + DocumentPermission DB check)
   ├── Audit Service (pg_advisory_xact_lock + SHA-256 hash chain)
   └── Storage Provider (Private Supabase Storage / Local Private Dir)
   │
   ▼
PostgreSQL (Supabase)
   └── users, sessions, documents, document_permissions, audit_logs (+ append-only triggers)
```

---

## Local Setup & Installation

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- PostgreSQL 16+ (local instance or Supabase PostgreSQL)

### 2. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` (and configure `client/.env` if deploying frontend/backend on separate origins):

```bash
cp .env.example .env
```

Update `DATABASE_URL` and `TEST_DATABASE_URL` with your PostgreSQL credentials, and set a strong 64-character hex `CSRF_SECRET`.

### 4. Database Setup & Migrations
```bash
npx prisma generate --schema=prisma/schema.prisma
npx prisma migrate deploy --schema=prisma/schema.prisma
```

*(Optional)* Seed an Admin user after setting `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` in `.env`:
```bash
npm --prefix server run seed:admin
```

*(Recommended for production)* Apply `docs/database_hardening.sql` to restrict the runtime database role to `SELECT, INSERT` only on `audit_logs`.

### 5. Running Development Servers
Terminal 1 (Backend API on `http://localhost:4000`):
```bash
npm run dev:server
```

Terminal 2 (Frontend SPA on `http://localhost:5173`):
```bash
npm run dev:client
```

---

## Running Automated Security & Integration Tests

Tests run against a real PostgreSQL database (`TEST_DATABASE_URL` in `.env` or `server/.env.test`) with `NODE_ENV=test` and `STORAGE_PROVIDER=local`.

1. Ensure the test database exists and migrations are applied:
```bash
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/trustvault_test?schema=public" npx prisma migrate deploy --schema=prisma/schema.prisma
```
2. Run the Vitest + Supertest suite:
```bash
npm run test:server
```

All 16 integration test blocks (TEST 1 through TEST 15 + CSRF/magic-byte/RBAC/rate-limit checks) validate real database authorization, immediate revocation, trigger protection, and hash-chain verification.

---

## Deployment Instructions

### Database & Storage (Supabase)
1. Create a Supabase project.
2. Create a **Private** Storage bucket named `trustvault-private` (ensure Public bucket is **OFF**).
3. Copy the PostgreSQL **Direct Connection** or **Session Pooler** URL (port `5432` — do **not** use Transaction Pooler port `6543` for Prisma migrations), `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
4. Run `npx prisma migrate deploy --schema=prisma/schema.prisma` against your Supabase PostgreSQL URL.

### Backend (Render)
1. Create a Web Service pointing to this repository (or use the included `render.yaml` blueprint).
2. Set environment variables:
   - `NODE_ENV=production`
   - `DATABASE_URL=<supabase-postgres-session-or-direct-url>`
   - `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app` (exact origin, no trailing slash)
   - `CSRF_SECRET=<strong-random-64-char-hex>`
   - `COOKIE_SAME_SITE=none`
   - `COOKIE_SECURE=true`
   - `STORAGE_PROVIDER=supabase`
   - `SUPABASE_URL=<your-supabase-url>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
   - `SUPABASE_STORAGE_BUCKET=trustvault-private`
3. Build command (`--include=dev` ensures `prisma`, `typescript`, and `@types/*` install even when `NODE_ENV=production` is set):
   `npm install --include=dev && npm --prefix server install --include=dev && npx prisma generate --schema=prisma/schema.prisma && npx prisma migrate deploy --schema=prisma/schema.prisma && npm --prefix server run build`
4. Start command:
   `npm --prefix server run start`

### Frontend (Vercel)
1. Import the repository into Vercel with Root Directory set to `client`.
2. Set `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`.
3. `client/vercel.json` is preconfigured for React Router SPA rewrites.

---

## Security Documentation
- [THREATS.md](./THREATS.md) — Detailed threat model, mitigations, trust assumptions, and test mapping.
- [PROMPTS.md](./PROMPTS.md) — AI-assisted engineering log documenting vulnerabilities caught and corrected during development.
