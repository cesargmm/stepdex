import { TrackUserLocation, useCurrentPosition } from '@maplibre/maplibre-react-native';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GameMap, GameMapRef, MapMark, MapView, sameCell } from '@/components/GameMap';
import { TerrainLegend } from '@/components/TerrainLegend';
import { useAvatar } from '@/components/useAvatar';
import { useHere } from '@/components/useHere';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { trainerOpponent } from '@/domain/battle/opponent';
import { MAP_VERSION } from '@/domain/city/buildCity';
import { Cell, cellAt, cellCentre, cellKey, toLocal } from '@/domain/city/hexGrid';
import { trainersOnMap } from '@/domain/city/waiting';
import { nearestToDo } from '@/domain/city/wayfinding';
import type { TabParamList } from '@/navigation/types';
import { cityProblem, updateCity } from '@/services/city/prepare';
import { useWalk } from '@/services/walk/useWalk';
import { formatPercent } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

import { Goal, NavigationPanel } from './NavigationPanel';
import { useCourse } from './useCourse';

/** A position vaguer than this could be in the next cell. */
const MAX_ERROR_M = 60;
/** The map only moves for this much walking, in metres. */
const STEP_M = 4;

export function MapScreen() {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const avatar = useAvatar();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const focus = useRoute<RouteProp<TabParamList, 'Map'>>().params?.focus;
  const { walk } = useWalk();
  const hereNow = useHere(walk?.state);
  const map = useRef<GameMapRef>(null);
  const [view, setView] = useState<MapView>('progress');
  const [selected, setSelected] = useState<Cell | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [follow, setFollow] = useState<TrackUserLocation | undefined>('default');
  /** It turns with every finger movement: only the arrow has to know. */
  const turned = useRef(new Animated.Value(0)).current;
  const [panel, setPanel] = useState(true);
  const [covered, setCovered] = useState({ top: 0, bottom: 0 });
  const [updating, setUpdating] = useState<string | null>(null);

  const data = useData(() => {
    const city = cityRepository.active();
    const cells = city ? cityRepository.cells(city.id) : [];
    return city && {
      city,
      zones: cityRepository.zones(city.id),
      cells,
      centres: cityRepository.centres(city),
      tower: cityRepository.tower(city),
      bases: baseRepository.list().filter(({ cityId }) => cityId === city.id),
      gyms: cityRepository.gyms(city.id),
      landmarks: cityRepository.landmarks(city.id),
      explored: cityRepository.explored(city.id),
      dex: gameRepository.dex(),
      challenges: gameRepository.challenges(),
      partner: gameRepository.partner()?.species ?? null,
    };
  }, []);

  const locate = focused && walk?.permissions.location === true;
  const position = useCurrentPosition({ enabled: locate, minDisplacement: STEP_M });
  const byKey = useMemo(() => new Map(data?.cells.map((cell) => [cellKey(cell.q, cell.r), cell])), [data?.cells]);
  const city = data?.city;
  const sharp = locate && position !== undefined && position.coords.accuracy <= MAX_ERROR_M;
  const at = sharp && city ? toLocal(city, { lat: position.coords.latitude, lon: position.coords.longitude }) : null;
  const walked = walk?.state.cell;
  // Before the first position, where the last steps were taken.
  const found = at ? cellAt(at) : walked ? { q: walked[0], r: walked[1] } : null;
  const here = (found && byKey.get(cellKey(found.q, found.r))) ?? null;
  const { course, walking } = useCourse(at);
  const from = at ?? (here && cellCentre(here));

  // Another screen asks for a place: a gym, a zone.
  useEffect(() => {
    if (!focus || !data) return;
    setGoal(null);
    setPanel(true);
    if (focus.zone !== undefined) {
      setSelected(null);
      map.current?.showCells(data.cells.filter((cell) => cell.zone === focus.zone));
    } else if (focus.cell) {
      setSelected(focus.cell);
      map.current?.showCells([focus.cell]);
    }
    // Only when it is asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  // Exploring goes from one cell to the next without being asked.
  const arrived = goal !== null && sameCell(here, goal.cell);
  useEffect(() => {
    if (!goal?.exploring || !from || !data) return;
    const target = byKey.get(cellKey(goal.cell.q, goal.cell.r));
    if (!arrived && target && target.visitedAt === null && !target.closed) return;
    const next = nearestToDo(from, data.cells.filter((cell) => !sameCell(cell, here)));
    setGoal(next && { cell: next, exploring: true });
    // The position alone changes nothing: arriving, or the map, does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, byKey, goal]);

  const zones = data?.zones;
  const zoneLabel = useCallback(
    (zone: number) => (zones?.[zone] ? `${zones[zone].name}\n${zones[zone].explored === 1 ? '✓' : formatPercent(zones[zone].explored)}` : ''),
    [zones],
  );
  const waiting = useMemo(() => {
    if (!data) return [];
    const taken = [...data.gyms, ...data.landmarks, ...data.centres, ...data.bases, ...(data.tower ? [data.tower] : [])].map(({ q, r }) => cellKey(q, r));
    return trainersOnMap(data.challenges, data.city.name, data.zones, data.cells, new Set(taken));
  }, [data]);
  const items = walk?.state.items ?? [];
  const itemsKey = JSON.stringify(items);
  const marks = useMemo((): MapMark[] => {
    if (!data) return [];
    const { bases, tower, gyms, landmarks, centres, dex } = data;
    return [
      ...bases.map(({ q, r }) => ({ q, r, kind: 'base' as const, name: 'base' })),
      ...(tower ? [{ q: tower.q, r: tower.r, kind: 'tower' as const, name: 'tower' }] : []),
      ...waiting.map(({ challenge, cell: { q, r } }) => ({ q, r, kind: 'trainer' as const, name: trainerOpponent(challenge).look })),
      ...gyms.map(({ leader, q, r, beatenAt }) => ({ q, r, kind: 'trainer' as const, name: leader, done: beatenAt !== null })),
      ...landmarks.map(({ species, q, r }) => {
        const caught = dex.get(species)?.caught === true;
        return { q, r, kind: caught ? ('pokemon' as const) : ('shape' as const), name: species, done: caught };
      }),
      ...items.map(({ q, r }) => ({ q, r, kind: 'item' as const, name: 'poke-ball' })),
      // Someone else on its cell is told apart in the panel.
      ...centres.map(({ q, r }) => ({ q, r, kind: 'clinic' as const, name: 'clinic' })),
    ];
    // The service gives them again every couple of seconds, mostly the same ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, waiting, itemsKey]);
  if (!data || !city) return null;

  const { cells, explored, partner } = data;
  const chosen = selected && (byKey.get(cellKey(selected.q, selected.r)) ?? null);

  const update = async () => {
    setUpdating(t('city.searching'));
    try {
      await updateCity(city, setUpdating);
      setSelected(null);
      setGoal(null);
      setUpdating(null);
    } catch (error) {
      setUpdating(cityProblem(error));
    }
  };
  const cycleFollow = () => setFollow(follow === 'default' ? 'heading' : 'default');
  const floating = { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, elevation: 3 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <GameMap
        // Another palette is another style, and a map does not carry what is drawn on it over to the next.
        key={`${city.id}:${city.mapVersion}:${colors.background}:${colors.primary}`}
        ref={map}
        origin={city}
        cells={cells}
        zoneLabel={zoneLabel}
        marks={marks}
        view={view}
        here={here}
        avatar={avatar}
        partner={partner}
        course={course}
        walking={walking}
        locate={locate}
        selected={goal?.cell ?? chosen}
        follow={follow}
        onFollowChange={setFollow}
        onTurn={(bearing) => turned.setValue(bearing)}
        onPress={(cell) => {
          const pressed = byKey.get(cellKey(cell.q, cell.r)) ?? null;
          setSelected(sameCell(pressed, selected) ? null : pressed);
          if (pressed) setPanel(true);
        }}
        covered={covered}
        accessibilityLabel={t('map.of', { name: city.name })}
      />

      <View
        pointerEvents="box-none"
        onLayout={({ nativeEvent }) => setCovered((before) => ({ ...before, top: nativeEvent.layout.height }))}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={[floating, { flex: 1, paddingVertical: spacing.sm }]}>
            <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
              {city.name}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {t('map.discovered', { percent: formatPercent(explored) })}
            </AppText>
          </View>
          <IconButton icon="list" accessibilityLabel={t('map.allZones')} onPress={() => navigation.navigate('Zones')} style={{ elevation: 3 }} />
          <IconButton
            icon="layers-outline"
            active={view === 'terrain'}
            accessibilityLabel={t('map.terrain')}
            onPress={() => setView(view === 'terrain' ? 'progress' : 'terrain')}
            style={{ elevation: 3 }}
          />
        </View>
        {view === 'terrain' ? (
          <View style={floating}>
            <TerrainLegend terrains={cells.map(({ terrain }) => terrain)} />
          </View>
        ) : null}
        {city.mapVersion < MAP_VERSION ? (
          <View style={[floating, { gap: spacing.sm }]}>
            <AppText>{updating ?? t('map.outdated')}</AppText>
            <Button label={t('map.update')} onPress={() => void update()} />
          </View>
        ) : null}
      </View>

      <View
        pointerEvents="box-none"
        onLayout={({ nativeEvent }) => setCovered((before) => ({ ...before, bottom: nativeEvent.layout.height }))}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.md, gap: spacing.sm }}
      >
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {/* The licence of the streets asks for it to be seen on the map. */}
          <AppText variant="caption" color={colors.textMuted} style={{ flexShrink: 1, marginRight: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.sm, paddingHorizontal: 6, opacity: 0.85 }}>
            {t('map.credit')}
          </AppText>
          <View style={{ gap: spacing.sm }}>
            <IconButton icon="scan-outline" accessibilityLabel={t('map.whole')} onPress={() => map.current?.showCity()} style={{ elevation: 3 }} />
            <IconButton
              icon={follow === 'heading' ? 'compass' : 'locate'}
              active={follow !== undefined}
              accessibilityLabel={t(follow === 'default' ? 'map.turn' : 'map.follow')}
              onPress={cycleFollow}
              style={{ elevation: 3 }}
            />
            <IconButton
              icon={panel ? 'chevron-down' : 'chevron-up'}
              accessibilityLabel={t(panel ? 'map.hidePanel' : 'map.showPanel')}
              onPress={() => setPanel(!panel)}
              style={{ elevation: 3 }}
            />
          </View>
        </View>
        {panel ? (
          <View style={[floating, { padding: spacing.lg, gap: spacing.md }]}>
            <NavigationPanel
              city={city}
              data={data}
              waiting={waiting}
              items={items}
              hereNow={hereNow}
              here={here}
              from={from}
              located={locate}
              selected={chosen}
              goal={goal}
              turned={turned}
              steps={walk?.state.stepsToday ?? null}
              onGoal={(next) => {
                setGoal(next);
                setSelected(null);
                if (next) setFollow('heading');
              }}
              onClose={() => setSelected(null)}
              onMoved={(to) => {
                setSelected(to);
                map.current?.showCells([to]);
              }}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
