import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { palettes, type Palette, type Scheme } from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark';

export type AppTheme = {
  scheme: Scheme;
  colors: Palette;
  /** True when the user asked for a fixed scheme rather than following the OS. */
  isForced: boolean;
};

const ThemeContext = createContext<AppTheme>({
  scheme: 'light',
  colors: palettes.light,
  isForced: false,
});

export function AppThemeProvider({
  preference,
  children,
}: {
  preference: ThemePreference;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const value = useMemo<AppTheme>(() => {
    const scheme: Scheme =
      preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
    return { scheme, colors: palettes[scheme], isForced: preference !== 'system' };
  }, [preference, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}

export function useColors(): Palette {
  return useContext(ThemeContext).colors;
}
