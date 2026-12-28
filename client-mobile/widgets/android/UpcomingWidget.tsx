import React from 'react';
import { FlexWidget, TextWidget, ImageWidget, ListWidget } from 'react-native-android-widget';
import {
  formatDayBadge,
  formatLocalAirTime,
  formatUpcomingHeaderLabel,
  formatWeekdayShort,
  isPastUpcomingLabel,
  monthDay,
  resolveDisplayDateIso,
  shouldAppendWeekday,
  todayLocalIso,
} from '../../lib/dateFormat';
import type { WidgetPayload, WidgetUpcomingItem } from '../../lib/widgetPayload';
import { DARK, type WidgetPalette } from './theme';

/** Below this width a row keeps the smaller poster and text it had before the
 *  2026-12-28 redesign, and no episode name: a title would get three letters. */
const NARROW = 250;

// Each row deep-links via the app's own `watchtracker://` scheme (app.json)
// straight to the specific upcoming episode (`app/episode/[id].tsx`) when
// one's known, falling back to the show's general page (`app/show/[id].tsx`
// — the same path router.push(`/show/${id}`) uses everywhere else), falling
// back to just opening the app. `episode_id`/`id` are only missing for
// stale cached widget data written before those fields existed.
function widgetUri(show: Partial<WidgetUpcomingItem>): string | undefined {
  if (show.episode_id != null) return `watchtracker://episode/${show.episode_id}`;
  if (show.id != null) return `watchtracker://show/${show.id}`;
  return undefined;
}

/** Day label above each group, so several shows landing on the same date
 *  read as one day's releases instead of repeating the same countdown on
 *  every row. */
function DayHeader({ label, date, count, palette }: { label: string; date: string; count: number; palette: WidgetPalette }) {
  // Only a heading that stands for one day gets the date beside it: "Jan 11,
  // 2027" is a date already, and "Later" or "Last week" cover several days.
  const oneDay = !shouldAppendWeekday(label) && !isPastUpcomingLabel(label);
  const beside = [oneDay && monthDay(new Date(`${date}T00:00:00`)), count > 1 && count].filter(Boolean).join(' · ');
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 7,
        paddingBottom: 1,
      }}
    >
      <TextWidget
        text={label.charAt(0) + label.slice(1).toLowerCase()}
        style={{ fontSize: 13, color: palette.text, fontWeight: 'bold' }}
        maxLines={1}
      />
      <TextWidget text={beside} style={{ fontSize: 12, color: palette.soft, marginLeft: 7 }} maxLines={1} />
    </FlexWidget>
  );
}

// Flat row on the widget's own black ground (no nested card fill/margins),
// which is what removes the boxed-in look and the dead gap along the right
// edge the per-row card treatment produced. The day count stays as the big
// right-aligned number, with the air time stacked beneath it.
//
// No countdown text here anymore — a home-screen widget redraws on its own
// schedule and can't tick live, so a static countdown was stale the moment
// it rendered (and, before the exact per-episode airstamp existed, wrong by
// up to a day for any slot-less show besides). The day badge plus the
// resolved local air time are the whole release-time line now.
//
// `label` is the resolved DayHeader label this row is grouped under
// (computed once per item by the parent, see `labels` below) — passed down
// purely so shouldAppendWeekday can decide whether this row's subtitle
// needs its own "(Wed)" suffix, for rows sitting under a header that
// doesn't already name a weekday (an absolute date, or 'LATER').
function UpcomingRow({ show, label, palette, narrow }: { show: WidgetUpcomingItem; label: string; palette: WidgetPalette; narrow: boolean }) {
  const uri = widgetUri(show);
  const now = new Date();
  const displayDateIso = resolveDisplayDateIso(show.air_date, show.air_datetime, show.airs_time, show.airs_timezone);
  const dayBadge = formatDayBadge(displayDateIso, now);
  // A platform-estimate slot (backend: CachedShow.air_time_source, see
  // core/airtime.py) rides the same airs_time/airs_timezone pair as a
  // confirmed TVmaze slot, so it resolves and orders identically — only
  // the displayed string needs to own up to being a guess. Excluded the
  // moment a real per-episode airDateTime is known (even for an otherwise
  // platform_estimate-sourced show), since that instant is never a guess.
  const isEstimated =
    show.airs_time != null &&
    show.airs_timezone != null &&
    show.air_time_source === 'platform_estimate' &&
    show.air_datetime == null;
  const airTime = formatLocalAirTime(show.air_date, show.air_datetime, show.airs_time, show.airs_timezone, isEstimated);
  const weekdaySuffix = shouldAppendWeekday(label) ? ` (${formatWeekdayShort(displayDateIso)})` : '';
  // Absent from data saved by an older version; "TBA" says nothing.
  const name = !narrow && show.episode_title && show.episode_title !== 'TBA' ? ` · ${show.episode_title}` : '';
  const days = dayBadge.match(/^(-?\d+)(D)$/);
  return (
    <FlexWidget
      clickAction={uri ? 'OPEN_URI' : 'OPEN_APP'}
      clickActionData={uri ? { uri } : undefined}
      style={{
        height: 66,
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 16,
        paddingRight: 16,
      }}
    >
      {show.poster_path ? (
        <ImageWidget
          image={`https://image.tmdb.org/t/p/w200${show.poster_path}`}
          imageWidth={narrow ? 32 : 38}
          imageHeight={narrow ? 46 : 56}
          radius={7}
          resizeMode="cover"
          style={{ marginRight: narrow ? 8 : 12 }}
        />
      ) : null}
      <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
        <TextWidget
          text={show.title}
          style={{ fontSize: narrow ? 14 : 15.5, color: palette.text, fontWeight: 'bold' }}
          maxLines={1}
          truncate="END"
        />
        <TextWidget
          text={`${show.next_episode}${weekdaySuffix}${name}`}
          style={{ fontSize: narrow ? 11 : 12.5, color: palette.soft, marginTop: 1 }}
          maxLines={1}
          truncate="END"
        />
      </FlexWidget>
      {/* Day badge over air time, right-aligned — the layout the reference
          widget uses. The time row is dropped entirely (not blanked) for
          shows with no known slot, so those rows keep the badge vertically
          centred instead of sitting above an empty line. */}
      <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end', marginLeft: narrow ? 0 : 8 }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextWidget
            text={days ? days[1] : dayBadge}
            style={{ fontSize: days ? 23 : 13, color: palette.accent, fontWeight: 'bold' }}
            maxLines={1}
          />
          {days ? (
            <TextWidget text={days[2]} style={{ fontSize: 13, color: palette.accent, fontWeight: 'bold', marginLeft: 1 }} maxLines={1} />
          ) : null}
        </FlexWidget>
        {airTime ? (
          <TextWidget text={airTime} style={{ fontSize: narrow ? 11 : 12.5, color: palette.soft }} maxLines={1} />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}

/** Starts where the titles start, so the posters read as one column. */
function Divider({ palette }: { palette: WidgetPalette }) {
  return (
    <FlexWidget style={{ width: 'match_parent', paddingLeft: 66, paddingRight: 16, paddingTop: 5 }}>
      <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: palette.line }} />
    </FlexWidget>
  );
}

export function UpcomingWidget({ data, palette = DARK, width = NARROW }: { data: WidgetPayload | null; palette?: WidgetPalette; width?: number }) {
  const items: WidgetUpcomingItem[] = data?.upcoming ?? [];

  if (items.length === 0) {
    // Same three-way split as widgets/android/WatchlistWidget.tsx — never
    // synced vs. signed out vs. genuinely nothing airing soon.
    const message =
      data == null
        ? 'Open Glix to sync your shows.'
        : data.loggedOut
          ? 'Log in to see upcoming episodes.'
          : 'No upcoming shows.';
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: palette.ground,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
          borderRadius: 16,
        }}
      >
        <TextWidget text="Glix" style={{ fontSize: 16, color: palette.accent, fontWeight: 'bold' }} />
        <TextWidget text={message} style={{ fontSize: 14, color: palette.text, marginTop: 8 }} />
      </FlexWidget>
    );
  }

  // The full windowed/capped list (lib/widgetPayload.ts's UPCOMING_CAP)
  // goes into the native ListWidget's children — it's a real scrolling
  // RemoteViews collection (RNWidgetCollectionService), so anything beyond
  // the visible rows is reached by scrolling, not by building more JS
  // elements up front. Slicing again here by measured height used to throw
  // away everything past the first screenful before the list ever got a
  // chance to scroll to it.
  const now = new Date();
  // One pass to resolve each row's label and tally counts, instead of
  // re-scanning the whole (capped-at-50, but still O(n²)) array once per
  // distinct label boundary — labels are computed once per item either way.
  const dates = items.map((show) => resolveDisplayDateIso(show.air_date, show.air_datetime, show.airs_time, show.airs_timezone));
  const labels = dates.map((date) => formatUpcomingHeaderLabel(date, now));
  const todayIso = todayLocalIso(now);
  const weekEndIso = todayLocalIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));
  const thisWeek = dates.filter((date) => date >= todayIso && date <= weekEndIso).length;
  const labelCounts = new Map<string, number>();
  for (const label of labels) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);

  const children: React.JSX.Element[] = [];
  let lastLabel: string | null = null;
  items.forEach((show, idx) => {
    const label = labels[idx];
    if (label !== lastLabel) {
      if (lastLabel !== null) children.push(<Divider key={`div-${label}`} palette={palette} />);
      children.push(<DayHeader key={`head-${label}`} label={label} date={dates[idx]} count={labelCounts.get(label)!} palette={palette} />);
      lastLabel = label;
    }
    children.push(<UpcomingRow key={`${show.id}-${show.air_date}-${idx}`} show={show} label={label} palette={palette} narrow={width < NARROW} />);
  });

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: palette.ground,
        borderRadius: 16,
        flexDirection: 'column',
      }}
    >
      <FlexWidget style={{ width: 'match_parent', height: 34, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 16, paddingTop: 12 }}>
        <TextWidget
          text="AIRING SOON"
          style={{ fontSize: 12.5, color: palette.accent, fontWeight: 'bold', letterSpacing: 0.5 }}
          maxLines={1}
        />
        <FlexWidget style={{ flex: 1, flexDirection: 'column', alignItems: 'flex-end' }}>
          <TextWidget text={thisWeek ? `${thisWeek} this week` : ''} style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} />
        </FlexWidget>
      </FlexWidget>
      {/* Scrolls through the whole windowed list; the row budget above only
          bounds how much is built, not what's reachable within it. */}
      <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>{children}</ListWidget>
    </FlexWidget>
  );
}
