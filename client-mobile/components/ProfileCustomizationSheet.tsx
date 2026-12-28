import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { ChevronRight, X } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BADGE_META } from '../lib/badges';
import { usePrefersReducedMotion } from '../lib/motion';
import { PROFILE_AVATARS, PROFILE_FRAMES, type ProfileAppearance } from '../lib/profileAppearance';
import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';
import { ProfileAvatar } from './ProfileAppearance';
import ProfileCoverPicker from './ProfileCoverPicker';

type Tab = 'Photo & bio' | 'Cover' | 'Frame & badge';
type Gallery = 'All' | 'Characters' | 'Cartoons';

export default function ProfileCustomizationSheet({
  visible, startWithPhoto, username, avatarUrl, appearance, earned, onClose, onMoreAvatars, onPreview, onSave,
}: {
  visible: boolean; startWithPhoto: boolean; username: string; avatarUrl?: string | null;
  appearance?: ProfileAppearance; earned?: string[]; onClose: () => void; onMoreAvatars: () => void;
  onPreview: (draft: ProfileAppearance | null) => void;
  onSave: (name: string, draft: ProfileAppearance) => Promise<string | null>;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const reduced = usePrefersReducedMotion();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('Photo & bio');
  const [name, setName] = useState(username);
  const [draft, setDraft] = useState<ProfileAppearance>(appearance ?? {});
  const [photoOpen, setPhotoOpen] = useState(false);
  const [filter, setFilter] = useState<Gallery>('All');
  const [photo, setPhoto] = useState<ProfileAppearance['avatar']>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setTab('Photo & bio'); setName(username); setDraft(appearance ?? {});
    setPhotoOpen(startWithPhoto); setPhoto(appearance?.avatar); setFilter('All'); setError(null);
    // Snapshot saved values once per edit session, even if a background refresh arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, startWithPhoto]);
  const initials = name.trim().slice(0, 2).toUpperCase() || '?';
  const update = (next: ProfileAppearance) => { setDraft(next); onPreview(next); setError(null); };
  const close = () => {
    if (saving) return;
    if (photoOpen) { setPhotoOpen(false); onPreview(draft); return; }
    onPreview(null); onClose();
  };
  const save = async () => {
    if (saving || !name.trim()) return;
    setSaving(true);
    const problem = await onSave(name.trim(), draft);
    setSaving(false);
    if (problem) setError(problem);
    else { onPreview(null); onClose(); }
  };
  const portraits = PROFILE_AVATARS.filter(item => filter === 'All' || item.cartoon === (filter === 'Cartoons'));
  const tabs = <View style={[styles.tabs, { backgroundColor: c.bgElevated }]}>
    {(photoOpen ? ['All', 'Characters', 'Cartoons'] as const : ['Photo & bio', 'Cover', 'Frame & badge'] as const).map(label => {
      const active = photoOpen ? label === filter : label === tab;
      return <PressableScale key={label} accessibilityRole="tab" accessibilityState={{ selected: active }} disabled={saving}
        onPress={() => photoOpen ? setFilter(label as Gallery) : setTab(label as Tab)}
        style={[styles.tab, active && { backgroundColor: c.glassFillStrong }]}>
        <Text style={{ color: active ? c.textPrimary : c.textSecondary, fontWeight: '700', fontSize: 12 }}>{label}</Text>
      </PressableScale>;
    })}
  </View>;

  return <Modal transparent visible={visible} animationType={reduced ? 'none' : 'slide'} onRequestClose={close}>
    <View style={styles.scrim}>
      <SafeAreaView accessibilityViewIsModal edges={['bottom']}
        style={[styles.sheet, { backgroundColor: c.bgElevated, borderColor: c.hairline, marginTop: insets.top + 16 }]}>
        <View style={[styles.handle, { backgroundColor: c.textTertiary }]} />
        <View style={styles.heading}>
          <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800' }}>{photoOpen ? 'Choose profile photo' : 'Edit Profile'}</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={close} disabled={saving}>
            <X size={21} color={c.textPrimary} />
          </PressableScale>
        </View>
        {tabs}
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          style={styles.scroll} contentContainerStyle={{ paddingVertical: 4 }}>
          {photoOpen ? <>
            <View style={styles.gallery}>
              {portraits.map(avatar => (
                <PressableScale key={avatar.id} accessibilityRole="button" accessibilityLabel={avatar.label}
                  accessibilityState={{ selected: photo === avatar.id }} style={styles.cell}
                  onPress={() => { setPhoto(avatar.id); onPreview({ ...draft, avatar: avatar.id }); }}>
                  <View style={[styles.portrait, { borderColor: photo === avatar.id ? c.accentFill : c.hairline }]}>
                    <Image source={avatar.source} style={styles.portraitImage} contentFit="cover" />
                  </View>
                  <Text numberOfLines={1} style={[styles.caption, { color: c.textSecondary }]}>{avatar.label}</Text>
                </PressableScale>
              ))}
              {filter === 'All' && <PressableScale accessibilityRole="button" accessibilityLabel="Initials"
                accessibilityState={{ selected: photo === 'initials' }} style={styles.cell}
                onPress={() => { setPhoto('initials'); onPreview({ ...draft, avatar: 'initials' }); }}>
                <View style={[styles.portrait, styles.initials, { backgroundColor: c.glassFill,
                  borderColor: photo === 'initials' ? c.accentFill : c.hairline }]}>
                  <Text style={{ color: c.accentInk, fontSize: 19, fontWeight: '900' }}>{initials}</Text>
                </View>
                <Text style={[styles.caption, { color: c.textSecondary }]}>Initials</Text>
              </PressableScale>}
            </View>
            <PressableScale accessibilityRole="button" style={styles.more} onPress={() => { onPreview(null); onMoreAvatars(); }}>
              <Text style={{ color: c.accentInk, fontWeight: '700' }}>More avatars</Text>
              <ChevronRight size={16} color={c.accentInk} />
            </PressableScale>
          </> : tab === 'Cover' ? <ProfileCoverPicker value={draft} onChange={update} /> :
            tab === 'Frame & badge' ? <View style={styles.fields}>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>Avatar frame</Text>
              <View style={styles.options}>
                {PROFILE_FRAMES.map(frame => {
                  const selected = (draft.frame ?? 'lime') === frame.id;
                  return <PressableScale key={frame.id} accessibilityRole="button" accessibilityState={{ selected }}
                    style={[styles.option, { borderColor: selected ? c.accentFill : c.hairline, backgroundColor: c.glassFill }]}
                    onPress={() => update({ ...draft, frame: frame.id })}>
                    <View style={[styles.swatch, { backgroundColor: frame.color ?? c.accentFill }]} />
                    <Text style={{ color: c.textPrimary, fontSize: 12 }}>{frame.label}</Text>
                  </PressableScale>;
                })}
              </View>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>Earned badge</Text>
              <View style={styles.options}>
                {[null, ...(earned ?? []).filter(badge => BADGE_META[badge])].map(badge => {
                  const selected = (draft.badge ?? null) === badge;
                  return <PressableScale key={badge ?? 'none'} accessibilityRole="button" accessibilityState={{ selected }}
                    style={[styles.option, { borderColor: selected ? c.accentFill : c.hairline, backgroundColor: c.glassFill }]}
                    onPress={() => update({ ...draft, badge })}>
                    <Text style={{ color: c.textPrimary, fontSize: 12 }}>{badge ? BADGE_META[badge].label : 'None'}</Text>
                  </PressableScale>;
                })}
              </View>
            </View> : <View style={styles.fields}>
              <PressableScale accessibilityRole="button" style={[styles.photoEntry, { borderColor: c.hairline }]}
                onPress={() => { setPhoto(draft.avatar); setFilter('All'); setPhotoOpen(true); }}>
                <ProfileAvatar appearance={draft} url={avatarUrl} initials={initials} size={45} />
                <Text style={{ flex: 1, color: c.textPrimary, fontWeight: '700' }}>Change Photo</Text>
                <ChevronRight size={17} color={c.textSecondary} />
              </PressableScale>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>Username</Text>
              <TextInput accessibilityLabel="Username" autoCorrect={false} autoCapitalize="none" value={name}
                maxLength={150} onChangeText={setName} style={[styles.input, { backgroundColor: c.glassFill, borderColor: c.hairline, color: c.textPrimary }]} />
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>Bio</Text>
              <TextInput accessibilityLabel="Bio" maxLength={56} value={draft.bio ?? ''} placeholder="Add a short bio"
                placeholderTextColor={c.textTertiary} onChangeText={bio => update({ ...draft, bio })}
                style={[styles.input, { backgroundColor: c.glassFill, borderColor: c.hairline, color: c.textPrimary }]} />
            </View>}
        </ScrollView>
        {error && <Text accessibilityRole="alert" style={{ color: c.negative, marginTop: 8 }}>{error}</Text>}
        <PressableScale accessibilityRole="button" disabled={saving || !name.trim()}
          style={[styles.save, { backgroundColor: c.accentFill, opacity: saving || !name.trim() ? 0.55 : 1 }]}
          onPress={photoOpen ? () => { update({ ...draft, avatar: photo }); setPhotoOpen(false); } : save}>
          {saving ? <ActivityIndicator color={c.onAccent} /> :
            <Text style={{ color: c.onAccent, fontWeight: '800' }}>{photoOpen ? 'Use photo' : 'Save'}</Text>}
        </PressableScale>
      </SafeAreaView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { maxHeight: '82%', borderTopLeftRadius: 25, borderTopRightRadius: 25, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18 },
  handle: { width: 37, height: 4, borderRadius: 2, alignSelf: 'center', marginVertical: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  tabs: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 4, marginVertical: 12 },
  tab: { flex: 1, minHeight: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 9 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 11 },
  cell: { width: '25%', alignItems: 'center', paddingHorizontal: 4 },
  portrait: { width: '100%', maxWidth: 69, aspectRatio: 1, borderRadius: 100, borderWidth: 2, padding: 2 },
  portraitImage: { width: '100%', height: '100%', borderRadius: 100 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 10, textAlign: 'center', marginTop: 4 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42 },
  fields: { gap: 7, paddingBottom: 4 },
  photoEntry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { height: 43, borderWidth: StyleSheet.hairlineWidth, borderRadius: 11, paddingHorizontal: 12, marginBottom: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 11, paddingHorizontal: 10, minHeight: 38 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  save: { borderRadius: 12, minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 11, marginBottom: 12 },
});
