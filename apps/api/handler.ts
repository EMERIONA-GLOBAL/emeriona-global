import { createFoundationRuntime, D1IdentityAuthorizationAdapter } from "../../packages/infrastructure/src/index.js";
import type { D1DatabaseLike } from "../../packages/infrastructure/src/index.js";
import type { UseCaseId, UseCaseRequest } from "../../packages/application/src/index.js";
import { API_VERSION, createApiError, hasApiPath, resolveApiRoute, createRuntimeHttpContext, validateRuntimeHttpPolicy, RUNTIME_HTTP_VERSION } from "../../packages/runtime/src/index.js";
interface AssetsBinding { fetch(request: Request): Promise<Response> }
interface Env { DB: D1DatabaseLike; ASSETS: AssetsBinding }
function json(data: unknown, status = 200, headers?: HeadersInit): Response { return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } }); }
function errorResponse(code: Parameters<typeof createApiError>[0], message: string, status: number, context?: { requestId?: string; correlationId?: string }): Response { return json(createApiError(code, message, context), status); }
function validCurrency(value: string | null): value is string { return value !== null && /^[A-Z]{3}$/.test(value.trim()); }
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function bearerToken(request: Request): string | undefined {
  const value = request.headers.get("authorization")?.trim();
  if (!value) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(value);
  return match?.[1]?.trim() || undefined;
}
async function checkDatabase(db: D1DatabaseLike): Promise<{ status: "ok"; latencyMs: number }> { const started = Date.now(); await db.prepare("SELECT 1 AS ok").all<{ ok: number }>(); return { status: "ok", latencyMs: Date.now() - started }; }
async function checkActiveTenant(db: D1DatabaseLike, tenantId: string): Promise<boolean> {
  const result = await db.prepare("SELECT id FROM tenants WHERE id = ? AND status = 'ACTIVE' LIMIT 1").bind(tenantId).all<{ id: string }>();
  return result.results.length > 0;
}
async function isPublicCatalogEntity(db: D1DatabaseLike, tenantId: string, kind: "product" | "service", id: string): Promise<boolean> {
  const table = kind === "product" ? "products" : "services";
  const result = await db.prepare(
    `SELECT entity.id FROM ${table} entity
     JOIN catalogs catalog ON catalog.id=entity.catalog_id AND catalog.tenant_id=entity.tenant_id AND catalog.status='PUBLISHED'
     LEFT JOIN partners partner ON partner.id=entity.partner_id AND partner.tenant_id=entity.tenant_id AND partner.status='VERIFIED'
     WHERE entity.id=? AND entity.tenant_id=? AND entity.status='PUBLISHED'
       AND (entity.partner_id IS NULL OR partner.id IS NOT NULL)
     LIMIT 1`
  ).bind(id, tenantId).all<{ id: string }>();
  return result.results.length > 0;
}
async function recordAuthorizationAudit(db: D1DatabaseLike, tenantId: string, useCaseId: string, correlationId: string, outcome: "SUCCEEDED" | "FAILED", metadata: Record<string, unknown>): Promise<void> {
  await db.prepare("INSERT INTO audit_events (id,tenant_id,use_case_id,correlation_id,outcome,metadata_json) VALUES (?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), tenantId, useCaseId, correlationId, outcome, JSON.stringify(metadata))
    .all();
}
function logAuthorizationFailure(tenantId: string, useCaseId: string, correlationId: string, reason: string, metadata: Record<string, unknown> = {}): void {
  console.warn(JSON.stringify({ event: "authorization_denied", tenantId, useCaseId, correlationId, reason, ...metadata }));
}
export default { async fetch(request: Request, env: Env): Promise<Response> { const url = new URL(request.url); const path = url.pathname; const route = resolveApiRoute(path, request.method); if (!path.startsWith("/api/")) { if (path === "/discovery.html" || path === "/discovery-live-20261004" || path === "/discovery-live-20261004.html" || path === "/discovery-current.html") { return Response.redirect(new URL("/discovery-final-20261004.html", request.url).toString(), 302); } const assetPath = path; const assetUrl = new URL(assetPath, request.url); assetUrl.search = url.search; const assetRequest = new Request(assetUrl.toString(), request); const response = await env.ASSETS.fetch(assetRequest); if (path === "/discovery.html" || path === "/discovery-page.css" || path === "/discovery-current.html" || path === "/discovery-live-20261004.html") { const headers = new Headers(response.headers); headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"); headers.set("Pragma", "no-cache"); headers.set("Expires", "0"); return new Response(response.body, { status: response.status, statusText: response.statusText, headers }); } return response; }
if (path === "/api/health") { if (!route) return errorResponse("method_not_allowed", "Method not allowed", 405); return json({ service: "emeriona-global", status: "ok", layer: "api-runtime", apiVersion: API_VERSION, runtimeVersion: RUNTIME_HTTP_VERSION, workflow: "emeriona-core-workflow" }); }
if (path === "/api/health/ready") { if (request.method !== "GET") return errorResponse("method_not_allowed", "Method not allowed", 405); try { const database = await checkDatabase(env.DB); return json({ service: "emeriona-global", status: "ready", dependencies: { database }, apiVersion: API_VERSION, runtimeVersion: RUNTIME_HTTP_VERSION }); } catch (error) { return json({ service: "emeriona-global", status: "not_ready", dependencies: { database: { status: "error", message: error instanceof Error ? error.message : "Database readiness check failed" } }, apiVersion: API_VERSION, runtimeVersion: RUNTIME_HTTP_VERSION }, 503); } }
if (!hasApiPath(path)) return errorResponse("not_found", "API route not found", 404); if (!route || route.route.kind !== "USE_CASE" || !route.route.useCaseId) return errorResponse("method_not_allowed", "Method not allowed", 405);
const useCaseId = route.route.useCaseId as UseCaseId; let runtimeContext; try { runtimeContext = createRuntimeHttpContext({ request, service: "emeriona-global-api", environment: "PRODUCTION", version: RUNTIME_HTTP_VERSION, defaultTenantId: "emeriona-global" }); validateRuntimeHttpPolicy(request); } catch (error) { return errorResponse("invalid_runtime_context", error instanceof Error ? error.message : "Invalid runtime context", 400); }
const requestContext = { requestId: runtimeContext.requestId, correlationId: runtimeContext.correlationId };
if (request.method === "GET" && (path === "/api/v1/products/query" || path === "/api/v1/services/query")) {
  const id = url.searchParams.get("id")?.trim();
  if (!id) return errorResponse("use_case_failed", "Catalog entity id is required", 400, requestContext);
  if (!(await checkActiveTenant(env.DB, runtimeContext.tenantId))) return errorResponse("invalid_runtime_context", "Configured tenant is not active", 400, requestContext);
  const entityKind = path === "/api/v1/products/query" ? "product" : "service";
  if (!(await isPublicCatalogEntity(env.DB, runtimeContext.tenantId, entityKind, id))) {
    return errorResponse("not_found", "Published catalog entity not found", 404, requestContext);
  }
  const foundation = createFoundationRuntime(env.DB, { tenantId: runtimeContext.tenantId, currency: "USD", correlationId: runtimeContext.correlationId, authorize: async (requestedUseCase) => requestedUseCase === useCaseId });
  try {
    const result = await foundation.execute<unknown, unknown>({
      useCaseId,
      context: { tenantId: runtimeContext.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], correlationId: runtimeContext.correlationId as UseCaseRequest<unknown>["context"]["correlationId"], requestId: runtimeContext.requestId, locale: runtimeContext.locale, timezone: runtimeContext.timezone, metadata: { transport: "cloudflare-worker", runtimeVersion: RUNTIME_HTTP_VERSION, apiVersion: API_VERSION } },
      input: { id },
    });
    return json({ data: result.output, meta: { useCaseId: result.useCaseId, correlationId: result.correlationId, requestId: runtimeContext.requestId, apiVersion: API_VERSION } });
  } catch (error) {
    return errorResponse("use_case_failed", error instanceof Error ? error.message : "Catalog entity query failed", 400, requestContext);
  }
}
if (request.method === "GET" && (path === "/api/v1/market/catalog" || path === "/api/v1/catalog/categories")) {
  const filter = url.searchParams.get("filter") ?? "all";
  const categoryKind = url.searchParams.get("kind") ?? "PRODUCT";
  const query = url.searchParams.get("q") ?? undefined;
  const limitValue = url.searchParams.get("limit");
  const limit = limitValue ? Number(limitValue) : undefined;
  if (limitValue && (!Number.isFinite(limit) || limit! < 1)) return errorResponse("use_case_failed", "Invalid market limit", 400, requestContext);
  if (!(await checkActiveTenant(env.DB, runtimeContext.tenantId))) return errorResponse("invalid_runtime_context", "Configured tenant is not active", 400, requestContext);
  const foundation = createFoundationRuntime(env.DB, { tenantId: runtimeContext.tenantId, currency: "USD", correlationId: runtimeContext.correlationId, authorize: async (requestedUseCase) => requestedUseCase === useCaseId });
  try {
    const result = await foundation.execute<unknown, unknown>({
      useCaseId,
      context: { tenantId: runtimeContext.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], correlationId: runtimeContext.correlationId as UseCaseRequest<unknown>["context"]["correlationId"], requestId: runtimeContext.requestId, locale: runtimeContext.locale, timezone: runtimeContext.timezone, metadata: { transport: "cloudflare-worker", runtimeVersion: RUNTIME_HTTP_VERSION, apiVersion: API_VERSION } },
      input: path === "/api/v1/catalog/categories" ? { kind: categoryKind } : { filter, query, limit },
    });
    return json({ data: result.output, meta: { useCaseId: result.useCaseId, correlationId: result.correlationId, requestId: runtimeContext.requestId, apiVersion: API_VERSION } });
  } catch (error) {
    return errorResponse("use_case_failed", error instanceof Error ? error.message : "Market catalog query failed", 400, requestContext);
  }
}
const token = bearerToken(request);
if (!token) {
  logAuthorizationFailure(runtimeContext.tenantId, useCaseId, runtimeContext.correlationId, "authentication_required");
  return errorResponse("authentication_required", "A valid Bearer session token is required", 401, requestContext);
}
const identityAuthorization = new D1IdentityAuthorizationAdapter(env.DB);
const tokenHash = await sha256Hex(token);
const session = await identityAuthorization.validateSessionByTokenHash(tokenHash, new Date().toISOString());
if (!session) {
  logAuthorizationFailure(runtimeContext.tenantId, useCaseId, runtimeContext.correlationId, "invalid_session");
  return errorResponse("authentication_required", "Session is missing, expired, revoked, or inactive", 401, requestContext);
}
runtimeContext = { ...runtimeContext, tenantId: session.tenantId };
if (!(await checkActiveTenant(env.DB, session.tenantId))) {
  logAuthorizationFailure(session.tenantId, useCaseId, runtimeContext.correlationId, "inactive_tenant");
  return errorResponse("authentication_required", "Session is not valid for an active tenant", 401, requestContext);
}
const identity = await identityAuthorization.findIdentityById(session.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], session.identityId);
const principal = identity ? await identityAuthorization.findPrincipal(session.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], identity.principalId) : undefined;
const actorId = principal?.id;
if (!actorId || principal?.status !== "ACTIVE") {
  logAuthorizationFailure(session.tenantId, useCaseId, runtimeContext.correlationId, "inactive_principal", { actorId: actorId ?? null, principalStatus: principal?.status ?? "MISSING" });
  return errorResponse("authentication_required", "Authenticated principal is not active", 401, requestContext);
}
if (!(await identityAuthorization.authorizePermission(session.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], actorId, useCaseId))) {
  await recordAuthorizationAudit(env.DB, session.tenantId, useCaseId, runtimeContext.correlationId, "FAILED", { actorId, principalStatus: principal.status, reason: "permission_denied" });
  return errorResponse("forbidden", "Authenticated principal is not authorized for this operation", 403, requestContext);
}
const currency = request.headers.get("x-currency"); if (!validCurrency(currency)) return errorResponse("valid_currency_required", "A valid ISO 4217 currency code is required", 400, requestContext);
let input: unknown; try { input = await request.json(); } catch { return errorResponse("invalid_json", "Request body must be valid JSON", 400, requestContext); }
const idempotencyKey = request.headers.get("idempotency-key")?.trim() || undefined; const foundation = createFoundationRuntime(env.DB, { tenantId: runtimeContext.tenantId, currency: currency.trim(), correlationId: runtimeContext.correlationId, authorize: async (requestedUseCase) => requestedUseCase === useCaseId && await identityAuthorization.authorizePermission(runtimeContext.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], actorId, requestedUseCase) });
const envelope: UseCaseRequest<unknown> = { useCaseId, context: { tenantId: runtimeContext.tenantId as UseCaseRequest<unknown>["context"]["tenantId"], correlationId: runtimeContext.correlationId as UseCaseRequest<unknown>["context"]["correlationId"], actorId, requestId: runtimeContext.requestId, locale: runtimeContext.locale, timezone: runtimeContext.timezone, metadata: { transport: "cloudflare-worker", runtimeVersion: RUNTIME_HTTP_VERSION, apiVersion: API_VERSION, workflow: "emeriona-core-workflow", currency: currency.trim() } }, input, idempotencyKey };
try { const result = await foundation.execute<unknown, unknown>(envelope); return json({ data: result.output, meta: { useCaseId: result.useCaseId, correlationId: result.correlationId, requestId: runtimeContext.requestId, apiVersion: API_VERSION } }); } catch (error) { return errorResponse("use_case_failed", error instanceof Error ? error.message : "Use case execution failed", 400, requestContext); } } };
