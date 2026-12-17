import React from 'react';
import { render, screen, within } from '@testing-library/react-native';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import { CountUp, LightBar, Ribbon, peakIndex } from '../components/endCredits/aurora/auroraCharts';
import { AuCtx, PALS } from '../components/endCredits/aurora/auroraUi';

const wrap = (el: React.ReactElement, reduce = false) => (
  <AuCtx.Provider value={{ active: true, reduce, look: 0, tint: '#3a6ea5', pal: PALS[0] }}>{el}</AuCtx.Provider>
);
const hidden = { includeHiddenElements: true };

describe('peakIndex', () => {
  it('first max wins; empty or all zero is -1', () => {
    expect(peakIndex([1, 5, 5, 2])).toBe(1);
    expect(peakIndex([0, 0])).toBe(-1);
    expect(peakIndex([])).toBe(-1);
  });
});

describe('Ribbon', () => {
  const values = [1, 0, 3, 9, 2, 2, 4, 1, 1, 1, 1, 1];
  it('draws one bar per value, one peak, one labelled element', async () => {
    await render(wrap(<Ribbon values={values} labels={'JFMAMJJASOND'.split('')} label="Hours by month. Apr was highest." />));
    expect(screen.getAllByTestId('au-bar', hidden)).toHaveLength(12);
    const peaks = screen.getAllByTestId('au-bar-peak', hidden);
    expect(peaks).toHaveLength(1);
    expect(within(screen.getAllByTestId('au-bar', hidden)[3]).getByTestId('au-bar-peak', hidden)).toBe(peaks[0]);
    expect(screen.getByLabelText('Hours by month. Apr was highest.')).toBeTruthy();
  });
});

describe('LightBar', () => {
  it('renders', async () => {
    await render(wrap(<LightBar share={0.5} peak />));
    expect(screen.getByTestId('au-lightbar', hidden)).toBeTruthy();
  });
});

describe('CountUp', () => {
  it('Reduce Motion shows the final value at once', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, true));
    expect(screen.getByText('1,412', hidden)).toBeTruthy();
  });
  it('label is the final value before the count runs', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, false));
    expect(screen.getByTestId('au-count', hidden).props.accessibilityLabel).toBe('1,412');
  });
});
