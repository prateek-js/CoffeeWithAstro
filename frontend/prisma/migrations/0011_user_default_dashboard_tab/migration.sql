-- TASK-011: per-user default dashboard tab.
-- Nullable like `themePreference` — `NULL` means "no preference chosen",
-- and every reader falls back to the historical `/dashboard` landing.
-- Plain TEXT + app-side validation (the tab set lives in DashboardNav's
-- TABS list and may change without a migration), matching
-- themePreference's deliberate posture.
ALTER TABLE "users" ADD COLUMN "defaultDashboardTab" TEXT;
