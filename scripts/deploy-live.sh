#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-all}"
case "$TARGET" in
  pay|dashboard|realtime|all) ;;
  *)
    echo "Usage: $0 <pay|dashboard|realtime|all>" >&2
    exit 2
    ;;
esac

WRANGLER_PROFILE="${WRANGLER_PROFILE:-zkpay}"
WRANGLER_PKG="${WRANGLER_PKG:-wrangler@4.176.2}"
API_URL="${VITE_API_URL:-https://api.zkpay.cc}"
REALTIME_URL="${VITE_REALTIME_URL:-https://rt.zkpay.cc}"
PAY_URL="${PAY_URL:-https://pay.zkpay.cc}"
DASHBOARD_URL="${DASHBOARD_URL:-https://app.zkpay.cc}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
WEB_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd -P)"
CLOUD_AUTH="${WEB_ROOT}/../.agents/skills/zkpay-cloud-auth/scripts/cloud-auth.sh"

if [ -x "$CLOUD_AUTH" ]; then
  "$CLOUD_AUTH" wrangler
fi

run_pnpm() {
  if command -v pnpm >/dev/null 2>&1 && pnpm --version >/dev/null 2>&1; then
    pnpm "$@"
  else
    npx --yes pnpm@12.30.1 "$@"
  fi
}

deploy_realtime() {
  echo "=== Verifying & deploying zkpay-realtime (${REALTIME_URL}) ==="
  (cd "$WEB_ROOT" && run_pnpm --filter @zkpay/realtime typecheck)
  (cd "$WEB_ROOT" && run_pnpm test -- apps/realtime/src/index.test.ts)
  (cd "${WEB_ROOT}/apps/realtime" && WRANGLER_HIDE_BANNER=true npx --yes "$WRANGLER_PKG" deploy --profile "$WRANGLER_PROFILE")
  curl --fail --silent --show-error --max-time 15 "${REALTIME_URL}/healthz"
  echo ""
}

deploy_pages_app() {
  local app_name="$1"
  local project_name="$2"
  local live_url="$3"
  echo "=== Building & deploying ${app_name} (${live_url}) ==="
  (
    cd "$WEB_ROOT"
    VITE_ROUTE_MODE=hosted VITE_API_URL="$API_URL" VITE_REALTIME_URL="$REALTIME_URL" \
      run_pnpm --filter "@zkpay/${app_name}" build
  )
  (
    cd "${WEB_ROOT}/apps/${app_name}"
    WRANGLER_HIDE_BANNER=true npx --yes "$WRANGLER_PKG" pages deploy dist \
      --project-name="$project_name" \
      --branch=main \
      --profile "$WRANGLER_PROFILE"
  )
  curl --fail --silent --show-error --max-time 15 -I "$live_url" | grep -iE '^(HTTP/|strict-transport-security:|content-security-policy:)'
}

(cd "$WEB_ROOT" && run_pnpm check:security)

case "$TARGET" in
  realtime)
    deploy_realtime
    ;;
  pay)
    deploy_pages_app pay zkpay-pay "$PAY_URL"
    ;;
  dashboard)
    deploy_pages_app dashboard zkpay-dashboard "$DASHBOARD_URL"
    ;;
  all)
    deploy_realtime
    deploy_pages_app pay zkpay-pay "$PAY_URL"
    deploy_pages_app dashboard zkpay-dashboard "$DASHBOARD_URL"
    ;;
esac

echo "OK: Cloudflare edge deployment complete (${TARGET})"
