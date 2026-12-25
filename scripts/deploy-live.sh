#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-all}"
case "$TARGET" in
  pay|dashboard|docs|homepage|realtime|all) ;;
  *)
    echo "Usage: $0 [pay|dashboard|docs|homepage|realtime|all]" >&2
    exit 2
    ;;
esac

REPO="${GITHUB_REPO:-zkpaycc/web}"
WRANGLER_PROFILE="${WRANGLER_PROFILE:-zkpay}"
WRANGLER_PKG="${WRANGLER_PKG:-wrangler@4.176.2}"
ROOT_DOMAIN="${ROOT_DOMAIN:-zkpay.cc}"
API_URL="${VITE_API_URL:-https://api.${ROOT_DOMAIN}}"
REALTIME_URL="${VITE_REALTIME_URL:-https://rt.${ROOT_DOMAIN}}"
PAY_URL="${PAY_URL:-https://pay.${ROOT_DOMAIN}}"
DASHBOARD_URL="${DASHBOARD_URL:-https://app.${ROOT_DOMAIN}}"
DOCS_URL="${DOCS_URL:-https://docs.${ROOT_DOMAIN}}"
HOMEPAGE_URL="${HOMEPAGE_URL:-https://zkpay-homepage.pages.dev}"
export CLOUDSDK_CONFIG="${CLOUDSDK_CONFIG:-$HOME/.config/gcloud-zkpay}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
WEB_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd -P)"

cd "$WEB_ROOT"

for cmd in git gh pnpm npx curl node; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Required command '${cmd}' not found in PATH." >&2
    exit 1
  fi
done

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$BRANCH" != "main" ]; then
  echo "ERROR: Switch to 'main' before deploying (current branch: ${BRANCH})." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "ERROR: Working tree is dirty; commit or stash changes before deploying." >&2
  exit 1
fi

git fetch --quiet --tags origin main
COMMIT_SHA="$(git rev-parse HEAD)"
ORIGIN_SHA="$(git rev-parse origin/main)"
if [ "$COMMIT_SHA" != "$ORIGIN_SHA" ]; then
  echo "ERROR: Local main (${COMMIT_SHA:0:12}) does not match origin/main (${ORIGIN_SHA:0:12}). Pull or push first." >&2
  exit 1
fi

echo "Verifying passing CI (ci.yml) on ${COMMIT_SHA:0:12}..."
CI_OK="$(gh api "repos/${REPO}/actions/workflows/ci.yml/runs?head_sha=${COMMIT_SHA}&status=completed" \
  --jq '[.workflow_runs[] | select(.conclusion == "success")] | length')"
if [ "${CI_OK:-0}" -lt 1 ]; then
  echo "ERROR: CI workflow (ci.yml) has no passing run on ${COMMIT_SHA:0:12}." >&2
  exit 1
fi

if ! WRANGLER_HIDE_BANNER=true npx --yes "$WRANGLER_PKG" auth token --profile "$WRANGLER_PROFILE" >/dev/null 2>&1; then
  echo "ERROR: Cloudflare profile '${WRANGLER_PROFILE}' is not authenticated. Run: npx ${WRANGLER_PKG} auth create ${WRANGLER_PROFILE}" >&2
  exit 1
fi

push_account_email() {
  local project
  project="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}" || return 1
  gcloud iam service-accounts describe "zkpay-worker@${project}.iam.gserviceaccount.com" --project="$project" --format='value(email)'
}

if [ "$TARGET" = "realtime" ] || [ "$TARGET" = "all" ]; then
  PUSH_ACCOUNT_EMAIL="${REALTIME_OIDC_ALLOWED_EMAIL:-$(push_account_email || true)}"
  if [[ ! "$PUSH_ACCOUNT_EMAIL" =~ ^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$ ]]; then
    echo "ERROR: Cannot confirm the service account that pushes to the realtime Worker (got '${PUSH_ACCOUNT_EMAIL}'). Check the gcloud login and its project, and that Terraform has created zkpay-worker." >&2
    exit 1
  fi
  echo "The realtime Worker will accept pushes from ${PUSH_ACCOUNT_EMAIL}"
fi

BASE_VERSION="v2.0.$(date -u +%Y%m%d)-${COMMIT_SHA:0:12}"

next_version() {
  local version="$BASE_VERSION" seq=1
  while git rev-parse -q --verify "refs/tags/deploy/$1/${version}" >/dev/null; do
    seq=$((seq + 1))
    version="${BASE_VERSION}-${seq}"
  done
  printf '%s' "$version"
}

verify_live_version() {
  local url="$1"
  local expected="$2"
  local body="" live_ver=""
  for _ in $(seq 1 15); do
    body="$(curl --fail --silent --show-error --max-time 15 "$url" || true)"
    live_ver="$(printf '%s' "$body" | node -e 'try { const d = JSON.parse(require("fs").readFileSync(0, "utf8")); process.stdout.write(String(d.version ?? "")); } catch {}')"
    if [ "$live_ver" = "$expected" ]; then
      echo "Verified live ${url} -> ${body}"
      return 0
    fi
    sleep 2
  done
  echo "ERROR: Live version mismatch at ${url}: expected '${expected}', got '${live_ver}'" >&2
  exit 1
}

verify_live_headers() {
  local url="$1" headers name
  headers="$(curl --fail --silent --show-error --max-time 15 --retry 5 --retry-all-errors -I "$url")"
  for name in strict-transport-security content-security-policy; do
    if ! grep -i "^${name}:" <<<"$headers"; then
      echo "ERROR: ${url} is live, but answers without a ${name} header" >&2
      exit 1
    fi
  done
}

deploy_realtime() {
  echo "=== Verifying & deploying zkpay-realtime (${REALTIME_URL}, ${VERSION}) ==="
  (cd "$WEB_ROOT" && pnpm --filter @zkpay/realtime typecheck)
  (cd "$WEB_ROOT" && pnpm exec vitest run apps/realtime/src/index.test.ts)
  (
    cd "${WEB_ROOT}/apps/realtime"
    WRANGLER_HIDE_BANNER=true npx --yes "$WRANGLER_PKG" deploy \
      --profile "$WRANGLER_PROFILE" \
      --var "REALTIME_VERSION:${VERSION}" \
      --var "REALTIME_OIDC_AUDIENCE:${REALTIME_URL}" \
      --var "REALTIME_OIDC_ALLOWED_EMAIL:${PUSH_ACCOUNT_EMAIL}"
  )
  verify_live_version "${REALTIME_URL}/healthz" "$VERSION"
}

deploy_pages_app() {
  local app_name="$1"
  local project_name="$2"
  local live_url="$3"
  echo "=== Building & deploying ${app_name} (${live_url}, ${VERSION}) ==="
  (
    cd "$WEB_ROOT"
    VITE_ROUTE_MODE=hosted VITE_API_URL="$API_URL" VITE_REALTIME_URL="$REALTIME_URL" VITE_PAY_HOST="${PAY_URL#https://}" \
      pnpm --filter "@zkpay/${app_name}" build
  )
  printf '{"app":"%s","version":"%s","commit":"%s","deployedAt":"%s"}\n' \
    "$app_name" "$VERSION" "${COMMIT_SHA:0:12}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    > "${WEB_ROOT}/apps/${app_name}/dist/version.json"
  (
    cd "${WEB_ROOT}/apps/${app_name}"
    WRANGLER_HIDE_BANNER=true npx --yes "$WRANGLER_PKG" pages deploy dist \
      --project-name="$project_name" \
      --branch=main \
      --profile "$WRANGLER_PROFILE"
  )
  verify_live_version "${live_url}/version.json" "$VERSION"
}

record_git_and_github_deploy() {
  local target="$1" env_url="$2"
  local tag="deploy/${target}/${VERSION}"

  git tag -s "$tag" "$COMMIT_SHA" -m "Deploy web (${target}) ${VERSION} to ${env_url}"
  git push origin "refs/tags/${tag}"
  echo "Signed and pushed git tag: ${tag}"

  local deploy_id
  deploy_id="$(
    printf '{"ref":"%s","environment":"production","auto_merge":false,"required_contexts":[],"description":"Deploy web (%s) %s"}' \
      "$COMMIT_SHA" "$target" "$VERSION" \
    | gh api "repos/${REPO}/deployments" --method POST --input - --jq '.id'
  )"
  printf '{"state":"success","environment_url":"%s","description":"Live (%s): %s"}' \
    "$env_url" "$target" "$VERSION" \
  | gh api "repos/${REPO}/deployments/${deploy_id}/statuses" --method POST --input - >/dev/null
  echo "Recorded GitHub production deployment #${deploy_id} (${VERSION})"
}

deploy_and_record() {
  local target="$1" live_url
  VERSION="$(next_version "$target")"
  case "$target" in
    realtime) live_url="$REALTIME_URL"; deploy_realtime ;;
    pay) live_url="$PAY_URL"; deploy_pages_app pay zkpay-pay "$live_url" ;;
    dashboard) live_url="$DASHBOARD_URL"; deploy_pages_app dashboard zkpay-dashboard "$live_url" ;;
    docs) live_url="$DOCS_URL"; deploy_pages_app docs zkpay-docs "$live_url" ;;
    homepage) live_url="$HOMEPAGE_URL"; deploy_pages_app homepage zkpay-homepage "$live_url" ;;
  esac
  record_git_and_github_deploy "$target" "$live_url"
  if [ "$target" != "realtime" ]; then
    verify_live_headers "$live_url"
  fi
  echo "OK: Deployed and verified web (${target}) ${VERSION}"
}

(cd "$WEB_ROOT" && pnpm check:security)

if [ "$TARGET" = "all" ]; then
  for target in realtime pay dashboard docs homepage; do
    deploy_and_record "$target"
  done
else
  deploy_and_record "$TARGET"
fi
