export const PROFILE_AVATARS = [
  { id: 'astronaut', label: 'Astronaut', cartoon: false, source: require('../assets/profile-avatars/astronaut.webp') },
  { id: 'black-cat', label: 'Black cat', cartoon: true, source: require('../assets/profile-avatars/black-cat.webp') },
  { id: 'director', label: 'Director', cartoon: false, source: require('../assets/profile-avatars/director.webp') },
  { id: 'mint-robot', label: 'Mint robot', cartoon: false, source: require('../assets/profile-avatars/mint-robot.webp') },
  { id: 'retro-robot', label: 'Retro robot', cartoon: false, source: require('../assets/profile-avatars/retro-robot.webp') },
  { id: 'cyber-pilot', label: 'Cyber pilot', cartoon: false, source: require('../assets/profile-avatars/cyber-pilot.webp') },
  { id: 'sprout', label: 'Sprout', cartoon: true, source: require('../assets/profile-avatars/sprout.webp') },
  { id: 'red-panda', label: 'Red panda', cartoon: true, source: require('../assets/profile-avatars/red-panda.webp') },
  { id: 'ghost', label: 'Ghost', cartoon: true, source: require('../assets/profile-avatars/ghost.webp') },
  { id: 'director-dog', label: 'Director dog', cartoon: true, source: require('../assets/profile-avatars/director-dog.webp') },
  { id: 'paper-crane', label: 'Paper crane', cartoon: true, source: require('../assets/profile-avatars/paper-crane.webp') },
  { id: 'dragon', label: 'Dragon', cartoon: true, source: require('../assets/profile-avatars/dragon.webp') },
  { id: 'film-camera', label: 'Film camera', cartoon: true, source: require('../assets/profile-avatars/film-camera.webp') },
] as const;

export const PROFILE_FRAMES = [
  { id: 'lime', label: 'Glix lime', color: null },
  { id: 'champagne', label: 'Champagne', color: '#FFC985' },
  { id: 'silver', label: 'Silver', color: '#C9CED5' },
  { id: 'jade', label: 'Jade', color: '#88DABC' },
] as const;

export type ProfileAppearance = {
  avatar?: typeof PROFILE_AVATARS[number]['id'] | 'initials' | null;
  cover?: string | null;
  crop?: number;
  frame?: typeof PROFILE_FRAMES[number]['id'];
  badge?: string | null;
  bio?: string;
};

export function avatarSource(avatar: ProfileAppearance['avatar'], url?: string | null) {
  if (avatar === 'initials') return undefined;
  return PROFILE_AVATARS.find(entry => entry.id === avatar)?.source ?? (url ? { uri: url } : undefined);
}

export function profileFrame(appearance: ProfileAppearance | undefined, accent: string) {
  return PROFILE_FRAMES.find(frame => frame.id === appearance?.frame)?.color ?? accent;
}
