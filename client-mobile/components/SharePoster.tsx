// The artwork on every picture that is captured and shared.
// React Native's own Image, not expo-image: Android's capture cannot draw the hardware bitmaps Glide hands out.
// (A blurred expo-image is fine: blurring makes a plain bitmap.)
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, type ImageStyle, type StyleProp } from 'react-native';

const loading = new Set<object>();
const pause = () => new Promise((res) => { setTimeout(res, 100); });

/** Before a capture: waits until the artwork on screen has loaded, at most 4 s. */
export async function postersReady() {
  for (let i = 0; i < 40 && loading.size; i++) await pause();
  await pause(); // one that just loaded still has to be drawn
}

/** Fills its parent unless `style` places it. `fallback` shows when it will not load. */
export default function SharePoster({ uri, style, fallback = null }: { uri: string; style?: StyleProp<ImageStyle>; fallback?: React.ReactNode }) {
  const [key] = useState(() => ({}));
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!failed) loading.add(key); return () => { loading.delete(key); }; }, [key, uri, failed]);
  const done = () => { loading.delete(key); };
  return failed ? <>{fallback}</>
    : <Image testID="share-poster" source={{ uri }} onLoad={done} onError={() => { done(); setFailed(true); }} fadeDuration={0} resizeMode="cover" style={style ?? StyleSheet.absoluteFill} />;
}
