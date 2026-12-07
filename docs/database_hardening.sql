-- =============================================================================
-- TrustVault Production Database Role Hardening (PostgreSQL / Supabase)
-- =============================================================================
-- Apply this script as a PostgreSQL superuser/owner after running Prisma
-- migrations so that the runtime application role has least-privilege access
-- and cannot mutate, truncate, or alter triggers on the audit_logs table.
-- =============================================================================

-- 1. Create a dedicated runtime application role (replace password in secret manager)
-- CREATE ROLE trustvault_app WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_SECRET';

-- 2. Grant schema usage and standard DML on operational tables
-- GRANT USAGE ON SCHEMA public TO trustvault_app;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
--     users,
--     sessions,
--     documents,
--     document_permissions
-- TO trustvault_app;

-- 3. Grant strictly append-only (SELECT, INSERT) privileges on audit_logs
-- REVOKE ALL ON TABLE audit_logs FROM trustvault_app;
-- GRANT SELECT, INSERT ON TABLE audit_logs TO trustvault_app;

-- 4. Ensure the runtime role cannot TRUNCATE or alter triggers/schema
-- REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE audit_logs FROM PUBLIC, trustvault_app;
-- REVOKE CREATE ON SCHEMA public FROM PUBLIC, trustvault_app;
