// client-mobile/__tests__/premiumMotion.test.ts
// Pure logic behind the 2026-12-03 motion pass: the decrypt frame, the theme
// reveal's covering radius, the odometer's number format and the one-time
// tips store.

import { coverRadius } from '../components/ThemeReveal';
import { formatCount } from '../components/CountUp';
import { scrambleFrame } from '../lib/scramble';
import { usePreferencesStore } from '../store/preferencesStore';

describe('scrambleFrame', () => {
  it('keeps the revealed prefix and all whitespace, scrambles the rest', () => {
    const out = scrambleFrame('Hello world', 3, () => 0);
    expect(out).toHaveLength(11);
    expect(out.slice(0, 3)).toBe('Hel');
    expect(out[5]).toBe(' ');
    expect(out.slice(3, 5)).toBe('AA');
  });
  it('is the real text once fully revealed', () => {
    expect(scrambleFrame('Spoiler!', 8)).toBe('Spoiler!');
  });
});

describe('coverRadius', () => {
  it('reaches the farthest corner from the tap', () => {
    expect(coverRadius({ x: 0, y: 0 }, 300, 400)).toBe(500);
    expect(coverRadius({ x: 150, y: 200 }, 300, 400)).toBe(250);
    expect(coverRadius({ x: 290, y: 390 }, 300, 400)).toBe(Math.ceil(Math.hypot(290, 390)));
  });
});

describe('formatCount', () => {
  it('uses one decimal under 100 only when needed, whole numbers from 100', () => {
    expect(formatCount(42)).toBe('42');
    expect(formatCount(12.34)).toBe('12.3');
    expect(formatCount(123.6)).toBe('124');
  });
});

describe('one-time tips', () => {
  it('remembers a closed tip and leaves others untouched', () => {
    usePreferencesStore.setState({ seenTips: {} });
    usePreferencesStore.getState().markTipSeen('review-share');
    expect(usePreferencesStore.getState().seenTips).toEqual({ 'review-share': true });
    usePreferencesStore.getState().markTipSeen('other');
    expect(Object.keys(usePreferencesStore.getState().seenTips).sort()).toEqual(['other', 'review-share']);
  });
});

describe('pickBlurTier', () => {
  const { pickBlurTier } = require('../lib/blurTier');
  const GB = 1024 ** 3;
  const phone = { os: 'android', apiLevel: 34, totalMemory: 8 * GB, yearClass: 2023, reduceTransparency: false };
  it('gives iPhones and web the full stacked blur', () => {
    expect(pickBlurTier({ ...phone, os: 'ios', apiLevel: null })).toBe('full');
    expect(pickBlurTier({ ...phone, os: 'web', apiLevel: null, totalMemory: null })).toBe('full');
  });
  it('gives a strong Android phone one real blur layer', () => {
    expect(pickBlurTier(phone)).toBe('single');
    expect(pickBlurTier({ ...phone, totalMemory: 5.6 * GB, yearClass: null })).toBe('single');
  });
  it('falls back to the tinted fade on budget or older Android and unknown hardware', () => {
    expect(pickBlurTier({ ...phone, totalMemory: 4 * GB })).toBe('fade');
    expect(pickBlurTier({ ...phone, apiLevel: 30 })).toBe('fade');
    expect(pickBlurTier({ ...phone, yearClass: 2017 })).toBe('fade');
    expect(pickBlurTier({ ...phone, totalMemory: null })).toBe('fade');
  });
  it('always fades when Reduce Transparency is on', () => {
    expect(pickBlurTier({ ...phone, os: 'ios', reduceTransparency: true })).toBe('fade');
  });
});
