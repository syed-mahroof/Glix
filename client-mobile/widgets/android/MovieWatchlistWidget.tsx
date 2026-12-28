import React from 'react';
import { FlexWidget, ImageWidget, ListWidget, TextWidget, type WidgetRepresentation } from 'react-native-android-widget';
import { movieGroup, type MovieWidgetData, type MovieWidgetItem } from '../../lib/movieWidget';
import { themed, type WidgetPalette } from './theme';

interface Size { width: number; height: number }
interface Drawn { movie: MovieWidgetItem; palette: WidgetPalette }

const open = (movie: MovieWidgetItem) =>
  ({ clickAction: 'OPEN_URI', clickActionData: { uri: `watchtracker://movie/${movie.id}` } }) as const;
const details = (movie: MovieWidgetItem) => [movie.year, movie.genre].filter(Boolean).join(' · ');

function Poster({ movie, width, height }: { movie: MovieWidgetItem; width: number; height: number }) {
  return (
    <ImageWidget
      image={`https://image.tmdb.org/t/p/w200${movie.poster_path}`}
      imageWidth={width}
      imageHeight={height}
      radius={7}
      resizeMode="cover"
      style={{ marginRight: 12 }}
    />
  );
}

/** "2h 47m", with the letters smaller than the numbers. */
function Length({ movie, palette }: Drawn) {
  const parts: [number, string][] = [[Math.floor(movie.runtime / 60), 'h'], [movie.runtime % 60, 'm']];
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {parts.filter(([amount]) => amount > 0).flatMap(([amount, unit], i) => [
        <TextWidget key={unit} text={`${amount}`} style={{ fontSize: 19, color: palette.accent, fontWeight: 'bold', marginLeft: i ? 4 : 0 }} maxLines={1} />,
        <TextWidget key={`${unit}-unit`} text={unit} style={{ fontSize: 13, color: palette.accent, fontWeight: 'bold', marginLeft: 1 }} maxLines={1} />,
      ])}
    </FlexWidget>
  );
}

function MovieRow({ movie, palette }: Drawn) {
  return (
    <FlexWidget
      {...open(movie)}
      // 66 high with a poster; no fixed height, so two lines of large text fit.
      style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 16, paddingTop: 5, paddingBottom: 5 }}
    >
      {movie.poster_path ? <Poster movie={movie} width={38} height={56} /> : null}
      <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
        <TextWidget text={movie.title} style={{ fontSize: 15.5, color: palette.text, fontWeight: 'bold' }} maxLines={2} truncate="END" />
        {details(movie) ? <TextWidget text={details(movie)} style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} truncate="END" /> : null}
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end', marginLeft: 8 }}>
        {movie.runtime > 0 ? <Length movie={movie} palette={palette} /> : null}
        {movie.rating ? <TextWidget text={`★ ${movie.rating}`} style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} /> : null}
      </FlexWidget>
    </FlexWidget>
  );
}

function GroupHeader({ label, first, palette }: { label: string; first: boolean; palette: WidgetPalette }) {
  return (
    <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
      {first ? null : (
        <FlexWidget style={{ width: 'match_parent', paddingLeft: 66, paddingRight: 16, paddingTop: 5 }}>
          <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: palette.line }} />
        </FlexWidget>
      )}
      <TextWidget
        text={label}
        style={{ fontSize: 13, color: palette.text, fontWeight: 'bold', marginLeft: 16, marginTop: 7, marginBottom: 1 }}
        maxLines={1}
      />
    </FlexWidget>
  );
}

function LastAdded({ movie, palette, short }: Drawn & { short: boolean }) {
  return (
    <FlexWidget
      {...open(movie)}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: palette.ground, borderRadius: 16, flexDirection: 'column', justifyContent: 'space-between', padding: 14 }}
    >
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row' }}>
        {movie.poster_path ? <Poster movie={movie} width={short ? 34 : 50} height={short ? 50 : 74} /> : null}
        <FlexWidget style={{ flex: 1, flexDirection: 'column', alignItems: 'flex-end' }}>
          <TextWidget text="Last added" style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} />
          {movie.runtime > 0 ? <Length movie={movie} palette={palette} /> : null}
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
        <TextWidget text={movie.title} style={{ fontSize: 15.5, color: palette.text, fontWeight: 'bold' }} maxLines={short ? 1 : 2} truncate="END" />
        {details(movie) && !short ? <TextWidget text={details(movie)} style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} truncate="END" /> : null}
      </FlexWidget>
    </FlexWidget>
  );
}

function MovieWatchlistWidget({ data, width, height, palette }: Size & { data: MovieWidgetData | null; palette: WidgetPalette }) {
  if (!data?.movies.length) {
    const message = data == null
      ? 'Open Glix to sync your movies.'
      : data.loggedOut ? 'Log in to see your movies.' : 'No movies saved yet.';
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: palette.ground, justifyContent: 'center', alignItems: 'center', padding: 16, borderRadius: 16 }}
      >
        <TextWidget text="Glix" style={{ fontSize: 16, color: palette.accent, fontWeight: 'bold' }} />
        <TextWidget text={message} style={{ fontSize: 14, color: palette.text, marginTop: 8, textAlign: 'center' }} />
      </FlexWidget>
    );
  }

  // Two cells wide has no room for a title between a poster and a length.
  if (width < 250) return <LastAdded movie={data.movies[0]} palette={palette} short={height < 150} />;

  const now = new Date();
  const rows: React.JSX.Element[] = [];
  let last = '';
  for (const movie of data.movies) {
    const group = movieGroup(movie.added_at, now);
    if (group !== last) rows.push(<GroupHeader key={group} label={group} first={!last} palette={palette} />);
    last = group;
    rows.push(<MovieRow key={movie.id} movie={movie} palette={palette} />);
  }
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: palette.ground, borderRadius: 16, flexDirection: 'column' }}>
      <FlexWidget style={{ width: 'match_parent', height: 34, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 16, paddingTop: 12 }}>
        <TextWidget text="MOVIE WATCHLIST" style={{ fontSize: 12.5, color: palette.accent, fontWeight: 'bold', letterSpacing: 0.5 }} maxLines={1} />
        <FlexWidget style={{ flex: 1, flexDirection: 'column', alignItems: 'flex-end' }}>
          <TextWidget text={`${data.total} movie${data.total === 1 ? '' : 's'}`} style={{ fontSize: 12.5, color: palette.soft }} maxLines={1} />
        </FlexWidget>
      </FlexWidget>
      <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>{rows}</ListWidget>
    </FlexWidget>
  );
}

/** The widget at the size it has now, for the phone's light and dark theme. */
export function movieWidget(data: MovieWidgetData | null, { width, height }: Size): WidgetRepresentation {
  return themed(data?.movies.length ?? 0, (palette) => <MovieWatchlistWidget data={data} width={width} height={height} palette={palette} />);
}
