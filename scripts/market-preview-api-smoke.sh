#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_TOKEN:?GITHUB_TOKEN is required to read the exact-SHA Cloudflare check}"

: "${MARKET_PREVIEW_SHA:?MARKET_PREVIEW_SHA must be the pull request head commit}"
: "${MARKET_PREVIEW_PR:?MARKET_PREVIEW_PR is required}"
: "${MARKET_PREVIEW_BRANCH:?MARKET_PREVIEW_BRANCH is required}"
: "${GITHUB_ENV:?GITHUB_ENV is required to pass the verified preview URL to later steps}"

PR_HEAD_SHA="$MARKET_PREVIEW_SHA"
APP_SOURCE_SHA="$(git log -1 --format=%H -- apps/web apps/api packages database/migrations wrangler.jsonc package.json package-lock.json)"
if [[ -z "$APP_SOURCE_SHA" ]]; then
  echo "FAIL: could not determine the latest application-source commit for the preview."
  exit 1
fi
MARKET_PREVIEW_SHA="$APP_SOURCE_SHA"
echo "PR head: $PR_HEAD_SHA"
echo "Checking Cloudflare preview for latest application-source commit: $MARKET_PREVIEW_SHA"

REPOSITORY="${GITHUB_REPOSITORY:-EMERIONA-GLOBAL/emeriona-global}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Waiting for a successful Cloudflare Workers Builds check for exact commit $MARKET_PREVIEW_SHA"
READY=0
BASE=""
LAST_FAILURE="No successful exact-SHA Cloudflare check-run with an immutable commit preview URL was discovered."

for attempt in {1..90}; do
  CHECKS="$(curl --connect-timeout 3 --max-time 5 -fsS \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "https://api.github.com/repos/$REPOSITORY/commits/$MARKET_PREVIEW_SHA/check-runs?per_page=100" 2>/dev/null || true)"

  if [[ -n "$CHECKS" ]] && jq -e '(.check_runs | type) == "array"' <<<"$CHECKS" >/dev/null 2>&1; then
    SUMMARY="$(jq -r --arg sha "$MARKET_PREVIEW_SHA" '
      .check_runs[]
      | select(.head_sha == $sha)
      | select(.name == "Workers Builds: emeriona-global")
      | select(.status == "completed" and .conclusion == "success")
      | .output.summary // empty
    ' <<<"$CHECKS" | tail -n 1)"

    EXACT_SUCCESS="$(jq -r --arg sha "$MARKET_PREVIEW_SHA" '[.check_runs[] | select(.head_sha == $sha) | select(.name == "Workers Builds: emeriona-global") | select(.status == "completed" and .conclusion == "success")] | length' <<<"$CHECKS")"
    if [[ "$EXACT_SUCCESS" -gt 0 ]]; then
      CANDIDATE_BASE="$(sed -n 's/^Preview URL: *//p' <<<"$SUMMARY" | tail -n 1 | tr -d '\r')"
      if [[ "$CANDIDATE_BASE" != https://*workers.dev ]]; then
        BRANCH_SLUG="$(tr '/' '-' <<<"$MARKET_PREVIEW_BRANCH")"
        COMMENTS="$(curl --connect-timeout 3 --max-time 8 -fsS -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" "https://api.github.com/repos/$REPOSITORY/issues/$MARKET_PREVIEW_PR/comments?per_page=100" 2>/dev/null || true)"
        CANDIDATE_BASE="$(jq -r --arg slug "$BRANCH_SLUG" '
          [.[] | select(.user.login == "cloudflare-workers-and-pages[bot]") | .body]
          | map([match("https://[A-Za-z0-9.-]+workers\\.dev"; "g") | .string] | .[])
          | map(select(contains($slug)))
          | last // empty
        ' <<<"$COMMENTS" 2>/dev/null || true)"
        if [[ -n "$CANDIDATE_BASE" ]]; then
          echo "Using Cloudflare branch preview alias after confirming exact-SHA successful build: $CANDIDATE_BASE"
        fi
      else
        echo "Found successful exact-SHA Cloudflare commit preview: $CANDIDATE_BASE"
      fi
      if [[ "$CANDIDATE_BASE" == https://*workers.dev ]]; then
        BASE="$CANDIDATE_BASE"
      else
        LAST_FAILURE="Exact-SHA Cloudflare build succeeded, but neither an immutable commit preview nor a matching branch preview alias was available."
      fi
    else
      OBSERVED_CHECKS="$(jq -r '[.check_runs[] | [.name // "?", .head_sha // "?", .status // "?", .conclusion // "?", .app.slug // "?"] | @tsv] | .[:12] | .[]' <<<"$CHECKS" 2>/dev/null || true)"
      LAST_FAILURE="No successful exact-SHA Cloudflare Workers Builds check was returned. Visible checks: ${OBSERVED_CHECKS:-<none>}."
    fi
  else
    LAST_FAILURE="GitHub Checks API did not return a valid check_runs array for the exact commit."
  fi

  if [[ -n "$BASE" ]]; then
    PAGE_STATUS="$(curl --connect-timeout 3 --max-time 10 -sS -o "$TMP/home.html" -w '%{http_code}' "$BASE/" 2>/dev/null || true)"
    if [[ "$PAGE_STATUS" != "200" ]]; then
      LAST_FAILURE="Commit preview responded HTTP ${PAGE_STATUS:-<no response>} for the official homepage."
    elif ! grep -q 'id="commerce" class="market-center-world"' "$TMP/home.html" ||
         ! grep -q 'id="market-world"' "$TMP/home.html" ||
         ! grep -q 'MARKET CENTER WORLD' "$TMP/home.html" ||
         ! grep -q './market-center-3d-loader.js' "$TMP/home.html"; then
      LAST_FAILURE="Official homepage does not contain the integrated approved Market Center section and its 3D loader."
    else
      WORLD_COUNT="$(grep -o 'class="mc-world-card' "$TMP/home.html" | wc -l | tr -d ' ')"
      if [[ "$WORLD_COUNT" -lt 10 ]]; then
        LAST_FAILURE="Official homepage contains only $WORLD_COUNT Market Center world cards; expected at least 10."
      else
        READY=1
        break
      fi
    fi
  fi
  echo "Matching exact-SHA Cloudflare Workers preview not ready on attempt $attempt/90; retrying in 10 seconds. $LAST_FAILURE"
  sleep 10
done

if [[ "$READY" != "1" ]]; then
  echo "FAIL: no ready Cloudflare branch preview for exact commit $MARKET_PREVIEW_SHA (branch $MARKET_PREVIEW_BRANCH)."
  echo "DIAGNOSTIC: $LAST_FAILURE"
  exit 1
fi

printf 'MARKET_PREVIEW_URL=%s\n' "$BASE" >> "$GITHUB_ENV"
echo "PASS: verified Cloudflare Workers check-run and branch preview URL $BASE for exact commit $MARKET_PREVIEW_SHA."

curl --connect-timeout 5 --max-time 20 -fsS "$BASE/" -o "$TMP/home.html"
curl --connect-timeout 5 --max-time 20 -fsS "$BASE/market-center/" -o "$TMP/market.html"
grep -q 'MARKET CENTER WORLD' "$TMP/home.html"
grep -q 'id="commerce" class="market-center-world"' "$TMP/home.html"
grep -q 'assets/logo/emeriona-global-mark.svg' "$TMP/home.html"
curl --connect-timeout 5 --max-time 20 -sSI "$BASE/" -o "$TMP/preview-headers.txt"
grep -Eiq '^x-robots-tag:[[:space:]]*noindex' "$TMP/preview-headers.txt"
echo "PASS: official homepage serves the integrated Market Center; preview is protected from search indexing."

for filter in all products services offers partners; do
  echo "Checking catalog filter: $filter"
  curl --connect-timeout 5 --max-time 20 -fsS --get --data-urlencode "filter=$filter" --data-urlencode "limit=100" "$BASE/api/v1/market/catalog" -o "$TMP/$filter.json"
  jq -e --arg filter "$filter" '
    .data as $data |
    ($data.items | type == "array") and
    ($data.total | type == "number") and
    all($data.items[];
      (.id | type == "string" and length > 0) and
      (.name | type == "string" and length > 0) and
      (.partner | type == "string" and length > 0) and
      (.type == "product" or .type == "service" or .type == "offer") and
      (.status == "PUBLISHED" or .status == "ACTIVE")
    ) and
    (if $filter == "products" then all($data.items[]; .type == "product" and .status == "PUBLISHED")
     elif $filter == "services" then all($data.items[]; .type == "service" and .status == "PUBLISHED")
     elif $filter == "offers" then all($data.items[]; .type == "offer" and .status == "ACTIVE")
     elif $filter == "partners" then all($data.items[]; .partner != "EMERIONA GLOBAL")
     else true end)
  ' "$TMP/$filter.json" >/dev/null
  echo "PASS: live catalog filter '$filter' returns eligible, schema-valid records."
done

mapfile -t product_ids < <(jq -r '.data.items[] | select(.type == "product") | .id' "$TMP/all.json" | head -n 5)
for id in "${product_ids[@]}"; do
  curl --connect-timeout 5 --max-time 20 -fsS --get --data-urlencode "id=$id" "$BASE/api/v1/products/query" -o "$TMP/product.json"
  jq -e --arg id "$id" '.data.product.id == $id and .data.product.status == "PUBLISHED" and (.data.categories | type == "array")' "$TMP/product.json" >/dev/null
  echo "PASS: published product detail '$id' resolves through the public entity API."
done

mapfile -t service_ids < <(jq -r '.data.items[] | select(.type == "service") | .id' "$TMP/all.json" | head -n 5)
for id in "${service_ids[@]}"; do
  curl --connect-timeout 5 --max-time 20 -fsS --get --data-urlencode "id=$id" "$BASE/api/v1/services/query" -o "$TMP/service.json"
  jq -e --arg id "$id" '.data.service.id == $id and .data.service.status == "PUBLISHED" and (.data.categories | type == "array")' "$TMP/service.json" >/dev/null
  echo "PASS: published service detail '$id' resolves through the public entity API."
done

INVALID_STATUS="$(curl --connect-timeout 5 --max-time 20 -sS -o "$TMP/invalid.json" -w '%{http_code}' --get --data-urlencode 'filter=not-a-market-filter' "$BASE/api/v1/market/catalog")"
test "$INVALID_STATUS" = "400"
echo "PASS: unsupported catalog filters are rejected with HTTP 400."
echo "PASS: Cloudflare preview Market Center page and live D1-backed catalog integration."
