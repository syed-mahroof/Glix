// client-mobile/components/UserRow.tsx
// Shared row for user search results and followers/following lists
// (Phase 74) — avatar, username, optional subtitle, FollowButton.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../lib/theme';
import FollowButton from './FollowButton';
import PressableScale from './PressableScale';

interface UserRowProps {
  username: string;
  profilePicture: string | null;
  isFollowing: boolean;
  /** e.g. "6 shows in common" — omitted when there's nothing worth saying. */
  subtitle?: string;
  /** Hides the FollowButton entirely — used when the row represents the
   *  viewer's own account (search already excludes self, but connections
   *  lists can legitimately include it). */
  isSelf?: boolean;
}

function UserRow({ username, profilePicture, isFollowing, subtitle, isSelf }: UserRowProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  return (
    <PressableScale
      style={[styles.row, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      onPress={() => router.push(`/user/${username}` as any)}
    >
      {profilePicture ? (
        <Image source={{ uri: profilePicture }} recyclingKey={profilePicture} style={[styles.avatar, { backgroundColor: c.bgElevated }]} />
      ) : (
        <View style={[styles.avatarFallback, { backgroundColor: c.accentDim }]}>
          <Text style={[styles.avatarFallbackText, { color: c.accentInk }]}>
            {username.slice(0, 2).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={styles.textColumn}>
        <Text style={[styles.username, { color: c.textPrimary }]} numberOfLines={1}>
          {username}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: c.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {!isSelf && <FollowButton username={username} isFollowing={isFollowing} size="small" />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 70,
    padding: 12,
    marginBottom: 10,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  avatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    fontSize: 13,
    fontWeight: '800',
  },
  textColumn: {
    flex: 1,
  },
  username: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
});

// Memoised: rendered per FlashList cell with primitive/stable props, so a
// parent re-render (store or refresh state) skips unchanged rows.
export default memo(UserRow);
