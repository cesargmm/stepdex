import { Avatar, DEFAULT_AVATAR } from '@/domain/avatars';
import { useSettingsStore } from '@/state/useSettingsStore';

/** Who the user is. */
export const useAvatar = (): Avatar => useSettingsStore((state) => state.settings.avatar) ?? DEFAULT_AVATAR;
