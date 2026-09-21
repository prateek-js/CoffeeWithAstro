# Implementation Plan: 3D Celestial Birth Chart Reader & Pay-Per-Chart Engine

> **🚨 CONSOLIDATION NOTICE FOR ALL AGENTS:**
> **DO NOT TRACK OR ADD TASKS HERE.**
> All engineering tasks across the CoffeeWithAstro repository have been consolidated into a single canonical source of truth:
> 👉 [`docs/tasks.md`](tasks.md)
>
> - **Web Implementation (Tasks 1.1–1.3, 2.1, 3.1–3.2, 4.1–4.2, 5.1)**: Shipped & Completed on Web; tracked in `docs/tasks.md` under **TASK-012 through TASK-018**.
> - **Mobile Implementation (Task 2.2 / Phase 5.2)**: Tracked as Open Task **TASK-019** in `docs/tasks.md`.
>
> This document is retained solely as architectural and mathematical background documentation. All future task updates and planning must occur directly in `docs/tasks.md`.

This document outlines the end-to-end technical specification and step-by-step implementation plan for adding an interactive **3D Celestial Birth Chart Reader** on both the web frontend (Next.js) and the mobile app (Expo React Native).

This feature is restricted to **Premium Subscribers** or available to **Free Tier Users** via a one-time charge (Pay-Per-Chart) model with configurable pricing and access durations (e.g., ₹499 for 6 months of access). It also includes a client-side high-fidelity **PDF Export Dossier** containing 2D high-res renderings of the 3D celestial geometry.

---

## 1. Architectural & Product Decisions

### 1.1 Monetization, Licensing & Access Control
We will implement a hybrid monetization system for the 3D Chart Viewer:
1. **Premium Subscribers**: Unlimited, lifetime access to 3D chart generation on any Kundli they own.
2. **Free Users (Pay-Per-Chart / A-La-Carte)**: Can purchase access to the 3D Viewer for a *specific* Kundli.
   - **Configurability**: Platform admins can configure the **Price (INR/USD)** and the **Access Duration (Days/Months)** through system environment variables and a global database configuration table.
   - **Default Terms**: ₹499 (INR) for 180 Days (6 Months) of active access.
   - **Expiry Mechanism**: Once purchased, a secure token/licensing payload is bound to the `(userId, kundliId)` combination. After the configurable duration (e.g., 6 months) passes:
     - Access is revoked.
     - An automated dashboard & mobile push notification is sent to the user 7 days before expiry.
     - The user is prompted to renew their 3D report or upgrade to the Premium subscription tier.

### 1.2 Technology Stack for 3D Graphics
*   **Web Frontend (Next.js)**:
    *   **Three.js** via **React Three Fiber (R3F)** & `@react-three/drei`.
    *   *Why?* React Three Fiber allows declarative component-driven 3D scene management that fits perfectly into the existing Next.js App Router and dynamic theme token synchronization.
*   **Mobile App (Expo React Native)**:
    *   **High-Fidelity Hybrid WebView Bridge** using a sandboxed local-assets HTML/JS page running raw Three.js, bridged with native PostMessage APIs.
    *   *Why?* Rendering complex 3D orbital shapes and glowing space particle shaders natively via Expo GL (`expo-gl` / `three`) often runs into heavy performance, rendering, and package dependency conflicts across iOS and Android engines. An optimized, hardware-accelerated WebView rendering a custom canvas ensures **100% feature and visual parity** with the web browser, runs at 60 FPS, and avoids complex native dependency failures.

### 1.3 3D Celestial Visualization Engine (Inspired by KaalDarshan)
The 3D Scene will render a virtual "Cosmic Coffee-Shop Astrolabe" containing:
1.  **The Celestial Sphere**: A wireframe/translucent outer grid shell mapping the 12 Zodiac Constellations in 3D coordinate space.
2.  **Planetary Orbits**: Glowing concentric rings indicating the planetary orbits around the center.
3.  **Active Planets**: Stylized 3D celestial bodies (shining spheres with personalized particle paths) orbiting on their respective degrees.
4.  **Vedic House Rays (Bhava Cusps)**: Thin glowing laser lines projecting from the central coordinate (representing the observer's birth location) outwards to split the celestial sphere into 12 distinct triangular spatial slices representing houses.
5.  **Interactive Camera Controls**: Fluid orbit controls letting users zoom in, pan, drag, and click on individual planets to reveal real Vedic placements, nakshatras, and active Mahadashas.

---

## 2. Database Schema Modifications (Prisma)

We will modify the Prisma database schema in `frontend/prisma/schema.prisma` to track configuration, single-chart purchases, and payment histories:

```prisma
// Global Platform configuration overrides
model PlatformConfig {
  id                    String   @id @default(cuid())
  key                   String   @unique // e.g., "3D_CHART_SINGLE_PRICE_INR"
  value                 String   // e.g., "499"
  description           String?
  updatedAt             DateTime @updatedAt
}

// Track Individual Pay-Per-Chart licenses for Free Users
model SingleChartPurchase {
  id          String   @id @default(cuid())
  userId      String
  kundliId    String
  amountPaid  Int      // Amount in lowest currency denomination (e.g. Paise for INR)
  currency    String   // e.g. "INR"
  purchasedAt DateTime @default(now())
  expiresAt   DateTime // purchasedAt + configured duration (e.g., 6 months)
  active      Boolean  @default(true)
  
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  kundli      Kundli   @relation(fields: [kundliId], references: [id], onDelete: Cascade)

  @@unique([userId, kundliId])
  @@index([expiresAt])
}

// Payment Transaction Log (Placeholder for Stripe/UPI gateway Integration)
model Transaction {
  id              String   @id @default(cuid())
  userId          String
  amount          Int
  currency        String
  status          String   // "PENDING", "SUCCESS", "FAILED"
  provider        String   // "STRIPE", "RAZORPAY", "SIMULATED"
  providerTxnId   String?  @unique
  metadata        Json?
  createdAt       DateTime @default(now())
  
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

*Note: The corresponding async models and migration definitions will also be added to the FastAPI SQLAlchemy layer (`backend/app/models/`)*.

---

## 3. End-to-End Task Breakdown

### Phase 1: Database Setup & Configuration API (Backend & DB) — [COMPLETED]

#### Task 1.1: Database Schema Expansion — [COMPLETED: TASK-012]
*   **Action**: Added `ThreeDChartConfig` and `ThreeDChartAccess` to Prisma schema and mirror SQLAlchemy models. Migrated and applied.
*   **Dependency**: None

#### Task 1.2: Seed Config & Purchase Check Helper — [COMPLETED: TASK-012 & TASK-013]
*   **Action**: Seeded default platform configuration (`price_in_rupees = 499`, `duration_days = 180`). Implemented `three_d_chart_service.py` with `get_config`, `has_access`, `grant_access`, and registered `three_d_chart` in `KIND_HANDLERS`.
*   **Dependency**: Task 1.1

#### Task 1.3: Access Verification API Endpoint — [COMPLETED: TASK-014 & TASK-015]
*   **Action**: Created FastAPI endpoints `GET /three-d-chart/access/{kundli_id}` and `GET/PATCH /admin/three-d-chart-config`, plus Next.js proxies `GET /api/three-d-chart/access/[id]` and `GET/PATCH /api/admin/three-d-chart-config`.
*   **Dependency**: Task 1.2

---

### Phase 2: High-Fidelity 3D Graphics Engine (Web & Mobile WebView) — [COMPLETED FOR WEB: TASK-016]

#### Task 2.1: Implement Web 3D Astrolabe Component (Three.js / React Three Fiber) — [COMPLETED: TASK-016]
*   **Action**: Installed `three`, `@react-three/fiber`, and `@react-three/drei`. Built `frontend/components/chart/ThreeDChartViewer.tsx` and `CelestialAstrolabeScene.tsx`.
*   **Details**:
    *   Trigonometric coordinate transformation in `frontend/lib/celestial-coordinates.ts` mapping planetary longitudes to 3D Cartesian coordinates.
    *   12 Zodiac constellation outer sphere ring with sign glyphs.
    *   Planetary orbit lines and glowing celestial bodies with billboard labels.
    *   12 Vedic house rays (Bhava cusps) projecting from the birth observer point outward.
    *   Smooth OrbitControls (drag, zoom, rotate) and interactive Graha inspector drawer on click.
    *   Integrated as `"threeD"` ("3D Celestial") tab in `frontend/components/chart/ChartTabs.tsx`.
*   **Dependency**: Task 1.3

#### Task 2.2: Mobile 3D WebView Bridge Setup — [NEXT: MOBILE FOLLOW-UP]
*   **Action**: Scoped for mobile app follow-up via an offline HTML/JS Three.js bundle inside `mobile/assets/3d-viewer/index.html` communicating via React Native WebView bridge.
*   **Dependency**: Task 2.1

---

### Phase 3: Simulated Checkout & Purchase Flows (Web & Mobile) — [COMPLETED FOR WEB: TASK-013, TASK-014, TASK-016]

#### Task 3.1: Purchase Gateway API (Simulated Razorpay/Stripe) — [COMPLETED: TASK-013 & TASK-014]
*   **Action**: Implemented Next.js proxy route `POST /api/three-d-chart/purchase/[id]`, which verifies kundli ownership, delegates to `POST /payments/initiate` with `kind: "three_d_chart"`, and redirects to `/checkout/{id}`.
*   **Dependency**: Task 1.2

#### Task 3.2: 3D Upsell & Checkout Screens — [COMPLETED: TASK-016]
*   **Action**: Built locked preview gate and upsell modal directly inside `ThreeDChartViewer.tsx`.
*   **Details**:
    *   When `hasAccess === false`, displays spinning cosmic rings and locked astrolabe preview.
    *   Offers two distinct options: "Upgrade to Premium (Unlimited Access)" linking to `/pricing`, or "Unlock (₹499 / 180 days)" calling `POST /api/three-d-chart/purchase/[id]` and navigating to `/checkout/{id}`.
*   **Dependency**: Task 2.1, Task 3.1

---

### Phase 4: High-Fidelity PDF Export Dossier — [COMPLETED FOR WEB: TASK-017]

#### Task 4.1: High-Res SVG Static Capture — [COMPLETED: TASK-017]
*   **Action**: Built pure-math 2D vector exporter `frontend/lib/three-d-exporter.ts` (`generateAstrolabeSvg`) generating an overhead ecliptic projection SVG without 3D runtime or PDF library dependencies.
*   **Dependency**: Task 2.1

#### Task 4.2: Web and Mobile PDF Dossier Builder — [COMPLETED FOR WEB: TASK-017]
*   **Action**:
    *   On Web: Extended `frontend/components/chrome/ExportDossierModal.tsx` to query 3D chart access and embed the high-res celestial astrolabe vector graphic into the `.print-dossier` layout for clean `window.print()` / PDF export.
*   **Dependency**: Task 4.1

---

### Phase 5: Notification & Expiry Warnings — [COMPLETED FOR WEB: TASK-018]

#### Task 5.1: Expiry Checking Daemon & Dashboard Banner — [COMPLETED: TASK-018]
*   **Action**: Implemented `frontend/components/chart/ThreeDExpiryBanner.tsx`. When a user's Pay-Per-Chart access has 7 days or fewer remaining, an amber alert banner displays with a countdown, expiration date, one-click renewal button, and link to Premium.
*   **Dependency**: Task 3.2

---

## 4. Confidence & Feasibility

*   **Feasibility**: **High**. Representing the 3D spherical coords is a straightforward trigonometric conversion:
    $$\theta = \text{longitude (degrees)} \times \frac{\pi}{180}$$
    $$x = R \cos(\theta), \quad z = R \sin(\theta), \quad y = 0 \text{ (on the ecliptic plane)}$$
    Adding subtle variations to $y$ coordinates creates a stunning, realistic inclined orbital plane visual. Using a high-performing WebView on mobile eliminates native build/engine crashes, ensuring 100% stable deployment.
*   **Pricing Configurability**: Excellent. Both price and duration are stored inside the database and can be edited in seconds by admins without rebuilding the application code.
