import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Bar, GenderMark, Portrait, StatusTag, TypeTag } from '@/components/emerald/kit';
import { Evolutions } from '@/components/Evolutions';
import { ItemRow } from '@/components/ItemRow';
import { KnownMoves } from '@/components/KnownMoves';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Sheet } from '@/components/ui/Sheet';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { abilityName } from '@/domain/battle/battledex';
import { characterOf, STATS } from '@/domain/battle/fighter';
import { fighterOf } from '@/domain/game/condition';
import { evolutionOptions } from '@/domain/game/evolution';
import { itemOf } from '@/domain/game/items';
import { levelProgress } from '@/domain/game/levels';
import { species, speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { syncWalk } from '@/services/walk/sync';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDate } from '@/utils/format';

const PAGES = ['info', 'skills', 'moves'] as const;
type Page = (typeof PAGES)[number];

/** One of the user's Pokémon, in the pages the game has for it. */
export function PokemonScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const items = useItemTexts();
  const navigation = useNavigation();
  const { colors, spacing } = useTheme();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Pokemon'>>().params;
  const { mine, partnerId, bag } = useData(() => ({ mine: gameRepository.pokemon(id), partnerId: gameRepository.profile().partnerId, bag: gameRepository.bag() }), [id]);
  const [page, setPage] = useState<Page>('info');
  const [giving, setGiving] = useState(false);
  if (!mine) return null;
  const { level, share, left } = levelProgress(mine.species, mine.exp);
  const { hp, stats, status } = fighterOf(mine);
  const { nature, ability, gender } = characterOf(mine.species, mine.personality);
  const held = Object.keys(bag).filter((key) => itemOf(key)?.pocket === 'held');
  const name = speciesName(mine.species);
  const toNext = left === 0 ? t('pokemon.maxLevel') : t('pokemon.toLevel', { count: left, steps: formatNumber(left, 0), level: level + 1 });

  const walkTogether = () => {
    // The steps so far belong to the one that walked them.
    syncWalk();
    gameRepository.setPartner(id);
  };

  return (
    <Screen
      title={name}
      onBack={navigation.goBack}
      headerRight={<LevelBadge level={level} />}
      footer={id === partnerId ? undefined : <Button label={t('pokemon.makePartner')} variant="primary" size="large" onPress={walkTogether} />}
    >
      <Card style={{ padding: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <Portrait size={148}>
            <Sprite kind="pokemon" name={mine.species} size={140} shiny={mine.shiny} />
          </Portrait>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="number" color={colors.textMuted}>{String(mine.species).padStart(3, '0')}</AppText>
              <GenderMark gender={gender} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {species(mine.species).types.map((type) => (
                <TypeTag key={type} type={type} />
              ))}
            </View>
            <Bar share={hp / stats.hp} label={`${name}: ${t('pokemon.health')} ${hp}/${stats.hp}`} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <AppText variant="numberSmall">{`${hp}/${stats.hp}`}</AppText>
              {hp === 0 || status ? <StatusTag status={hp === 0 ? 'fainted' : (status ?? '')} /> : null}
            </View>
            {mine.shiny || id === partnerId ? (
              <AppText variant="caption" color={colors.textMuted}>
                {[id === partnerId ? t('pokemon.partner') : '', mine.shiny ? t('pokemon.shiny') : ''].filter(Boolean).join(' · ')}
              </AppText>
            ) : null}
          </View>
        </View>
      </Card>
      <SegmentedControl options={PAGES.map((value) => ({ value, label: t(`pokemon.tab.${value}`) }))} value={page} onChange={setPage} />

      {page === 'info' ? (
        <>
          <Card title={t('pokemon.profile')}>
            <ListRow label={t('pokemon.ability')} value={abilityName(ability, language)} />
            <ListRow label={t('pokemon.nature')} value={nature[language]} />
          </Card>
          {evolutionOptions(mine.species, level, {}).length > 0 ? (
            <Card title={t('pokemon.evolution')}>
              <Evolutions mine={mine} />
            </Card>
          ) : null}
          <Card title={t('pokemon.met')}>
            <ListRow label={t('pokemon.date')} value={formatDate(mine.caughtAt)} />
            {mine.place ? <ListRow label={t('pokemon.place')} value={mine.place} /> : null}
            <ListRow label={t('pokemon.as')} value={`${speciesName(mine.caughtSpecies)} · ${t('pokemon.atLevel', { level: mine.caughtLevel })}`} />
          </Card>
          <Button label={t('tabs.pokedex')} onPress={() => navigation.navigate('Species', { id: mine.species })} />
        </>
      ) : null}

      {page === 'skills' ? (
        <>
          <Card title={t('pokemon.item')}>
            {mine.item ? <ItemRow item={mine.item} hint={items.about(mine.item)} /> : <AppText color={colors.textMuted}>{t('pokemon.noItem')}</AppText>}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label={t(mine.item ? 'pokemon.changeItem' : 'pokemon.giveItem')} onPress={() => setGiving(true)} style={{ flex: 1 }} />
              {mine.item ? <Button label={t('pokemon.takeItem')} onPress={() => gameRepository.hold(id, null)} style={{ flex: 1 }} /> : null}
            </View>
          </Card>
          <Card title={t('pokemon.stats')}>
            <ListRow label={t('stat.hp')} value={`${hp}/${stats.hp}`} />
            {STATS.map((stat) => (
              // The sign says what the nature does to it.
              <ListRow key={stat} label={`${t(`stat.${stat}`)}${nature.up === stat ? ' +' : nature.down === stat ? ' −' : ''}`} value={String(stats[stat])} />
            ))}
          </Card>
          <Card>
            <Bar kind="exp" share={share} label={toNext} />
            <AppText variant="caption" color={colors.textMuted}>{toNext}</AppText>
          </Card>
        </>
      ) : null}

      {page === 'moves' ? (
        <Card title={t('pokemon.moves')}>
          <KnownMoves mine={mine} />
          <Button label={t('pokemon.changeMoves')} onPress={() => navigation.navigate('Moves', { id })} />
        </Card>
      ) : null}

      <Sheet visible={giving} title={t('pokemon.giveItem')} onClose={() => setGiving(false)}>
        {held.length === 0 ? <AppText>{t('pokemon.noHeld')}</AppText> : null}
        {held.map((key) => (
          <ItemRow
            key={key} item={key} hint={items.about(key)} value={`×${bag[key]}`}
            onPress={() => {
              gameRepository.hold(id, key);
              setGiving(false);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}
