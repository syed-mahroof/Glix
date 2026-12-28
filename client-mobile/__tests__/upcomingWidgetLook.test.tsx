import React from 'react';
import { Appearance } from 'react-native';
import { UpcomingWidget } from '../widgets/android/UpcomingWidget';
import { DARK, LIGHT, themed } from '../widgets/android/theme';
import type { WidgetPayload } from '../lib/widgetPayload';
const { buildWidgetTree } = jest.requireActual('react-native-android-widget/lib/commonjs/api/build-widget-tree');

beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date(2026, 11, 28, 10, 49)); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const row = (id: number, date: string, episode_title?: string) =>
  ({ id, episode_id: id, title: `Show ${id}`, poster_path: null, next_episode: `S1 E${id}`, air_date: date, episode_title });
const data = (...upcoming: unknown[]) => ({ watchlist: [], upcoming, syncedAt: '2026-12-28T00:00:00Z' }) as unknown as WidgetPayload;
const draw = (d: WidgetPayload, palette = DARK) => JSON.stringify(buildWidgetTree(<UpcomingWidget data={d} palette={palette} />));

it('names the episode, and leaves out a missing or unknown name', () => {
  const out = draw(data(row(1, '2026-12-29', 'London Bridges'), row(2, '2026-12-29', 'TBA'), row(3, '2026-12-29')));
  expect(out).toContain('"S1 E1 · London Bridges"');
  expect(out).toContain('"S1 E2"');
  expect(out).toContain('"S1 E3"');
});

it('counts the releases of the next 7 days, today included', () => {
  const out = draw(data(row(1, '2026-12-28'), row(2, '2027-01-03'), row(3, '2027-01-04')));
  expect(out).toContain('"2 this week"');
  expect(draw(data(row(3, '2027-01-04')))).not.toContain('this week');
});

it('writes the date beside a near day, once, and keeps the count of a busy day', () => {
  const out = draw(data(row(1, '2026-12-29'), row(2, '2026-12-30'), row(3, '2026-12-30'), row(4, '2027-01-10')));
  expect(out).toContain('"Tomorrow"');
  expect(out).toContain('"Dec 29"');
  expect(out).toContain('"Dec 30 · 2"');
  expect(out.match(/Jan 10/g)).toHaveLength(1);
});

it('puts no single date beside a heading that covers several days', () => {
  const out = draw(data(row(1, '2026-12-24'), row(2, '2026-12-26')));
  expect(out).toContain('"Last week"');
  expect(out).not.toMatch(/Dec 2[46]/);
});

it('uses dark text on the light ground and never the bright lime there', () => {
  const out = draw(data(row(1, '2026-12-29')), LIGHT).toUpperCase();
  expect(out).toContain(LIGHT.accent.toUpperCase());
  expect(out).not.toContain('E4FA1A');
  expect(out).not.toContain('"COLOR":"#FFFFFF"');
});

it('leaves a name on a narrow widget the room it always had', () => {
  const show = { ...row(1, '2026-12-29', 'London Bridges'), poster_path: '/p.jpg' };
  const at = (width?: number) => JSON.stringify(buildWidgetTree(<UpcomingWidget data={data(show)} width={width} />));
  expect(at(180)).toContain('"imageWidth":32');
  expect(at(180)).not.toContain('London');
  expect(at(364)).toContain('"imageWidth":38');
  expect(at()).toContain('"imageWidth":38');
});

it('draws both themes up to 25 rows, then only the theme of the phone', () => {
  const drawn: string[] = [];
  const el = (p: typeof DARK) => { drawn.push(p === DARK ? 'dark' : 'light'); return <UpcomingWidget data={null} palette={p} />; };
  expect(themed(25, el)).toHaveProperty('dark');
  expect(drawn.splice(0)).toEqual(['light', 'dark']);
  const scheme = jest.spyOn(Appearance, 'getColorScheme');
  scheme.mockReturnValue('light'); expect(themed(26, el)).not.toHaveProperty('dark');
  scheme.mockReturnValue('dark'); themed(26, el);
  scheme.mockReturnValue(null); themed(26, el);
  expect(drawn).toEqual(['light', 'dark', 'dark']);
});
