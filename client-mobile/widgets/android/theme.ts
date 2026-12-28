import type { JSX } from 'react';
import { Appearance } from 'react-native';
import type { ColorProp, WidgetRepresentation } from 'react-native-android-widget';

/** Glix's light and dark tokens (lib/theme.ts) as plain values: that file pulls
 *  in React hooks and stores, which a widget drawn with the app closed must not. */
export interface WidgetPalette { ground: ColorProp; text: ColorProp; soft: ColorProp; accent: ColorProp; line: ColorProp }

export const DARK: WidgetPalette = {
  ground: '#000000', text: '#FFFFFF', soft: 'rgba(255, 255, 255, 0.72)', accent: '#E4FA1A', line: 'rgba(255, 255, 255, 0.12)',
};
export const LIGHT: WidgetPalette = {
  ground: '#FBFBF8', text: '#111308', soft: 'rgba(17, 19, 8, 0.72)', accent: '#434F08', line: 'rgba(17, 19, 8, 0.12)',
};

// The library downloads every poster again for each theme, and Android ends a
// background redraw after about 30 seconds. 25 rows twice is the 50 rows that
// were always drawn; a longer list is drawn once, in the phone's theme now.
const BOTH_THEMES_MAX_ROWS = 25;

/** What Android needs to follow the phone's own light or dark theme. */
export function themed(rows: number, draw: (palette: WidgetPalette) => JSX.Element): WidgetRepresentation {
  if (rows <= BOTH_THEMES_MAX_ROWS) return { light: draw(LIGHT), dark: draw(DARK) };
  return draw(Appearance.getColorScheme() === 'light' ? LIGHT : DARK);
}
