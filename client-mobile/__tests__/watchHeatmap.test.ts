// Heatmap days are calendar dates ("YYYY-MM-DD"). The grid must place them
// on the right weekday/month in every device time zone, and the full-year
// view must end on the viewer's own today.
//
// Jest can't switch the process time zone per test (each test file gets a
// copy of process.env), so `inZone` emulates a fixed UTC offset by mapping
// Date's local getters onto UTC getters of the shifted instant — exactly
// what a real zone at that offset does to them.
import { buildDenseYearDays, buildGrid } from '../components/WatchHeatmap';

const day = (date: string) => ({ date, episodes_watched: 1, minutes_watched: 30, intensity: 1 });
const emptyYear = { year: 2026, episodes_watched: 0, minutes_watched: 0, days_active: 0, max_episodes_in_a_day: 0 };

function inZone(offsetHours: number) {
  const shifted = (d: Date) => new Date(d.getTime() + offsetHours * 3_600_000);
  const pairs = [
    ['getFullYear', 'getUTCFullYear'], ['getMonth', 'getUTCMonth'], ['getDate', 'getUTCDate'],
    ['getDay', 'getUTCDay'], ['getHours', 'getUTCHours'], ['getMinutes', 'getUTCMinutes'],
  ] as const;
  for (const [local, utc] of pairs) {
    jest.spyOn(Date.prototype, local).mockImplementation(function (this: Date) {
      return shifted(this)[utc]();
    });
  }
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe.each([['New York', -5], ['UTC', 0], ['Kolkata', 5.5]])('in %s', (_name, offset) => {
  beforeEach(() => inZone(offset as number));

  it('puts a Sunday in the first row and labels its month correctly', () => {
    // 2026-03-01 is a Sunday.
    const { weeks, monthLabels } = buildGrid([day('2026-03-01'), day('2026-03-02')]);
    expect(weeks[0][0]?.date).toBe('2026-03-01');
    expect(monthLabels[0]).toEqual({ col: 0, label: 'Mar' });
  });
});

it('full-year view ends on today in a zone behind UTC (New York evening)', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-05T02:00:00Z')); // Dec 4, 21:00 local
  inZone(-5);
  const days = buildDenseYearDays({ ...emptyYear, days: [] });
  expect(days[0].date).toBe('2026-01-01');
  expect(days[days.length - 1].date).toBe('2026-12-04');
});

it('full-year view ends on today in a zone ahead of UTC (Kolkata after midnight)', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-04T20:00:00Z')); // Dec 5, 01:30 local
  inZone(5.5);
  const days = buildDenseYearDays({ ...emptyYear, days: [day('2026-12-05')] });
  expect(days[days.length - 1]).toEqual(day('2026-12-05'));
});
