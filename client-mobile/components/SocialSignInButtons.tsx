// client-mobile/components/SocialSignInButtons.tsx
// "Or continue with" divider + Google/Apple sign-in. Apple uses its own
// official AppleAuthenticationButton. Google is a custom button (2026-12-04):
// the native GoogleSigninButton drew its own square corners and inset on
// Android, so it never matched the Sign In button. The custom one takes the
// Sign In shape (52 tall, radius 14) and Google's branding-guideline colours
// (dark: #131314 fill, #8E918F stroke, #E3E3E3 text; light: white, #747775,
// #1F1F1F) with the standard four-colour G. Never recolour it to the app
// accent: Google's guidelines forbid it and it would duplicate Sign In.
// Apple's button only renders on iOS; gated behind isAvailableAsync() too, since
// it can be unavailable even on iOS (e.g. below iOS 13, or in Expo Go —
// this app already requires an EAS dev client for its widget modules,
// so that's expected, not a bug to work around).
import * as AppleAuthentication from 'expo-apple-authentication';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import PressableScale from './PressableScale';
import { extractErrorMessage } from '../lib/errors';
import { signInWithApple, signInWithGoogle, type SocialAuthResponse } from '../lib/socialAuth';
import { useAppTheme } from '../lib/theme';

interface SocialSignInButtonsProps {
  onSuccess: (result: SocialAuthResponse) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

export default function SocialSignInButtons({ onSuccess, onError, disabled }: SocialSignInButtonsProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const isDark = theme.name === 'dark';

  const [isAppleAvailable, setIsAppleAvailable] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<'google' | 'apple' | null>(null);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync().then(setIsAppleAvailable);
    }
  }, []);

  const isBusy = disabled || pendingProvider !== null;

  const handleGoogle = async () => {
    if (isBusy) return; // AppleAuthenticationButton has no `disabled` prop to guard this natively
    setPendingProvider('google');
    try {
      const result = await signInWithGoogle();
      if (result) onSuccess(result);
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setPendingProvider(null);
    }
  };

  const handleApple = async () => {
    if (isBusy) return;
    setPendingProvider('apple');
    try {
      const result = await signInWithApple();
      if (result) onSuccess(result);
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setPendingProvider(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: c.hairline }]} />
        <Text style={[styles.dividerText, { color: c.textTertiary }]}>or continue with</Text>
        <View style={[styles.dividerLine, { backgroundColor: c.hairline }]} />
      </View>

      <View style={styles.buttonStack}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Sign in with Google"
          accessibilityState={{ disabled: isBusy, busy: pendingProvider === 'google' }}
          onPress={handleGoogle}
          disabled={isBusy}
          style={[
            styles.googleButton,
            isDark ? styles.googleDark : styles.googleLight,
            isBusy && pendingProvider !== 'google' && styles.googleDisabled,
          ]}
        >
          {pendingProvider === 'google' ? (
            <ActivityIndicator color={isDark ? '#E3E3E3' : '#1F1F1F'} />
          ) : (
            <>
              <GoogleG />
              <Text style={[styles.googleText, { color: isDark ? '#E3E3E3' : '#1F1F1F' }]}>Sign in with Google</Text>
            </>
          )}
        </PressableScale>

        {Platform.OS === 'ios' && isAppleAvailable && (
          pendingProvider === 'apple' ? (
            <View style={[styles.loadingRow, { borderColor: c.hairline }]}>
              <ActivityIndicator color={c.textSecondary} />
            </View>
          ) : (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={
                isDark
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={14}
              style={styles.appleButton}
              onPress={handleApple}
            />
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  buttonStack: {
    gap: 10,
  },
  googleButton: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleDark: {
    backgroundColor: '#131314',
    borderColor: '#8E918F',
  },
  googleLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#747775',
  },
  googleDisabled: {
    opacity: 0.6,
  },
  googleText: {
    fontSize: 16,
    fontWeight: '600',
  },
  appleButton: {
    width: '100%',
    height: 52,
  },
  loadingRow: {
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// Google's standard four-colour "G" mark (from Google's sign-in branding kit).
function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" accessible={false}>
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}
