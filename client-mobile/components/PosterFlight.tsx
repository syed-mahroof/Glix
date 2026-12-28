import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Flight, listenForPoster } from '../lib/posterFlight';

export default function PosterFlight() {
  const [flight, setFlight] = useState<Flight>();
  const { width } = useWindowDimensions();
  const progress = useSharedValue(0);
  useEffect(() => listenForPoster(setFlight), []);
  useEffect(() => {
    if (!flight) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: 430, easing: Easing.linear });
    const timer = setTimeout(() => setFlight(undefined), 460);
    return () => clearTimeout(timer);
  }, [flight, progress]);
  const frame = useAnimatedStyle(() => {
    if (!flight) return {};
    const p = progress.value;
    const remaining = Math.pow(1 - p, 3);
    return {
      left: flight.x * remaining, top: flight.y * remaining,
      width: width + (flight.width - width) * remaining,
      height: flight.target + (flight.height - flight.target) * remaining,
      borderRadius: 14 * remaining, opacity: interpolate(p, [0, 0.54, 1], [1, 1, 0]),
    };
  });
  const wash = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.value * 2) }));
  if (!flight) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', overflow: 'hidden', zIndex: 100 }, frame]}>
    <Image source={{ uri: flight.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
    {flight.backdrop && <Animated.View style={[StyleSheet.absoluteFill, wash]}>
      <Image source={{ uri: 'https://image.tmdb.org/t/p/w780' + flight.backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>}
  </Animated.View>;
}
