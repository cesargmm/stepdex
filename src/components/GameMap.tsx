import {
  Camera,
  CameraRef,
  GeoJSONSource,
  Images,
  Layer,
  LngLatBounds,
  Map as StreetMap,
  TrackUserLocation,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import React, { Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Image, View } from 'react-native';

import { Avatar, Way, wayOf, WAYS } from '@/domain/avatars';
import { Cell, cellAt, cellKey, LatLon, toLocal } from '@/domain/city/hexGrid';
import { boundsOf, cellLngLat, MapCell, mapFeatures, outlineOfCell } from '@/domain/city/mapFeatures';
import { TERRAINS } from '@/domain/city/terrain';
import { AVATAR_SPRITES, DECORATION_SPRITES, FEET, ICON_SPRITES, ITEM_SPRITES, PLACE_SPRITES, SHAPE_SPRITES, TRAINER_SPRITES } from '@/services/sprites/registry.generated';
import { trainerFeet } from '@/services/sprites';
import { FIRST_LABEL, MAP_FONTS, mapStyle } from '@/theme/mapStyle';
import { terrainColor } from '@/theme/terrainColors';
import { useTheme } from '@/theme/ThemeProvider';

/** What a mark shows: a trainer, a small Pokémon, only its shape, an item, a secret base, a Pokémon Centre or the Battle Tower. */
export type MarkKind = 'trainer' | 'pokemon' | 'shape' | 'item' | 'base' | 'clinic' | 'tower';
export interface MapMark extends Cell {
  kind: MarkKind;
  name: string | number;
  /** Nothing left to do there. */
  done?: boolean;
}
export type MapView = 'progress' | 'terrain';
export interface GameMapRef {
  showCity: () => void;
  showCells: (cells: readonly Cell[]) => void;
}

interface Props {
  origin: LatLon;
  cells: readonly MapCell[];
  /** What to write on each zone. */
  zoneLabel: (zone: number) => string;
  marks: readonly MapMark[];
  view: MapView;
  /** Where the user is; its cell stands out. */
  here: Cell | null;
  /** The user's character and the Pokémon that walks behind. */
  avatar: Avatar;
  partner: number | null;
  /** Which way the user goes, in degrees from the north, and whether they are walking now. */
  course: number;
  walking: boolean;
  /** Whether the phone may be located, and only while the map is on screen. */
  locate: boolean;
  selected: Cell | null;
  /** The camera goes with the user, turned towards where the phone points with `heading`. */
  follow: TrackUserLocation | undefined;
  onFollowChange: (follow: TrackUserLocation | undefined) => void;
  /** How far the map is turned, in degrees from the north. */
  onTurn: (bearing: number) => void;
  onPress: (cell: Cell) => void;
  /** Space covered by what is drawn over the map. */
  covered: { top: number; bottom: number };
  accessibilityLabel: string;
  ref?: Ref<GameMapRef>;
}

const EDGE = 40;
/**
 * How many of a file's pixels make a dp on the street. The files are larger than what is seen, so that nothing
 * looks blurred, and people and Pokémon have dots of about the same size. The map keeps every picture in memory
 * at the size this gives, so a city full of trainers does not weigh much.
 */
const SCALES: Record<MarkKind, number> = { trainer: 5.3, pokemon: 3.4, shape: 3.4, item: 5, base: 6, clinic: 4.4, tower: 4.4 };
const WALKER_SCALE = 3.5;
const PARTNER_SCALE = 3.4;
const SPOT_SCALE = 3;
/** How tall the pictures that have something empty under the feet are, in dp. */
const TRAINER_DP = 384 / SCALES.trainer;
const ICON_DP = 192 / PARTNER_SCALE;
/** How wide the shadow is, next to its picture. Buildings bring their own ground. */
const SHADOWS: Record<MarkKind, number> = { trainer: 1, pokemon: 0.85, shape: 0.85, item: 0.5, base: 0, clinic: 0, tower: 0 };
/** Feet stand a little under the middle of their shadow. */
const STAND = 5;
const scaled = (source: number, scale: number) => ({ source: { uri: Image.resolveAssetSource(source)?.uri, scale } });
/** How large they are for each zoom: far away all of the city's have to fit. */
const byZoom = (size: number | unknown[]) => ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.45, size], 13, ['*', 0.7, size], 15.5, ['*', 1, size]] as never;
/** How long each foot is in front. */
const STEP_MS = 180;
/** Close enough to read the street names. */
const WALKING_ZOOM = 15;
/** Following starts from here at least. */
const FOLLOW_MIN_ZOOM = 14;
const APPROACH_MS = 600;

/** The city's real streets with the game over them: a veil on what is left to explore. */
export function GameMap({
  origin, cells, zoneLabel, marks, view, here, avatar, partner, course, walking, locate, selected, follow, onFollowChange, onTurn, onPress, covered, accessibilityLabel, ref,
}: Props) {
  const { colors } = useTheme();
  const camera = useRef<CameraRef>(null);
  const style = useMemo(() => mapStyle(colors), [colors]);
  const features = useMemo(() => mapFeatures(origin, cells), [origin.lat, origin.lon, cells]);
  const names = useMemo(
    () => ({
      ...features.labels,
      features: features.labels.features.map((label) => ({ ...label, properties: { ...label.properties, name: zoneLabel(label.properties.zone) } })),
    }),
    [features, zoneLabel],
  );
  const padding = { top: covered.top + EDGE, bottom: covered.bottom + EDGE, left: EDGE, right: EDGE };
  const start = useRef(
    here ? { center: cellLngLat(origin, here), zoom: WALKING_ZOOM } : { bounds: boundsOf(origin, cells) as LngLatBounds, padding },
  );

  const zoom = useRef(here ? WALKING_ZOOM : 0);
  const [turned, setTurned] = useState(0);
  const seen = (state: { bearing: number; zoom: number }) => {
    zoom.current = state.zoom;
    // In steps, not to draw everything again at every degree.
    setTurned(Math.round(state.bearing / 15) * 15);
    onTurn(state.bearing);
  };

  // The map follows from the zoom it has, so it goes to the user first and only then follows.
  const [tracking, setTracking] = useState(false);
  // Before its style is ready the map forgets where it is told to go.
  const [ready, setReady] = useState(false);
  const wanted = ready && locate && follow !== undefined && here !== null;
  useEffect(() => {
    if (!wanted || !here) {
      setTracking(false);
      return undefined;
    }
    camera.current?.easeTo({ center: cellLngLat(origin, here), zoom: zoom.current < FOLLOW_MIN_ZOOM ? WALKING_ZOOM : zoom.current, duration: APPROACH_MS });
    const timer = setTimeout(() => setTracking(true), APPROACH_MS + 100);
    return () => clearTimeout(timer);
    // Once each time it starts, not at every step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const show = (some: readonly Cell[]) => {
    onFollowChange(undefined);
    if (some.length > 0) camera.current?.fitBounds(boundsOf(origin, some), { padding, bearing: 0, duration: 600, easing: 'ease' });
  };
  useImperativeHandle(ref, () => ({ showCity: () => show(cells), showCells: show }));

  const aroundHere = useOutline(origin, here);
  const aroundSelected = useOutline(origin, selected);
  // Of what is on the same cell, the first is drawn over the rest.
  const places = useMemo(
    (): GeoJSON.FeatureCollection => ({
      type: 'FeatureCollection',
      features: marks.map((mark, i) => ({
        type: 'Feature',
        properties: { image: imageOf(mark), ground: mark.done ? 'done' : 'shadow', wide: SHADOWS[mark.kind], offset: [0, STAND + emptyUnder(mark)], order: -i },
        geometry: { type: 'Point', coordinates: cellLngLat(origin, mark) },
      })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [origin.lat, origin.lon, marks],
  );
  // Part of the map's own drawing, so there is no limit to how many there can be nor how far away they are seen.
  const pictures = marks.map(imageOf).sort().join();
  const images = useMemo(() => {
    const all: Record<string, ReturnType<typeof scaled>> = { shadow: scaled(PLACE_SPRITES.shadow, SPOT_SCALE), done: scaled(PLACE_SPRITES.done, SPOT_SCALE) };
    for (const mark of marks) {
      const source = sourceOf(mark);
      if (source !== undefined) all[imageOf(mark)] = scaled(source, SCALES[mark.kind]);
    }
    for (const way of WAYS) for (const step of [0, 1, 2]) all[`${avatar}-${way}${step}`] = scaled(AVATAR_SPRITES[`${avatar}-${way}${step}`], WALKER_SCALE);
    if (partner !== null) ICON_SPRITES[partner]?.forEach((source, frame) => (all[`partner-${partner}-${frame}`] = scaled(source, PARTNER_SCALE)));
    return all;
    // The marks are made again at every step; their pictures are not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictures, avatar, partner]);
  const byTerrain = ['match', ['get', 'terrain'], ...TERRAINS.flatMap((terrain) => [terrain, terrainColor(colors, terrain)]), colors.textFaint];

  return (
    <View style={{ flex: 1 }} accessible={false}>
      <StreetMap
        style={{ flex: 1 }}
        mapStyle={style}
        androidView="texture"
        logo={false}
        attribution={false}
        touchPitch={false}
        compass={false}
        accessibilityLabel={accessibilityLabel}
        onDidFinishLoadingStyle={() => setReady(true)}
        onRegionIsChanging={({ nativeEvent }) => seen(nativeEvent)}
        onRegionDidChange={({ nativeEvent }) => seen(nativeEvent)}
        onPress={({ nativeEvent }) => {
          const [lon, lat] = nativeEvent.lngLat;
          onPress(cellAt(toLocal(origin, { lat, lon })));
        }}
      >
        <Camera
          ref={camera}
          initialViewState={start.current}
          minZoom={9}
          maxZoom={18.5}
          trackUserLocation={tracking ? follow : undefined}
          onTrackUserLocationChange={({ nativeEvent }) => {
            // The map lets go by itself when the user moves it.
            if (tracking && nativeEvent.trackUserLocation === null) onFollowChange(undefined);
          }}
        />
        <GeoJSONSource id="cells" data={features.cells}>
          <Layer
            id="cells-fill" type="fill" beforeId={FIRST_LABEL}
            paint={{
              'fill-color': (view === 'terrain' ? byTerrain : ['match', ['get', 'state'], 'done', colors.hpGreen, colors.text]) as never,
              'fill-opacity': (view === 'terrain'
                ? ['match', ['get', 'state'], 'done', 0.7, 0.35]
                : ['match', ['get', 'state'], 'done', 0.18, 'closed', 0.05, 0.22]) as never,
            }}
          />
          <Layer
            id="cells-line" type="line" beforeId={FIRST_LABEL} minzoom={13.5}
            paint={{ 'line-color': colors.surface, 'line-width': 1, 'line-opacity': 0.55 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="borders" data={features.borders}>
          <Layer
            id="borders-line" type="line" beforeId={FIRST_LABEL} layout={{ 'line-cap': 'round' }}
            paint={{ 'line-color': colors.text, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 16, 3.5], 'line-opacity': 0.75 }}
          />
        </GeoJSONSource>
        {aroundHere ? (
          <GeoJSONSource id="here" data={aroundHere}>
            <Layer id="here-fill" type="fill" beforeId={FIRST_LABEL} paint={{ 'fill-color': colors.primary, 'fill-opacity': 0.22 }} />
            <Layer id="here-line" type="line" beforeId={FIRST_LABEL} paint={{ 'line-color': colors.primary, 'line-width': 3 }} />
          </GeoJSONSource>
        ) : null}
        {aroundSelected ? (
          <GeoJSONSource id="selected" data={aroundSelected}>
            <Layer id="selected-line" type="line" beforeId={FIRST_LABEL} paint={{ 'line-color': colors.danger, 'line-width': 5 }} />
          </GeoJSONSource>
        ) : null}
        <GeoJSONSource id="zones" data={names}>
          <Layer
            id="zone-names" type="symbol" minzoom={11}
            layout={{
              'text-field': ['get', 'name'], 'text-font': MAP_FONTS.bold, 'text-max-width': 8,
              'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 16],
            }}
            paint={{ 'text-color': colors.text, 'text-halo-color': colors.surface, 'text-halo-width': 2 }}
          />
        </GeoJSONSource>
        <Images images={images} />
        <GeoJSONSource id="marks" data={places}>
          <Layer
            id="marks-ground" type="symbol" filter={['>', ['get', 'wide'], 0]}
            layout={{ 'icon-image': ['get', 'ground'], 'icon-size': byZoom(['get', 'wide']), 'icon-allow-overlap': true, 'icon-ignore-placement': true }}
          />
          <Layer
            id="marks-sprites" type="symbol"
            layout={{
              'icon-image': ['get', 'image'], 'icon-size': byZoom(1), 'icon-anchor': 'bottom', 'icon-offset': ['array', 'number', 2, ['get', 'offset']] as never,
              'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'order'],
            }}
          />
        </GeoJSONSource>
        {locate ? (
          <UserLocation>
            <Walker avatar={avatar} partner={partner} course={course - turned} walking={walking} />
          </UserLocation>
        ) : here ? (
          <GeoJSONSource id="walker" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: cellLngLat(origin, here) } }}>
            <Walker avatar={avatar} partner={partner} course={180} walking={false} />
          </GeoJSONSource>
        ) : null}
      </StreetMap>
    </View>
  );
}

const imageOf = ({ kind, name }: MapMark) => `${kind}-${name}`;
function sourceOf({ kind, name }: MapMark): number | undefined {
  if (kind === 'trainer') return TRAINER_SPRITES[String(name)];
  if (kind === 'item') return ITEM_SPRITES[String(name)];
  if (kind === 'base') return DECORATION_SPRITES['red-tent'];
  if (kind === 'tower' || kind === 'clinic') return PLACE_SPRITES[kind];
  return kind === 'shape' ? SHAPE_SPRITES[Number(name)] : ICON_SPRITES[Number(name)]?.[0];
}

/** What a picture has empty under the feet, in dp, so that all of them stand on their shadow. */
function emptyUnder({ kind, name }: MapMark): number {
  if (kind === 'trainer') return trainerFeet(String(name)) * TRAINER_DP;
  return kind === 'pokemon' || kind === 'shape' ? (FEET.icon[Number(name)] ?? 0) * ICON_DP : 0;
}

/** The edge of a cell, and the same one until it is another. */
function useOutline(origin: LatLon, cell: Cell | null): GeoJSON.Feature | null {
  const [q, r] = [cell?.q, cell?.r];
  return useMemo(
    () => (q === undefined || r === undefined ? null : { type: 'Feature', properties: {}, geometry: outlineOfCell(origin, { q, r }) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [origin.lat, origin.lon, q, r],
  );
}

/** Walking goes from one foot to the other through standing still. */
const WALKING_STEPS = [1, 0, 2, 0];
/** Where the partner is from the user: a step behind, in dp. */
const BEHIND: Record<Way, readonly [number, number]> = { up: [0, 24], down: [0, -22], left: [36, 0], right: [-36, 0] };
/** How high the partner hops. */
const HOP = 4;

/** The user on the map, as in the game, with the partner behind. `source` comes from the one it is in. */
function Walker({ source, avatar, partner, course, walking }: { source?: string; avatar: Avatar; partner: number | null; course: number; walking: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!walking) {
      setStep(0);
      return undefined;
    }
    const timer = setInterval(() => setStep((before) => before + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [walking]);
  const way = wayOf(course);
  const always = { 'icon-allow-overlap': true, 'icon-ignore-placement': true } as const;
  const [x, y] = BEHIND[way];
  const beat = Math.floor(step / 2) % 2;
  const shadow = (id: string, size: number, offset: [number, number]) => (
    <Layer id={id} type="symbol" source={source} layout={{ ...always, 'icon-image': 'shadow', 'icon-size': byZoom(size), 'icon-offset': offset }} />
  );
  // Nearer to whoever looks when the user goes up, and then it is over them. It is drawn twice because layers keep their order.
  const follower = (id: string, seen: boolean) =>
    partner === null ? null : (
      <Layer
        id={id} type="symbol" source={source}
        layout={{
          ...always, visibility: seen ? 'visible' : 'none', 'icon-anchor': 'bottom', 'icon-size': byZoom(1),
          'icon-image': `partner-${partner}-${(way === 'right' ? 2 : 0) + beat}`,
          'icon-offset': [x, y + STAND + (FEET.icon[partner] ?? 0) * ICON_DP - beat * HOP],
        }}
      />
    );
  return (
    <>
      {/* An offset grows with its picture, so a smaller shadow has to go further. */}
      {partner === null ? null : shadow('partner-ground', 0.75, [x / 0.75, y / 0.75])}
      {shadow('walker-ground', 0.75, [0, 0])}
      {follower('walker-partner', way !== 'up')}
      <Layer
        id="walker-user" type="symbol" source={source}
        layout={{ ...always, 'icon-anchor': 'bottom', 'icon-image': `${avatar}-${way}${walking ? WALKING_STEPS[step % WALKING_STEPS.length] : 0}`, 'icon-size': byZoom(1), 'icon-offset': [0, STAND] }}
      />
      {follower('walker-partner-near', way === 'up')}
    </>
  );
}

/** Two cells are the same one. */
export const sameCell = (a: Cell | null, b: Cell | null): boolean => a !== null && b !== null && cellKey(a.q, a.r) === cellKey(b.q, b.r);
