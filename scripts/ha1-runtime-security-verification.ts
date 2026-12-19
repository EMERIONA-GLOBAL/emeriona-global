import { D1IdentityAuthorizationAdapter } from "../packages/infrastructure/src/security/d1-identity-authorization.js";
import { createRuntimeHttpContext } from "../packages/runtime/src/http.js";
import apiWorker from "../apps/api/handler.js";

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

class MockStatement {
  constructor(private readonly sql: string, private readonly values: unknown[] = []) {}
  bind(...values: unknown[]): MockStatement {
    return new MockStatement(this.sql, values);
  }
  async all<T>(): Promise<{ results: T[] }> {
    const sql = this.sql;
    const values = this.values;
    if (/SELECT id FROM tenants/.test(sql)) {
      const tenantId = String(values[0]);
      return { results: (tenantId === "emeriona-global" || tenantId === "ha1-tenant-b" ? [{ id: tenantId }] : []) as T[] };
    }
    if (/FROM auth_sessions s/.test(sql)) {
      const tokenHash = String(values[0] ?? values[1]);
      const now = String(values[1] ?? values[2] ?? "");
      if (tokenHash === state.validHash) return { results: [{ id: "ha1-session-b", tenantId: "ha1-tenant-b", identityId: "ha1-identity-b", tokenHash, status: "ACTIVE", expiresAt: "2099-01-01T00:00:00.000Z" }] as T[] };
      if (tokenHash === state.unauthorizedHash) return { results: [{ id: "ha1-session-no-role", tenantId: "ha1-tenant-b", identityId: "ha1-identity-unauth", tokenHash, status: "ACTIVE", expiresAt: "2099-01-01T00:00:00.000Z" }] as T[] };
      if (tokenHash === state.suspendedHash) return { results: [] as T[] };
      if (tokenHash === state.expiredHash) return { results: [] as T[] };
      return { results: [] as T[] };
    }
    if (/FROM auth_identities/.test(sql)) {
      const identityId = String(values[1] ?? values[0]);
      if (identityId === "ha1-identity-b") return { results: [{ id: identityId, tenantId: "ha1-tenant-b", principalId: "ha1-principal-b", login: "b@example.test", loginNormalized: "b@example.test", status: "ACTIVE" }] as T[] };
      if (identityId === "ha1-identity-unauth") return { results: [{ id: identityId, tenantId: "ha1-tenant-b", principalId: "ha1-principal-unauth", login: "none@example.test", loginNormalized: "none@example.test", status: "ACTIVE" }] as T[] };
      if (identityId === "ha1-identity-suspended") return { results: [{ id: identityId, tenantId: "ha1-tenant-b", principalId: "ha1-principal-suspended", login: "suspended@example.test", loginNormalized: "suspended@example.test", status: "ACTIVE" }] as T[] };
      return { results: [] as T[] };
    }
    if (/FROM auth_principals/.test(sql)) {
      const principalId = String(values[1] ?? values[0]);
      if (principalId === "ha1-principal-b") return { results: [{ id: principalId, tenantId: "ha1-tenant-b", principalType: "STAFF", subjectId: "ha1-b", status: "ACTIVE" }] as T[] };
      if (principalId === "ha1-principal-unauth") return { results: [{ id: principalId, tenantId: "ha1-tenant-b", principalType: "STAFF", subjectId: "ha1-no-role", status: "ACTIVE" }] as T[] };
      if (principalId === "ha1-principal-suspended") return { results: [{ id: principalId, tenantId: "ha1-tenant-b", principalType: "STAFF", subjectId: "ha1-suspended", status: "SUSPENDED" }] as T[] };
      return { results: [] as T[] };
    }
    if (/FROM auth_principal_roles/.test(sql)) {
      const principalId = String(values[1]);
      return { results: (principalId === "ha1-principal-b" ? [{ ok: 1 }] : []) as T[] };
    }
    if (/INSERT INTO audit_events/.test(sql)) return { results: [] as T[] };
    if (/SELECT 1 AS ok/.test(sql)) return { results: [{ ok: 1 }] as T[] };
    return { results: [] as T[] };
  }
}

class MockDatabase {
  prepare(sql: string): MockStatement {
    return new MockStatement(sql);
  }
}

const state = {
  validHash: "",
  unauthorizedHash: "",
  expiredHash: "",
  suspendedHash: "",
};

async function main(): Promise<void> {
  state.validHash = await sha256Hex("ha1-valid-token");
  state.unauthorizedHash = await sha256Hex("ha1-unauthorized-token");
  state.expiredHash = await sha256Hex("ha1-expired-token");
  state.suspendedHash = await sha256Hex("ha1-suspended-token");

  const adapter = new D1IdentityAuthorizationAdapter(new MockDatabase());
  const crossTenantSession = await adapter.validateSessionByTokenHash(state.validHash, new Date().toISOString());
  if (!crossTenantSession || crossTenantSession.tenantId !== "ha1-tenant-b") throw new Error("trusted session did not resolve tenant B");
  if (await adapter.validateSessionByTokenHash(state.expiredHash, new Date().toISOString())) throw new Error("expired session was accepted");
  const unauthorizedSession = await adapter.validateSessionByTokenHash(state.unauthorizedHash, new Date().toISOString());
  if (!unauthorizedSession) throw new Error("unauthorized session fixture missing");
  const unauthorizedIdentity = await adapter.findIdentityById("ha1-tenant-b", unauthorizedSession.identityId);
  const unauthorizedPrincipal = unauthorizedIdentity ? await adapter.findPrincipal("ha1-tenant-b", unauthorizedIdentity.principalId) : undefined;
  if (!unauthorizedPrincipal || await adapter.authorizePermission("ha1-tenant-b", unauthorizedPrincipal.id, "catalog.product.update")) throw new Error("unauthorized principal received permission");
  const suspendedSession = await adapter.validateSessionByTokenHash(state.suspendedHash, new Date().toISOString());
  if (!suspendedSession) throw new Error("suspended session fixture missing");
  const suspendedIdentity = await adapter.findIdentityById("ha1-tenant-b", suspendedSession.identityId);
  const suspendedPrincipal = suspendedIdentity ? await adapter.findPrincipal("ha1-tenant-b", suspendedIdentity.principalId) : undefined;
  if (!suspendedPrincipal || suspendedPrincipal.status === "ACTIVE") throw new Error("suspended principal was active");

  const context = createRuntimeHttpContext({
    request: new Request("http://localhost/api/v1/products/update", { headers: { "x-tenant-id": "emeriona-global", "x-actor-id": "forged-actor" } }),
    service: "emeriona-global-api",
    environment: "PRODUCTION",
    version: "1.0.0",
    defaultTenantId: "emeriona-global",
  });
  if (context.tenantId !== "emeriona-global" || context.actorId !== undefined) throw new Error("user headers influenced runtime identity context");

  console.log("unauthenticated: default-deny context verified");
  console.log("expired-session: rejected");
  console.log("unauthorized-principal: rejected");
  console.log("suspended-principal: rejected");
  console.log("cross-tenant-headers: ignored");
  console.log("authorized-trusted-session tenant=ha1-tenant-b");

  const env = {
    DB: new MockDatabase() as never,
    ASSETS: { fetch: async () => new Response("not found", { status: 404 }) },
  };
  const unauthenticatedResponse = await apiWorker.fetch(
    new Request("https://example.test/api/v1/products/update", {
      method: "POST",
      headers: { "x-tenant-id": "emeriona-global", "x-actor-id": "forged-actor", "x-currency": "USD" },
      body: JSON.stringify({ id: "product-1" }),
    }),
    env,
  );
  if (unauthenticatedResponse.status !== 401) throw new Error(`unauthenticated API request returned ${unauthenticatedResponse.status}, expected 401`);

  const invalidSessionResponse = await apiWorker.fetch(
    new Request("https://example.test/api/v1/products/update", {
      method: "POST",
      headers: { authorization: "Bearer invalid-token", "x-currency": "USD" },
      body: JSON.stringify({ id: "product-1" }),
    }),
    env,
  );
  if (invalidSessionResponse.status !== 401) throw new Error(`invalid session returned ${invalidSessionResponse.status}, expected 401`);

  const deniedResponse = await apiWorker.fetch(
    new Request("https://example.test/api/v1/products/update", {
      method: "POST",
      headers: { authorization: "Bearer ha1-unauthorized-token", "x-currency": "USD" },
      body: JSON.stringify({ id: "product-1" }),
    }),
    env,
  );
  if (deniedResponse.status !== 403) throw new Error(`unauthorized principal returned ${deniedResponse.status}, expected 403`);

  const suspendedResponse = await apiWorker.fetch(
    new Request("https://example.test/api/v1/products/update", {
      method: "POST",
      headers: { authorization: "Bearer ha1-suspended-token", "x-currency": "USD" },
      body: JSON.stringify({ id: "product-1" }),
    }),
    env,
  );
  if (suspendedResponse.status !== 401) throw new Error(`suspended principal returned ${suspendedResponse.status}, expected 401`);

  console.log("api-handler: missing bearer -> 401");
  console.log("api-handler: invalid session -> 401");
  console.log("api-handler: missing permission -> 403");
  console.log("api-handler: suspended principal -> 401");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
