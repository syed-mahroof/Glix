import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// expo-notifications uses import.meta which crashes the web bundler.
// Also skip on Expo Go (SDK 53+ removed remote push support).
const isExpoGo = Constants.appOwnership === 'expo';
const isWeb = Platform.OS === 'web';

let Notifications: any = null;

if (!isExpoGo && !isWeb) {
  try {
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        // shouldShowAlert is deprecated (still harmless to set) — as of
        // this expo-notifications version (~0.32) the fields the native
        // module actually reads for foreground presentation are
        // shouldShowBanner/shouldShowList; without them a notification
        // that arrived while the app was open was silently swallowed
        // instead of shown, which read exactly like "push notifications
        // don't come" for anyone testing with the app in the foreground.
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (e) {
    console.log('Could not require expo-notifications', e);
  }
}

let lastPushToken: string | null = null;
let openedNotification: string | null = null;

/** Opens the show behind a tapped "new episode" push, both the tap that
 *  launched the app and later ones. Returns the unsubscribe. */
export function openShowFromNotifications(open: (path: string) => void): () => void {
  if (!Notifications) return () => {};
  const handle = (response: any) => {
    const request = response?.notification?.request;
    const data = request?.content?.data;
    const showId = Number(data?.show_id);
    if (data?.type !== 'new_episode' || !(showId > 0) || request.identifier === openedNotification) return;
    openedNotification = request.identifier;
    Notifications.clearLastNotificationResponse();
    open(`/show/${showId}`);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  handle(Notifications.getLastNotificationResponse());
  return () => subscription.remove();
}

/** This device's push token from the last registration; logout sends it so
 *  the server stops pushing this account to a signed-out phone. */
export const getLastPushToken = (): string | null => lastPushToken;

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (isExpoGo || !Notifications) {
    console.log('Push notifications are not supported in Expo Go on SDK 53+. Use a development build.');
    return null;
  }

  let token = null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#E4FA1A',
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }
    
    try {
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch (e) {
      console.log('Failed to get push token:', e);
    }
  }

  lastPushToken = token;
  return token;
}
