/**
 * Static deploy-target metadata for the admin Deployment Hub (Task 41).
 *
 * Content is derived from the root README's deployment section and
 * `deploy/gcp/README.md` (the Cloud Run runbook). Links are dashboards only —
 * no API endpoints, no credentials.
 */
export interface DeployTarget {
  name: string;
  platform: string;
  dashboardUrl: string;
  envVars: string[];
  checklist: string[];
}

export const DEPLOY_TARGETS: DeployTarget[] = [
  {
    name: "Backend (FastAPI)",
    platform: "Cloud Run — cwa-backend (Railway still live in parallel)",
    dashboardUrl: "https://console.cloud.google.com/run",
    envVars: [
      "DATABASE_URL (asyncpg — secret cwa-database-url-async)",
      "EPHE_PATH",
      "ALLOWED_ORIGINS",
      "SECRET_KEY (= AUTH_SECRET, secret cwa-auth-secret)",
      "AGENT_TOKEN_SECRET (secret cwa-agent-token-secret; must differ from SECRET_KEY)",
      "GEMINI_API_KEY (optional)",
      "GEMINI_MODEL / GEMINI_PREMIUM_MODEL",
    ],
    checklist: [
      "Deploy: ./deploy/gcp/deploy.sh backend",
      "Builds via backend/Dockerfile in Cloud Build",
      "Ephemeris downloaded during Docker build",
      "Healthcheck: GET /health → {\"status\": \"ok\"}",
      "Public by design (Expo app calls it directly); auth is the JWT check",
      "Railway auto-deploys the same commit on push to main",
    ],
  },
  {
    name: "Frontend (Next.js)",
    platform: "Cloud Run — cwa-frontend (Vercel still live in parallel)",
    dashboardUrl: "https://console.cloud.google.com/run",
    envVars: [
      "DATABASE_URL (Prisma — secret cwa-database-url)",
      "AUTH_SECRET / AGENT_TOKEN_SECRET / AUTH_GOOGLE_SECRET (secrets)",
      "AUTH_GOOGLE_ID, ADMIN_EMAIL, ADMIN_UI_USERNAME",
      "AUTH_TRUST_HOST=true (required off Vercel)",
      "NEXT_PUBLIC_API_URL (backend run.app URL, baked at build time)",
    ],
    checklist: [
      "Deploy: ./deploy/gcp/deploy.sh frontend (rebuilds when backend URL changes)",
      "Standalone output via next.config.ts + frontend/Dockerfile (skipped when VERCEL is set)",
      "OAuth callback: /api/auth/callback/google on the run.app origin",
      "Add the frontend origin to the backend's ALLOWED_ORIGINS",
      "Vercel auto-deploys on push to main; Cloud Run only on deploy.sh",
    ],
  },
  {
    name: "Mobile (Expo)",
    platform: "EAS Build",
    dashboardUrl: "https://expo.dev/dashboard",
    envVars: [
      "EXPO_PUBLIC_WEB_API_URL",
      "EXPO_PUBLIC_FASTAPI_URL",
      "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID",
      "EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID",
      "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID",
    ],
    checklist: [
      "eas login, then eas build --platform all",
      "Android .aab → Play Store; iOS .ipa → TestFlight",
      "Point EXPO_PUBLIC_* at deployed URLs",
    ],
  },
];
