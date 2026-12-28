import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, ChevronRight, Plus } from 'lucide-react-native';

import type { PosterSelection } from './HorizontalMediaList';
import CinematicLift from './CinematicLift';
import PressableScale from './PressableScale';
import { usePeekWatchlist } from './QuickPeek';
import { useAppTheme } from '../lib/theme';

interface Props {
  selection: PosterSelection;
  metadata: string;
  onClose: () => void;
}

export default function DiscoverPosterPeek({ selection, metadata, onClose }: Props) {
  const { item, onDetails } = selection;
  const { theme: { colors: c } } = useAppTheme();
  const { saving, failed, add, onWatchlist } = usePeekWatchlist({
    kind: item.media_type === 'movie' ? 'movie' : 'show', tmdbId: item.tmdb_id,
  });
  const label = onWatchlist ? 'On watchlist' : saving ? 'Adding…' : failed ? 'Retry' : 'Watchlist';

  return (
    <CinematicLift origin={selection} title={item.title} posterPath={item.poster_path}
      backdropPath={item.backdrop_path} onClose={onClose}>
      {open => (
        <>
          <Text style={{ color: c.textSecondary }}>{metadata}  ·  <Text style={{ color: c.accentInk }}>★ {item.vote_average.toFixed(1)}</Text></Text>
          {!!item.overview && <Text numberOfLines={3} style={[styles.synopsis, { color: c.textSecondary }]}>{item.overview}</Text>}
          <View style={styles.actions}>
            <PressableScale accessibilityLabel={label} disabled={saving || onWatchlist} onPress={add}
              accessibilityState={{ disabled: saving || onWatchlist, busy: saving }}
              style={[styles.action, { flexGrow: 1.25, backgroundColor: onWatchlist ? c.glassFill : c.accentFill }]}>
              {onWatchlist ? <Check size={16} color={c.textPrimary} /> : <Plus size={16} color={c.onAccent} />}
              <Text style={[styles.label, { color: onWatchlist ? c.textPrimary : c.onAccent }]}>{label}</Text>
            </PressableScale>
            <PressableScale accessibilityLabel="Details" style={[styles.action, { backgroundColor: c.glassFill, borderColor: c.edgeLight, borderWidth: 1 }]}
              onPress={() => open(onDetails)}>
              <Text style={[styles.label, { color: c.textPrimary }]}>Details</Text>
              <ChevronRight size={16} color={c.textPrimary} />
            </PressableScale>
          </View>
        </>
      )}
    </CinematicLift>
  );
}

const styles = StyleSheet.create({
  synopsis: { fontSize: 15, lineHeight: 20 },
  actions: { marginTop: 5, flexDirection: 'row', gap: 10 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44, borderRadius: 13, paddingHorizontal: 6 },
  label: { fontWeight: '700', fontSize: 14, flexShrink: 1 },
});
