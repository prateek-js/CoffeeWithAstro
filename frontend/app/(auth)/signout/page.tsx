import { signOut } from "@/auth";
import { GlassCard } from "@/components/ui/GlassCard";

export default function SignOutPage() {
  return (
    <div className="relative z-10 flex min-h-screen flex-col items-center justify-center p-8">
      <GlassCard className="flex w-full max-w-md flex-col items-center gap-8 sm:p-10 text-center">
        <div className="flex flex-col items-center gap-3">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Sign out</h1>
          <p className="text-sm text-foreground/70">
            Are you sure you want to log out of your cosmic dashboard?
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/signin" });
          }}
          className="w-full"
        >
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-surface px-6 py-4 font-semibold text-foreground shadow-sm ring-1 ring-border transition-all hover:bg-surface-muted"
          >
            Confirm Sign Out
          </button>
        </form>
      </GlassCard>
    </div>
  );
}
