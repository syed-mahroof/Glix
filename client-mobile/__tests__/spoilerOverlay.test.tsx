// client-mobile/__tests__/spoilerOverlay.test.tsx
// Spoilers (2026-12-04 audit P2 #9): hidden text must not reach the screen or
// screen readers (since 2026-12-28 it is not drawn at all), and a revealed spoiler must hide again when a recycled list row
// gets a different comment.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);

import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { CommentCard } from '../components/CommentCard';
import { SpoilerOverlay } from '../components/SpoilerOverlay';

it('does not draw the spoiler text until revealed', async () => {
  await render(<SpoilerOverlay isSpoiler><Text>Bran dies</Text></SpoilerOverlay>);
  expect(screen.queryByText('Bran dies', { includeHiddenElements: true })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: /spoiler/i }));
  expect(screen.getByText('Bran dies')).toBeTruthy();
});

const comment = (id: string, body: string) => ({
  id, body, is_spoiler: true, is_deleted: false, is_edited: false, is_owner: false, is_liked_by_user: false,
  like_count: 0, reply_count: 0, show: 1, episode: null, parent: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
  user: { id: 1, username: 'sam', profile_picture: null },
});

it('hides the spoiler again when a recycled row shows another comment', async () => {
  const view = await render(<CommentCard comment={comment('a', 'Body A') as any} />);
  await fireEvent.press(screen.getByRole('button', { name: /spoiler/i }));
  expect(screen.getByText('Body A')).toBeTruthy();

  await view.rerender(<CommentCard comment={comment('b', 'Body B') as any} />);
  expect(screen.getByRole('button', { name: /spoiler/i })).toBeTruthy();
  expect(screen.queryByText('Body B', { includeHiddenElements: true })).toBeNull();
});
