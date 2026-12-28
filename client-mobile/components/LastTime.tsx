import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { lastTime } from '../lib/episodeMilestones';
import { useAppTheme } from '../lib/theme';
import type { Episode, WatchlistEntry } from '../store/watchStore';
import GlassSurface from './GlassSurface';
import PressableScale from './PressableScale';

const code = (episode: Episode) => `S${episode.season_number} E${episode.episode_number}`;

function Recap({ episode }: { episode: Episode }) {
  const [summary, setSummary] = useState(episode.overview);
  const { theme: { colors: c } } = useAppTheme();
  useEffect(() => {
    if (episode.overview) return;
    let active = true;
    api.get<Episode>(`/episodes/${episode.tmdb_id}/`).then(({ data }) => {
      if (active) setSummary(data.overview || '');
    }).catch(() => { if (active) setSummary(''); });
    return () => { active = false; };
  }, [episode.tmdb_id, episode.overview]);
  return <View style={{ gap: 5 }}>
    <Text style={{ color: c.textPrimary, fontWeight: '600' }}>{code(episode)} · {episode.title}</Text>
    <Text style={{ color: c.textSecondary, lineHeight: 20 }}>
      {summary === undefined ? 'Loading recap…' : summary || 'Summary unavailable.'}
    </Text>
  </View>;
}

export default function LastTime({ entry }: { entry: WatchlistEntry }) {
  const { theme: { colors: c } } = useAppTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const info = React.useMemo(() => lastTime(entry), [entry]);
  if (!info) return null;
  const { days, next, watched, total, recaps } = info;
  return <GlassSurface radius={16} style={{ marginHorizontal: 20, marginTop: 16, padding: 16, gap: 12 }}>
    <Text style={{ color: c.textPrimary, fontSize: 19, fontWeight: '700' }}>Last Time</Text>
    <Text style={{ color: c.textSecondary }}>{days} days away · Season {next.season_number} · {watched}/{total} watched</Text>
    <View style={{ height: 4, borderRadius: 2, backgroundColor: c.hairline }}>
      <View style={{ height: 4, borderRadius: 2, width: `${100 * watched / total}%`, backgroundColor: c.accentInk }} />
    </View>
    <PressableScale accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ paddingVertical: 10 }}>
      <Text style={{ color: c.accentInk, fontWeight: '600' }}>{open ? 'Hide recap' : 'Recap watched episodes'}</Text>
    </PressableScale>
    {open && recaps.map(episode => <Recap key={episode.tmdb_id} episode={episode} />)}
    <PressableScale accessibilityRole="button" onPress={() => router.push(`/episode/${next.tmdb_id}`)}
      style={{ backgroundColor: c.accentFill, padding: 14, borderRadius: 14 }}>
      <Text style={{ textAlign: 'center', fontWeight: '700', color: c.onAccent }}>Continue to {code(next)}</Text>
    </PressableScale>
  </GlassSurface>;
}
