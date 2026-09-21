# Implementation Plan: Visual Reskin, Solar System Animations & Theme Integration

> **🚨 CONSOLIDATION NOTICE FOR ALL AGENTS:**
> **DO NOT TRACK OR ADD TASKS HERE.**
> All engineering tasks across the CoffeeWithAstro repository have been consolidated into a single canonical source of truth:
> 👉 [`docs/tasks.md`](docs/tasks.md)
>
> The tasks originally scoped in this document are completed and archived in `docs/tasks.md` under **TASK-RESKIN**.
> This file is retained solely as a historical reference for design decisions. All future feature requests, plans, and task statuses must be added to and tracked in `docs/tasks.md`.
>
> **Historical Context:** the 2026-09-07 plan for the visual reskin — Lora
> serif, "Midnight Roast"/"Stardust Latte" themes, animated solar-system
> backgrounds (web background + mobile splash), upgraded UI primitives.
> **Executed and shipped; kept as the historical record of the design
> decisions.** Current visual state lives in `frontend/lib/design-tokens.ts`
> + `frontend/app/globals.css`; designer-facing inventories:
> `docs/ui-features-web.md` + `docs/ui-features-mobile.md`.

This plan details the step-by-step technical implementation to execute the visual overhaul of both the CoffeeWithAstro web frontend and mobile app, incorporating the user's specific request for **moving planet/solar system animations** on both platforms (web background and mobile splash screen).

The goal is to transition the current interface from generic themes to a highly immersive, branded experience with elegant serif headings, upgraded UI primitives, a new unified form input component, and coordinated moving planet solar system animations.

---

## Architectural Decisions

1. **Tailwind CSS v4 (CSS-First Theme Config)**:
   The web application uses **Tailwind CSS v4**. In this version, there is no `tailwind.config.ts`. All theme configurations, typography, and color variables are configured directly inside `/frontend/app/globals.css` within the `@theme inline` block. Therefore, mapping new heading fonts and styling rules will be done directly inside `globals.css`.

2. **Next.js Font Loading with `next/font/google`**:
   We will import the **Lora** serif font from `next/font/google` in `/frontend/app/layout.tsx`. It will expose a CSS custom property variable `--font-lora` which we will inject into the `RootLayout`'s body className. We will map this variable to `--font-serif` in Tailwind's theme block inside `/frontend/app/globals.css`.

3. **Optimized Theme Evolution in `design-tokens.ts` & `globals.css`**:
   To prevent breaking existing databases or browser storage APIs that have already persisted active theme names (using `"roasted-mocha"` and `"starlight-light"` keys), we will **refine the existing keys in-place** rather than introducing breaking DB migrations. 
   - `"roasted-mocha"` will be updated with the visual colors and labeled as **"Midnight Roast"** (Dark).
   - `"starlight-light"` will be updated with the visual colors and labeled as **"Stardust Latte"** (Light).
   - Corresponding CSS rules for `[data-theme="roasted-mocha"]` and `[data-theme="starlight-light"]` will be seamlessly updated inside `/frontend/app/globals.css`.

4. **Web: Interactive SVG Moving Solar System Background**:
   To implement "moving planets like a solar system" performantly on the web, we will build a React client component (`/frontend/components/ui/AnimatedCelestialBackground.tsx`).
   - It will use a centralized, glowing "Sun" (optionally represented as a stylized, glowing golden coffee mug or cosmic star).
   - Around this center, there will be multiple thin, dotted concentric SVGs representing "orbital paths".
   - Along these paths, SVGs of "planets" (varying in color/size according to active theme variables, e.g. using primary and accent color custom properties) will revolve at varying speeds via lightweight, GPU-accelerated CSS keyframe animations (`transform: rotate(360deg)` with custom origins).

5. **Mobile: Animated Solar System Splash Screen**:
   To implement a matching animated solar system splash/loading screen for the mobile Expo app, we will replace the basic `ActivityIndicator` loader in `mobile/app/_layout.tsx` with a custom `/mobile/components/chrome/AnimatedSolarSystemSplash.tsx` component.
   - It will use React Native's `Animated` library or custom CSS-like animations with `react-native-svg`.
   - It will render a beautiful central star with concentric orbital rings and multiple planets revolving around it.
   - It will seamlessly run during the app's launch authentication-restore phase (`loading === true` state).

6. **Evolve UI Primitives (`Button`, `Card`) & Create `Input` Component**:
   - `Card.tsx` will be upgraded from `rounded-lg` to `rounded-xl` (matching the softer design proposal).
   - `Button.tsx` will receive shadow hover feedback.
   - We will build a new `/frontend/components/ui/Input.tsx` reusable component to unify form input fields throughout the app, styled strictly against our theme tokens.

---

## Tasks

### Task 1: Typography Integration (Fonts & Tailwind v4 Theme)
- **Description**: Load the Lora serif font using Next.js Google Fonts and register it in Tailwind's `@theme` config.
- **Scope**: Edit `layout.tsx` to load the Google Font, map CSS variables in `globals.css`.
- **Files**:
  - MODIFY: `/frontend/app/layout.tsx`
  - MODIFY: `/frontend/app/globals.css`
- **Acceptance Criteria**:
  - [ ] `Lora` is loaded inside `/frontend/app/layout.tsx` with subsets `["latin"]` and `--font-lora` CSS variable.
  - [ ] Root body includes `${lora.variable}` in its className.
  - [ ] `/frontend/app/globals.css` defines `--font-serif: var(--font-lora);` inside the `@theme inline` block.
- **Testing**:
  - Build the frontend locally and verify in browser devtools that `--font-serif` resolves to Lora.
- **Dependencies**: None

---

### Task 2: Define "Midnight Roast" & "Stardust Latte" in Design Tokens
- **Description**: Update the labels and color tokens of the existing themes in `design-tokens.ts` to implement the new "Midnight Roast" and "Stardust Latte" design palettes.
- **Scope**: Modify `THEMES` definitions inside `design-tokens.ts`.
- **Files**:
  - MODIFY: `/frontend/lib/design-tokens.ts`
- **Acceptance Criteria**:
  - [ ] Theme `"roasted-mocha"` label changed to `"Midnight Roast"`.
  - [ ] Theme `"roasted-mocha"` colors updated:
    - `background`: `"#2a1c13"`
    - `foreground`: `"#f5e9dc"`
    - `surface`: `"#35251a"`
    - `surfaceMuted`: `"#422e21"`
    - `border`: `"#4a3626"`
    - `primary`: `"#d97706"`
    - `accent`: `"#f59e0b"`
  - [ ] Theme `"starlight-light"` label changed to `"Stardust Latte"`.
  - [ ] Theme `"starlight-light"` colors updated:
    - `background`: `"#fbfaf8"`
    - `foreground`: `"#4a3626"`
    - `surface`: `"#ffffff"`
    - `surfaceMuted`: `"#f3f0eb"`
    - `border`: `"#d5bba1"`
    - `primary`: `"#c08497"`
    - `accent`: `"#f6ad55"`
    - `success`: `"#5fb3a5"`
    - `warning`: `"#d5bba1"`
    - `danger`: `"#f7a399"`
- **Testing**:
  - Run `npm run test` (or the equivalent Jest runner inside `frontend/`) and ensure all design-token and route tests pass cleanly.
- **Dependencies**: None

---

### Task 3: Synchronize CSS Variables in `globals.css`
- **Description**: Sync the updated theme color values in `globals.css`'s data-theme selectors to prevent flash-of-wrong-theme on page load.
- **Scope**: Update `[data-theme="roasted-mocha"]` and `[data-theme="starlight-light"]` blocks.
- **Files**:
  - MODIFY: `/frontend/app/globals.css`
- **Acceptance Criteria**:
  - [ ] `[data-theme="roasted-mocha"]` block matches colors defined in Task 2.
  - [ ] `[data-theme="starlight-light"]` block matches colors defined in Task 2.
- **Testing**:
  - Verify visually in the browser that switching themes changes custom properties correctly, and hard-refreshing preserves the exact theme without flashing defaults.
- **Dependencies**: Task 2

---

### Task 4: Build Web Moving Planet Solar System Background Component
- **Description**: Create a lightweight, elegant CSS/SVG background animation component rendering a central glowing sun star with concentric orbits and moving planets revolving at different speeds.
- **Scope**: Create `AnimatedCelestialBackground.tsx` and place it in the core layout.
- **Files**:
  - CREATE: `/frontend/components/ui/AnimatedCelestialBackground.tsx`
  - MODIFY: `/frontend/app/layout.tsx`
- **Acceptance Criteria**:
  - [ ] Component is a Next.js client component (`"use client"`).
  - [ ] Renders SVG orbits and 3-4 planet nodes revolving at custom rates using pure CSS `@keyframes` with `transform-origin` center.
  - [ ] Background is fixed at `z-0` full screen, using very low opacities to avoid content distraction.
  - [ ] Planets and sun glow colors adapt dynamically to active theme CSS colors.
- **Testing**:
  - Manual review in Safari/Chrome to confirm zero overlay or pointer-events conflict (ensure elements are clickable with `pointer-events-none` on background wrapper).
- **Dependencies**: Task 1

---

### Task 5: Upgrade UI Primitives (`Button`, `Card`) & Create Reusable `Input`
- **Description**: Build a shared `Input` primitive component for unified form styling and elevate `Button` and `Card` components to align with design proposal rules.
- **Scope**: Add new hover shadows to `Button`, change `Card` radii, and implement `Input.tsx` under components.
- **Files**:
  - CREATE: `/frontend/components/ui/Input.tsx`
  - MODIFY: `/frontend/components/ui/Button.tsx`
  - MODIFY: `/frontend/components/ui/Card.tsx`
- **Acceptance Criteria**:
  - [ ] `Card` uses `rounded-xl` for softer aesthetics instead of `rounded-lg`.
  - [ ] `Button` implements a slight shadow/translation hover effect.
  - [ ] `Input` component created with TypeScript types, supporting label, placeholder, error, and standard input parameters. Focus border highlights use `border-primary` transitions.
- **Testing**:
  - Create `/frontend/components/ui/Input.test.tsx` and assert correct input value bindings, labels, and error visibility.
- **Dependencies**: Task 3

---

### Task 6: Apply Serif Typography and Heading Styling
- **Description**: Update the shared heading and layout typography styles to use Lora serif font on all primary dashboard headers and titles.
- **Scope**: Update component headers, typography definitions, and form fields.
- **Files**:
  - MODIFY: `/frontend/components/ui/SectionHeading.tsx`
  - MODIFY: `/frontend/app/dashboard/layout.tsx`
  - MODIFY: `/frontend/components/kundli/KundliForm.tsx` (Migrate form inputs to use the new `Input` primitive)
- **Acceptance Criteria**:
  - [ ] `SectionHeading` utilizes `font-serif` for titles.
  - [ ] Kundli creation form inputs use the newly created `Input` primitive.
  - [ ] Header brand logo "CoffeeWithAstro" uses a stylized `font-serif`.
- **Testing**:
  - Open the dashboard and Kundli form in both "Midnight Roast" and "Stardust Latte" themes to confirm correct spacing, typography, and design tokens.
- **Dependencies**: Task 5

---

### Task 7: Build Mobile Animated Solar System Splash Screen
- **Description**: Build a stunning, native-performant moving planet solar system component using React Native SVG & Animated APIs to act as a custom splash/loader screen for the mobile Expo app.
- **Scope**: Create `AnimatedSolarSystemSplash.tsx` and hook it into `_layout.tsx` when `loading === true`.
- **Files**:
  - CREATE: `/mobile/components/chrome/AnimatedSolarSystemSplash.tsx`
  - MODIFY: `/mobile/app/_layout.tsx`
- **Acceptance Criteria**:
  - [ ] Component is created using `react-native-svg` and native `Animated` animations for performance.
  - [ ] Displays a stylized glowing sun and multiple concentric rings with moving orbiting planets that rotate endlessly.
  - [ ] Fully replaces the stock `ActivityIndicator` in the auth loading gate of `/mobile/app/_layout.tsx`.
- **Testing**:
  - Run `expo start` and verify that the app displays a beautifully animated solar system while authentication state is restored, transitioning smoothly to the main flow.
- **Dependencies**: Task 2

---

### Task 8: Complete Codebase Verification & Compilation check
- **Description**: Run full test suites, type checking, and linter tasks to ensure perfect compilation and no regression.
- **Scope**: Verification of both frontend and mobile directories.
- **Files**: None
- **Acceptance Criteria**:
  - [ ] Web `npm run lint` passes without errors.
  - [ ] Mobile `npm run lint` or `expo lint` runs clean.
  - [ ] Web and mobile compilation check (`npx tsc`) passes.
  - [ ] Web unit tests `npm test` execute with 100% success rate.
- **Testing**:
  - Run the full suite of automated verification scripts.
- **Dependencies**: Task 6, Task 7
