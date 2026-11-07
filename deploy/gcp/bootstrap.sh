#!/usr/bin/env bash
# One-time GCP project setup for CoffeeWithAstro: APIs, Artifact Registry, a
# least-privilege runtime service account, and Secret Manager secrets.
#
# Safe to re-run: every step is idempotent. Existing secret values are left
# alone unless FORCE_SECRET_UPDATE=1, in which case a new version is added.
#
#   ./deploy/gcp/bootstrap.sh                          # settings from config.env
#   PROJECT_ID=my-project ./deploy/gcp/bootstrap.sh    # or override per run
#
# Non-secret settings come from deploy/gcp/config.env — the same file deploy.sh
# reads, so the two cannot drift. (They used to be duplicated here: a REGION or
# REPO changed in config.env would have had this script create the Artifact
# Registry repo somewhere deploy.sh never looks.) Explicit environment variables
# still win over the file. Secrets are never read from config.env: they are
# taken from the environment when set, and prompted for otherwise.
set -euo pipefail

cd "$(dirname "$0")/../.."   # repo root, so the config path below resolves
CONFIG="deploy/gcp/config.env"

# Snapshot anything already exported, because `set -a; source` would otherwise
# let the file silently override an explicit `PROJECT_ID=… ./bootstrap.sh`.
_env_PROJECT_ID="${PROJECT_ID:-}"
_env_REGION="${REGION:-}"
_env_REPO="${REPO:-}"
_env_RUN_SA_NAME="${RUN_SA_NAME:-}"

if [[ -f "$CONFIG" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$CONFIG"; set +a
else
  echo "Note: $CONFIG not found — using environment and built-in defaults." >&2
fi

PROJECT_ID="${_env_PROJECT_ID:-${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}}"
REGION="${_env_REGION:-${REGION:-asia-south1}}"
REPO="${_env_REPO:-${REPO:-cwa}}"
RUN_SA_NAME="${_env_RUN_SA_NAME:-${RUN_SA_NAME:-cwa-run}}"

if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "PROJECT_ID is not set and no gcloud default project is configured." >&2
  echo "  PROJECT_ID=my-project $0" >&2
  exit 1
fi

RUN_SA="${RUN_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID" >/dev/null

echo "==> Project: $PROJECT_ID   Region: $REGION"

echo "==> Enabling APIs (no-op if already enabled)"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com

echo "==> Artifact Registry repo '$REPO'"
gcloud artifacts repositories describe "$REPO" --location "$REGION" >/dev/null 2>&1 ||
  gcloud artifacts repositories create "$REPO" \
    --repository-format=docker --location "$REGION" \
    --description="CoffeeWithAstro container images"

echo "==> Runtime service account '$RUN_SA_NAME'"
gcloud iam service-accounts describe "$RUN_SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$RUN_SA_NAME" \
    --display-name="CoffeeWithAstro Cloud Run runtime"

# Cloud Build's default builder identity is the Compute Engine default service
# account; without the builds.builder role, `gcloud builds submit` fails with a
# permissions error on projects created after mid-2024.
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
BUILD_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
echo "==> Granting Cloud Build role to $BUILD_SA"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${BUILD_SA}" \
  --role="roles/cloudbuild.builds.builder" --condition=None >/dev/null

# ---------------------------------------------------------------------------
# Secrets
# ---------------------------------------------------------------------------

# printf '%s' — never echo, and never a heredoc: a trailing newline becomes part
# of the secret payload. AUTH_SECRET (frontend) and SECRET_KEY (backend) must be
# byte-identical or every authenticated request 401s (docs/bugs.md BUG-002).
ensure_secret() {
  local name="$1" value="$2"
  if gcloud secrets describe "$name" >/dev/null 2>&1; then
    if [[ "${FORCE_SECRET_UPDATE:-0}" == "1" ]]; then
      printf '%s' "$value" | gcloud secrets versions add "$name" --data-file=- >/dev/null
      echo "    $name: new version added"
    else
      echo "    $name: exists, left unchanged (FORCE_SECRET_UPDATE=1 to replace)"
      return 0
    fi
  else
    printf '%s' "$value" | gcloud secrets create "$name" \
      --replication-policy=automatic --data-file=- >/dev/null
    echo "    $name: created"
  fi
  gcloud secrets add-iam-policy-binding "$name" \
    --member="serviceAccount:${RUN_SA}" \
    --role="roles/secretmanager.secretAccessor" >/dev/null
}

prompt() {
  local var="$1" msg="$2" current="${!1:-}"
  if [[ -z "$current" ]]; then
    read -rsp "  $msg: " current
    echo
    printf -v "$var" '%s' "$current"
  fi
}

# asyncpg (backend) cannot parse Prisma-only query parameters such as
# ?schema=public, so the query string is dropped for the backend's copy of the
# URL. asyncpg negotiates TLS on its own (ssl=prefer), so losing sslmode is fine
# for managed Postgres.
derive_async_url() {
  local url="$1"
  url="${url#postgres://}"; url="${url#postgresql://}"; url="${url#postgresql+asyncpg://}"
  url="${url%%\?*}"
  printf 'postgresql+asyncpg://%s' "$url"
}

echo "==> Secrets (input is hidden)"
prompt AUTH_SECRET             "AUTH_SECRET (npx auth secret; shared with backend SECRET_KEY)"
prompt AGENT_TOKEN_SECRET      "AGENT_TOKEN_SECRET (agent-token signing key; must differ from AUTH_SECRET)"
prompt AUTH_GOOGLE_SECRET      "AUTH_GOOGLE_SECRET (Google OAuth client secret)"
prompt DATABASE_URL            "DATABASE_URL (Prisma form, postgresql://…)"
prompt ADMIN_UI_PASSWORD_HASH  "ADMIN_UI_PASSWORD_HASH (bcrypt hash, not a password)"
prompt GEMINI_API_KEY          "GEMINI_API_KEY (blank = deterministic local fallback)"

DATABASE_URL_ASYNC="${DATABASE_URL_ASYNC:-$(derive_async_url "$DATABASE_URL")}"

ensure_secret cwa-auth-secret            "$AUTH_SECRET"
ensure_secret cwa-agent-token-secret     "$AGENT_TOKEN_SECRET"
ensure_secret cwa-google-client-secret   "$AUTH_GOOGLE_SECRET"
ensure_secret cwa-database-url           "$DATABASE_URL"
ensure_secret cwa-database-url-async     "$DATABASE_URL_ASYNC"
ensure_secret cwa-admin-ui-password-hash "$ADMIN_UI_PASSWORD_HASH"

# Secret Manager rejects an empty payload, so with no key we simply don't create
# the secret — deploy.sh then omits GEMINI_API_KEY entirely and the backend's
# AI provider uses its deterministic local fallback (app/config.py default "").
if [[ -n "${GEMINI_API_KEY:-}" ]]; then
  ensure_secret cwa-gemini-api-key "$GEMINI_API_KEY"
else
  echo "    cwa-gemini-api-key: skipped (no key given — AI falls back to canned responses)"
fi

echo
echo "Bootstrap complete. Next: ./deploy/gcp/deploy.sh"
