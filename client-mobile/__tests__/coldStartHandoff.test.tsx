// Cold-start hand-off (2026-12-04): the overlay that replaces the native
// splash. It must hide the native splash only once it has drawn its own
// first frame, always finish (even if an animation callback never fires),
// and skip the halo on the lite tier (Reduce Motion, low-spec phone, or
// signed out).
let mockReduce = false;
let mockLowEnd = false;
jest.mock('../lib/motion', () => ({
  ...jest.requireActual('../lib/motion'),
  usePrefersReducedMotion: () => mockReduce,
  isLowEndDevice: () => mockLowEnd,
}));
const mockHide = jest.fn(() => Promise.resolve());
jest.mock('expo-splash-screen', () => ({ hideAsync: () => mockHide() }));

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import ColdStartHandoff from '../components/ColdStartHandoff';
import { isLowEndDevice } from '../lib/motion';

const GB = 1024 ** 3;
const { isLowEndDevice: realIsLowEnd } = jest.requireActual('../lib/motion') as {
  isLowEndDevice: typeof isLowEndDevice;
};

describe('isLowEndDevice', () => {
  it('flags phones under 3 GB of RAM on either platform', () => {
    expect(realIsLowEnd('ios', 17, 2 * GB)).toBe(true);
    expect(realIsLowEnd('android', 34, 2.8 * GB)).toBe(true);
  });
  it('flags Android below API 28 whatever the RAM', () => {
    expect(realIsLowEnd('android', 27, 6 * GB)).toBe(true);
  });
  it('passes capable phones and unknown memory', () => {
    expect(realIsLowEnd('ios', 17, 4 * GB)).toBe(false);
    expect(realIsLowEnd('android', 34, 8 * GB)).toBe(false);
    expect(realIsLowEnd('android', 34, null)).toBe(false);
  });
});

describe('ColdStartHandoff', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockHide.mockClear();
    mockReduce = false;
    mockLowEnd = false;
  });
  afterEach(() => jest.useRealTimers());

  async function layoutAndFinish() {
    await act(async () => {
      await fireEvent(screen.getByTestId('cold-start-handoff'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 852 } },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
  }

  it('hides the native splash only after its first layout, then finishes once', async () => {
    const onDone = jest.fn();
    await render(<ColdStartHandoff halo onDone={onDone} />);
    expect(mockHide).not.toHaveBeenCalled();
    await layoutAndFinish();
    expect(mockHide).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('draws the halo on the full tier', async () => {
    await render(<ColdStartHandoff halo onDone={jest.fn()} />);
    expect(screen.queryByTestId('cold-start-halo')).not.toBeNull();
  });

  it.each([
    ['Reduce Motion', () => { mockReduce = true; }, true],
    ['a low-spec phone', () => { mockLowEnd = true; }, true],
    ['signed out', () => {}, false],
  ])('skips the halo for %s and still finishes', async (_label, setup, halo) => {
    setup();
    const onDone = jest.fn();
    await render(<ColdStartHandoff halo={halo} onDone={onDone} />);
    expect(screen.queryByTestId('cold-start-halo')).toBeNull();
    await layoutAndFinish();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('still finishes if hiding the native splash fails', async () => {
    mockHide.mockImplementationOnce(() => Promise.reject(new Error('no splash')));
    const onDone = jest.fn();
    await render(<ColdStartHandoff halo onDone={onDone} />);
    await layoutAndFinish();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('never covers the app for good: a hung hide ends at the 4 s watchdog, not before', async () => {
    mockHide.mockImplementationOnce(() => new Promise<void>(() => {}));
    const onDone = jest.fn();
    await render(<ColdStartHandoff halo onDone={onDone} />);
    await act(async () => {
      await fireEvent(screen.getByTestId('cold-start-handoff'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 852 } },
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(3900);
    });
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(200);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
