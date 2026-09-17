"use client";

import { useTheme } from "@/lib/theme-provider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "cosmic-dark";

  const toggleTheme = () => {
    setTheme(isDark ? "latte-light" : "cosmic-dark");
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? "Stardust Latte" : "Midnight Roast"} theme`}
      onClick={toggleTheme}
      className={`group relative inline-flex h-9 w-16 items-center rounded-full border border-border bg-surface/80 p-1 shadow-inner backdrop-blur-md transition-all duration-300 hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
      title={isDark ? "Switch to Stardust Latte" : "Switch to Midnight Roast"}
    >
      {/* Background Icons */}
      <span className="absolute left-1.5 flex items-center justify-center text-xs text-accent opacity-90 transition-opacity">
        🌙
      </span>
      <span className="absolute right-1.5 flex items-center justify-center text-xs text-primary opacity-90 transition-opacity">
        ☀️
      </span>

      {/* Sliding Thumb */}
      <span
        className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-md transition-transform duration-300 ease-spring ${
          isDark ? "translate-x-0" : "translate-x-7"
        }`}
      >
        {isDark ? (
          <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
            <path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z" />
          </svg>
        ) : (
          <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="5" />
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </span>
    </button>
  );
}
