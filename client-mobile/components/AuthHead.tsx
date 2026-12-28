// The top of the create account and reset password pages: the logo in its
// glow, a title and one line. The same logo as the login page and the
// preloader; its rings are white glass, so the light theme puts a black disc
// behind it. The logo gives way on short phones so the form still fits.

import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useAppTheme } from '../lib/theme';
import AmbientGlow from './AmbientGlow';

export default function AuthHead({ title, text }: { title: string; text: string }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { height } = useWindowDimensions();
  const size = Math.round(Math.min(150, height * 0.17));
  return (
    <View style={styles.wrap}>
      <View style={[styles.logo, { width: size, height: size, borderRadius: size / 2 }]}>
        <AmbientGlow size={size * 2.6} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }, theme.name === 'light' && styles.disc]} />
        <Image source={require('../assets/glix-logo.png')} style={{ width: size * 0.84, height: size * 0.84 }} contentFit="contain" />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
      <Text style={[styles.text, { color: c.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginBottom: 6 },
  logo: { alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  disc: { backgroundColor: '#000000' },
  title: { fontSize: 27, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center' },
  text: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6 },
});
