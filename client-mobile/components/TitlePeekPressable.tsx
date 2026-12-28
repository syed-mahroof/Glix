import { flyPoster } from '../lib/posterFlight';
import React, { useState } from 'react';
import type { MediaItem, PosterSelection } from './HorizontalMediaList';
import DiscoverPosterPeek from './DiscoverPosterPeek';
import PressableScale from './PressableScale';
import { usePosterHold } from './usePosterHold';

type Props = Omit<React.ComponentProps<typeof PressableScale>, 'onPress'> & {
  item: MediaItem;
  row?: { width: number; inset: number };
  onPress: () => void;
};

export default function TitlePeekPressable({ item, row, onPress, ...props }: Props) {
  const [selection, setSelection] = useState<PosterSelection | null>(null);
  const hold = usePosterHold(origin => setSelection({ ...origin, item, onDetails: onPress }), row);
  const type = item.media_type === 'movie' ? 'Movie' : 'Series';
  const year = item.release_date?.slice(0, 4);
  return (
    <>
      <PressableScale {...props} {...hold} onPress={(event) => {
        flyPoster(event, item.poster_path, item.media_type === 'movie', row, item.backdrop_path, hold.ref?.current);
        onPress();
      }} />
      {selection && selection.item.tmdb_id === item.tmdb_id && selection.item.media_type === item.media_type &&
        <DiscoverPosterPeek selection={selection} metadata={year ? `${type} · ${year}` : type}
        onClose={() => setSelection(null)} />}
    </>
  );
}
