import i18n from 'i18next';

import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { settingsRepository } from '@/data/repositories/SettingsRepository';
import { TRAINERS_PER_DAY, zoneBands } from '@/domain/battle/trainers';
import { TERRAINS } from '@/domain/city/terrain';
import { encounterTables, LUCK } from '@/domain/game/encounters';
import { findTable, FINDS } from '@/domain/game/finds';
import { growthOf, growthTable } from '@/domain/game/levels';
import { speciesNeeds } from '@/domain/game/needs';
import { stonesNeeded } from '@/domain/game/stones';
import { allSpecies, speciesName } from '@/domain/pokedex';
import { itemName } from '@/services/items';
import { themes, ThemeColors, ThemePreference } from '@/theme/tokens';

/** The widget's colours, each for light and dark. A chosen palette is the same in both. */
function widgetColors(preference: ThemePreference): Record<string, [string, string]> {
  const pick = (color: (c: ThemeColors) => string): [string, string] =>
    preference === 'system' ? [color(themes.light.colors), color(themes.dark.colors)] : [color(themes[preference].colors), color(themes[preference].colors)];
  return {
    surface: pick((c) => c.surface),
    text: pick((c) => c.text),
    muted: pick((c) => c.textMuted),
    exp: pick((c) => c.exp),
    track: pick((c) => c.hpTrack),
  };
}

/**
 * The game as the step service needs it to go on by itself with the app closed (World.kt reads it).
 * Null until there is a city.
 */
export function buildWorld() {
  const city = cityRepository.active();
  if (!city) return null;
  const t = i18n.t.bind(i18n);
  const language = i18n.language === 'es' ? 'es' : 'en';
  const zones = cityRepository.zones(city.id);
  const explored = zones.map((zone) => zone.explored);
  const partner = gameRepository.partner();
  const caught = gameRepository.caught();
  const needs = speciesNeeds(caught, gameRepository.owned().map((mine) => mine.species));
  const cells = cityRepository.cells(city.id);
  const finds = findTable(stonesNeeded(caught, gameRepository.bag()));
  const { theme, spriteMode } = settingsRepository.get();
  return {
    city: {
      id: city.id,
      name: city.name,
      lat: city.lat,
      lon: city.lon,
      zones: zones.map((zone) => zone.name),
      cells: cells.flatMap(({ q, r, zone, terrain }) => [q, r, zone, TERRAINS.indexOf(terrain)]),
      closed: cells.flatMap(({ q, r, closed, visitedAt }) => (closed && visitedAt === null ? [q, r] : [])),
    },
    tables: encounterTables(cityRepository.habitats(city.id), explored),
    needs: Object.fromEntries(needs),
    caught: [...caught],
    finds: { ...FINDS, items: finds },
    bands: zoneBands(city.osmId, zones.length),
    partner: partner ? { id: partner.id, name: speciesName(partner.species), species: partner.species, exp: partner.exp, shiny: partner.shiny, levels: growthTable(growthOf(partner.species)) } : null,
    luck: { ...LUCK, trainersPerDay: TRAINERS_PER_DAY },
    spriteMode,
    names: allSpecies().map(({ name }) => name),
    itemNames: Object.fromEntries(finds.map(([key]) => [key, itemName(key, language)])),
    texts: {
      locale: language,
      new: t('notice.new'),
      shiny: t('notice.shiny'),
      trainer: t('notice.trainer'),
      levels: t('notice.levels'),
      caught: t('notice.caught'),
      item: t('notice.item'),
      itemBody: t('notice.itemBody'),
      collect: t('notice.collect'),
      collected: t('notice.collected'),
      tooFar: t('notice.tooFar'),
      walking: t('notice.walking'),
      level: t('notice.level'),
      stepsLabel: t('notice.stepsToday'),
    },
    colors: widgetColors(theme),
  };
}
