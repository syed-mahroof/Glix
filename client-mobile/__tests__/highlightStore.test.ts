import AsyncStorage from '@react-native-async-storage/async-storage';
import { highlightKey, useHighlightStore } from '../store/highlightStore';

beforeEach(async () => {
  await useHighlightStore.persist.rehydrate();
  useHighlightStore.setState({ highlights: {} });
});

it('toggles a highlight without mixing accounts or media types', () => {
  const { toggle } = useHighlightStore.getState();
  toggle(7, 'show', 42);
  toggle(7, 'movie', 42);
  toggle(8, 'show', 42);
  toggle(7, 'show', 42);
  expect(useHighlightStore.getState().highlights).toEqual({
    [highlightKey(7, 'movie', 42)]: true,
    [highlightKey(8, 'show', 42)]: true,
  });
});

it('restores selected IDs from storage without serializing actions or library data', async () => {
  useHighlightStore.getState().toggle(7, 'show', 42);
  const raw = await AsyncStorage.getItem('watchtracker-highlights');
  expect(JSON.parse(raw!).state).toEqual({ highlights: { '7:show:42': true } });
  // Simulate a new session's initial memory without writing over disk.
  useHighlightStore.setState({ highlights: {} });
  await AsyncStorage.setItem('watchtracker-highlights', raw!);
  await useHighlightStore.persist.rehydrate();
  expect(useHighlightStore.getState().highlights['7:show:42']).toBe(true);
});
