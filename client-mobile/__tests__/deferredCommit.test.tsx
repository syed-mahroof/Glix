import { act, renderHook } from '@testing-library/react-native';
import { useDeferredCommit } from '../lib/useDeferredCommit';

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

it('commits once after feedback, then releases the timer', async () => {
  const commit = jest.fn();
  const animate = jest.fn();
  const { result, unmount } = await renderHook(() => useDeferredCommit(1));
  const timeouts = jest.spyOn(global, 'setTimeout');
  const clear = jest.spyOn(global, 'clearTimeout');
  await act(() => result.current(commit, 420, animate));
  const timerIndex = timeouts.mock.calls.findIndex(([, delay]) => delay === 420);
  const timer = timeouts.mock.results[timerIndex].value;
  await act(() => jest.advanceTimersByTime(420));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(animate).toHaveBeenCalledTimes(1);
  await unmount();
  expect(commit).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledWith(timer);
});

it('keeps an accepted tap on unmount without animating an unmounted card', async () => {
  const commit = jest.fn();
  const animate = jest.fn();
  const { result, unmount } = await renderHook(() => useDeferredCommit(1));
  const timeouts = jest.spyOn(global, 'setTimeout');
  const clear = jest.spyOn(global, 'clearTimeout');
  await act(() => result.current(commit, 420, animate));
  const timerIndex = timeouts.mock.calls.findIndex(([, delay]) => delay === 420);
  const timer = timeouts.mock.results[timerIndex].value;
  await unmount();
  await act(() => jest.runAllTimers());
  expect(commit).toHaveBeenCalledTimes(1);
  expect(animate).not.toHaveBeenCalled();
  expect(clear).toHaveBeenCalledWith(timer);
});

it('commits the captured item once when FlashList recycles its cell', async () => {
  const commit = jest.fn();
  const animate = jest.fn();
  const { result, rerender } = await renderHook(({ id }: { id: number }) => useDeferredCommit(id), { initialProps: { id: 1 } });
  await act(() => result.current(commit, 420, animate));
  await rerender({ id: 2 });
  await act(() => jest.advanceTimersByTime(1000));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(animate).not.toHaveBeenCalled();
});
