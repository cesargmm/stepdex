/** Who the user can be. scripts/lib/sources.mjs has their drawings. */
export const AVATARS = ['brendan', 'may', 'brendan-rs', 'may-rs', 'red', 'leaf', 'wally', 'steven'] as const;
export type Avatar = (typeof AVATARS)[number];
/** Until the user chooses. */
export const DEFAULT_AVATAR: Avatar = 'brendan';
export const isAvatar = (value: unknown): value is Avatar => (AVATARS as readonly unknown[]).includes(value);

/** Which of Emerald's two bags each carries. */
export const bagOf = (avatar: Avatar): 'male' | 'female' => (['may', 'may-rs', 'leaf'].includes(avatar) ? 'female' : 'male');

export const WAYS = ['up', 'right', 'down', 'left'] as const;
export type Way = (typeof WAYS)[number];
/** Which of the four drawings goes with a direction on screen, in degrees clockwise from the top. */
export const wayOf = (degrees: number): Way => WAYS[Math.round((((degrees % 360) + 360) % 360) / 90) % 4];
