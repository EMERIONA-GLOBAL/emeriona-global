#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PERSIST="$ROOT/.wrangler/ha1-state"
rm -rf "$PERSIST"

VALID_TOKEN="ha1-valid-token"
UNAUTHORIZED_TOKEN="ha1-unauthorized-token"
EXPIRED_TOKEN="ha1-expired-token"
SUSPENDED_TOKEN="ha1-suspended-token"
VALID_HASH="$(printf '%s' "$VALID_TOKEN" | sha256sum | awk '{print $1}')"
UNAUTHORIZED_HASH="$(printf '%s' "$UNAUTHORIZED_TOKEN" | sha256sum | awk '{print $1}')"
EXPIRED_HASH="$(printf '%s' "$EXPIRED_TOKEN" | sha256sum | awk '{print $1}')"
SUSPENDED_HASH="$(printf '%s' "$SUSPENDED_TOKEN" | sha256sum | awk '{print $1}')"

cat > /tmp/ha1-local-seed.sql <<SQL
CREATE TABLE tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
CREATE TABLE auth_principals (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, principal_type TEXT NOT NULL, subject_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
CREATE TABLE auth_identities (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, principal_id TEXT NOT NULL, login TEXT NOT NULL, login_normalized TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
CREATE TABLE auth_sessions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, identity_id TEXT NOT NULL, token_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE', expires_at TEXT NOT NULL);
CREATE TABLE auth_roles (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE');
CREATE TABLE auth_permissions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, permission TEXT NOT NULL);
CREATE TABLE auth_role_permissions (tenant_id TEXT NOT NULL, role_id TEXT NOT NULL, permission_id TEXT NOT NULL, PRIMARY KEY (tenant_id, role_id, permission_id));
CREATE TABLE auth_principal_roles (tenant_id TEXT NOT NULL, principal_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY (tenant_id, principal_id, role_id));

INSERT INTO tenants(id,name,status) VALUES ('emeriona-global','EMERIONA GLOBAL','ACTIVE'), ('ha1-tenant-b','HA-1 Tenant B','ACTIVE');
INSERT INTO auth_principals(id,tenant_id,principal_type,subject_id,status) VALUES
 ('ha1-principal-a','emeriona-global','STAFF','ha1-a','ACTIVE'),
 ('ha1-principal-b','ha1-tenant-b','STAFF','ha1-b','ACTIVE'),
 ('ha1-principal-unauth','ha1-tenant-b','STAFF','ha1-no-role','ACTIVE'),
 ('ha1-principal-suspended','ha1-tenant-b','STAFF','ha1-suspended','SUSPENDED');
INSERT INTO auth_identities(id,tenant_id,principal_id,login,login_normalized,status) VALUES
 ('ha1-identity-a','emeriona-global','ha1-principal-a','a@example.test','a@example.test','ACTIVE'),
 ('ha1-identity-b','ha1-tenant-b','ha1-principal-b','b@example.test','b@example.test','ACTIVE'),
 ('ha1-identity-unauth','ha1-tenant-b','ha1-principal-unauth','none@example.test','none@example.test','ACTIVE'),
 ('ha1-identity-suspended','ha1-tenant-b','ha1-principal-suspended','suspended@example.test','suspended@example.test','ACTIVE');
INSERT INTO auth_sessions(id,tenant_id,identity_id,token_hash,status,expires_at) VALUES
 ('ha1-session-b','ha1-tenant-b','ha1-identity-b','$VALID_HASH','ACTIVE','2099-01-01T00:00:00.000Z'),
 ('ha1-session-no-role','ha1-tenant-b','ha1-identity-unauth','$UNAUTHORIZED_HASH','ACTIVE','2099-01-01T00:00:00.000Z'),
 ('ha1-session-expired','emeriona-global','ha1-identity-a','$EXPIRED_HASH','ACTIVE','2000-01-01T00:00:00.000Z'),
 ('ha1-session-suspended','ha1-tenant-b','ha1-identity-suspended','$SUSPENDED_HASH','ACTIVE','2099-01-01T00:00:00.000Z');
INSERT INTO auth_roles(id,tenant_id,name,status) VALUES ('ha1-role-b','ha1-tenant-b','HA1_AUTHORIZED','ACTIVE');
INSERT INTO auth_permissions(id,tenant_id,permission) VALUES ('ha1-permission-b','ha1-tenant-b','catalog.product.update');
INSERT INTO auth_role_permissions(tenant_id,role_id,permission_id) VALUES ('ha1-tenant-b','ha1-role-b','ha1-permission-b');
INSERT INTO auth_principal_roles(tenant_id,principal_id,role_id) VALUES ('ha1-tenant-b','ha1-principal-b','ha1-role-b');
SQL

npx wrangler d1 execute emeriona-global-db --local --persist-to "$PERSIST" --config wrangler.jsonc --file /tmp/ha1-local-seed.sql

assert_query() {
  local query="$1"
  local expected="$2"
  npx wrangler d1 execute emeriona-global-db --local --persist-to "$PERSIST" --config wrangler.jsonc --json --command "$query" | jq -e ".[0].results[0].ok == $expected" >/dev/null
}

assert_query "SELECT COUNT(*) AS ok FROM auth_sessions s JOIN auth_identities i ON i.id=s.identity_id AND i.tenant_id=s.tenant_id AND i.status='ACTIVE' JOIN auth_principals p ON p.id=i.principal_id AND p.tenant_id=i.tenant_id AND p.status='ACTIVE' JOIN tenants t ON t.id=s.tenant_id AND t.status='ACTIVE' WHERE s.token_hash='$VALID_HASH' AND s.status='ACTIVE' AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')" 1
assert_query "SELECT COUNT(*) AS ok FROM auth_sessions s WHERE s.token_hash='$EXPIRED_HASH' AND s.status='ACTIVE' AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')" 0
assert_query "SELECT COUNT(*) AS ok FROM auth_sessions s JOIN auth_identities i ON i.id=s.identity_id AND i.tenant_id=s.tenant_id AND i.status='ACTIVE' JOIN auth_principals p ON p.id=i.principal_id AND p.tenant_id=i.tenant_id AND p.status='ACTIVE' WHERE s.token_hash='$SUSPENDED_HASH' AND s.status='ACTIVE'" 0
assert_query "SELECT COUNT(*) AS ok FROM auth_principal_roles pr JOIN auth_roles r ON r.id=pr.role_id AND r.tenant_id=pr.tenant_id AND r.status='ACTIVE' JOIN auth_role_permissions rp ON rp.role_id=r.id AND rp.tenant_id=r.tenant_id JOIN auth_permissions p ON p.id=rp.permission_id AND p.tenant_id=rp.tenant_id WHERE pr.tenant_id='ha1-tenant-b' AND pr.principal_id='ha1-principal-b' AND p.permission='catalog.product.update'" 1
assert_query "SELECT COUNT(*) AS ok FROM auth_principal_roles pr JOIN auth_roles r ON r.id=pr.role_id AND r.tenant_id=pr.tenant_id AND r.status='ACTIVE' JOIN auth_role_permissions rp ON rp.role_id=r.id AND rp.tenant_id=r.tenant_id JOIN auth_permissions p ON p.id=rp.permission_id AND p.tenant_id=rp.tenant_id WHERE pr.tenant_id='ha1-tenant-b' AND pr.principal_id='ha1-principal-unauth' AND p.permission='catalog.product.update'" 0

echo "local-d1: active-session, expiry, suspended-principal and permission-boundary assertions passed"

npx tsx scripts/ha1-runtime-security-verification.ts
