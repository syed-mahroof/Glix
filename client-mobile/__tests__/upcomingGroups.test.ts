// Same-day episodes of one show collapse into one expandable group entry.
import { formatEpisodeRange, groupUpcomingItemsByDate, type UpcomingItem } from '../lib/upcoming';

const now = new Date('2026-11-18T12:00:00');

function item(showId: number, ep: number, airDate = '2026-11-18', season = 2): UpcomingItem {
  return {
    key: `${showId}-${season}-${ep}`,
    showTitle: `Show ${showId}`,
    posterPath: null,
    episodeTitle: `Ep ${ep}`,
    seasonNumber: season,
    episodeNumber: ep,
    airDate,
    airDateTime: null,
    tmdbShowId: showId,
    episodeId: showId * 100 + ep,
    airsTime: null,
    airsTimezone: null,
  };
}

describe('groupUpcomingItemsByDate', () => {
  it('folds a same-day binge drop into one group at the first episode position', () => {
    const items = [item(1, 1), item(2, 4), ...Array.from({ length: 9 }, (_, i) => item(1, i + 2))];
    const entries = groupUpcomingItemsByDate(items, now);
    expect(entries.map((e) => e.type)).toEqual(['header', 'group', 'item']);
    const header = entries[0];
    expect(header.type === 'header' && header.count).toBe(11); // episodes, not cards
    const group = entries[1];
    expect(group.type === 'group' && group.items.map((i) => i.episodeNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('keeps a weekly show (one episode per day) as plain rows', () => {
    const entries = groupUpcomingItemsByDate([item(1, 1, '2026-11-25'), item(1, 2, '2026-12-02')], now);
    expect(entries.filter((e) => e.type === 'item')).toHaveLength(2);
    expect(entries.some((e) => e.type === 'group')).toBe(false);
  });
});

describe('formatEpisodeRange', () => {
  it('formats contiguous, gapped and cross-season ranges', () => {
    expect(formatEpisodeRange([1, 2, 3].map((n) => item(1, n)))).toBe('S02 · E01–E03');
    expect(formatEpisodeRange([1, 2, 4, 5].map((n) => item(1, n)))).toBe('S02 · E01–E02, E04–E05');
    expect(formatEpisodeRange([item(1, 9, '2026-11-18', 1), item(1, 1)])).toBe('S01E09–S02E01');
  });
});
