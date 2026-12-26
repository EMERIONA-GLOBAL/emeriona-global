#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_TOKEN:?GITHUB_TOKEN is required to verify the Cloudflare deployment check}"
: "${MARKET_PREVIEW_SHA:?MARKET_PREVIEW_SHA must be the pull request head commit}"
: "${MARKET_PREVIEW_PR:?MARKET_PREVIEW_PR is required}"
: "${MARKET_PREVIEW_BRANCH:?MARKET_PREVIEW_BRANCH is required}"
: "${GITHUB_ENV:?GITHUB_ENV is required to pass the verified preview URL to later steps}"

REPOSITORY="${GITHUB_REPOSITORY:-EMERIONA-GLOBAL/emeriona-global}"
BRANCH_SLUG="${MARKET_PREVIEW_BRANCH//\//-}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Waiting for a successful Cloudflare Workers Builds check for exact commit $MARKET_PREVIEW_SHA"
READY=0
BASE=""
LAST_FAILURE="No successful exact-SHA Cloudflare check-run with a branch preview alias was discovered."

for attempt in {1..60}; do
  CHECKS="$(curl --connect-timeout 5 --max-time 20 -fsS \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "https://api.github.com/repos/$REPOSITORY/commits/$MARKET_PREVIEW_SHA/check-runs?per_page=100" 2>/dev/null || true)"

  if [[ -n "$CHECKS" ]] && jq -e '(.check_runs | type) == "array"' <<<"$CHECKS" >/dev/null 2>&1; then
    SUMMARY="$(jq -r --arg sha "$MARKET_PREVIEW_SHA" '
      .check_runs[]
      | select(.head_sha == $sha)
      | select(.app.slug == "cloudflare-workers-and-pages")
      | select(.name == "Workers Builds: emerionaglobal")
      | select(.status == "completed" and .conclusion == "success")
      | .output.summary // empty
    ' <<<"$CHECKS" | tail -n 1)"

    if [[ -n "$SUMMARY" ]]; then
      CANDIDATE_BASE="$(sed -n 's/^Preview Alias URL: *//p' <<<"$SUMMARY" | tail -n 1 | tr -d '\r')"
      if [[ "$CANDIDATE_BASE" == https://*workers.dev ]] && [[ "$CANDIDATE_BASE" == *"$BRANCH_SLUG"* ]]; then
        BASE="$CANDIDATE_BASE"
        echo "Found successful exact-SHA Cloudflare preview alias: $BASE"
      else
        LAST_FAILURE="Cloudflare check succeeded, but its Preview Alias URL did not match the expected branch slug. Candidate: ${CANDIDATE_BASE:-<missing>}"
      fi
    else
      LAST_FAILURE="No successful exact-SHA emerionaglobal Cloudflare Workers Builds summary was returned by the GitHub Checks API."
    fi
  else
    LAST_FAILURE="GitHub Checks API did not return a valid check_runs array for the exact commit."
  fi

  if [[ -n "$BASE" ]]; then
    PAGE_STATUS="$(curl --connect-timeout 5 --max-time 20 -sS -o "$TMP/market.html" -w '%{http_code}' "$BASE/market-center/" 2>/dev/null || true)"
    if [[ "$PAGE_STATUS" != "200" ]]; then
      LAST_FAILURE="Preview alias responded HTTP ${PAGE_STATUS:-<no response>} for /market-center/."
    elif ! grep -q "EMERIONA MARKET CENTER" "$TMP/market.html"; then
      LAST_FAILURE="Market Center HTML did not contain the expected page marker."
    else
      CATALOG_STATUS="$(curl --connect-timeout 5 --max-time 20 -sS --get --data-urlencode "filter=all" --data-urlencode "limit=5" -o "$TMP/catalog.json" -w '%{http_code}' "$BASE/api/v1/market/catalog" 2>/dev/null || true)"
      if [[ "$CATALOG_STATUS" != "200" ]]; then
        LAST_FAILURE="Market catalog API responded HTTP ${CATALOG_STATUS:-<no response>}."
      elif ! jq -e '.data.items | type == "array"' "$TMP/catalog.json" >/dev/null 2>&1; then
        LAST_FAILURE="Market catalog API returned HTTP 200 but its JSON payload did not match .data.items[] schema. Response: $(head -c 500 "$TMP/catalog.json" 2>/dev/null || true)"
      else
        READY=1
        break
      fi
    fi
  fi
  echo "Matching exact-SHA Cloudflare Workers preview not ready on attempt $attempt/60; retrying in 10 seconds."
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
grep -q 'href="./market-center/"' "$TMP/home.html"
grep -q 'rel="canonical" href="https://emeriona-global.emerionaglobal.workers.dev/market-center/"' "$TMP/market.html"
grep -q 'assets/logo/emeriona-global-mark.svg' "$TMP/market.html"
curl --connect-timeout 5 --max-time 20 -sSI "$BASE/market-center/" -o "$TMP/preview-headers.txt"
grep -Eiq '^x-robots-tag:[[:space:]]*noindex' "$TMP/preview-headers.txt"
echo "PASS: Cloudflare preview is protected from search indexing."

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
