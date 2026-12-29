// client-mobile/__tests__/listsFollowNoRow.test.tsx
// 2026-12-29: FlashList follows its top row by default when the data changes,
// even at offset 0. In a list that is replaced or gets new rows on top, that
// hides them above the screen: refreshed posts, the comment you just wrote, a
// new search's best matches. listStartsAtTop covers the library lists.
import { readFileSync } from 'fs';
import { join } from 'path';

it.each([
  ['app/(tabs)/discover.tsx', 2],
  ['app/community.tsx', 3],
  ['app/lists/[id].tsx', 1],
  ['app/lists/theater.tsx', 1],
  ['app/profile/reviews.tsx', 1],
  ['app/show/[id]/comments.tsx', 1],
])('%s: none of its %i lists follows a row', (file, lists) => {
  const source = readFileSync(join(__dirname, '..', file), 'utf8');
  expect(source.split('<FlashList').length - 1).toBe(lists);
  expect(source.split('maintainVisibleContentPosition={{ disabled: true }}').length - 1).toBe(lists);
});
