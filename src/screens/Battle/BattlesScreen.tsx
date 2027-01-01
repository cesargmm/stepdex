import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Image, Pressable, View } from 'react-native';

import { Health } from '@/components/Health';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { TEAM_SIZE } from '@/domain/battle/battle';
import { leaderName, leaderOf } from '@/domain/battle/gyms';
import { trainerOpponent } from '@/domain/battle/opponent';
import { cellKey } from '@/domain/city/hexGrid';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { TabIcon } from '@/navigation/TabBar';
import { TOWER_SPRITE } from '@/services/sprites/registry.generated';
import { formatPercent } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

/** Locked legendaries shown: the ones closest to opening. */
const NEXT_LOCKED = 3;
const PORTRAIT = 52;

/** Who fights, and everyone there is to fight. */
export function BattlesScreen() {
  const { colors, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const [choosing, setChoosing] = useState(false);
  const language = i18n.language === 'es' ? 'es' : 'en';
  const { team, owned, challenges, gyms, legendaries, tower } = useData(() => {
    const city = cityRepository.active();
    const towerCell = city && cityRepository.tower(city);
    const zones = city ? cityRepository.zones(city.id) : [];
    const caught = gameRepository.caught();
    const visited = new Set((city ? cityRepository.cells(city.id) : []).filter(({ visitedAt }) => visitedAt !== null).map(({ q, r }) => cellKey(q, r)));
    return {
      team: gameRepository.team(),
      owned: gameRepository.owned(),
      challenges: gameRepository.challenges(),
      tower: towerCell && { ...baseRepository.tower(), zoneName: zones[towerCell.zone].name },
      gyms: (city ? cityRepository.gyms(city.id) : []).map((gym) => ({ ...gym, found: visited.has(cellKey(gym.q, gym.r)), zoneName: zones[gym.zone].name })),
      legendaries: (city ? cityRepository.landmarks(city.id) : [])
        .filter(({ species }) => !caught.has(species))
        .map((landmark) => ({ ...landmark, zoneName: zones[landmark.zone].name, explored: zones[landmark.zone].explored }))
        .sort((a, b) => b.explored - a.explored),
    };
  }, []);
  const open = legendaries.filter(({ explored }) => explored === 1);
  const locked = legendaries.filter(({ explored }) => explored < 1).slice(0, NEXT_LOCKED);
  const badges = gyms.filter(({ beatenAt }) => beatenAt !== null).length;
  const showOnMap = (cell: { q: number; r: number }) => navigation.navigate('Tabs', { screen: 'Map', params: { focus: { cell: { q: cell.q, r: cell.r } } } });

  return (
    <Screen title={t('tabs.battles')} headerIcon={<TabIcon tab="Battles" />}>
      <Card title={t('battle.team')}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {team.map((mine) => (
            <Pressable
              key={mine.id}
              onPress={() => navigation.navigate('Pokemon', { id: mine.id })}
              accessibilityRole="button"
              accessibilityLabel={`${speciesName(mine.species)}, ${t('pokemon.atLevel', { level: levelOf(mine.species, mine.exp) })}`}
              style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}
            >
              <Sprite kind="pokemon" name={mine.species} size={84} shiny={mine.shiny} />
              <LevelBadge level={levelOf(mine.species, mine.exp)} />
              <Health mine={mine} />
            </Pressable>
          ))}
        </View>
        {team.every(({ hp }) => hp === 0) ? <AppText>{t('battle.tired')}</AppText> : null}
        {owned.length > 1 ? <Button label={t('battle.chooseTeam')} onPress={() => setChoosing(true)} /> : null}
      </Card>

      <Card title={t('trainer.title')}>
        {challenges.length === 0 ? <AppText>{t('trainer.none')}</AppText> : null}
        {challenges.map((challenge) => {
          const { look } = trainerOpponent(challenge);
          return (
            <ListRow
              key={challenge.id}
              leading={<Sprite kind="trainer" name={look} size={PORTRAIT} />}
              label={t(`trainer.class.${look}`)}
              hint={`${t('trainer.levels', { low: challenge.low, high: challenge.high })} · ${challenge.place}`}
              onPress={() => navigation.navigate('Battle', { kind: 'trainer', id: challenge.id })}
            />
          );
        })}
      </Card>

      {tower ? (
        <Card title={t('tower.title')}>
          <ListRow
            leading={<Image source={TOWER_SPRITE} fadeDuration={0} accessible={false} resizeMode="contain" style={{ width: PORTRAIT, height: PORTRAIT }} />}
            label={t('tower.streakOf', { count: tower.streak })}
            hint={tower.zoneName}
            value={t('tower.points', { count: tower.points })}
            onPress={() => navigation.navigate('Tower')}
          />
        </Card>
      ) : null}

      {gyms.length > 0 ? (
        <Card title={t('gym.title')} action={<AppText variant="number" color={colors.textMuted}>{`${badges}/${gyms.length}`}</AppText>}>
          {gyms.map((gym) => {
            const leader = leaderOf(gym.leader);
            if (!leader) return null;
            const beaten = gym.beatenAt !== null;
            const top = Math.max(...leader.team.map(({ level }) => level));
            return (
              <ListRow
                key={gym.leader}
                leading={<Sprite kind="trainer" name={gym.leader} size={PORTRAIT} dimmed={!beaten && !gym.found} />}
                label={leaderName(leader, language)}
                hint={beaten ? leader.badge[language] : `${t('pokemon.atLevel', { level: top })} · ${t(`types.${leader.type}`)} · ${gym.zoneName}`}
                value={t(beaten ? 'gym.done' : gym.found ? 'battle.ready' : 'gym.far')}
                onPress={() => (gym.found && !beaten ? navigation.navigate('Battle', { kind: 'gym', leader: gym.leader }) : showOnMap(gym))}
              />
            );
          })}
        </Card>
      ) : null}

      {legendaries.length > 0 ? (
        <Card title={t('legendary.title')}>
          {[...open, ...locked].map((one) => (
            <ListRow
              key={one.species}
              leading={<Sprite kind="pokemon" name={one.species} size={PORTRAIT} silhouette />}
              label={one.name}
              hint={one.zoneName}
              value={one.explored === 1 ? t('battle.ready') : formatPercent(one.explored)}
              onPress={() => (one.explored === 1 ? navigation.navigate('Battle', { kind: 'legendary', species: one.species }) : showOnMap(one))}
            />
          ))}
          <AppText variant="caption" color={colors.textMuted}>
            {t('legendary.rule')}
          </AppText>
        </Card>
      ) : null}

      {choosing ? <TeamSheet owned={owned} start={team} onClose={() => setChoosing(false)} /> : null}
    </Screen>
  );
}

function TeamSheet({ owned, start, onClose }: { owned: OwnedPokemon[]; start: OwnedPokemon[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [chosen, setChosen] = useState(start.map(({ id }) => id));
  const sorted = useMemo(() => [...owned].sort((a, b) => levelOf(b.species, b.exp) - levelOf(a.species, a.exp) || a.species - b.species), [owned]);
  const toggle = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((one) => one !== id) : chosen.length < TEAM_SIZE ? [...chosen, id] : chosen);
  return (
    <Sheet visible scroll={false} title={t('battle.teamOf', { count: chosen.length, size: TEAM_SIZE })} onClose={onClose}>
      <Button
        label={t('common.save')}
        variant="primary"
        size="large"
        disabled={chosen.length === 0}
        style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}
        onPress={() => {
          gameRepository.setTeam(chosen);
          onClose();
        }}
      />
      <FlatList
        data={sorted}
        keyExtractor={({ id }) => id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg }}
        renderItem={({ item: mine }) => <TeamRow mine={mine} place={chosen.indexOf(mine.id)} full={chosen.length === TEAM_SIZE} onPress={() => toggle(mine.id)} />}
      />
    </Sheet>
  );
}

function TeamRow({ mine, place, full, onPress }: { mine: OwnedPokemon; place: number; full: boolean; onPress: () => void }) {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const selected = place >= 0;
  return (
    <Pressable
      onPress={onPress}
      disabled={full && !selected}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled: full && !selected }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, opacity: full && !selected ? 0.45 : 1 }}
    >
      <Sprite kind="pokemon" name={mine.species} size={PORTRAIT} shiny={mine.shiny} />
      <AppText variant="bodyStrong" style={{ flex: 1 }}>
        {speciesName(mine.species)}
      </AppText>
      <LevelBadge level={levelOf(mine.species, mine.exp)} />
      <Chip label={selected ? String(place + 1) : t('battle.pick')} selected={selected} />
    </Pressable>
  );
}
