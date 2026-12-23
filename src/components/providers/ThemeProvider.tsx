"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type SoraTheme = "twilight" | "daylight";

interface ThemeContextValue {
  theme: SoraTheme;
  toggleTheme: () => void;
  setTheme: (theme: SoraTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "twilight",
  toggleTheme: () => {},
  setTheme: () => {},
});

const STORAGE_KEY = "sora-theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<SoraTheme>("twilight");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "twilight" || saved === "daylight") {
      setThemeState(saved);
      document.documentElement.setAttribute("data-theme", saved);
      return;
    }
    const prefersLight =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    const initial: SoraTheme = prefersLight ? "daylight" : "twilight";
    setThemeState(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const setTheme = (next: SoraTheme) => {
    setThemeState(next);
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const toggleTheme = () => {
    setTheme(theme === "twilight" ? "daylight" : "twilight");
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
