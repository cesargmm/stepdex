import {
  Camera,
  CameraRef,
  GeoJSONSource,
  Layer,
  LngLatBounds,
  Map as StreetMap,
  Marker,
  TrackUserLocation,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import React, { Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { Sprite } from '@/components/Sprite';
import { Cell, cellAt, cellKey, LatLon, toLocal } from '@/domain/city/hexGrid';
import { boundsOf, cellLngLat, MapCell, mapFeatures, outlineOfCell } from '@/domain/city/mapFeatures';
import { TERRAINS } from '@/domain/city/terrain';
import type { SpriteKind } from '@/services/sprites';
import { FIRST_LABEL, MAP_FONTS, mapStyle } from '@/theme/mapStyle';
import { terrainColor } from '@/theme/terrainColors';
import { useTheme } from '@/theme/ThemeProvider';

export interface MapMark extends Cell {
  kind: SpriteKind;
  name: string | number;
  silhouette?: boolean;
  /** Nothing left to do there. */
  done?: boolean;
  label: string;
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
const MARK = 40;
/** Close enough to read the street names. */
const WALKING_ZOOM = 15;
/** From further away the portraits would hide the city: they are only dots. */
const MARKS_MIN_ZOOM = 13;
/** Following starts from here at least. */
const FOLLOW_MIN_ZOOM = 14;
const APPROACH_MS = 600;

/** The city's real streets with the game over them: a veil on what is left to explore. */
export function GameMap({
  origin, cells, zoneLabel, marks, view, here, locate, selected, follow, onFollowChange, onTurn, onPress, covered, accessibilityLabel, ref,
}: Props) {
  const { colors, radius } = useTheme();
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
  const [close, setClose] = useState(here !== null);
  const seen = (state: { bearing: number; zoom: number }) => {
    zoom.current = state.zoom;
    setClose(state.zoom >= MARKS_MIN_ZOOM);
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
  const dots: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: marks.map((mark) => ({
      type: 'Feature', properties: { kind: mark.done ? 'done' : mark.kind }, geometry: { type: 'Point', coordinates: cellLngLat(origin, mark) },
    })),
  };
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
        <GeoJSONSource id="marks" data={dots}>
          <Layer
            id="marks-dots" type="circle" maxzoom={MARKS_MIN_ZOOM}
            paint={{
              'circle-radius': 4, 'circle-stroke-width': 1.5, 'circle-stroke-color': colors.surface,
              'circle-color': ['match', ['get', 'kind'], 'done', colors.hpGreen, 'trainer', colors.danger, colors.text] as never,
            }}
          />
        </GeoJSONSource>
        {(close ? marks : []).map((mark) => (
          <Marker key={`${mark.kind}:${mark.name}:${mark.q},${mark.r}`} id={`${mark.kind}:${mark.name}:${mark.q},${mark.r}`} lngLat={cellLngLat(origin, mark)}>
            <View
              // The press goes on to the map, which knows the cell.
              pointerEvents="none"
              accessible
              accessibilityLabel={mark.label}
              style={{
                width: MARK, height: MARK, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                backgroundColor: colors.surface, borderWidth: 2, borderColor: mark.done ? colors.hpGreen : colors.text,
              }}
            >
              <Sprite kind={mark.kind} name={mark.name} size={MARK - 6} silhouette={mark.silhouette} />
            </View>
          </Marker>
        ))}
        {locate ? <UserLocation accuracy heading /> : null}
      </StreetMap>
    </View>
  );
}

/** Two cells are the same one. */
export const sameCell = (a: Cell | null, b: Cell | null): boolean => a !== null && b !== null && cellKey(a.q, a.r) === cellKey(b.q, b.r);
