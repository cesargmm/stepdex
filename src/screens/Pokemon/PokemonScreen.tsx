import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmSheet } from '@/components/emerald/EmSheet';
import { EmText } from '@/components/emerald/EmText';
import { Bar, EmButton, EmHeader, Fact, GenderMark, Lines, Piece, Section, StatusTag, TypeTag } from '@/components/emerald/kit';
import { Evolutions } from '@/components/Evolutions';
import { ItemRow } from '@/components/ItemRow';
import { MoveRow } from '@/components/MoveRow';
import { Sprite } from '@/components/Sprite';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { abilityName } from '@/domain/battle/battledex';
import { characterOf, STATS } from '@/domain/battle/fighter';
import { attacksOf, fighterOf } from '@/domain/game/condition';
import { evolutionOptions } from '@/domain/game/evolution';
import { itemOf } from '@/domain/game/items';
import { levelProgress } from '@/domain/game/levels';
import { species, speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { syncWalk } from '@/services/walk/sync';
import { emerald } from '@/theme/emerald';
import { formatNumber } from '@/theme/kitConfig';
import { formatDate } from '@/utils/format';

const PAGES = ['info', 'skills', 'moves'] as const;
type Page = (typeof PAGES)[number];

/** One of the user's Pokémon, in the pages the game has for it. */
export function PokemonScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const items = useItemTexts();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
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
    <View style={{ flex: 1, backgroundColor: emerald[page] }}>
      <EmHeader title={t(`pokemon.page.${page}`)} onBack={navigation.goBack} />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: emerald.headerPale }}>
        {PAGES.map((one) => (
          <Pressable
            key={one} onPress={() => setPage(one)} accessibilityRole="tab" accessibilityState={{ selected: one === page }} accessibilityLabel={t(`pokemon.page.${one}`)}
            style={{ flex: 1, minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: one === page ? emerald.headerLight : emerald.headerPale }}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: one === page ? emerald.light : emerald.windowDark }} />
            <EmText size={19} numberOfLines={1} style={{ flexShrink: 1 }}>
              {t(`pokemon.tab.${one}`)}
            </EmText>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', gap: 10, padding: 10, backgroundColor: emerald.picture, borderBottomWidth: 4, borderBottomColor: emerald.pictureEdge }}>
          <View style={{ width: 148, height: 148, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <Lines name="lines-frame" />
            <Sprite kind="pokemon" name={mine.species} size={144} shiny={mine.shiny} />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', gap: 4 }}>
            <EmText size={18}>{String(mine.species).padStart(3, '0')}</EmText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Piece name="ball-ready" width={18} />
              <EmText size={27} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>
                {name}
              </EmText>
              <GenderMark gender={gender} />
            </View>
            <EmText size={24}>{t('pokemon.atLevel', { level })}</EmText>
            <Bar share={hp / stats.hp} label={`${name}: ${t('pokemon.health')} ${hp}/${stats.hp}`} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <EmText size={20}>{`${hp}/${stats.hp}`}</EmText>
              {hp === 0 || status ? <StatusTag status={hp === 0 ? 'fainted' : (status ?? '')} /> : null}
            </View>
            {mine.shiny || id === partnerId ? (
              <EmText size={18} color={emerald.blue}>
                {[id === partnerId ? t('pokemon.partner') : '', mine.shiny ? t('pokemon.shiny') : ''].filter(Boolean).join(' · ')}
              </EmText>
            ) : null}
          </View>
        </View>

        <View style={{ padding: 10, gap: 14 }}>
          {page === 'info' ? (
            <>
              <Section title={t('pokemon.profile')} color={emerald.infoTitle}>
                <Fact label={t('pokemon.type')} color={emerald.infoLabel}>
                  {species(mine.species).types.map((type) => (
                    <TypeTag key={type} type={type} />
                  ))}
                </Fact>
                <Fact label={t('pokemon.ability')} value={abilityName(ability, language)} color={emerald.infoLabel} />
                <Fact label={t('pokemon.nature')} value={nature[language]} color={emerald.infoLabel} />
              </Section>
              {evolutionOptions(mine.species, level, {}).length > 0 ? (
                <Section title={t('pokemon.evolution')} color={emerald.infoTitle}>
                  <View style={{ padding: 8, gap: 8 }}>
                    <Evolutions mine={mine} game />
                  </View>
                </Section>
              ) : null}
              <Section title={t('pokemon.met')} color={emerald.infoTitle}>
                <Fact label={t('pokemon.date')} value={formatDate(mine.caughtAt)} color={emerald.infoLabel} />
                {mine.place ? <Fact label={t('pokemon.place')} value={mine.place} color={emerald.infoLabel} /> : null}
                <Fact label={t('pokemon.as')} value={`${speciesName(mine.caughtSpecies)} · ${t('pokemon.atLevel', { level: mine.caughtLevel })}`} color={emerald.infoLabel} />
              </Section>
              <EmButton label={t('tabs.pokedex')} onPress={() => navigation.navigate('Species', { id: mine.species })} />
            </>
          ) : null}

          {page === 'skills' ? (
            <>
              <Section title={t('pokemon.item')} color={emerald.skillsTitle}>
                {mine.item ? <ItemRow item={mine.item} hint={items.about(mine.item)} /> : <EmText size={22} style={{ padding: 10 }}>{t('pokemon.noItem')}</EmText>}
                <View style={{ flexDirection: 'row', gap: 8, padding: 8 }}>
                  <EmButton label={t(mine.item ? 'pokemon.changeItem' : 'pokemon.giveItem')} onPress={() => setGiving(true)} style={{ flex: 1 }} />
                  {mine.item ? <EmButton label={t('pokemon.takeItem')} onPress={() => gameRepository.hold(id, null)} style={{ flex: 1 }} /> : null}
                </View>
              </Section>
              <Section title={t('pokemon.stats')} color={emerald.skillsTitle}>
                <Fact label={t('stat.hp')} value={`${hp}/${stats.hp}`} color={emerald.skillsLabel} />
                {STATS.map((stat) => (
                  // The sign says what the nature does to it.
                  <Fact key={stat} label={`${t(`stat.${stat}`)}${nature.up === stat ? ' +' : nature.down === stat ? ' −' : ''}`} value={String(stats[stat])} color={emerald.skillsLabel} />
                ))}
              </Section>
              <Section title={t('pokemon.expShort')} color={emerald.skillsTitle}>
                <View style={{ padding: 10, gap: 6 }}>
                  <EmText size={20}>{toNext}</EmText>
                  <Bar kind="exp" share={share} label={toNext} />
                </View>
              </Section>
            </>
          ) : null}

          {page === 'moves' ? (
            <>
              <Section title={t('pokemon.moves')} color={emerald.movesTitle}>
                {attacksOf(mine).map((slot) => (
                  <MoveRow key={slot.move} id={slot.move} left={slot.pp} />
                ))}
              </Section>
              <EmButton label={t('pokemon.changeMoves')} onPress={() => navigation.navigate('Moves', { id })} />
            </>
          ) : null}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: insets.bottom + 8 }}>
        {id === partnerId ? null : <EmButton label={t('pokemon.makePartner')} color={emerald.header} onPress={walkTogether} />}
      </View>

      <EmSheet visible={giving} title={t('pokemon.giveItem')} onClose={() => setGiving(false)}>
        {held.length === 0 ? <EmText size={22}>{t('pokemon.noHeld')}</EmText> : null}
        {held.map((key) => (
          <ItemRow
            key={key} item={key} hint={items.about(key)} value={`×${bag[key]}`}
            onPress={() => {
              gameRepository.hold(id, key);
              setGiving(false);
            }}
          />
        ))}
      </EmSheet>
    </View>
  );
}
