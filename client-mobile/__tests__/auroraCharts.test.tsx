import React from 'react';
import { render, screen, within } from '@testing-library/react-native';

let mockH = 667;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: mockH, scale: 2, fontScale: 1 }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import { CountUp, LightBar, Ribbon, Ranked, Rings, genreShares, monthHours, peakIndex, rankRows } from '../components/endCredits/aurora/auroraCharts';
import { AuCtx, PALS } from '../components/endCredits/aurora/auroraUi';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';

const wrap = (el: React.ReactElement, reduce = false) => (
  <AuCtx.Provider value={{ active: true, reduce, look: 0, tint: '#3a6ea5', pal: PALS[0] }}>{el}</AuCtx.Provider>
);
const hidden = { includeHiddenElements: true };

describe('peakIndex', () => {
  it('first max wins; empty or all zero is -1', () => {
    expect(peakIndex([1, 5, 5, 2])).toBe(1);
    expect(peakIndex([0, 0])).toBe(-1);
    expect(peakIndex([])).toBe(-1);
  });
});

describe('Ribbon', () => {
  const values = [1, 0, 3, 9, 2, 2, 4, 1, 1, 1, 1, 1];
  it('draws one bar per value, one peak, one labelled element', async () => {
    await render(wrap(<Ribbon values={values} labels={'JFMAMJJASOND'.split('')} label="Hours by month. Apr was highest." />));
    expect(screen.getAllByTestId('au-bar', hidden)).toHaveLength(12);
    const peaks = screen.getAllByTestId('au-bar-peak', hidden);
    expect(peaks).toHaveLength(1);
    expect(within(screen.getAllByTestId('au-bar', hidden)[3]).getByTestId('au-bar-peak', hidden)).toBe(peaks[0]);
    expect(screen.getByLabelText('Hours by month. Apr was highest.')).toBeTruthy();
  });
});

describe('LightBar', () => {
  it('renders', async () => {
    await render(wrap(<LightBar share={0.5} peak />));
    expect(screen.getByTestId('au-lightbar', hidden)).toBeTruthy();
  });
});

describe('CountUp', () => {
  it('Reduce Motion shows the final value at once', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, true));
    expect(screen.getByText('1,412', hidden)).toBeTruthy();
  });
  it('label is the final value before the count runs', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, false));
    expect(screen.getByTestId('au-count', hidden).props.accessibilityLabel).toBe('1,412');
  });
});

describe('data helpers', () => {
  it('monthHours', () => {
    expect(monthHours({ ...SAMPLE_REVIEW, months: undefined })).toBeNull();
    const m = monthHours(SAMPLE_REVIEW)!;
    expect(m).toHaveLength(12);
    const total = SAMPLE_REVIEW.months!.reduce((a, x) => a + x.series_minutes + x.movie_minutes, 0) / 60;
    expect(m.reduce((a, b) => a + b, 0)).toBeCloseTo(total);
  });
  it('rankRows uses minutes when matched, episodes otherwise', () => {
    const base = { poster_path: null, media_type: 'tv' as const, watches: 1, rewatches: 0, first_watched: '', last_watched: '', rating: null };
    const pool = [{ ...base, tmdb_id: 1, title: 'A', episodes_watched: 5, minutes_watched: 9660 }];
    const rows = rankRows([{ tmdb_id: 1, title: 'A', poster_path: null, episodes_watched: 5 }, { tmdb_id: 2, title: 'B', poster_path: null, episodes_watched: 12 }], pool, 5);
    expect(rows[0].text).toBe('161 h');
    expect(rows[1].text).toBe('12 ep');
  });
  it('genreShares', () => {
    expect(genreShares([{ genre: 'Drama', count: 1 }])).toEqual([{ genre: 'Drama', pct: 100 }]);
    expect(genreShares(Array.from({ length: 7 }, (_, i) => ({ genre: `G${i}`, count: 1 })))).toHaveLength(5);
  });
});

describe('Ranked and Rings', () => {
  it('Ranked shows title and text (2 lines on a tall phone)', async () => {
    mockH = 844;
    await render(wrap(<Ranked rows={[{ id: 1, title: 'Night Shift', poster: null, value: 5, text: '61 h' }]} />));
    expect(screen.getByText('Night Shift', hidden).props.numberOfLines).toBe(2);
    expect(screen.getByText('61 h', hidden)).toBeTruthy();
    mockH = 667;
  });
  it('Rings legend', async () => {
    await render(wrap(<Rings shares={[{ genre: 'Drama', pct: 65 }, { genre: 'Sci-Fi', pct: 35 }]} label="Top genres" />));
    expect(screen.getByText('Drama', hidden)).toBeTruthy();
    expect(screen.getByText('65%', hidden)).toBeTruthy();
    expect(screen.getByLabelText('Top genres')).toBeTruthy();
  });
});
