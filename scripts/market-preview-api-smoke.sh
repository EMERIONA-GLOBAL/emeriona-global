#!/usr/bin/env bash
set -euo pipefail

BASE="${MARKET_PREVIEW_URL:-https://execution-phase-6-market-center-world-emeriona-global.emerionaglobal.workers.dev}"
: "${GITHUB_TOKEN:?GITHUB_TOKEN is required to verify the Cloudflare deployment comment}"
: "${MARKET_PREVIEW_SHA:?MARKET_PREVIEW_SHA must be the pull request head commit}"
: "${MARKET_PREVIEW_PR:?MARKET_PREVIEW_PR is required}"
REPOSITORY="${GITHUB_REPOSITORY:-EMERIONA-GLOBAL/emeriona-global}"
EXPECTED_SHA="${MARKET_PREVIEW_SHA:0:8}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Waiting for successful Cloudflare deployment of commit $EXPECTED_SHA at $BASE"
READY=0
for attempt in {1..60}; do
  COMMENTS="$(curl --connect-timeout 5 --max-time 10 -fsS \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/$REPOSITORY/issues/$MARKET_PREVIEW_PR/comments?per_page=100" 2>/dev/null || true)"
  DEPLOYMENT_ROW="$(jq -r '[.[] | select(.user.login == "cloudflare-workers-and-pages[bot]" and (.body | contains("| emeriona-global |")))] | last | .body // ""' <<<"$COMMENTS" | grep '| emeriona-global |' | tail -n 1 || true)"
  DEPLOYED_SHA="$(awk -F'|' '{gsub(/[[:space:]]/,"",$4); print $4}' <<<"$DEPLOYMENT_ROW")"
  if [[ "$DEPLOYED_SHA" == "$EXPECTED_SHA" ]] && grep -q 'Deployment successful!' <<<"$DEPLOYMENT_ROW"; then
    if curl --connect-timeout 5 --max-time 10 -fsS "$BASE/market-center/" -o "$TMP/market.html" 2>/dev/null &&
     grep -q "EMERIONA MARKET CENTER" "$TMP/market.html" &&
     curl --connect-timeout 5 --max-time 10 -fsS --get --data-urlencode "filter=all" --data-urlencode "limit=5" "$BASE/api/v1/market/catalog" -o "$TMP/catalog.json" 2>/dev/null &&
     jq -e '.data.items | type == "array"' "$TMP/catalog.json" >/dev/null 2>&1; then
      READY=1
      break
    fi
  fi
  echo "Preview not ready on attempt $attempt/60; retrying in 10 seconds."
  sleep 10
done

if [[ "$READY" != "1" ]]; then
  echo "FAIL: Cloudflare preview page and live catalog API did not become ready within 10 minutes."
  exit 1
fi

curl -fsS "$BASE/" -o "$TMP/home.html"
grep -q 'href="./market-center/"' "$TMP/home.html"
grep -q 'rel="canonical" href="https://emeriona-global.emerionaglobal.workers.dev/market-center/"' "$TMP/market.html"
grep -q 'assets/logo/emeriona-global-mark.svg' "$TMP/market.html"
curl -sSI "$BASE/market-center/" -o "$TMP/preview-headers.txt"
grep -Eiq '^x-robots-tag:[[:space:]]*noindex' "$TMP/preview-headers.txt"
echo "PASS: Cloudflare preview is protected from search indexing."

for filter in all products services offers partners; do
  curl -fsS --get --data-urlencode "filter=$filter" --data-urlencode "limit=100" "$BASE/api/v1/market/catalog" -o "$TMP/$filter.json"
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
  curl -fsS --get --data-urlencode "id=$id" "$BASE/api/v1/products/query" -o "$TMP/product.json"
  jq -e --arg id "$id" '.data.product.id == $id and .data.product.status == "PUBLISHED" and (.data.categories | type == "array")' "$TMP/product.json" >/dev/null
  echo "PASS: published product detail '$id' resolves through the public entity API."
done

mapfile -t service_ids < <(jq -r '.data.items[] | select(.type == "service") | .id' "$TMP/all.json" | head -n 5)
for id in "${service_ids[@]}"; do
  curl -fsS --get --data-urlencode "id=$id" "$BASE/api/v1/services/query" -o "$TMP/service.json"
  jq -e --arg id "$id" '.data.service.id == $id and .data.service.status == "PUBLISHED" and (.data.categories | type == "array")' "$TMP/service.json" >/dev/null
  echo "PASS: published service detail '$id' resolves through the public entity API."
done

INVALID_STATUS="$(curl -sS -o "$TMP/invalid.json" -w '%{http_code}' --get --data-urlencode 'filter=not-a-market-filter' "$BASE/api/v1/market/catalog")"
test "$INVALID_STATUS" = "400"
echo "PASS: unsupported catalog filters are rejected with HTTP 400."
echo "PASS: Cloudflare preview Market Center page and live D1-backed catalog integration."
