import { Platform, type TextStyle } from 'react-native';

import { urduLineHeightMultiplier } from './tokens';

/**
 * Font families registered in the root layout. Nastaliq is the display face for
 * headings and reminder titles; Naskh is the reading face for body copy, where
 * Nastaliq's cascading baseline costs too much vertical space.
 */
export const UrduFonts = {
  nastaliqRegular: 'NotoNastaliqUrdu_400Regular',
  nastaliqBold: 'NotoNastaliqUrdu_700Bold',
  naskhRegular: 'NotoNaskhArabic_400Regular',
  naskhMedium: 'NotoNaskhArabic_500Medium',
  naskhBold: 'NotoNaskhArabic_700Bold',
} as const;

const LATIN = Platform.select({ ios: 'system-ui', android: undefined, default: undefined });

/** Arabic / Urdu script block, including the Urdu-specific extensions. */
const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

export function containsArabicScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text);
}

/**
 * Chooses a family for a run of text based on its own script, not on the UI
 * language — an Urdu reminder title inside an English UI still renders in
 * Naskh, and an English title inside the Urdu UI stays in the Latin face.
 */
export function fontFor(
  text: string,
  weight: TextStyle['fontWeight'],
  display: boolean,
): TextStyle {
  if (!containsArabicScript(text)) {
    return { fontFamily: LATIN, fontWeight: weight };
  }
  const heavy = weight === '600' || weight === '700' || weight === 'bold';
  const family = display
    ? heavy
      ? UrduFonts.nastaliqBold
      : UrduFonts.nastaliqRegular
    : heavy
      ? UrduFonts.naskhBold
      : UrduFonts.naskhRegular;

  // The bundled faces carry their own weight, and synthesising a second one on
  // top smears Nastaliq badly, so weight is dropped once a family is chosen.
  return { fontFamily: family, fontWeight: 'normal' };
}

/** Urdu needs more leading than Latin at the same point size. */
export function lineHeightFor(text: string, base: number): number {
  return containsArabicScript(text) ? Math.round(base * urduLineHeightMultiplier) : base;
}

/** Direction of a specific string, used to align mixed-language lists correctly. */
export function textDirectionOf(text: string, fallback: 'ltr' | 'rtl'): 'ltr' | 'rtl' {
  const firstStrong = text.match(/[\p{L}]/u)?.[0];
  if (!firstStrong) return fallback;
  return ARABIC_SCRIPT.test(firstStrong) ? 'rtl' : 'ltr';
}
