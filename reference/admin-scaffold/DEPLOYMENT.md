# CoffeeWithAstro Deployment Guide

This guide covers deploying all three tiers of the **CoffeeWithAstro** project:
1. **Backend**: Python FastAPI Vedic/KP computation microservice (Railway / Google Cloud Run / Docker)
2. **Frontend**: Next.js / React full-stack application (Vercel / Cloud Run)
3. **Mobile**: React Native Expo iOS & Android app (EAS Build / Play Store / App Store)

---

## 1. Backend Microservice Deployment (FastAPI + Swiss Ephemeris)

### Deploying to Railway
1. Fork or push `CoffeeWithAstro` to GitHub.
2. In Railway Dashboard, select **New Project** → **Deploy from GitHub repo**.
3. Set the **Root Directory** to `/backend`.
4. Configure Environment Variables:
   - `PORT`: `8000`
   - `EPHE_PATH`: `/app/ephe`
   - `DATABASE_URL`: `postgresql+asyncpg://<user>:<password>@<host>:<port>/<dbname>`
   - `ALLOWED_ORIGINS`: `https://your-frontend-domain.com,http://localhost:3000`
5. Railway will automatically build via `backend/Dockerfile` and `backend/railway.toml`.

### Deploying to Google Cloud Run
```bash
cd backend
gcloud builds submit --tag gcr.io/[PROJECT_ID]/coffeewithastro-backend
gcloud run deploy coffeewithastro-backend \
  --image gcr.io/[PROJECT_ID]/coffeewithastro-backend \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="PORT=8000,EPHE_PATH=/app/ephe"
```

---

## 2. Frontend Deployment (Next.js & React)

### Deploying to Vercel
1. In Vercel, import the repository and choose the `frontend` or `frontend_source` directory.
2. Set Environment Variables:
   - `DATABASE_URL`: `postgres://...`
   - `FASTAPI_BACKEND_URL`: `https://your-fastapi-backend.railway.app`
   - `NEXTAUTH_SECRET`: `[GENERATE_RANDOM_SECRET]`
   - `NEXTAUTH_URL`: `https://your-domain.vercel.app`
   - `AUTH_GOOGLE_ID` & `AUTH_GOOGLE_SECRET`: Google OAuth credentials
3. Deploy!

---

## 3. Mobile App Deployment (React Native / Expo)

### EAS Build (Android APK & iOS IPA)
```bash
cd mobile
npm install -g eas-cli
eas login
eas build --platform all --profile production
```
- **Android**: Produces `.aab` for Google Play Store upload or standalone `.apk` for direct distribution.
- **iOS**: Produces `.ipa` archive signed for TestFlight and Apple App Store distribution.

---

## 4. Local Full-Stack with Docker Compose
To run all services with one command:
```bash
docker-compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- PostgreSQL: `localhost:5432`
