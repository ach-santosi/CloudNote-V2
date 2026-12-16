import { useEffect, useState } from 'react';
import { ThemeMode } from '../types';
import { THEME_KEY } from '../lib/constants';

export interface CursorStats {
  line: number;
  col: number;
  selected: number;
}

export function useEditorSettings() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [wordWrap, setWordWrap] = useState(true);
  const [fontSize, setFontSize] = useState(14);
  const [cursorStats, setCursorStats] = useState<CursorStats>({
    line: 1,
    col: 1,
    selected: 0,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const toggleWordWrap = () => setWordWrap((prev) => !prev);
  const zoomIn = () => setFontSize((s) => Math.min(28, s + 1));
  const zoomOut = () => setFontSize((s) => Math.max(10, s - 1));

  return {
    theme,
    setTheme,
    toggleTheme,
    wordWrap,
    setWordWrap,
    toggleWordWrap,
    fontSize,
    setFontSize,
    zoomIn,
    zoomOut,
    cursorStats,
    setCursorStats,
  };
}
