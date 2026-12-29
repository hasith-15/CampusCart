import React from 'react';

interface BrandMarkProps {
  small?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ small = false }) => (
  <span className={small ? 'brand-mark sm' : 'brand-mark'} aria-hidden="true">
    <svg
      width={small ? 15 : 19}
      height={small ? 15 : 19}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 8h14l-1.2 12H6.2L5 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  </span>
);
