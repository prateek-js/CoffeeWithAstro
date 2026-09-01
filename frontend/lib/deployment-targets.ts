/**
 * Static deploy-target metadata for the admin Deployment Hub (Task 41).
 *
 * Content is derived from the root README's deployment section and
 * `admin/DEPLOYMENT.md` (reference scaffold). Links are dashboards only —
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
    platform: "Railway",
    dashboardUrl: "https://railway.com/dashboard",
    envVars: [
      "DATABASE_URL (asyncpg)",
      "EPHE_PATH",
      "ALLOWED_ORIGINS",
      "SECRET_KEY (= AUTH_SECRET)",
      "GEMINI_API_KEY (optional)",
      "GEMINI_MODEL",
    ],
    checklist: [
      "Root directory: backend/",
      "Builds via backend/Dockerfile (railway.toml)",
      "Ephemeris downloaded during Docker build",
      "Healthcheck: GET /health → {\"status\": \"ok\"}",
    ],
  },
  {
    name: "Frontend (Next.js)",
    platform: "Vercel",
    dashboardUrl: "https://vercel.com/dashboard",
    envVars: [
      "DATABASE_URL",
      "AUTH_SECRET",
      "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET",
      "ADMIN_EMAIL",
      "NEXT_PUBLIC_API_URL (Railway URL)",
    ],
    checklist: [
      "vercel.json pins rootDirectory=frontend",
      "OAuth callback: /api/auth/callback/google",
      "Add Vercel origins to ALLOWED_ORIGINS",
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
