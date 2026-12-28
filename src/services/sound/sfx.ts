import type { AudioPlayer } from 'expo-audio';

/** The partner's jingles (scripts/build-sound.mjs). */
const SOURCES = {
  levelUp: require('../../../assets/sounds/level_up.wav'),
  evolve: require('../../../assets/sounds/evolve.wav'),
} as const;

export type Sfx = keyof typeof SOURCES;

let current: AudioPlayer | null = null;

/**
 * Plays a jingle once, over whatever else plays and without stopping the user's music.
 * Silent where the audio module is not compiled in (Expo Go without it, tests): a missing
 * sound never breaks the screen that celebrates.
 */
export async function playSfx(name: Sfx): Promise<void> {
  try {
    const audio = await import('expo-audio');
    await audio.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    current?.release();
    current = audio.createAudioPlayer(SOURCES[name]);
    current.play();
  } catch {
    current = null;
  }
}

export function stopSfx(): void {
  try {
    current?.release();
  } catch {
    // Already released.
  }
  current = null;
}
