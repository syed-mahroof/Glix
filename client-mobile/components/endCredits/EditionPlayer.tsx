// Plays one year's End Credits in that year's edition. Each edition is a
// React.lazy module so nothing loads until /end-credits opens. No edition
// registered yet -> today's EndCreditsStory.

import React, { lazy, Suspense } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import EndCreditsStory from '../EndCreditsStory';
import { editionFor, lookFor, type Edition } from '../../lib/endCredits';
import { resolveTint } from '../../lib/endCreditsTint';
import { useAppTheme } from '../../lib/theme';
import type { TheaterYear } from '../../store/listsStore';
import type { YearReview } from '../../store/watchStore';
import type { EditionProps } from './types';

type Registry = Partial<Record<Edition, React.LazyExoticComponent<React.ComponentType<EditionProps>>>>;

export const EDITION_COMPONENTS: Registry = {
  terrain: lazy(() => import('./terrain/TerrainEdition')),
  mixtape: lazy(() => import('./mixtape/MixtapeEdition')),
  rollcredits: lazy(() => import('./rollcredits/RollCreditsEdition')),
  marquee: lazy(() => import('./marquee/MarqueeEdition')),
  channel: lazy(() => import('./channel/ChannelEdition')),
  aurora: lazy(() => import('./aurora/AuroraEdition')),
};


interface Props {
  review: YearReview;
  theater?: TheaterYear;
  year: number;
  override?: { edition?: Edition; look?: 0 | 1 | 2 } | null;
  onClose(): void;
  onBreakdown(): void;
  components?: Registry;
}

export default function EditionPlayer({ review, theater, year, override, onClose, onBreakdown, components = EDITION_COMPONENTS }: Props) {
  const { theme } = useAppTheme();
  const scheduled = editionFor(year);
  const edition = override?.edition ?? (scheduled === 'posterwall' ? undefined : scheduled);
  const Edition = edition ? components[edition] : undefined;
  if (!Edition) return <EndCreditsStory review={review} theater={theater} onClose={onClose} onBreakdown={onBreakdown} />;
  const { vol, look } = lookFor(year);
  return (
    <Suspense fallback={<View style={styles.center}><ActivityIndicator size="large" color={theme.colors.accentInk} /></View>}>
      <Edition review={review} theater={theater} year={year} vol={vol} look={override?.look ?? look} tint={resolveTint(review)} onClose={onClose} onBreakdown={onBreakdown} />
    </Suspense>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
