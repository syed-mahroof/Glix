// With the app closed, Android starts only the app's entry file: no screen is
// drawn, so app/_layout.tsx never loads. What the widgets need to redraw has to
// be registered by the entry itself.
import { AppRegistry, Platform } from 'react-native';
import { main } from '../package.json';

jest.mock('expo-router/entry', () => ({}));
jest.mock('../widgets/android/WidgetProvider', () => ({ widgetTaskHandler: jest.fn() }));

it('can redraw the widgets when no screen of the app has loaded', () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  const register = jest.spyOn(AppRegistry, 'registerHeadlessTask').mockImplementation(() => {});
  try {
    require(`../${main}`);
    expect(register).toHaveBeenCalledWith('RNWidgetBackgroundTask', expect.any(Function));
  } finally {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
  }
});
