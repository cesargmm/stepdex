import { eq } from 'drizzle-orm';

import { db } from '@/data/db/client';
import { appSettings } from '@/data/db/schema';
import type { AppSettings } from '@/domain/models';
import type { Generation } from '@/domain/pokedex';
import { normalizeThemePreference } from '@/theme/tokens';

const SINGLETON_ID = 'singleton';

export const DEFAULT_SETTINGS: AppSettings = { theme: 'system', language: null, spriteMode: 3 };

const isGeneration = (value: number): value is Generation => value === 1 || value === 2 || value === 3;

export const settingsRepository = {
  get(): AppSettings {
    const row = db.select().from(appSettings).where(eq(appSettings.id, SINGLETON_ID)).get();
    if (!row) return DEFAULT_SETTINGS;
    // Anything unknown (a palette of another version, a hand-edited backup) becomes a valid one.
    return {
      theme: normalizeThemePreference(row.theme),
      language: row.language,
      spriteMode: isGeneration(row.spriteMode) ? row.spriteMode : DEFAULT_SETTINGS.spriteMode,
    };
  },

  update(changes: Partial<AppSettings>): AppSettings {
    const next = { ...this.get(), ...changes };
    db.insert(appSettings).values({ id: SINGLETON_ID, ...next }).onConflictDoUpdate({ target: appSettings.id, set: next }).run();
    return next;
  },
};
