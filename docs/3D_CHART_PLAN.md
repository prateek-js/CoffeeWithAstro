# Implementation Plan: 3D Celestial Birth Chart Reader & Pay-Per-Chart Engine

This document outlines the end-to-end technical specification and step-by-step implementation plan for adding an interactive **3D Celestial Birth Chart Reader** on both the web frontend (Next.js) and the mobile app (Expo React Native).

This feature will be restricted to **Premium Subscribers** or available to **Free Tier Users** via a one-time charge (Pay-Per-Chart) model with configurable pricing and access durations (e.g., ₹499 for 6 months of access). It also includes a client-side high-fidelity **PDF Export Dossier** containing 2D high-res renderings of the 3D celestial geometry.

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

### Phase 1: Database Setup & Configuration API (Backend & DB)

#### Task 1.1: Database Schema Expansion
*   **Action**: Append `PlatformConfig`, `SingleChartPurchase`, and `Transaction` models to `/frontend/prisma/schema.prisma`. Generate the migration files and run migrations. Add matching SQLAlchemy models to the FastAPI backend.
*   **Dependency**: None

#### Task 1.2: Seed Config & Purchase Check Helper
*   **Action**: Update the seed file `/frontend/prisma/seed.ts` to add default platform configurations:
    *   `"THREE_D_CHART_PRICE_INR"` = `"499"`
    *   `"THREE_D_CHART_DURATION_DAYS"` = `"180"` (6 Months)
*   Create a backend helper `backend/app/services/access_control.py` defining:
    ```python
    async def has_3d_chart_access(user_id: str, kundli_id: str, db: AsyncSession) -> bool:
        # 1. Check if user is Premium Subscriber -> return True
        # 2. Check if user has an active, unexpired SingleChartPurchase for this kundli_id -> return True
        # 3. Else -> return False
    ```
*   **Dependency**: Task 1.1

#### Task 1.3: Access Verification API Endpoint
*   **Action**: Create FastAPI endpoint `GET /api/3d-chart/access/{kundli_id}` and Next.js proxy route `/api/3d-chart/access/[id]`. Returns `{ hasAccess: boolean, expiresAt: string | null, price: number, durationDays: number }`.
*   **Dependency**: Task 1.2

---

### Phase 2: High-Fidelity 3D Graphics Engine (Web & Mobile WebView)

#### Task 2.1: Implement Web 3D Astrolabe Component (Three.js / React Three Fiber)
*   **Action**: Install `@react-three/fiber` and `@react-three/drei` in `frontend/package.json`. Create the component `/frontend/components/chart/ThreeDChartViewer.tsx`.
*   **Details**:
    *   Map incoming 13 planetary longitude degrees onto a 3D spherical space $(x, y, z)$.
    *   Render the 12 constellation shells as circular wireframes with glowing text nodes.
    *   Project 12 glowing lines (custom shaders) representing house cusp coordinates from the center.
    *   Support smooth zooming, dragging, and hover cards for planets.
*   **Dependency**: Task 1.3

#### Task 2.2: Mobile 3D WebView Bridge Setup
*   **Action**: Create a optimized offline-capable Web Build of the Three.js Engine inside `/mobile/assets/3d-viewer/index.html` (raw JavaScript utilizing a lightweight Three.js bundle and orbit controls).
*   **Details**:
    *   Create a React Native component `/mobile/components/chart/ThreeDChartWebView.tsx` loaded via `react-native-webview`.
    *   Inject the active Kundli's coordinate/planetary coordinates into the WebView via a post-message injection layer.
    *   Synchronize mobile touch events and dimensions properly.
*   **Dependency**: Task 2.1

---

### Phase 3: Simulated Checkout & Purchase Flows (Web & Mobile)

#### Task 3.1: Purchase Gateway API (Simulated Razorpay/Stripe)
*   **Action**: Create Next.js API route `POST /api/3d-chart/purchase` accepting `{ kundliId }`.
*   **Details**:
    *   Lookup pricing variables from `PlatformConfig`.
    *   Create a transaction record in status `SUCCESS` (simulated payment loop for testing) or integrate test gateway elements.
    *   Create a `SingleChartPurchase` entry with `expiresAt` calculated as `now +PlatformConfig(THREE_D_CHART_DURATION_DAYS)`.
*   **Dependency**: Task 1.2

#### Task 3.2: 3D Upsell & Checkout Screens
*   **Action**: Build upscale purchase/upsell gateways in `/frontend/app/dashboard/kundlis/[id]/3d-chart/page.tsx` and mobile screen `/mobile/app/(tabs)/kundlis/[id]/three-d.tsx`.
*   **Details**:
    *   If `hasAccess === false`, display a locked, premium celestial animation preview showing spinning rings.
    *   Present two clear options: "Upgrade to Premium (Unlimited Access)" or "Unlock 3D Report for this Chart (₹499 for 6 months)".
    *   Show transactional payment loops on successful completion.
*   **Dependency**: Task 2.1, Task 3.1

---

### Phase 4: High-Fidelity PDF Export Dossier

#### Task 4.1: High-Res SVG Static Capture
*   **Action**: Build a helper `/frontend/lib/three-d-exporter.ts` that captures the precise mathematical projection of the 3D celestial coordinates as an elegant 2D high-fidelity vector path SVG (representing the astrolabe from an overhead ecliptic perspective).
*   **Dependency**: Task 2.1

#### Task 4.2: Web and Mobile PDF Dossier Builder
*   **Action**:
    *   On Web: Extend `/frontend/components/chrome/ExportDossierModal.tsx` (Task 36) to embed the high-res celestial astrolabe vector graphic, styled cleanly in black & white print colors.
    *   On Mobile: Hook a shareable export script utilizing `expo-print` + `expo-sharing` to generate a beautiful, clean PDF representation of the celestial chart and stream it directly into the OS's native share/download drawer.
*   **Dependency**: Task 4.1

---

### Phase 5: Notification & Expiry Warnings

#### Task 5.1: Expiry Checking Daemon & Dashboard Banner
*   **Action**: Create a daily-run lightweight cron/endpoint in the FastAPI backend (`POST /api/admin/check-3d-expiries`) to flag records nearing their 6-month cutoff date.
*   Display a warning banner on both Web and Mobile dashboard pages if their paid 3D access is expiring within 7 days.
*   **Dependency**: Task 3.2

---

## 4. Confidence & Feasibility

*   **Feasibility**: **High**. Representing the 3D spherical coords is a straightforward trigonometric conversion:
    $$\theta = \text{longitude (degrees)} \times \frac{\pi}{180}$$
    $$x = R \cos(\theta), \quad z = R \sin(\theta), \quad y = 0 \text{ (on the ecliptic plane)}$$
    Adding subtle variations to $y$ coordinates creates a stunning, realistic inclined orbital plane visual. Using a high-performing WebView on mobile eliminates native build/engine crashes, ensuring 100% stable deployment.
*   **Pricing Configurability**: Excellent. Both price and duration are stored inside the database and can be edited in seconds by admins without rebuilding the application code.
