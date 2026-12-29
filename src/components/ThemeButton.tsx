import React from 'react';
import { LineIcon } from './Icons';
import type { ThemeMode } from '../lib/theme';

interface ThemeButtonProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export const ThemeButton: React.FC<ThemeButtonProps> = ({ theme, onToggle }) => (
  <button
    type="button"
    className="theme-btn"
    onClick={onToggle}
    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
  >
    <LineIcon name={theme === 'dark' ? 'Sun' : 'Moon'} className="icon-sm" />
  </button>
);
