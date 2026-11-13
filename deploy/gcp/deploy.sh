#!/usr/bin/env bash
# Build and deploy both services to Cloud Run. Idempotent — re-run to ship a
# new revision. Run deploy/gcp/bootstrap.sh once before the first deploy.
#
#   ./deploy/gcp/deploy.sh                 # both services
#   ./deploy/gcp/deploy.sh backend         # backend only
#   ./deploy/gcp/deploy.sh frontend        # frontend only (reuses backend URL)
#
# Order matters: Next.js inlines NEXT_PUBLIC_API_URL at build time, so the
# backend must be deployed (and its URL known) before the frontend is built.
set -euo pipefail

cd "$(dirname "$0")/../.."   # repo root
CONFIG="deploy/gcp/config.env"
[[ -f "$CONFIG" ]] || { echo "Missing $CONFIG — copy config.env.example and fill it in." >&2; exit 1; }
# shellcheck disable=SC1090
set -a; source "$CONFIG"; set +a

: "${PROJECT_ID:?set PROJECT_ID in $CONFIG}"
# Required by the app at runtime (README env table). Checked here so a missing
# line in config.env fails with this message instead of a bash unbound error
# midway through a deploy.
: "${ADMIN_EMAIL:?set ADMIN_EMAIL in $CONFIG}"
: "${AUTH_GOOGLE_ID:?set AUTH_GOOGLE_ID in $CONFIG}"
: "${ADMIN_UI_USERNAME:?set ADMIN_UI_USERNAME in $CONFIG}"
REGION="${REGION:-asia-south1}"
REPO="${REPO:-cwa}"
BACKEND_SERVICE="${BACKEND_SERVICE:-cwa-backend}"
FRONTEND_SERVICE="${FRONTEND_SERVICE:-cwa-frontend}"
RUN_SA="${RUN_SA_NAME:-cwa-run}@${PROJECT_ID}.iam.gserviceaccount.com"
MAX_INSTANCES="${MAX_INSTANCES:-3}"
REGISTRY="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}"
TAG="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)-$(date +%Y%m%d%H%M%S)"

TARGET="${1:-all}"
gcloud config set project "$PROJECT_ID" >/dev/null

# Joins its arguments with $1. Returns 0 on an empty list rather than tripping
# `set -e` through the empty-$@ path.
join_by() {
  local d="$1"; shift
  [[ $# -gt 0 ]] || return 0
  printf '%s' "$1"; shift
  [[ $# -eq 0 ]] || printf '%s' "${@/#/$d}"
  return 0
}
service_url() { gcloud run services describe "$1" --region "$REGION" --format='value(status.url)' 2>/dev/null || true; }
secret_exists() { gcloud secrets describe "$1" >/dev/null 2>&1; }

FRONTEND_URL="$(service_url "$FRONTEND_SERVICE")"
BACKEND_URL="$(service_url "$BACKEND_SERVICE")"

# ---------------------------------------------------------------------------
# Backend
# ---------------------------------------------------------------------------
if [[ "$TARGET" == "all" || "$TARGET" == "backend" ]]; then
  IMAGE="${REGISTRY}/backend:${TAG}"
  echo "==> Building backend → $IMAGE"
  gcloud builds submit backend \
    --config deploy/gcp/cloudbuild.backend.yaml \
    --substitutions="_IMAGE=${IMAGE}"

  origins="$(join_by ',' ${FRONTEND_URL:+"$FRONTEND_URL"} ${EXTRA_ALLOWED_ORIGINS:+"$EXTRA_ALLOWED_ORIGINS"})"
  env_vars=(
    "EPHE_PATH=./ephe"
    # First-ever deploy: no frontend URL exists yet, so CORS temporarily allows
    # only local dev. The frontend step below reconciles this.
    "ALLOWED_ORIGINS=${origins:-http://localhost:3000}"
    "GEMINI_MODEL=${GEMINI_MODEL:-gemini-3.5-flash-lite}"
    "GEMINI_PREMIUM_MODEL=${GEMINI_PREMIUM_MODEL:-gemini-3.1-pro-preview}"
  )
  # SECRET_KEY reads the same secret as the frontend's AUTH_SECRET — the JWT
  # signing key must be byte-identical on both sides (docs/bugs.md BUG-002).
  # AGENT_TOKEN_SECRET (TASK-053) must differ from SECRET_KEY; the backend
  # refuses to boot in a deployment where they are equal.
  secrets=(
    "SECRET_KEY=cwa-auth-secret:latest"
    "AGENT_TOKEN_SECRET=cwa-agent-token-secret:latest"
    "DATABASE_URL=cwa-database-url-async:latest"
  )
  if secret_exists cwa-gemini-api-key; then
    secrets+=("GEMINI_API_KEY=cwa-gemini-api-key:latest")
  fi

  echo "==> Deploying $BACKEND_SERVICE"
  # --allow-unauthenticated: the Expo app calls this service directly, so it
  # cannot sit behind Cloud Run IAM. Authorization is enforced in-app by the
  # shared-secret JWT check on Authorization: Bearer headers.
  gcloud run deploy "$BACKEND_SERVICE" \
    --image "$IMAGE" --region "$REGION" --platform managed \
    --service-account "$RUN_SA" \
    --allow-unauthenticated \
    --memory 512Mi --cpu 1 --min-instances 0 --max-instances "$MAX_INSTANCES" \
    --set-env-vars "^|^$(join_by '|' "${env_vars[@]}")" \
    --set-secrets "$(join_by ',' "${secrets[@]}")"

  BACKEND_URL="$(service_url "$BACKEND_SERVICE")"
  echo "    backend: $BACKEND_URL"
fi

# ---------------------------------------------------------------------------
# Frontend
# ---------------------------------------------------------------------------
if [[ "$TARGET" == "all" || "$TARGET" == "frontend" ]]; then
  [[ -n "$BACKEND_URL" ]] || { echo "Backend URL unknown — deploy the backend first." >&2; exit 1; }
  IMAGE="${REGISTRY}/frontend:${TAG}"
  echo "==> Building frontend → $IMAGE (NEXT_PUBLIC_API_URL=$BACKEND_URL)"
  gcloud builds submit frontend \
    --config deploy/gcp/cloudbuild.frontend.yaml \
    --substitutions="_IMAGE=${IMAGE},_API_URL=${BACKEND_URL}"

  env_vars=(
    "NEXT_PUBLIC_API_URL=${BACKEND_URL}"
    "ADMIN_EMAIL=${ADMIN_EMAIL}"
    "AUTH_GOOGLE_ID=${AUTH_GOOGLE_ID}"
    "ADMIN_UI_USERNAME=${ADMIN_UI_USERNAME}"
    # Auth.js v5 refuses to build callback URLs from an untrusted Host header
    # unless it detects Vercel or is told to trust the proxy. Without this,
    # every sign-in fails with UntrustedHost on Cloud Run.
    "AUTH_TRUST_HOST=true"
  )
  if [[ -n "${AUTH_GOOGLE_IOS_CLIENT_ID:-}" ]]; then
    env_vars+=("AUTH_GOOGLE_IOS_CLIENT_ID=${AUTH_GOOGLE_IOS_CLIENT_ID}")
  fi
  if [[ -n "${AUTH_GOOGLE_ANDROID_CLIENT_ID:-}" ]]; then
    env_vars+=("AUTH_GOOGLE_ANDROID_CLIENT_ID=${AUTH_GOOGLE_ANDROID_CLIENT_ID}")
  fi

  secrets=(
    "AUTH_SECRET=cwa-auth-secret:latest"
    "AGENT_TOKEN_SECRET=cwa-agent-token-secret:latest"
    "AUTH_GOOGLE_SECRET=cwa-google-client-secret:latest"
    "DATABASE_URL=cwa-database-url:latest"
    "ADMIN_UI_PASSWORD_HASH=cwa-admin-ui-password-hash:latest"
  )

  echo "==> Deploying $FRONTEND_SERVICE"
  gcloud run deploy "$FRONTEND_SERVICE" \
    --image "$IMAGE" --region "$REGION" --platform managed \
    --service-account "$RUN_SA" \
    --allow-unauthenticated \
    --memory 512Mi --cpu 1 --min-instances 0 --max-instances "$MAX_INSTANCES" \
    --set-env-vars "^|^$(join_by '|' "${env_vars[@]}")" \
    --set-secrets "$(join_by ',' "${secrets[@]}")"

  NEW_FRONTEND_URL="$(service_url "$FRONTEND_SERVICE")"
  echo "    frontend: $NEW_FRONTEND_URL"

  # First deploy only: the backend was configured before this URL existed.
  if [[ "$NEW_FRONTEND_URL" != "$FRONTEND_URL" ]]; then
    origins="$(join_by ',' "$NEW_FRONTEND_URL" ${EXTRA_ALLOWED_ORIGINS:+"$EXTRA_ALLOWED_ORIGINS"})"
    echo "==> Updating backend ALLOWED_ORIGINS=$origins"
    gcloud run services update "$BACKEND_SERVICE" --region "$REGION" \
      --update-env-vars "^|^ALLOWED_ORIGINS=${origins}"
  fi
  FRONTEND_URL="$NEW_FRONTEND_URL"
fi

cat <<EOF

Deployed.
  frontend  ${FRONTEND_URL:-(not deployed)}
  backend   ${BACKEND_URL:-(not deployed)}

Remaining manual steps (see deploy/gcp/README.md):
  1. Add ${FRONTEND_URL}/api/auth/callback/google to the OAuth web client's
     authorized redirect URIs, and ${FRONTEND_URL} to authorized origins.
  2. Apply migrations if the schema changed:
     cd frontend && DATABASE_URL='<prod url>' npx prisma migrate deploy
  3. Smoke test:  curl ${BACKEND_URL}/health
EOF
