/**
 * Yaad design tokens.
 *
 * One calm accent (teal), warm neutrals, generous rhythm. Every colour is
 * defined for both schemes so no component ever has to branch on scheme itself.
 */

export type Scheme = 'light' | 'dark';

export type Palette = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  onAccent: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  info: string;
  infoSoft: string;
  scrim: string;
  shadow: string;
};

export const palettes: Record<Scheme, Palette> = {
  light: {
    bg: '#FBFAF8',
    surface: '#FFFFFF',
    surfaceAlt: '#F3F1EC',
    surfaceSunken: '#EDEAE4',
    border: '#E5E1D9',
    borderStrong: '#CFC9BE',
    text: '#1B1A18',
    textSecondary: '#6A665E',
    textTertiary: '#98938A',
    accent: '#0F766E',
    accentSoft: '#DEF1EE',
    accentBorder: '#A9DCD5',
    onAccent: '#FFFFFF',
    danger: '#A93226',
    dangerSoft: '#FBE9E6',
    warning: '#9A6300',
    warningSoft: '#FCF0D9',
    success: '#2C7A4B',
    successSoft: '#E2F3E8',
    info: '#2F5FA8',
    infoSoft: '#E6EEF9',
    scrim: 'rgba(24, 23, 20, 0.45)',
    shadow: '#1B1A18',
  },
  dark: {
    bg: '#111312',
    surface: '#1A1D1B',
    surfaceAlt: '#232725',
    surfaceSunken: '#0C0E0D',
    border: '#32373400',
    borderStrong: '#4A514D',
    text: '#F2F0EB',
    textSecondary: '#A7A39B',
    textTertiary: '#76726B',
    accent: '#2DD4BF',
    accentSoft: '#11332F',
    accentBorder: '#1D5D55',
    onAccent: '#06211E',
    danger: '#F2867A',
    dangerSoft: '#3A1E1B',
    warning: '#E5B45E',
    warningSoft: '#33280F',
    success: '#6CC08D',
    successSoft: '#152E20',
    info: '#8AB4F8',
    infoSoft: '#17243A',
    scrim: 'rgba(0, 0, 0, 0.6)',
    shadow: '#000000',
  },
};

// The `border` token above must be opaque; fix the dark value explicitly so a
// typo can never ship a transparent hairline.
palettes.dark.border = '#323734';

/** 4pt rhythm, a little roomier than a typical productivity app. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  pill: 999,
} as const;

/** Purposeful motion only: 150-250ms. */
export const duration = {
  fast: 150,
  base: 200,
  slow: 250,
} as const;

/** Minimum interactive size. Never go below this. */
export const hitSize = 48;

export const typeScale = {
  display: { size: 30, lineHeight: 38, weight: '700' as const },
  title: { size: 23, lineHeight: 31, weight: '700' as const },
  heading: { size: 19, lineHeight: 27, weight: '600' as const },
  body: { size: 17, lineHeight: 26, weight: '400' as const },
  bodyStrong: { size: 17, lineHeight: 26, weight: '600' as const },
  label: { size: 15, lineHeight: 22, weight: '500' as const },
  caption: { size: 13, lineHeight: 19, weight: '500' as const },
  micro: { size: 11, lineHeight: 16, weight: '600' as const },
};

export type TypeVariant = keyof typeof typeScale;

/**
 * Urdu needs more vertical room than Latin at the same point size, especially
 * in Nastaliq where the baseline cascades.
 */
export const urduLineHeightMultiplier = 1.5;
