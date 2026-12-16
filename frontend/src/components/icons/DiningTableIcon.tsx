import React from "react";

interface DiningTableIconProps {
  className?: string;
}

/**
 * Clean architectural dining table & chairs vector icon matching Lucide stroke geometry.
 */
export const DiningTableIcon: React.FC<DiningTableIconProps> = ({
  className = "h-5 w-5",
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* Tabletop & subtle serving cloche */}
    <path d="M6.5 11h11" />
    <path d="M9.5 11a2.5 2.5 0 0 1 5 0" />
    <path d="M12 7.5v1" />
    {/* Pedestal & base */}
    <path d="M12 11v9" />
    <path d="M9.5 20h5" />
    {/* Left dining chair */}
    <path d="M3.5 7.5V20" />
    <path d="M3.5 14.5H7V20" />
    {/* Right dining chair */}
    <path d="M20.5 7.5V20" />
    <path d="M20.5 14.5H17V20" />
  </svg>
);
