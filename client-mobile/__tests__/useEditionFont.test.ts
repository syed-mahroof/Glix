import { renderHook } from '@testing-library/react-native';

jest.mock('expo-font', () => ({ useFonts: jest.fn(() => [false, null]) }));

import { useFonts } from 'expo-font';
import { useEditionFont } from '../lib/useEditionFont';

afterEach(() => (useFonts as jest.Mock).mockClear());

it('aurora and terrain need no font: true at once', async () => {
  const a = await renderHook(() => useEditionFont('aurora'));
  expect(a.result.current).toBe(true);
  const t = await renderHook(() => useEditionFont('terrain'));
  expect(t.result.current).toBe(true);
});

it('mixtape loads ArchivoBlack and reports false until it is ready', async () => {
  const { result } = await renderHook(() => useEditionFont('mixtape'));
  expect(Object.keys((useFonts as jest.Mock).mock.calls[0][0])).toEqual(['ArchivoBlack-Regular']);
  expect(result.current).toBe(false);
  (useFonts as jest.Mock).mockReturnValue([true, null]);
  const again = await renderHook(() => useEditionFont('mixtape'));
  expect(again.result.current).toBe(true);
});
