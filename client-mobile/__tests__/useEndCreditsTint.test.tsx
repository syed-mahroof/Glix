jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { api } from '../lib/api';
import { releaseEndCreditsYear, useEndCreditsReview, useEndCreditsSeason } from '../lib/useEndCredits';

const get = api.get as jest.Mock;

describe('End Credits personal tint fetch', () => {
  beforeEach(() => {
    get.mockReset();
    get.mockResolvedValue({ data: { year: 2027, episodes_watched: 1 } });
  });
  afterEach(() => jest.useRealTimers());

  it('asks the backend for the accent colour', async () => {
    await renderHook(() => useEndCreditsReview(2027));
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0][0]).toBe('/analytics/year-review/');
    expect(get.mock.calls[0][1].params).toEqual(expect.objectContaining({ year: 2027, accent: 1 }));
  });

  it('does not send accent for a pre-edition year', async () => {
    await renderHook(() => useEndCreditsReview(2026));
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls[0][1].params).toEqual({ year: 2026, timezone: expect.any(String) });
  });

  it('releaseEndCreditsYear makes the next load refetch', async () => {
    const a = await renderHook(() => useEndCreditsReview(2030));
    await waitFor(() => expect(a.result.current.review).not.toBeNull());
    releaseEndCreditsYear(2030);
    const b = await renderHook(() => useEndCreditsReview(2030));
    await waitFor(() => expect(b.result.current.review).not.toBeNull());
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('drops cached reviews when the season ends, so a later load refetches', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'] });
    jest.setSystemTime(new Date(2028, 11, 20)); // in season (year 2028)
    let onChange: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
      onChange = cb;
      return { remove: jest.fn() };
    }) as never);

    const season = await renderHook(() => useEndCreditsSeason());
    expect(season.result.current).toBe(2028);
    const first = await renderHook(() => useEndCreditsReview(2028));
    await waitFor(() => expect(first.result.current.review).not.toBeNull());
    expect(get).toHaveBeenCalledTimes(1);

    jest.setSystemTime(new Date(2029, 2, 1)); // out of season
    await act(async () => onChange('active'));
    expect(season.result.current).toBeNull();

    const later = await renderHook(() => useEndCreditsReview(2028));
    await waitFor(() => expect(later.result.current.review).not.toBeNull());
    expect(get).toHaveBeenCalledTimes(2);
  });
});
