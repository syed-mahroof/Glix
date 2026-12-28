// client-mobile/app/settings.tsx
// Phase 12: Appearance control (System/Light/Dark) writing to themeStore,
// replacing the old static "Ultra Dark — Always on" row. Full theme-token
// migration.

import axios from 'axios';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, LayoutGrid, LogOut, Monitor, Moon, Sun } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AvatarPickerModal from '../components/AvatarPickerModal';
import EditProfileSheet from '../components/EditProfileSheet';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import PressableScale from '../components/PressableScale';
import { SegmentedControl } from '../components/SegmentedControl';
import { revealTheme, type RevealOrigin } from '../components/ThemeReveal';
import { api, API_BASE_URL, clearTokens, getRefreshToken } from '../lib/api';
import { getLastPushToken } from '../lib/notifications';
import { flushPersist } from '../lib/persistStorage';
import { resetAccountStores } from '../lib/sessionReset';
import { useAppTheme } from '../lib/theme';
import type { ThemePreference } from '../store/themeStore';
import { useWatchStore } from '../store/watchStore';
import { LayoutMode, usePreferencesStore } from '../store/preferencesStore';
import HaloGlow from '../components/HaloGlow';

function SwitchRow({
  label,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: c.textPrimary }]}>{label}</Text>
      <Switch
        value={value}
        disabled={disabled}
        accessibilityLabel={label}
        onValueChange={onValueChange}
        trackColor={{ false: c.trackRing, true: c.accentDim }}
        thumbColor={value ? c.accentFill : c.tabInactive}
        ios_backgroundColor={c.trackRing}
      />
    </View>
  );
}

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const LAYOUT_OPTIONS: { value: LayoutMode; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'grid', label: 'Grid' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { theme, name, preference, setPreference } = useAppTheme();
  const c = theme.colors;
  const profile = useWatchStore((state) => state.profile);
  const updateProfilePicture = useWatchStore((state) => state.updateProfilePicture);
  const updateUsername = useWatchStore((state) => state.updateUsername);
  const [savingTaste, setSavingTaste] = useState(false);
  const updateIsPrivate = useWatchStore((state) => state.updateIsPrivate);
  const defaultLayout = usePreferencesStore((state) => state.defaultLayout);
  const setDefaultLayout = usePreferencesStore((state) => state.setDefaultLayout);
  const [notifyNewEpisode, setNotifyNewEpisode] = useState(true);
  const [notifyWeeklyDigest, setNotifyWeeklyDigest] = useState(false);
  const notificationLoadController = useRef<AbortController | null>(null);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const notificationSavePending = useRef(false);
  const [isSavingNotifications, setIsSavingNotifications] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [avatarPickerVisible, setAvatarPickerVisible] = useState(false);
  const initials = useMemo(() => {
    if (!profile?.username) return '?';
    return profile.username.slice(0, 2).toUpperCase();
  }, [profile?.username]);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);

  const loadNotificationPreferences = useCallback(async () => {
    notificationLoadController.current?.abort();
    const controller = new AbortController();
    notificationLoadController.current = controller;
    setNotificationsLoaded(false);
    setNotificationError(null);
    try {
      const res = await api.get<{ notify_new_episode: boolean; notify_weekly_digest: boolean }>('/notifications/preferences/', { signal: controller.signal });
      if (controller.signal.aborted) return;
      setNotifyNewEpisode(res.data.notify_new_episode);
      setNotifyWeeklyDigest(res.data.notify_weekly_digest);
      setNotificationsLoaded(true);
    } catch {
      if (!controller.signal.aborted) setNotificationError('Could not load notification settings. Tap to retry.');
    }
  }, []);
  useEffect(() => {
    void loadNotificationPreferences();
    return () => notificationLoadController.current?.abort();
  }, [loadNotificationPreferences]);

  const saveNotificationPreference = async (field: 'notify_new_episode' | 'notify_weekly_digest', next: boolean) => {
    if (notificationSavePending.current) return;
    notificationSavePending.current = true;
    setIsSavingNotifications(true);
    const setValue = field === 'notify_new_episode' ? setNotifyNewEpisode : setNotifyWeeklyDigest;
    const previous = field === 'notify_new_episode' ? notifyNewEpisode : notifyWeeklyDigest;
    setValue(next);
    try {
      await api.patch('/notifications/preferences/', { [field]: next });
    } catch {
      setValue(previous);
      Alert.alert('Could not save preference', 'Your previous setting has been restored. Please try again.');
    } finally {
      notificationSavePending.current = false;
      setIsSavingNotifications(false);
    }
  };
  const handleToggleNewEpisode = (next: boolean) => saveNotificationPreference('notify_new_episode', next);
  const handleToggleWeeklyDigest = (next: boolean) => saveNotificationPreference('notify_weekly_digest', next);

  const performLogout = async () => {
    setIsLogoutModalVisible(false);
    setIsLoggingOut(true);
    // Any debounced watchStore write still pending gets forced out now,
    // before the session it belongs to goes away.
    flushPersist();
    try {
      const refreshToken = await getRefreshToken();
      if (refreshToken) {
        await axios
          .post(`${API_BASE_URL}/auth/logout/`, { refresh: refreshToken, push_token: getLastPushToken() })
          .catch(() => undefined);
      }
    } finally {
      await clearTokens();
      // Widgets plus every account store, in memory and on disk, so whoever
      // signs in next on this device never sees this account's data.
      await resetAccountStores();
      setIsLoggingOut(false);
      router.replace('/login');
    }
  };

  const handleLogout = () => {
    setIsLogoutModalVisible(true);
  };

  const lastTouch = useRef<RevealOrigin>({ x: 0, y: 0 });
  const AppearanceIcon = preference === 'system' ? Monitor : preference === 'light' ? Sun : Moon;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow variant="subtle" />
      <View style={styles.header}>
        <PressableScale
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft color={c.textPrimary} size={22} />
        </PressableScale>
        <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Settings</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>Notifications</Text>
        {!notificationsLoaded && (notificationError ? <PressableScale accessibilityRole="button" onPress={() => void loadNotificationPreferences()} style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' }}><Text style={{ color: c.negative }}>{notificationError}</Text></PressableScale> : <Text style={{ color: c.textSecondary, paddingHorizontal: 16, paddingBottom: 12 }}>Loading notification settings…</Text>)}
        <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <SwitchRow
            label="New episode alerts"
            value={notifyNewEpisode}
            onValueChange={handleToggleNewEpisode}
            disabled={isSavingNotifications || !notificationsLoaded}
          />
          <View style={[styles.divider, { backgroundColor: c.hairline }]} />
          <SwitchRow
            label="Weekly digest"
            value={notifyWeeklyDigest}
            onValueChange={handleToggleWeeklyDigest}
            disabled={isSavingNotifications || !notificationsLoaded}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>Appearance</Text>
        <View style={[styles.card, styles.appearanceCard, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <View style={styles.appearanceLabelRow}>
            <AppearanceIcon color={c.accentInk} size={16} />
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>
              {preference === 'system' ? `System (currently ${name})` : preference === 'light' ? 'Light' : 'Dark'}
            </Text>
          </View>
          <View onTouchStart={(e) => { lastTouch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; }}>
            <SegmentedControl
              segments={APPEARANCE_OPTIONS}
              selectedValue={preference}
              onValueChange={(p) => revealTheme(p, lastTouch.current, setPreference)}
            />
          </View>
          <Text style={[styles.appearanceHint, { color: c.textTertiary }]}>
            System follows your phone's appearance and updates live if it changes.
          </Text>
          {name === 'dark' ? (
            <View style={styles.darkNote}>
              <Moon color={c.accentInk} fill={c.accentInk} size={12} />
              <Text style={[styles.appearanceHint, { color: c.textSecondary }]}>You're seeing Glix the way it was designed.</Text>
            </View>
          ) : (
            <PressableScale onPress={(e) => revealTheme('dark', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }, setPreference)} accessibilityRole="button"
              accessibilityLabel="Glix is made for the dark. Switch to Dark mode"
              style={[styles.darkNudge, { backgroundColor: c.bgElevated, borderColor: c.hairline }]}>
              <View style={[styles.darkNudgeIcon, { backgroundColor: c.accentFill }]}>
                <Moon color={c.onAccent} fill={c.onAccent} size={14} />
              </View>
              <View style={styles.darkNudgeCopy}>
                <Text style={[styles.darkNudgeTitle, { color: c.textPrimary }]}>Glix is made for the dark</Text>
                <Text style={[styles.appearanceHint, { color: c.textSecondary }]}>True black, glowing artwork. Best in Dark.</Text>
              </View>
              <Text style={[styles.darkNudgeCta, { color: c.accentInk }]}>Try it</Text>
            </PressableScale>
          )}

          <View style={[styles.appearanceLabelRow, styles.defaultLayoutLabelRow]}>
            <LayoutGrid color={c.accentInk} size={16} />
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>Default layout</Text>
          </View>
          <SegmentedControl
            segments={LAYOUT_OPTIONS}
            selectedValue={defaultLayout}
            onValueChange={setDefaultLayout}
          />
          <Text style={[styles.appearanceHint, { color: c.textTertiary }]}>
            Applies to Shows, Movies, and every My Shows/My Movies/My Anime list. A screen you've
            switched manually keeps its own choice until you change this again.
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>Account</Text>
        <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <PressableScale style={styles.row} onPress={() => setEditProfileVisible(true)}>
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>Username</Text>
            <View style={styles.rowValueGroup}>
              <Text style={[styles.rowValue, { color: c.textSecondary }]}>{profile?.username ?? '—'}</Text>
              <ChevronRight color={c.textTertiary} size={16} />
            </View>
          </PressableScale>
          <View style={[styles.divider, { backgroundColor: c.hairline }]} />
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>Email</Text>
            <Text style={[styles.rowValue, { color: c.textSecondary }]}>{profile?.email || '—'}</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>Privacy</Text>
        <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <SwitchRow
            label="Private account"
            value={profile?.is_private ?? false}
            onValueChange={(next) => {
              updateIsPrivate(next).then((ok) => {
                if (!ok) Alert.alert('Update Failed', 'Could not change your privacy setting. Please try again.');
              });
            }}
          />
          <Text style={[styles.privacyHint, { color: c.textTertiary }]}>
            Hides you from search, activity feeds, and everyone else's view of your profile.
          </Text>
          <SwitchRow label="Taste comparison" value={!!profile?.share_taste}
            disabled={!profile || savingTaste || (profile.is_private && !profile.share_taste)}
            onValueChange={async next => {
              if (savingTaste || !profile) return;
              setSavingTaste(true);
              try {
                const { data } = await api.patch('/profile/', { share_taste: next });
                if (data.share_taste !== next) throw new Error();
                useWatchStore.setState(s => s.profile?.id === profile.id
                  ? { profile: { ...s.profile, share_taste: next } } : {});
              } catch {
                Alert.alert('Update failed', 'Could not change taste comparison. Please try again.');
              } finally {
                setSavingTaste(false);
              }
            }} />
          <Text style={[styles.privacyHint, { color: c.textTertiary }]}>
            Other opted-in users can see how often your ratings agree and titles you both rated 4 stars or higher. Notes stay private. Comparison pauses while your account is private.
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: c.textSecondary }]}>Help</Text>
        <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <PressableScale style={styles.row} onPress={() => router.push('/tour?mode=steps')}>
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>Take the tour</Text>
            <ChevronRight color={c.textTertiary} size={16} />
          </PressableScale>
          <View style={[styles.divider, { backgroundColor: c.hairline }]} />
          <PressableScale style={styles.row} onPress={() => router.push('/tour?mode=guide')}>
            <Text style={[styles.rowLabel, { color: c.textPrimary }]}>What every button does</Text>
            <ChevronRight color={c.textTertiary} size={16} />
          </PressableScale>
        </View>

        <PressableScale
          style={[
            styles.logoutButton,
            { backgroundColor: c.negativeDim, borderColor: c.negativeBorder },
          ]}
          onPress={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut color={c.negative} size={18} />
          <Text style={[styles.logoutText, { color: c.negative }]}>
            {isLoggingOut ? 'Logging out…' : 'Log Out'}
          </Text>
        </PressableScale>
      </ScrollView>

      <LogoutConfirmModal
        visible={isLogoutModalVisible}
        onConfirm={performLogout}
        onCancel={() => setIsLogoutModalVisible(false)}
      />

      <EditProfileSheet
        visible={editProfileVisible}
        username={profile?.username ?? ''}
        avatarUrl={profile?.profile_picture ?? null}
        avatarInitials={initials}
        onClose={() => setEditProfileVisible(false)}
        onChangePhoto={() => {
          setEditProfileVisible(false);
          setAvatarPickerVisible(true);
        }}
        onSaveUsername={updateUsername}
      />

      <AvatarPickerModal
        visible={avatarPickerVisible}
        currentAvatar={profile?.profile_picture ?? null}
        onClose={() => setAvatarPickerVisible(false)}
        onSelect={async (url) => {
          setAvatarPickerVisible(false);
          const ok = await updateProfilePicture(url);
          if (!ok) {
            Alert.alert('Update Failed', 'Could not save your new avatar. Please try again.');
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 18,
    marginBottom: 4,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  appearanceCard: {
    padding: 14,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  rowValue: {
    fontSize: 14,
  },
  rowValueGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  appearanceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  defaultLayoutLabelRow: {
    marginTop: 4,
  },
  appearanceHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  darkNote: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  darkNudge: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  darkNudgeIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  darkNudgeCopy: { flex: 1, gap: 1 },
  darkNudgeTitle: { fontSize: 13, fontWeight: '700' },
  darkNudgeCta: { fontSize: 13, fontWeight: '800' },
  privacyHint: {
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: 16,
    paddingBottom: 14,
    marginTop: -6,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 28,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
