import AdminLoginForm from "./login-form";

/**
 * `/admin/login` (Task 44) — the ONLY `/admin` page reachable without an
 * admin-UI session. This page lives directly under `app/admin/`, OUTSIDE
 * the `(panel)` route group that holds the guarded layout — nesting it
 * under the guarded layout would redirect to itself forever (review
 * iteration 1, Critical #1). `middleware.ts` special-cases this path:
 * every other `/admin/*` route additionally requires the admin-UI password
 * session; this one only requires the ADMIN-role Google session (enforced
 * by the login API itself on submit).
 *
 * Server component; the interactive form is a client component below.
 *
 * Task 9 of the admin portal UI cleanup: the card keeps its glass-surface
 * token classes (this page sits outside the guarded `(panel)` layout, so
 * it renders on the marketing backdrop), and its title/description block
 * uses the same token-styled markup the kit's `AdminPageHeader` renders —
 * without importing the kit, which is built for the guarded panel. The
 * form itself is token-styled in `login-form.tsx`.
 */
export default function AdminLoginPage() {
  return (
    <div className="relative z-10 flex min-h-screen flex-col items-center justify-center p-8">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-xl border border-border bg-surface/80 p-8 backdrop-blur-md">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="font-serif text-2xl font-semibold">Admin sign-in</h1>
          <p className="text-sm text-foreground/70">
            Enter the dedicated admin username and password to access the
            admin panel.
          </p>
        </div>
        <AdminLoginForm />
      </div>
    </div>
  );
}
