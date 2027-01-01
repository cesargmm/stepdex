import avatars from './avatars.json';

/** In the order they are offered. */
export const AVATAR_GROUPS = ['hero', 'champion', 'leader', 'frontier', 'team', 'trainer'] as const;
export type AvatarGroup = (typeof AVATAR_GROUPS)[number];
/** A key of avatars.json. */
export type Avatar = string;

interface Entry {
  key: Avatar;
  group: AvatarGroup;
  /** Files of Emerald's graphics: who is in the drawing, and who walks on the map (scripts/lib/sources.mjs). */
  front: string;
  walk: string;
  /** Which of Emerald's two bags it carries. */
  bag: 'male' | 'female';
  en: string;
  es: string;
}

/** Who the user can be: every trainer of Emerald. */
export const AVATARS = avatars as readonly Entry[];
const BY_KEY = new Map(AVATARS.map((one) => [one.key, one]));
/** Until the user chooses. */
export const DEFAULT_AVATAR: Avatar = 'brendan';
export const isAvatar = (value: unknown): value is Avatar => typeof value === 'string' && BY_KEY.has(value);

export const bagOf = (avatar: Avatar): 'male' | 'female' => BY_KEY.get(avatar)?.bag ?? 'male';
export const avatarName = (avatar: Avatar, language: 'es' | 'en'): string => BY_KEY.get(avatar)?.[language] ?? '';

export const WAYS = ['up', 'right', 'down', 'left'] as const;
export type Way = (typeof WAYS)[number];
/** Which of the four drawings goes with a direction on screen, in degrees clockwise from the top. */
export const wayOf = (degrees: number): Way => WAYS[Math.round((((degrees % 360) + 360) % 360) / 90) % 4];
