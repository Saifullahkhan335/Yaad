import type { FlexStyle, TextStyle, ViewStyle } from 'react-native';

/**
 * Yaad mirrors its layout in software rather than through `I18nManager`.
 *
 * `I18nManager.forceRTL` needs a native reload and is reset by Expo Go every
 * time the launcher is opened, which would make the Urdu UI untestable during
 * development and would flip the layout for the whole process rather than for
 * the current UI language. Every directional style therefore goes through these
 * helpers, which take the logical direction and return physical values.
 */
export type Dir = 'ltr' | 'rtl';

export function row(dir: Dir): Pick<FlexStyle, 'flexDirection'> {
  return { flexDirection: dir === 'rtl' ? 'row-reverse' : 'row' };
}

export function rowReverse(dir: Dir): Pick<FlexStyle, 'flexDirection'> {
  return { flexDirection: dir === 'rtl' ? 'row' : 'row-reverse' };
}

/** Text alignment that follows the reading direction. */
export function align(dir: Dir): Pick<TextStyle, 'textAlign'> {
  return { textAlign: dir === 'rtl' ? 'right' : 'left' };
}

export function alignEnd(dir: Dir): Pick<TextStyle, 'textAlign'> {
  return { textAlign: dir === 'rtl' ? 'left' : 'right' };
}

/** Padding on the leading (reading-start) edge. */
export function padStart(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { paddingRight: value } : { paddingLeft: value };
}

export function padEnd(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { paddingLeft: value } : { paddingRight: value };
}

export function marginStart(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { marginRight: value } : { marginLeft: value };
}

export function marginEnd(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { marginLeft: value } : { marginRight: value };
}

/** Border on the leading edge — used by the accent rail on overdue rows. */
export function borderStart(dir: Dir, width: number, color: string): ViewStyle {
  return dir === 'rtl'
    ? { borderRightWidth: width, borderRightColor: color }
    : { borderLeftWidth: width, borderLeftColor: color };
}

export function absStart(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { right: value } : { left: value };
}

export function absEnd(dir: Dir, value: number): ViewStyle {
  return dir === 'rtl' ? { left: value } : { right: value };
}

/** Chevrons and back arrows point the other way in RTL. */
export function flipIcon(dir: Dir): ViewStyle {
  return dir === 'rtl' ? { transform: [{ scaleX: -1 }] } : {};
}
