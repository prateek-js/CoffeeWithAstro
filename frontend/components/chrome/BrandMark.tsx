import type { JSX } from "react";

interface BrandMarkProps {
  className?: string;
}

/**
 * Custom geometric CoffeeWithAstro emblem: an artisanal coffee cup resting
 * inside a subtle celestial meridian arc with a four-point star accent.
 */
export function BrandMark({ className = "h-5 w-5" }: BrandMarkProps): JSX.Element {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5.5 14.5A11.5 11.5 0 0 1 25.5 9.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M24.2 5.2L24.8 7.2L26.8 7.8L24.8 8.4L24.2 10.4L23.6 8.4L21.6 7.8L23.6 7.2L24.2 5.2Z"
        fill="currentColor"
      />
      <path
        d="M12.5 11.2C12.5 9.8 13.7 9.4 13.7 8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path
        d="M16.5 10.6C16.5 9.1 17.7 8.7 17.7 7.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path
        d="M8.5 14.5H20.5V19.5C20.5 22.8 17.8 25.5 14.5 25.5C11.2 25.5 8.5 22.8 8.5 19.5V14.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 16H22.6C24.1 16 25.3 17.2 25.3 18.7C25.3 20.2 24.1 21.4 22.6 21.4H20.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M7 27.5H22"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}
