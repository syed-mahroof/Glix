jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})) } }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import ProfileCoverPicker from '../components/ProfileCoverPicker';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

// The store saves after a delay; a save still waiting would fire inside the next test file.
afterEach(() => flushPersist());

it('draws only the first covers of a large library, and choosing one sets it', async () => {
  const results = Array.from({ length: 400 }, (_, i) => ({
    show: { tmdb_id: i + 1, title: `Show ${i + 1}`, backdrop_path: `/b${i + 1}.jpg`, poster_path: null },
  }));
  const bucket = (rows: object[]) => ({ results: rows });
  useWatchStore.setState({ watchlist: { to_watch: bucket(results), up_to_date: bucket([]), archived: bucket([]) } } as never);
  const onChange = jest.fn();
  await render(<ProfileCoverPicker value={{}} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'My library' }));
  expect(screen.getAllByRole('button', { name: /^Show \d+$/ }).length).toBeLessThan(30);
  await fireEvent.press(screen.getByRole('button', { name: 'Show 2' }));
  expect(onChange).toHaveBeenLastCalledWith({ cover: '/b2.jpg', crop: 50 });
  expect(screen.getByRole('button', { name: 'Show 2', selected: true })).toBeTruthy();
});
