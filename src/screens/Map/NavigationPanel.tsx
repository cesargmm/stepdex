import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, View } from 'react-native';

import { Decor } from '@/components/Decor';
import { HereActions } from '@/components/HereActions';
import { HpBar } from '@/components/HpBar';
import { Place } from '@/components/Place';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { Here } from '@/components/useHere';
import type { Base } from '@/data/repositories/BaseRepository';
import { City, cityRepository, Gym, Landmark, StoredCell, Zone } from '@/data/repositories/CityRepository';
import type { DexEntry } from '@/data/repositories/GameRepository';
import { leaderName, leaderOf } from '@/domain/battle/gyms';
import { trainerOpponent } from '@/domain/battle/opponent';
import { zoneBands } from '@/domain/battle/trainers';
import { Cell, Point } from '@/domain/city/hexGrid';
import { stateOf } from '@/domain/city/mapFeatures';
import type { Waiting } from '@/domain/city/waiting';
import { nearestToDo, wayTo } from '@/domain/city/wayfinding';
import { speciesName } from '@/domain/pokedex';
import { formatDistance, formatNumber, formatPercent } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

/** Where the arrow points. */
export interface Goal {
  cell: Cell;
  /** On arriving, on to the nearest one left. */
  exploring: boolean;
}

interface Props {
  city: City;
  data: { zones: Zone[]; cells: readonly StoredCell[]; centres: readonly StoredCell[]; tower: StoredCell | null; bases: Base[]; gyms: Gym[]; landmarks: Landmark[]; dex: Map<number, DexEntry> };
  /** The trainers who want to fight, where they stand. */
  waiting: readonly Waiting<StoredCell>[];
  /** Items come across and not picked up. */
  items: readonly Cell[];
  /** What can be done where the last steps were taken. */
  hereNow: Here;
  /** The cell the user is on, if it is one of the city's. */
  here: StoredCell | null;
  from: Point | null;
  located: boolean;
  selected: StoredCell | null;
  goal: Goal | null;
  /** The map's own turn: the arrow points to where the goal is on screen. */
  turned: Animated.Value;
  steps: number | null;
  onGoal: (goal: Goal | null) => void;
  onClose: () => void;
  /** What was on the cell just marked is now on this one. */
  onMoved: (to: Cell) => void;
}

const ARROW_DP = 64;

/** Under the map: the way to somewhere, what there is on a cell, or where the user is. */
export function NavigationPanel({ city, data, waiting: trainers, items, hereNow, here, from, located, selected, goal, turned, steps, onGoal, onClose, onMoved }: Props) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const { zones, cells, centres, tower, bases, gyms, landmarks, dex } = data;
  const language = i18n.language === 'es' ? 'es' : 'en';
  const on = ({ q, r }: Cell) => (place: Cell) => place.q === q && place.r === r;

  /** What there is on a cell: a gym, a landmark, or only its terrain. */
  const describe = (cell: StoredCell): string => {
    const leader = leaderOf(gyms.find(on(cell))?.leader ?? '');
    const landmark = landmarks.find(on(cell))?.name;
    const trainer = trainers.find((one) => on(cell)(one.cell));
    if (leader) return t('gym.of', { name: leaderName(leader, language) });
    if (tower && on(cell)(tower)) return t('tower.title');
    if (bases.some(on(cell))) return t('base.title');
    if (trainer) return t(`trainer.class.${trainerOpponent(trainer.challenge).look}`);
    return landmark ?? (centres.some(on(cell)) ? t('centre.of') : t(`terrain.${cell.terrain}`));
  };

  const target = goal && cells.find(on(goal.cell));
  if (goal && target) {
    const way = from && wayTo(from, target);
    const arrived = here !== null && on(here)(target);
    return (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} accessibilityLiveRegion="polite">
          <View style={{ width: ARROW_DP, height: ARROW_DP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
            {arrived || !way ? (
              <Ionicons name={arrived ? 'checkmark' : 'locate'} size={36} color={colors.onPrimary} />
            ) : (
              <Animated.View style={{ transform: [{ rotate: Animated.subtract(way.bearing, turned).interpolate({ inputRange: [-720, 720], outputRange: ['-720deg', '720deg'] }) }] }}>
                <Ionicons name="arrow-up" size={38} color={colors.onPrimary} />
              </Animated.View>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="numberLarge">{arrived ? t('go.arrived') : way ? formatDistance(way.metres) : t('go.noPosition')}</AppText>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {goal.exploring ? t('go.toDiscover') : describe(target)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {[zones[target.zone]?.name, steps === null ? '' : t('go.steps', { count: steps, steps: formatNumber(steps, 0) })].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          <IconButton icon="close" accessibilityLabel={t('go.stop')} onPress={() => onGoal(null)} />
        </View>
        {here ? <ZoneProgress zone={zones[here.zone]} /> : null}
      </>
    );
  }

  if (selected) {
    const state = stateOf(selected);
    const gym = gyms.find(on(selected));
    const landmark = landmarks.find(on(selected));
    const trainer = trainers.find((one) => on(selected)(one.cell))?.challenge;
    const zone = zones[selected.zone];
    const base = bases.find(on(selected));
    const isTower = tower !== null && on(selected)(tower);
    const caught = landmark !== undefined && dex.get(landmark.species)?.caught === true;
    const waiting = landmark && (caught ? speciesName(landmark.species) : zone.explored === 1 ? t('legendary.ready') : t('legendary.locked', { zone: zone.name }));
    return (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {gym ? <Sprite kind="trainer" name={gym.leader} size={64} /> : landmark ? <Sprite kind="pokemon" name={landmark.species} size={64} silhouette={!caught} /> : isTower ? <Place name="tower" size={72} /> : base ? <Decor name="red-tent" size={56} /> : trainer ? <Sprite kind="trainer" name={trainerOpponent(trainer).look} size={64} /> : centres.some(on(selected)) ? <Place name="clinic" size={64} /> : null}
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{describe(selected)}</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {`${zone.name} · ${t(`go.${state}`)}`}
            </AppText>
            {gym ? <AppText variant="caption">{t(gym.beatenAt !== null ? 'gym.beaten' : state === 'done' ? 'gym.open' : 'gym.locked')}</AppText> : null}
            {trainer ? <AppText variant="caption">{t('trainer.waits', { low: trainer.low, high: trainer.high })}</AppText> : null}
            {isTower ? <AppText variant="caption">{t('tower.body')}</AppText> : base ? <AppText variant="caption">{t('base.body')}</AppText> : null}
            {items.some(on(selected)) ? <AppText variant="caption">{t('map.itemBody')}</AppText> : null}
            {centres.some(on(selected)) ? <AppText variant="caption">{t('centre.body')}</AppText> : selected.terrain === 'commercial' ? <AppText variant="caption">{t('centre.shop')}</AppText> : null}
            {waiting ? <AppText variant="caption">{waiting}</AppText> : null}
          </View>
          <IconButton icon="close" accessibilityLabel={t('common.close')} onPress={onClose} />
        </View>
        {trainer ? <Button label={t('battle.ready')} variant="primary" onPress={() => navigation.navigate('Battle', { kind: 'trainer', id: trainer.id })} /> : null}
        {gym && gym.beatenAt === null && state === 'done' ? <Button label={t('battle.ready')} variant="primary" onPress={() => navigation.navigate('Battle', { kind: 'gym', leader: gym.leader })} /> : null}
        <Button label={t('go.here')} variant={trainer || (gym && gym.beatenAt === null && state === 'done') ? undefined : 'primary'} onPress={() => onGoal({ cell: selected, exploring: false })} />
        {base ? <Button label={t('base.enter')} onPress={() => navigation.navigate('Base', { id: base.id })} /> : isTower ? <Button label={t('tower.enter')} onPress={() => navigation.navigate('Tower')} /> : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t('go.zone')} onPress={() => navigation.navigate('Zone', { zone: selected.zone })} style={{ flex: 1 }} />
          {state === 'done' ? null : (
            <Button
              label={t(state === 'closed' ? 'go.reopen' : 'go.close')}
              onPress={() => {
                const to = cityRepository.setClosed(city.id, selected, state !== 'closed');
                if (to) onMoved(to);
              }}
              style={{ flex: 1 }}
            />
          )}
        </View>
      </>
    );
  }

  const nearest = from && nearestToDo(from, cells.filter((cell) => cell !== here));
  const [low, high] = here ? zoneBands(city.osmId, zones.length)[here.zone] : [];
  return (
    <>
      <View>
        <AppText variant="caption" color={colors.textMuted}>
          {t('home.where')}
        </AppText>
        <AppText variant="title" numberOfLines={1}>
          {here ? zones[here.zone].name : t(located ? 'home.outside' : 'home.noLocation')}
        </AppText>
        {here ? (
          <AppText variant="caption" color={colors.textMuted}>
            {`${t(`terrain.${here.terrain}`)} · ${t('trainer.here', { low, high })}`}
          </AppText>
        ) : null}
      </View>
      {here ? <ZoneProgress zone={zones[here.zone]} /> : null}
      <HereActions here={hereNow} />
      {hereNow.roomForBase ? <Button label={t('base.here')} leading={<Decor name="red-tent" size={30} />} onPress={() => navigation.navigate('Bases')} /> : null}
      {nearest ? <Button label={t('go.explore')} variant="primary" onPress={() => onGoal({ cell: nearest, exploring: true })} /> : null}
    </>
  );
}

function ZoneProgress({ zone }: { zone: Zone }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const left = zone.cells - zone.visited;
  const text = left === 0 ? t('zone.complete') : t('zone.left', { count: left, percent: formatPercent(zone.explored) });
  return (
    <View style={{ gap: 4 }}>
      <HpBar kind="exp" share={zone.explored} accessibilityLabel={`${zone.name}: ${text}`} />
      <AppText variant="caption" color={colors.textMuted}>{`${zone.name} · ${text}`}</AppText>
    </View>
  );
}
