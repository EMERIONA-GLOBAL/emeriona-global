#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PERSIST="$ROOT/.wrangler/ha1-migration-backed-state"
MIGRATIONS_DIR="$ROOT/.wrangler/ha1-migrations"
WRANGLER_CONFIG="$ROOT/.wrangler/ha1-wrangler.jsonc"
rm -rf "$PERSIST" "$MIGRATIONS_DIR" "$WRANGLER_CONFIG"
mkdir -p "$MIGRATIONS_DIR"

cleanup() {
  rm -rf "$PERSIST" "$MIGRATIONS_DIR" "$WRANGLER_CONFIG"
}
trap cleanup EXIT

# Use the repository's real, ordered migrations through the identity foundation.
mapfile -t MIGRATIONS < <(find "$ROOT/database/migrations" -maxdepth 1 -type f -name '000[0-8]_*.sql' | sort)
if [[ "${#MIGRATIONS[@]}" -lt 11 ]]; then
  echo "FAIL: expected the complete 0000-0008 migration set; found ${#MIGRATIONS[@]} files."
  exit 1
fi
cp "${MIGRATIONS[@]}" "$MIGRATIONS_DIR/"

cat > "$WRANGLER_CONFIG" <<'JSON'
{
  "$schema": "../node_modules/wrangler/config-schema.json",
  "name": "emeriona-ha1-local-verification",
  "d1_databases": [{
    "binding": "DB",
    "database_name": "emeriona-global-db",
    "database_id": "7109ca59-08bd-4330-9b99-37fce16b6203",
    "migrations_dir": "./ha1-migrations"
  }]
}
JSON

echo "Applying ${#MIGRATIONS[@]} committed migrations to a fresh local D1 database."
npx wrangler d1 migrations apply emeriona-global-db --local --persist-to "$PERSIST" --config "$WRANGLER_CONFIG" --force

VALID_TOKEN="ha1-valid-token"
UNAUTHORIZED_TOKEN="ha1-unauthorized-token"
EXPIRED_TOKEN="ha1-expired-token"
SUSPENDED_TOKEN="ha1-suspended-token"
VALID_HASH="$(printf '%s' "$VALID_TOKEN" | sha256sum | awk '{print $1}')"
UNAUTHORIZED_HASH="$(printf '%s' "$UNAUTHORIZED_TOKEN" | sha256sum | awk '{print $1}')"
EXPIRED_HASH="$(printf '%s' "$EXPIRED_TOKEN" | sha256sum | awk '{print $1}')"
SUSPENDED_HASH="$(printf '%s' "$SUSPENDED_TOKEN" | sha256sum | awk '{print $1}')"

cat > "$ROOT/.wrangler/ha1-fixtures.sql" <<SQL
PRAGMA foreign_keys = ON;
INSERT INTO tenants (id,name,status) VALUES ('ha1-tenant-b','HA-1 Tenant B','ACTIVE');
INSERT INTO auth_principals (id,tenant_id,principal_type,subject_id,status) VALUES
 ('ha1-principal-b','ha1-tenant-b','STAFF','ha1-b','ACTIVE'),
 ('ha1-principal-unauth','ha1-tenant-b','STAFF','ha1-no-role','ACTIVE'),
 ('ha1-principal-suspended','ha1-tenant-b','STAFF','ha1-suspended','SUSPENDED');
INSERT INTO auth_identities (id,tenant_id,principal_id,login,login_normalized,status) VALUES
 ('ha1-identity-b','ha1-tenant-b','ha1-principal-b','b@example.test','b@example.test','ACTIVE'),
 ('ha1-identity-unauth','ha1-tenant-b','ha1-principal-unauth','none@example.test','none@example.test','ACTIVE'),
 ('ha1-identity-suspended','ha1-tenant-b','ha1-principal-suspended','suspended@example.test','suspended@example.test','ACTIVE');
INSERT INTO auth_sessions (id,tenant_id,identity_id,token_hash,status,expires_at) VALUES
 ('ha1-session-b','ha1-tenant-b','ha1-identity-b','$VALID_HASH','ACTIVE','2099-01-01T00:00:00.000Z'),
 ('ha1-session-no-role','ha1-tenant-b','ha1-identity-unauth','$UNAUTHORIZED_HASH','ACTIVE','2099-01-01T00:00:00.000Z'),
 ('ha1-session-expired','ha1-tenant-b','ha1-identity-b','$EXPIRED_HASH','ACTIVE','2000-01-01T00:00:00.000Z'),
 ('ha1-session-suspended','ha1-tenant-b','ha1-identity-suspended','$SUSPENDED_HASH','ACTIVE','2099-01-01T00:00:00.000Z');
INSERT INTO auth_roles (id,tenant_id,name,status) VALUES ('ha1-role-b','ha1-tenant-b','HA1_AUTHORIZED','ACTIVE');
INSERT INTO auth_permissions (id,tenant_id,permission) VALUES ('ha1-permission-b','ha1-tenant-b','catalog.product.update');
INSERT INTO auth_role_permissions (tenant_id,role_id,permission_id) VALUES ('ha1-tenant-b','ha1-role-b','ha1-permission-b');
INSERT INTO auth_principal_roles (tenant_id,principal_id,role_id) VALUES ('ha1-tenant-b','ha1-principal-b','ha1-role-b');
SQL

npx wrangler d1 execute emeriona-global-db --local --persist-to "$PERSIST" --config "$WRANGLER_CONFIG" --file "$ROOT/.wrangler/ha1-fixtures.sql"

assert_query() {
  local label="$1"
  local query="$2"
  local expected="$3"
  local result
  result="$(npx wrangler d1 execute emeriona-global-db --local --persist-to "$PERSIST" --config "$WRANGLER_CONFIG" --json --command "$query")"
  if ! jq -e --argjson expected "$expected" '.[0].results[0].ok == $expected' <<<"$result" >/dev/null; then
    echo "FAIL: $label"
    jq . <<<"$result"
    exit 1
  fi
  echo "PASS: $label"
}

# Prove that the exact schema_migrations and auth_* tables were created by repository migrations.
assert_query "identity migration recorded in schema_migrations" "SELECT COUNT(*) AS ok FROM schema_migrations WHERE version='0008_identity_authorization_foundation'" 1
assert_query "auth_sessions has the committed token/session columns" "SELECT COUNT(*) AS ok FROM pragma_table_info('auth_sessions') WHERE name IN ('tenant_id','identity_id','token_hash','status','expires_at','last_seen_at')" 6

# Execute the adapter's actual joins and predicates against the migrated local D1 schema.
assert_query "valid active session resolves only within tenant B" "SELECT COUNT(*) AS ok FROM auth_sessions s JOIN auth_identities i ON i.id=s.identity_id AND i.tenant_id=s.tenant_id AND i.status='ACTIVE' JOIN auth_principals p ON p.id=i.principal_id AND p.tenant_id=i.tenant_id AND p.status='ACTIVE' JOIN tenants t ON t.id=s.tenant_id AND t.status='ACTIVE' WHERE s.tenant_id='ha1-tenant-b' AND s.token_hash='$VALID_HASH' AND s.status='ACTIVE' AND s.expires_at>'2026-01-01T00:00:00.000Z'" 1
assert_query "session cannot be resolved under a forged tenant" "SELECT COUNT(*) AS ok FROM auth_sessions s WHERE s.tenant_id='emeriona-global' AND s.token_hash='$VALID_HASH' AND s.status='ACTIVE'" 0
assert_query "expired session is rejected" "SELECT COUNT(*) AS ok FROM auth_sessions s WHERE s.token_hash='$EXPIRED_HASH' AND s.status='ACTIVE' AND s.expires_at>'2026-01-01T00:00:00.000Z'" 0
assert_query "suspended principal is rejected by active-session join" "SELECT COUNT(*) AS ok FROM auth_sessions s JOIN auth_identities i ON i.id=s.identity_id AND i.tenant_id=s.tenant_id AND i.status='ACTIVE' JOIN auth_principals p ON p.id=i.principal_id AND p.tenant_id=i.tenant_id AND p.status='ACTIVE' WHERE s.token_hash='$SUSPENDED_HASH' AND s.status='ACTIVE'" 0
assert_query "authorized principal receives catalog update permission" "SELECT COUNT(*) AS ok FROM auth_principal_roles pr JOIN auth_roles r ON r.id=pr.role_id AND r.tenant_id=pr.tenant_id AND r.status='ACTIVE' JOIN auth_role_permissions rp ON rp.role_id=r.id AND rp.tenant_id=r.tenant_id JOIN auth_permissions p ON p.id=rp.permission_id AND p.tenant_id=rp.tenant_id WHERE pr.tenant_id='ha1-tenant-b' AND pr.principal_id='ha1-principal-b' AND p.permission='catalog.product.update'" 1
assert_query "principal without role is denied catalog update permission" "SELECT COUNT(*) AS ok FROM auth_principal_roles pr JOIN auth_roles r ON r.id=pr.role_id AND r.tenant_id=pr.tenant_id AND r.status='ACTIVE' JOIN auth_role_permissions rp ON rp.role_id=r.id AND rp.tenant_id=r.tenant_id JOIN auth_permissions p ON p.id=rp.permission_id AND p.tenant_id=rp.tenant_id WHERE pr.tenant_id='ha1-tenant-b' AND pr.principal_id='ha1-principal-unauth' AND p.permission='catalog.product.update'" 0

rm -f "$ROOT/.wrangler/ha1-fixtures.sql"
echo "migration-backed-local-d1: all schema, session, tenant-isolation and permission assertions passed."

# Keep the HTTP handler/default-deny tests as a separate layer; this exercises the request path.
npx tsx scripts/ha1-runtime-security-verification.ts
