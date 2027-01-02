import 'expo-router/entry';
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './widgets/android/WidgetProvider';

// Here and not in app/_layout.tsx: with the app closed, Android runs this file
// but draws no screen, so the layout never loads. Registered there, every
// redraw of a home screen widget was dropped and a reset widget stayed blank.
if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);
