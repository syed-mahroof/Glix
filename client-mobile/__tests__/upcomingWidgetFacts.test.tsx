// What the Upcoming widget tells the user, recorded from the widget as it was
// on 2026-12-28 before its redesign. The look may change; these may not.
import React from 'react';
import { UpcomingWidget } from '../widgets/android/UpcomingWidget';
import type { WidgetPayload } from '../lib/widgetPayload';
const { buildWidgetTree } = jest.requireActual('react-native-android-widget/lib/commonjs/api/build-widget-tree');

const NOW = new Date(2026, 11, 28, 10, 49);
beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(NOW); });
afterEach(() => jest.useRealTimers());

type Node = { type: string; props: any; children?: Node[] };
const texts = (n: Node): string[] => [...(n.type === 'TextWidget' ? [n.props.text] : []), ...(n.children ?? []).flatMap(texts)].filter(Boolean);
const find = (n: Node, type: string): Node[] => [...(n.type === type ? [n] : []), ...(n.children ?? []).flatMap((c) => find(c, type))];

const at = (day: number, h = 22, m = 30) => new Date(2026, 11, day, h, m).toISOString();
const item = (id: number, title: string, date: string, more: object = {}) =>
  ({ id, episode_id: id * 10, title, poster_path: `/${id}.jpg`, next_episode: `S1 E${id}`, air_date: date, ...more });
const data = (upcoming: unknown[], more: object = {}) => ({ watchlist: [], upcoming, syncedAt: at(28), ...more }) as unknown as WidgetPayload;

/** One line per heading or row, free of size, colour and letter case. */
function facts(payload: WidgetPayload | null): string[] {
  const tree: Node = buildWidgetTree(<UpcomingWidget data={payload} />);
  const list = find(tree, 'ListWidget')[0];
  if (!list) return [`${tree.props.clickAction}: ${texts(tree).join(' | ')}`];
  return (list.children ?? []).flatMap((row) => {
    const t = texts(row);
    if (!t.length) return [];
    if (!row.props.clickAction) return [`# ${t[0].toUpperCase()}`];
    const [title, sub, ...right] = t;
    return [`${title} | ${sub.split(' · ')[0]} | ${right.join('')} | ${row.props.clickAction} ${row.props.clickActionData?.uri ?? ''} | ${find(row, 'ImageWidget').length}`];
  });
}

it('keeps the episodes, order, headings, days left, times and tap targets', () => {
  expect(facts(data([
    item(1, 'Today Show', '2026-12-28', { air_datetime: at(28, 20, 0) }),
    item(2, 'Only Murders in the Building', '2026-12-29', { air_datetime: at(29) }),
    item(3, 'Stick', '2026-12-30', { air_datetime: at(30, 17, 30) }),
    item(4, 'Bad Monkey', '2026-12-30', { episode_id: null }),
    item(5, 'Estimate', '2027-01-02', { airs_time: '12:00', airs_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, air_time_source: 'platform_estimate' }),
    item(6, 'No Poster', '2027-01-10', { poster_path: null }),
    item(7, 'Far Away', '2027-02-08', { id: undefined, episode_id: undefined }),
  ]))).toEqual([
    '# TODAY',
    'Today Show | S1 E1 | TODAY8:00 PM | OPEN_URI watchtracker://episode/10 | 1',
    '# TOMORROW',
    'Only Murders in the Building | S1 E2 | 1D10:30 PM | OPEN_URI watchtracker://episode/20 | 1',
    '# WEDNESDAY',
    'Stick | S1 E3 | 2D5:30 PM | OPEN_URI watchtracker://episode/30 | 1',
    'Bad Monkey | S1 E4 | 2D | OPEN_URI watchtracker://show/4 | 1',
    '# SATURDAY',
    'Estimate | S1 E5 | 5D~12:00 PM | OPEN_URI watchtracker://episode/50 | 1',
    '# JAN 10, 2027',
    'No Poster | S1 E6 (Sun) | 13D | OPEN_URI watchtracker://episode/60 | 0',
    '# LATER',
    'Far Away | S1 E7 (Mon) | 42D | OPEN_APP  | 1',
  ]);
});

it.each([
  ['never synced', null, ['OPEN_APP: Glix | Open Glix to sync your shows.']],
  ['signed out', data([], { loggedOut: true }), ['OPEN_APP: Glix | Log in to see upcoming episodes.']],
  ['nothing coming', data([]), ['OPEN_APP: Glix | No upcoming shows.']],
] as const)('keeps the message when %s', (_name, payload, expected) => {
  expect(facts(payload)).toEqual(expected);
});
