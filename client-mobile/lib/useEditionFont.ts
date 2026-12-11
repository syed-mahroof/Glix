// Loads an End Credits edition's display font, only when that edition mounts.
// The requires live in this map so Metro bundles the files; nothing loads until the hook runs.
import { useFonts } from 'expo-font';

import type { Edition } from './endCredits';

const FONTS: Record<Edition, Record<string, number>> = {
  terrain: {},
  aurora: {},
  mixtape: { 'ArchivoBlack-Regular': require('../assets/fonts/ArchivoBlack-Regular.ttf') },
  rollcredits: {
    'CormorantGaramond-Medium': require('../assets/fonts/CormorantGaramond-Medium.ttf'),
    'CormorantGaramond-MediumItalic': require('../assets/fonts/CormorantGaramond-MediumItalic.ttf'),
  },
  marquee: { 'BebasNeue-Regular': require('../assets/fonts/BebasNeue-Regular.ttf') },
  channel: { 'VT323-Regular': require('../assets/fonts/VT323-Regular.ttf') },
};

/** true once the edition's font is ready (at once for editions that use the app type). Never blocks: callers render the app font until then. */
export function useEditionFont(edition: Edition): boolean {
  const map = FONTS[edition];
  const [loaded] = useFonts(map);
  return Object.keys(map).length === 0 || loaded;
}
