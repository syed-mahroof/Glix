jest.mock('../components/GlassBlur', () => 'GlassBlur');

import { NAV_AFTER_PRESS_IN_MS, navDelay } from '../components/LiquidTabBar';

// The tab bar holds navigation until the pill (started on press-in) has
// nearly arrived, so the new screen's commit never freezes it mid-slide.
describe('tab bar navDelay', () => {
  it('waits the rest of the window after a quick tap', () => {
    expect(navDelay(1000, 1090, false)).toBe(NAV_AFTER_PRESS_IN_MS - 90);
  });

  it('navigates at once after a slow press', () => {
    expect(navDelay(1000, 1000 + NAV_AFTER_PRESS_IN_MS, false)).toBe(0);
    expect(navDelay(1000, 1600, false)).toBe(0);
  });

  it('navigates at once with reduced motion', () => {
    expect(navDelay(1000, 1010, true)).toBe(0);
  });

  it('navigates at once without a recorded press-in (accessibility tap, web)', () => {
    expect(navDelay(0, Date.now(), false)).toBe(0);
  });

  it('never waits on a clock that went backwards', () => {
    expect(navDelay(2000, 1000, false)).toBe(0);
  });
});
