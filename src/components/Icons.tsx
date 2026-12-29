import React from 'react';

export const ICON_KEYS = [
  'Snacks',
  'Dairy',
  'Drinks',
  'Stationery',
  'Care',
  'Zerox',
  'Box',
  'Bag',
  'Tag',
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

interface LineIconProps {
  name?: string | null;
  className?: string;
}

export const LineIcon: React.FC<LineIconProps> = ({ name, className }) => {
  const cls = className ? `icon ${className}` : 'icon';
  switch (name) {
    case 'Snacks':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 11h16a8 8 0 0 1-16 0zM8 3v5M12 3v5M16 3v5" />
        </svg>
      );
    case 'Dairy':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 3h8v4l2 3v11H6V10l2-3zM6 13h12" />
        </svg>
      );
    case 'Drinks':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 8h12l-2 13H8zM12 8l2-6h3" />
        </svg>
      );
    case 'Stationery':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h13v18H6zM10 3v18M3 7h5M3 12h5M3 17h5" />
        </svg>
      );
    case 'Care':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 10h8v11H8zM10 10V6h4v4M9 3h8" />
        </svg>
      );
    case 'Zerox':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z" />
        </svg>
      );
    case 'Bag':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
      );
    case 'Tag':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01" />
        </svg>
      );
    case 'Sun':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
        </svg>
      );
    case 'Moon':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      );
    case 'Menu':
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case 'Box':
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
  }
};
