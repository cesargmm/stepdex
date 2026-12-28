import { create } from 'zustand';

import { DEFAULT_SETTINGS, settingsRepository } from '@/data/repositories/SettingsRepository';
import type { AppSettings } from '@/domain/models';

interface SettingsState {
  settings: AppSettings;
  load: () => void;
  update: (changes: Partial<AppSettings>) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: DEFAULT_SETTINGS,
  load: () => set({ settings: settingsRepository.get() }),
  update: (changes) => set({ settings: settingsRepository.update(changes) }),
}));
