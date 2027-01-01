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

import { Avatar, wayOf, WAYS } from '@/domain/avatars';
import { Cell, cellAt, cellKey, LatLon, toLocal } from '@/domain/city/hexGrid';
import { boundsOf, cellLngLat, MapCell, mapFeatures, outlineOfCell } from '@/domain/city/mapFeatures';
import { TERRAINS } from '@/domain/city/terrain';
import { AVATAR_SPRITES, DECORATION_SPRITES, ICON_SPRITES, ITEM_SPRITES, SHAPE_SPRITES, TOWER_SPRITE, TRAINER_SPRITES } from '@/services/sprites/registry.generated';
import { FIRST_LABEL, MAP_FONTS, mapStyle } from '@/theme/mapStyle';
import { terrainColor } from '@/theme/terrainColors';
import { useTheme } from '@/theme/ThemeProvider';

/** What a mark shows: a trainer, a small Pokémon, only its shape, an item, a secret base or the Battle Tower. */
export type MarkKind = 'trainer' | 'pokemon' | 'shape' | 'item' | 'base' | 'tower';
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
 * How many of a file's pixels make a dp on the street. The map keeps every picture in memory at the size
 * this gives, so a city full of trainers does not weigh much.
 */
const SCALES: Record<MarkKind, number> = { trainer: 4, pokemon: 2.4, shape: 2.4, item: 5, base: 6, tower: 7 };
const WALKER_SCALE = 2;
const PARTNER_SCALE = 2.5;
const scaled = (source: number, scale: number) => ({ source: { uri: Image.resolveAssetSource(source)?.uri, scale } });
/** How large they are for each zoom: far away all of the city's have to fit. */
const byZoom = (size: number) => ['interpolate', ['linear'], ['zoom'], 10, 0.45 * size, 13, 0.7 * size, 15.5, size] as never;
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

  const outline = (cell: Cell): GeoJSON.Feature => ({ type: 'Feature', properties: {}, geometry: outlineOfCell(origin, cell) });
  // Of what is on the same cell, the first is drawn over the rest.
  const places: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: marks.map((mark, i) => ({
      type: 'Feature',
      properties: { image: imageOf(mark), done: mark.done === true, order: -i },
      geometry: { type: 'Point', coordinates: cellLngLat(origin, mark) },
    })),
  };
  // Part of the map's own drawing, so there is no limit to how many there can be nor how far away they are seen.
  const pictures = marks.map(imageOf).sort().join();
  const images = useMemo(() => {
    const all: Record<string, ReturnType<typeof scaled>> = {};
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
        {here ? (
          <GeoJSONSource id="here" data={outline(here)}>
            <Layer id="here-fill" type="fill" beforeId={FIRST_LABEL} paint={{ 'fill-color': colors.primary, 'fill-opacity': 0.22 }} />
            <Layer id="here-line" type="line" beforeId={FIRST_LABEL} paint={{ 'line-color': colors.primary, 'line-width': 3 }} />
          </GeoJSONSource>
        ) : null}
        {selected ? (
          <GeoJSONSource id="selected" data={outline(selected)}>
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
            id="marks-ground" type="circle"
            paint={{
              'circle-radius': byZoom(17), 'circle-pitch-alignment': 'map',
              'circle-color': ['case', ['get', 'done'], colors.hpGreen, colors.text] as never, 'circle-opacity': ['case', ['get', 'done'], 0.55, 0.25] as never,
            }}
          />
          <Layer
            id="marks-sprites" type="symbol"
            layout={{
              'icon-image': ['get', 'image'], 'icon-size': byZoom(1), 'icon-anchor': 'bottom', 'icon-offset': [0, 6],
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
  if (kind === 'tower') return TOWER_SPRITE;
  return kind === 'shape' ? SHAPE_SPRITES[Number(name)] : ICON_SPRITES[Number(name)]?.[0];
}

/** Walking goes from one foot to the other through standing still. */
const FEET = [1, 0, 2, 0];
/** Where the partner is from the user: behind, in dp. */
const BEHIND = { up: [0, 18], down: [0, -16], left: [23, 2], right: [-23, 2] };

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
  const always = { 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true } as const;
  const follower = partner === null ? null : (
    <Layer
      key="partner" id="walker-partner" type="symbol" source={source}
      layout={{ ...always, 'icon-image': `partner-${partner}-${Math.floor(step / 2) % 2}`, 'icon-size': byZoom(1), 'icon-offset': BEHIND[way] as [number, number] }}
    />
  );
  return (
    <>
      <Layer id="walker-ground" type="circle" source={source} paint={{ 'circle-radius': byZoom(12), 'circle-color': '#000000', 'circle-opacity': 0.25 }} />
      {follower}
      <Layer
        key="user" id="walker-user" type="symbol" source={source}
        layout={{ ...always, 'icon-image': `${avatar}-${way}${walking ? FEET[step % FEET.length] : 0}`, 'icon-size': byZoom(1), 'icon-offset': [0, 6] }}
      />
    </>
  );
}

/** Two cells are the same one. */
export const sameCell = (a: Cell | null, b: Cell | null): boolean => a !== null && b !== null && cellKey(a.q, a.r) === cellKey(b.q, b.r);
