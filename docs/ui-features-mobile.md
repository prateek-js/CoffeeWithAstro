# Mobile UI Feature Inventory (Expo React Native — `mobile/`)

> **Purpose:** a designer-ready, brief-by-brief list of every surface the
> Expo mobile app ships today. Written so a designer (or any agent) can plan
> UI work without reading the codebase.
>
> - **Companion file:** `docs/ui-features-web.md` (Next.js web app).
> - **Design tokens:** mirrored two-theme system in `mobile/lib/theme.tsx`
>   (Midnight Roast / Stardust Latte equivalents), theme-object colors via
>   `useTheme()` — tokens only, never hardcode colors.
> - **Key invariants:** `Animated` from react-native core (**reanimated is
>   NOT a dependency**), `react-native-svg` for charts, Expo Router with
>   typed routes (regenerate via brief `expo start`), FastAPI called
>   directly from the app (no Next.js proxy).
> - Last updated: 2026-10-19 (tab bar now mirrors web).

## App-level chrome

| Surface | Where | What it does |
|---|---|---|
| Animated solar system splash | `_layout.tsx` auth-restore gate | Orbiting-planets loader replacing stock ActivityIndicator |
| Biometric unlock gate | `_layout.tsx` | Face ID / fingerprint gate over the stored session + settings toggle (BUG-008: not device-verified) |
| Auth | `app/(auth)/signin.tsx` | Google sign-in (`expo-auth-session` Google provider) |
| Theme switcher | settings/profile surface | Same two themes as web |
| Design system sheet | `app/design-system.tsx` | Token reference, mirrors web |
| Export dossier modal | kundli detail | Markdown report share/download |

## Tabs structure

Bottom tabs mirror web's dashboard nav (`frontend/lib/dashboard-tabs.ts`), plus the mobile-only Assistant:

| Tab | Route | Web equivalent |
|---|---|---|
| Brew | `app/(tabs)/brew.tsx` | Daily Brew (active kundli) |
| Chart | `app/(tabs)/chart.tsx` | Birth Chart (active kundli) |
| Saved | `app/(tabs)/kundlis/` | Saved Charts (tap a chart = make it active + open Chart tab; "Details & tools" opens the old detail screen) |
| Dream | `app/(tabs)/dream.tsx` | Dream Oracle (hidden when the `dream_oracle` flag is hidden) |
| Upgrade | `app/(tabs)/upgrade.tsx` | Upgrade & Credits |
| Assistant | `app/(tabs)/assistant/` | mobile-only (`ai_assistant` flag) |

Also in the Saved stack: kundli **edit** (`kundlis/[id]/edit`), a read-only **rules browser** (`kundlis/rules/`, `rule_engine` flag; no rule builder on mobile), and the **notification center** (bell on the Saved header → `kundlis/notifications`; daily transit sign/retrograde changes, persisted, mark-read/clear). Upgrade and the Assistant pack sheet buy through `/api/payments/initiate` + status polling (`lib/checkout.ts`), with discount codes.

The **active kundli** (`lib/active-kundli.tsx`) is persisted in SecureStore and falls back to the newest chart, like web's cookie + redirect. Brew and Chart wrap their screens in `ActiveKundliGate` (name bar with "Change", empty/error states). Per-kundli tools (run rules, synastry, predictions, coffee reader, AI chat) stay in the Saved tab's stack, so the Saved tab is highlighted while using them (web highlights Chart).

## Kundlis flow

| Screen | Route | Features |
|---|---|---|
| Kundli list | `kundlis/index` | Card list, create CTA, free-tier cap 5 |
| New kundli | `kundlis/new` | Form: name, DOB, TOB, place (+ geocode) |
| Kundli detail | `kundlis/[id]` | Birth-data card + button list to every sub-screen + Export Dossier |
| Edit | (form reuse) | Same fields as new |

## Kundli detail sub-screens (each a distinct design surface)

| Screen | Route | Features |
|---|---|---|
| Birth chart | `…/chart` | North/South native SVG charts w/ tap hotspots → **Bhava inspector** (karakas, occupants w/ dignity badges, **drishti aspect badges**), "Var" divisional tab (D1–D60), Dasha timeline (5-level drill-down, active period highlighted), **Sade Sati tab** (same data as web), KP sublord table, planet ephemeris list w/ dignity |
| Daily Brew | `…/daily-brew` | Panchang card, roast profile, 4 energy barometers, Brew Ritual timer w/ celebratory FX |
| Run rules | `…/run-rules` | Rules engine run for this kundli |
| Results | `…/results` | Matched rules: sentiment, strength, summary |
| Predictions | `…/predictions` | Tier-personalized prediction (engine badge), transit category filter tabs, Sade Sati/Dhaiya card, ingress timeline |
| Synastry | `…/synastry` | 36-guna matrix, partner selector, **Dual Blend** card |
| Coffee cup reader | `…/coffee-reader` | Cup scan, Rim/Body/Base zone grouping, symbol readings, AI oracle w/ transits |
| **AI chat (Barista Astro)** | `…/ai-chat` | **The only chat surface (web chat removed, Amendment 7).** Instant/Thinking mode selector (Thinking = premium up-sell banner), persona picker (Holistic / Vedic Kundli / Coffee Alchemy), token balance + free-question counters, quota-exhausted subscribe-or-buy sheet (simulated credit packs 500/1100/6000), per-message **Copy** + **Play/Stop TTS narration** (expo-speech, en-IN) |

## Top-level screens

| Screen | Route | Features |
|---|---|---|
| Dream interpreter | `app/(tabs)/dream.tsx` (not under `[id]`) | Swapna Prasna form: dream text, date/time, location, context toggles (daytime, recalled-late, after-nightmare, sick, dreamer role) → interpretation + calculation details (Yama, planets) |

## Subscription surface

- Credit-pack sheet inside AI chat (simulated checkout, labeled).
- Upgrade prompt component (`UpgradePrompt`) reused for both the
  Thinking-premium up-sell and quota exhaustion.
