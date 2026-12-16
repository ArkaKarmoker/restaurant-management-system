import React from "react";

interface SaffronLogoProps {
  className?: string;
}

/**
 * Bespoke Saffron Lounge emblem: stylized 3-petal saffron crocus over a dining platter arc.
 */
export const SaffronLogo: React.FC<SaffronLogoProps> = ({ className = "h-5 w-5" }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M32 10C36.4 17.2 38.4 24.4 36.8 32.6C35.6 37.2 33.9 40.4 32 42.4C30.1 40.4 28.4 37.2 27.2 32.6C25.6 24.4 27.6 17.2 32 10Z"
      fill="currentColor"
    />
    <path
      d="M15.5 18.8C21.5 21.4 26 26.8 27.6 34.6C28.3 38 27.7 41.1 26.7 43.3C21 40.3 16.5 34.7 15.1 27.3C14.5 24.2 14.7 21.3 15.5 18.8Z"
      fill="currentColor"
      fillOpacity="0.88"
    />
    <path
      d="M48.5 18.8C42.5 21.4 38 26.8 36.4 34.6C35.7 38 36.3 41.1 37.3 43.3C43 40.3 47.5 34.7 48.9 27.3C49.5 24.2 49.3 21.3 48.5 18.8Z"
      fill="currentColor"
      fillOpacity="0.88"
    />
    <path
      d="M15 47.2C20.2 51.8 25.9 53.8 32 53.8C38.1 53.8 43.8 51.8 49 47.2"
      stroke="currentColor"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
  </svg>
);
