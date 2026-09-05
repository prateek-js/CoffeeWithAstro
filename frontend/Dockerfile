# Next.js image for Cloud Run.
#
# Three stages: install → build → minimal runtime. The runtime stage carries
# only Next's `standalone` output (see `output: "standalone"` in
# next.config.ts), so it ships the traced subset of node_modules rather than
# the full ~500 MB dev tree.
#
# Build it in the cloud (no local Docker daemon needed):
#   gcloud run deploy cwa-frontend --source frontend --region asia-south1
# See deploy/gcp/README.md for the full deploy, including the build args below.

# ---------------------------------------------------------------------------
# deps — install node_modules once, cached until the lockfile changes
# ---------------------------------------------------------------------------
# Node 22 (current LTS) rather than the 20.x used in local dev: Node 20 went
# end-of-life in April 2026 and stopped receiving security patches. Next 15,
# React 19 and Prisma 7 all support 22. Switch these three tags back to
# node:20-alpine if strict parity with a local 20.x matters more.
FROM node:22-alpine AS deps
WORKDIR /app

# `postinstall` runs `prisma generate`, so the schema and prisma.config.ts
# must be present before `npm ci` — not just package.json/package-lock.json.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma

# prisma.config.ts reads process.env.DATABASE_URL. `prisma generate` never
# connects to the database, so any syntactically valid URL works here.
ENV DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"

RUN npm ci

# ---------------------------------------------------------------------------
# builder — `next build`
# ---------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Regenerate the Prisma client: the generator writes to app/generated/prisma
# (schema.prisma's `output`), which lives outside node_modules and therefore
# is not carried over by the COPY above. .dockerignore also excludes it from
# the build context, so this stage is the only place it exists.
RUN npx prisma generate

# lib/prisma.ts throws at module scope when DATABASE_URL is unset, and
# app/layout.tsx imports it — so every route needs the variable *present*
# during `next build`. Nothing queries the database at build time (the root
# layout awaits `auth()`, which reads cookies and forces every route into
# dynamic rendering), so a placeholder is sufficient. The real URL is injected
# at runtime from Secret Manager.
ARG DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder"
ENV DATABASE_URL=$DATABASE_URL

# NEXT_PUBLIC_-prefixed variables are inlined by the bundler at build time, so
# this one cannot be changed by a later `gcloud run services update` — it must
# be the real backend URL here. Deploy the backend first and pass its URL in
# (deploy/gcp/deploy.sh does this ordering for you). It is also set at runtime
# in deploy.sh, which covers any reference the bundler leaves un-inlined.
ARG NEXT_PUBLIC_API_URL="http://localhost:8000"
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------------------------------------------------------------------------
# runner — production image
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup -g 1001 -S nodejs && adduser -S -u 1001 -G nodejs nextjs

# `standalone` deliberately excludes public/ and .next/static — they must be
# copied alongside it or every asset 404s.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

# Cloud Run injects PORT (8080 by default); server.js reads PORT and HOSTNAME.
# HOSTNAME must be 0.0.0.0 — binding to localhost makes the container
# unreachable and the revision fails its startup probe.
ENV PORT=8080
ENV HOSTNAME=0.0.0.0
EXPOSE 8080

# NOTE: if raster images are ever passed to next/image, add `sharp` here —
# Next's production image optimizer requires it. The current public/ assets
# are SVGs, which the optimizer passes through untouched.
CMD ["node", "server.js"]
