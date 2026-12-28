import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Evolutions } from '@/components/Evolutions';
import { ExpBar } from '@/components/ExpBar';
import { Halo } from '@/components/Halo';
import { Health } from '@/components/Health';
import { LevelBadge } from '@/components/LevelBadge';
import { MoveRow } from '@/components/MoveRow';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { abilityName } from '@/domain/battle/battledex';
import { characterOf, STATS } from '@/domain/battle/fighter';
import { attacksOf, fighterOf } from '@/domain/game/condition';
import { evolutionOptions } from '@/domain/game/evolution';
import { itemOf } from '@/domain/game/items';
import { levelOf } from '@/domain/game/levels';
import { species, speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { syncWalk } from '@/services/walk/sync';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDate } from '@/utils/format';

/** One of the user's Pokémon. */
export function PokemonScreen() {
  const { spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const items = useItemTexts();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Pokemon'>>().params;
  const { mine, partnerId, bag } = useData(() => ({ mine: gameRepository.pokemon(id), partnerId: gameRepository.profile().partnerId, bag: gameRepository.bag() }), [id]);
  const [giving, setGiving] = useState(false);
  if (!mine) return null;
  const level = levelOf(mine.species, mine.exp);
  const { stats } = fighterOf(mine);
  const { nature, ability, gender } = characterOf(mine.species, mine.personality);
  const held = Object.keys(bag).filter((key) => itemOf(key)?.pocket === 'held');

  const walkTogether = () => {
    // The steps so far belong to the one that walked them.
    syncWalk();
    gameRepository.setPartner(id);
  };

  return (
    <Screen
      title={speciesName(mine.species)}
      onBack={navigation.goBack}
      headerRight={<LevelBadge level={level} />}
      footer={id === partnerId ? undefined : <Button label={t('pokemon.makePartner')} variant="primary" size="large" onPress={walkTogether} />}
    >
      <Card>
        <Halo species={mine.species} size={208} shiny={mine.shiny} />
        <Health mine={mine} />
        <ExpBar species={mine.species} exp={mine.exp} />
        <ChipRow>
          {id === partnerId ? <Chip label={t('pokemon.partner')} selected /> : null}
          {mine.shiny ? <Chip label={t('pokemon.shiny')} selected /> : null}
          {gender ? <Chip label={t(`pokemon.gender.${gender}`)} /> : null}
          {species(mine.species).types.map((type) => (
            <Chip key={type} label={t(`types.${type}`)} />
          ))}
        </ChipRow>
      </Card>

      {evolutionOptions(mine.species, level, {}).length > 0 ? (
        <Card title={t('pokemon.evolution')}>
          <Evolutions mine={mine} />
        </Card>
      ) : null}

      <Card title={t('pokemon.moves')}>
        {attacksOf(mine).map((slot) => (
          <MoveRow key={slot.move} id={slot.move} left={slot.pp} />
        ))}
        <Button label={t('pokemon.changeMoves')} onPress={() => navigation.navigate('Moves', { id })} />
      </Card>

      <Card title={t('pokemon.item')}>
        <ListRow
          leading={mine.item ? <Sprite kind="item" name={items.picture(mine.item)} size={36} /> : undefined}
          label={mine.item ? items.name(mine.item) : t('pokemon.noItem')}
          hint={mine.item ? items.about(mine.item) : undefined}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t(mine.item ? 'pokemon.changeItem' : 'pokemon.giveItem')} onPress={() => setGiving(true)} style={{ flex: 1 }} />
          {mine.item ? <Button label={t('pokemon.takeItem')} onPress={() => gameRepository.hold(id, null)} style={{ flex: 1 }} /> : null}
        </View>
      </Card>

      <Card title={t('pokemon.stats')}>
        <ListRow label={t('pokemon.nature')} value={nature[language]} />
        <ListRow label={t('pokemon.ability')} value={abilityName(ability, language)} />
        <ListRow label={t('stat.hp')} value={String(stats.hp)} />
        {STATS.map((stat) => (
          // The sign says what the nature does to it.
          <ListRow key={stat} label={`${t(`stat.${stat}`)}${nature.up === stat ? ' +' : nature.down === stat ? ' −' : ''}`} value={String(stats[stat])} />
        ))}
      </Card>

      <Sheet visible={giving} title={t('pokemon.giveItem')} onClose={() => setGiving(false)}>
        {held.length === 0 ? <AppText>{t('pokemon.noHeld')}</AppText> : null}
        {held.map((key) => (
          <ListRow
            key={key}
            leading={<Sprite kind="item" name={items.picture(key)} size={36} />}
            label={items.name(key)}
            hint={items.about(key)}
            value={String(bag[key])}
            onPress={() => {
              gameRepository.hold(id, key);
              setGiving(false);
            }}
          />
        ))}
      </Sheet>

      <Card title={t('pokemon.met')}>
        <ListRow label={t('pokemon.date')} value={formatDate(mine.caughtAt)} />
        {mine.place ? <ListRow label={t('pokemon.place')} value={mine.place} /> : null}
        <ListRow label={t('pokemon.as')} value={`${speciesName(mine.caughtSpecies)} · ${t('pokemon.atLevel', { level: mine.caughtLevel })}`} />
        <ListRow label={t('tabs.pokedex')} onPress={() => navigation.navigate('Species', { id: mine.species })} />
      </Card>
    </Screen>
  );
}
