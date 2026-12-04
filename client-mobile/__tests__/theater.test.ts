jest.mock('lucide-react-native', () => ({}));
import { buildTheaterRows, shortVisitDate, theaterFormatLabel, type TheaterVisit } from '../lib/theater';

const visit = (id: number, watched_on: string | null): TheaterVisit => ({
  id,
  tmdb_id: id,
  title: `Film ${id}`,
  poster_path: null,
  watched_on,
  screen: '',
  is_3d: false,
  format: '',
  created_at: '2026-11-30T10:00:00Z',
});

describe('theater helpers', () => {
  it('labels any screen and 3D combination', () => {
    expect(theaterFormatLabel('imax', true)).toBe('IMAX 3D');
    expect(theaterFormatLabel('pxl', false)).toBe('PXL');
    expect(theaterFormatLabel('', true)).toBe('3D');
    expect(theaterFormatLabel('', false)).toBe('');
  });

  it('formats visit dates relative to now without Intl', () => {
    const now = new Date(2026, 10, 30);
    expect(shortVisitDate('2026-11-30', now)).toBe('Today');
    expect(shortVisitDate('2026-11-29', now)).toBe('Yesterday');
    expect(shortVisitDate('2026-11-14', now)).toBe('Sat, 14 Nov');
    expect(shortVisitDate('2025-12-25', now)).toBe('Thu, 25 Dec 2025');
  });

  it('groups by month in order, chunks into poster rows, puts undated last', () => {
    const rows = buildTheaterRows(
      [visit(1, '2026-11-28'), visit(2, '2026-11-14'), visit(3, '2026-11-02'), visit(4, '2026-11-01'),
        visit(5, '2026-10-10'), visit(6, null)],
      3,
    );
    expect(rows.map((r) => (r.type === 'header' ? `${r.label}:${r.count}` : r.visits.map((v) => v.id).join(',')))).toEqual([
      'November 2026:4', '1,2,3', '4', 'October 2026:1', '5', 'Date not set:1', '6',
    ]);
  });
});

describe('copySummary', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { copySummary } = require('../components/CopyToListSheet');
  const names = { '7': 'Favourites' };

  it('mentions movies that were already in Theater watches', () => {
    expect(copySummary({ copied: { '7': 3 }, theater_added: 0, skipped_unreleased: 0 }, names, 3))
      .toBe('Copied 3 to Favourites. 3 already in Theater watches.');
  });

  it('reports additions and unreleased skips together', () => {
    expect(copySummary({ copied: {}, theater_added: 2, skipped_unreleased: 1 }, names, 3))
      .toBe('Copied 2 to Theater watches. 1 unreleased movie skipped.');
  });
});
