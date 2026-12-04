// client-mobile/lib/blurTier.ts
// How much real blur this phone can afford, decided once per launch.
//
//   full   iOS and web: UIVisualEffectView / backdrop-filter are cheap on
//          every supported device, so several stacked blur layers are fine.
//   single Android 12+ (RenderEffect, GPU blur) on a phone with 6 GB+ RAM:
//          exactly ONE real blur layer (expo-blur's dimezisBlurView, which
//          re-renders the screen into a bitmap each frame, so it is never
//          stacked or left running off screen).
//   fade   Everything else (older or low-RAM Android, unknown hardware) and
//          anyone with Reduce Transparency on: no blur at all, a near-solid
//          tint that fades out. Looks deliberate, costs nothing.

import { AccessibilityInfo, Platform } from 'react-native';
import * as Device from 'expo-device';
import { useEffect, useState } from 'react';

export type BlurTier = 'full' | 'single' | 'fade';

const MIN_ANDROID_API = 31; // Android 12: RenderEffect blur on the GPU
// Phones sold as "6 GB" report a little less usable memory.
const MIN_RAM_BYTES = 5.5 * 1024 ** 3;
const MIN_YEAR_CLASS = 2020;

export function pickBlurTier(device: {
  os: string;
  apiLevel: number | null;
  totalMemory: number | null;
  yearClass: number | null;
  reduceTransparency: boolean;
}): BlurTier {
  if (device.reduceTransparency) return 'fade';
  if (device.os === 'ios' || device.os === 'web') return 'full';
  if (device.os !== 'android') return 'fade';
  const strong =
    (device.apiLevel ?? 0) >= MIN_ANDROID_API &&
    (device.totalMemory ?? 0) >= MIN_RAM_BYTES &&
    (device.yearClass == null || device.yearClass >= MIN_YEAR_CLASS);
  return strong ? 'single' : 'fade';
}

const hardware = {
  os: Platform.OS,
  apiLevel: Platform.OS === 'android' ? Number(Platform.Version) : null,
  totalMemory: Device.totalMemory ?? null,
  yearClass: Device.deviceYearClass ?? null,
};

/** The tier for this device, following the Reduce Transparency setting live. */
export function useBlurTier(): BlurTier {
  const [reduceTransparency, setReduce] = useState(false);
  useEffect(() => {
    // react-native-web has neither the query nor the event; treat as off.
    if (typeof AccessibilityInfo.isReduceTransparencyEnabled !== 'function') return;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((on) => { if (alive) setReduce(on); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => { alive = false; sub?.remove(); };
  }, []);
  return pickBlurTier({ ...hardware, reduceTransparency });
}
