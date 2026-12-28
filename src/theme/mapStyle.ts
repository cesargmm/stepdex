import type { LayerSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

import { mixColors } from './contrast';
import type { ThemeColors } from './tokens';

/**
 * Real streets, from OpenFreeMap: free, without a key or an account. What is in the style is here and
 * not downloaded, so with no connection the city's hexagons still show, over whatever tiles the
 * phone has kept.
 */
const HOST = 'https://tiles.openfreemap.org';
const SOURCE = 'streets';
export const MAP_FONTS = { regular: ['Noto Sans Regular'], bold: ['Noto Sans Bold'] };
/** The game is drawn under this layer, so that street names stay readable over it. */
export const FIRST_LABEL = 'street-names';

const kinds = (...values: string[]): ['match', ['get', string], string[], boolean, boolean] => ['match', ['get', 'class'], values, true, false];
/** Width of a street by zoom. */
const width = (far: number, near: number): ['interpolate', ['exponential', number], ['zoom'], ...number[]] => ['interpolate', ['exponential', 1.6], ['zoom'], 12, far, 18, near];

/** The map under the game, in the colours of the theme: quiet, so that the game stands out. */
export function mapStyle(colors: ThemeColors): StyleSpecification {
  const ground = mixColors(colors.background, colors.text, 0.04);
  const street = colors.surface;
  const edge = mixColors(ground, colors.text, 0.16);
  const text = mixColors(colors.text, ground, 0.15);
  const layers: LayerSpecification[] = [
    { id: 'ground', type: 'background', paint: { 'background-color': ground } },
    {
      id: 'green', type: 'fill', source: SOURCE, 'source-layer': 'landcover', filter: kinds('wood', 'grass'),
      paint: { 'fill-color': mixColors(ground, colors.types.grass, 0.3) },
    },
    { id: 'parks', type: 'fill', source: SOURCE, 'source-layer': 'park', paint: { 'fill-color': mixColors(ground, colors.types.grass, 0.3) } },
    { id: 'water', type: 'fill', source: SOURCE, 'source-layer': 'water', paint: { 'fill-color': mixColors(ground, colors.types.water, 0.5) } },
    {
      id: 'rivers', type: 'line', source: SOURCE, 'source-layer': 'waterway',
      paint: { 'line-color': mixColors(ground, colors.types.water, 0.5), 'line-width': width(1, 5) },
    },
    { id: 'buildings', type: 'fill', source: SOURCE, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': mixColors(ground, colors.text, 0.09) } },
    {
      id: 'paths', type: 'line', source: SOURCE, 'source-layer': 'transportation', filter: kinds('path', 'track'), minzoom: 14,
      paint: { 'line-color': edge, 'line-width': width(0.5, 2.5), 'line-dasharray': [2, 1.5] },
    },
    {
      id: 'rails', type: 'line', source: SOURCE, 'source-layer': 'transportation', filter: kinds('rail'),
      paint: { 'line-color': edge, 'line-width': width(0.6, 2) },
    },
    {
      id: 'street-edges', type: 'line', source: SOURCE, 'source-layer': 'transportation', filter: kinds('minor', 'service', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'),
      minzoom: 13, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': edge, 'line-width': width(1.4, 20) },
    },
    {
      id: 'streets', type: 'line', source: SOURCE, 'source-layer': 'transportation', filter: kinds('minor', 'service'), minzoom: 12,
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': street, 'line-width': width(0.8, 16) },
    },
    {
      id: 'avenues', type: 'line', source: SOURCE, 'source-layer': 'transportation', filter: kinds('tertiary', 'secondary', 'primary', 'trunk', 'motorway'),
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': mixColors(street, colors.hpYellow, 0.35), 'line-width': width(2, 22) },
    },
    {
      id: FIRST_LABEL, type: 'symbol', source: SOURCE, 'source-layer': 'transportation_name', minzoom: 14,
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': MAP_FONTS.regular, 'text-size': 12 },
      paint: { 'text-color': text, 'text-halo-color': ground, 'text-halo-width': 1.5 },
    },
  ];
  return {
    version: 8,
    glyphs: `${HOST}/fonts/{fontstack}/{range}.pbf`,
    sources: { [SOURCE]: { type: 'vector', url: `${HOST}/planet` } },
    layers,
  };
}
