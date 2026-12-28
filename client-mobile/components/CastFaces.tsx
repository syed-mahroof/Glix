// The cast as round faces on the episode page. A tap makes that person the
// episode's MVP, which puts the lime ring on them.

import { Image } from 'expo-image';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';

const PROFILE_BASE_URL = 'https://image.tmdb.org/t/p/w185';

export interface CastPerson {
  person_id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export default function CastFaces({ people, chosenId, onChoose, disabled }: {
  people: CastPerson[];
  chosenId: number | null;
  onChoose: (person: CastPerson) => void;
  disabled?: boolean;
}) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.content}>
      {people.map((person, i) => {
        const chosen = person.person_id === chosenId;
        return (
          <PressableScale
            key={`${person.person_id}-${i}`}
            onPress={() => onChoose(person)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`${person.name}${person.character ? `, ${person.character}` : ''}`}
            accessibilityHint="Makes this person the episode MVP"
            accessibilityState={{ selected: chosen }}
            style={styles.person}
          >
            <View style={[styles.ring, { borderColor: chosen ? c.accentInk : 'transparent' }]}>
              {person.profile_path ? (
                <Image source={{ uri: `${PROFILE_BASE_URL}${person.profile_path}` }} style={[styles.face, { backgroundColor: c.bgElevated }]} contentFit="cover" recyclingKey={person.profile_path} />
              ) : (
                <View style={[styles.face, styles.blank, { backgroundColor: c.accentDim }]}>
                  <Text maxFontSizeMultiplier={1.2} style={[styles.initial, { color: c.accentInk }]}>{person.name.trim().charAt(0).toUpperCase() || '?'}</Text>
                </View>
              )}
            </View>
            <Text numberOfLines={2} style={[styles.name, { color: c.textPrimary }]}>{person.name}</Text>
            {!!person.character && <Text numberOfLines={1} style={[styles.role, { color: c.textSecondary }]}>{person.character}</Text>}
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -20 },
  content: { paddingHorizontal: 16, gap: 8 },
  person: { width: 82, alignItems: 'center' },
  ring: { borderWidth: 2.5, borderRadius: 36, padding: 3, marginBottom: 5 },
  face: { width: 60, height: 60, borderRadius: 30 },
  blank: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 20, fontWeight: '800' },
  name: { fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  role: { fontSize: 11.5, textAlign: 'center', marginTop: 1 },
});
