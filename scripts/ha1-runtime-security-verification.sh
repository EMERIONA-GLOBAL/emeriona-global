#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PERSIST="$ROOT/.wrangler/ha1-state"
rm -rf "$PERSIST"
npx wrangler d1 migrations apply emeriona-global-db --local --persist-to "$PERSIST" --config wrangler.jsonc

VALID_TOKEN="ha1-valid-token"
UNAUTHORIZED_TOKEN="ha1-unauthorized-token"
EXPIRED_TOKEN="ha1-expired-token"
SUSPENDED_TOKEN="ha1-suspended-token"
VALID_HASH="$(printf '%s' "$VALID_TOKEN" | sha256sum | awk '{print $1}')"
UNAUTHORIZED_HASH="$(printf '%s' "$UNAUTHORIZED_TOKEN" | sha256sum | awk '{print $1}')"
EXPIRED_HASH="$(printf '%s' "$EXPIRED_TOKEN" | sha256sum | awk '{print $1}')"
SUSPENDED_HASH="$(printf '%s' "$SUSPENDED_TOKEN" | sha256sum | awk '{print $1}')"

cat > /tmp/ha1-local-seed.sql <<SQL
INSERT OR IGNORE INTO tenants(id,name,status) VALUES ('emeriona-global','EMERIONA GLOBAL','ACTIVE');
INSERT OR IGNORE INTO tenants(id,name,status) VALUES ('ha1-tenant-b','HA-1 Tenant B','ACTIVE');
INSERT OR IGNORE INTO auth_principals(id,tenant_id,principal_type,subject_id,status) VALUES ('ha1-principal-a','emeriona-global','STAFF','ha1-a','ACTIVE');
INSERT OR IGNORE INTO auth_principals(id,tenant_id,principal_type,subject_id,status) VALUES ('ha1-principal-b','ha1-tenant-b','STAFF','ha1-b','ACTIVE');
INSERT OR IGNORE INTO auth_principals(id,tenant_id,principal_type,subject_id,status) VALUES ('ha1-principal-unauth','ha1-tenant-b','STAFF','ha1-no-role','ACTIVE');
INSERT OR IGNORE INTO auth_principals(id,tenant_id,principal_type,subject_id,status) VALUES ('ha1-principal-suspended','ha1-tenant-b','STAFF','ha1-suspended','SUSPENDED');
INSERT OR IGNORE INTO auth_identities(id,tenant_id,principal_id,login,login_normalized,status) VALUES ('ha1-identity-a','emeriona-global','ha1-principal-a','a@example.test','a@example.test','ACTIVE');
INSERT OR IGNORE INTO auth_identities(id,tenant_id,principal_id,login,login_normalized,status) VALUES ('ha1-identity-b','ha1-tenant-b','ha1-principal-b','b@example.test','b@example.test','ACTIVE');
INSERT OR IGNORE INTO auth_identities(id,tenant_id,principal_id,login,login_normalized,status) VALUES ('ha1-identity-unauth','ha1-tenant-b','ha1-principal-unauth','none@example.test','none@example.test','ACTIVE');
INSERT OR IGNORE INTO auth_identities(id,tenant_id,principal_id,login,login_normalized,status) VALUES ('ha1-identity-suspended','ha1-tenant-b','ha1-principal-suspended','suspended@example.test','suspended@example.test','ACTIVE');
INSERT OR IGNORE INTO auth_sessions(id,tenant_id,identity_id,token_hash,status,expires_at) VALUES ('ha1-session-b','ha1-tenant-b','ha1-identity-b','$VALID_HASH','ACTIVE','2099-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO auth_sessions(id,tenant_id,identity_id,token_hash,status,expires_at) VALUES ('ha1-session-no-role','ha1-tenant-b','ha1-identity-unauth','$UNAUTHORIZED_HASH','ACTIVE','2099-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO auth_sessions(id,tenant_id,identity_id,token_hash,status,expires_at) VALUES ('ha1-session-expired','emeriona-global','ha1-identity-a','$EXPIRED_HASH','ACTIVE','2000-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO auth_sessions(id,tenant_id,identity_id,token_hash,status,expires_at) VALUES ('ha1-session-suspended','ha1-tenant-b','ha1-identity-suspended','$SUSPENDED_HASH','ACTIVE','2099-01-01T00:00:00.000Z');
INSERT OR IGNORE INTO products(id,tenant_id,owner_id,name,status) VALUES ('ha1-product-b','ha1-tenant-b','ha1-owner-b','Tenant B Original','DRAFT');
INSERT OR IGNORE INTO products(id,tenant_id,owner_id,name,status) VALUES ('ha1-product-a','emeriona-global','ha1-owner-a','Tenant A Original','DRAFT');
INSERT OR IGNORE INTO auth_roles(id,tenant_id,name,status) VALUES ('ha1-role-b','ha1-tenant-b','HA1_AUTHORIZED','ACTIVE');
INSERT OR IGNORE INTO auth_permissions(id,tenant_id,permission) VALUES ('ha1-permission-b','ha1-tenant-b','catalog.product.update');
INSERT OR IGNORE INTO auth_role_permissions(tenant_id,role_id,permission_id) VALUES ('ha1-tenant-b','ha1-role-b','ha1-permission-b');
INSERT OR IGNORE INTO auth_principal_roles(tenant_id,principal_id,role_id) VALUES ('ha1-tenant-b','ha1-principal-b','ha1-role-b');
SQL
npx wrangler d1 execute emeriona-global-db --local --persist-to "$PERSIST" --config wrangler.jsonc --file /tmp/ha1-local-seed.sql

npx tsx scripts/ha1-runtime-security-verification.ts
