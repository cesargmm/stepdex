// The app's own drawings: the tower, the clinic and what is seen of an attack. None of them comes from a game.
import { PNG } from 'pngjs';

const INK = '#2a2438';

function canvas(width, height) {
  const png = new PNG({ width, height });
  const dot = (x, y, colour) => {
    if (!colour || x < 0 || y < 0 || x >= width || y >= height) return;
    const value = parseInt(colour.slice(1), 16);
    png.data.set([value >> 16, (value >> 8) & 255, value & 255, 255], (y * width + x) * 4);
  };
  /** `half` columns to each side of `middle`, from row `top` to `bottom`; `paint` gives the colour of each dot, or is one. */
  const block = (middle, half, top, bottom, paint) => {
    for (let y = top; y <= bottom; y += 1) for (let x = middle - half; x < middle + half; x += 1) dot(x, y, typeof paint === 'string' ? paint : paint(x, y));
  };
  /** A dark line around everything. */
  const outline = () => {
    const solid = (x, y) => x >= 0 && y >= 0 && x < width && y < height && png.data[(y * width + x) * 4 + 3] > 0;
    const edge = [];
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) edge.push([x, y]);
    edge.forEach(([x, y]) => dot(x, y, INK));
  };
  return { png, dot, block, outline };
}

const STONE = { light: '#fff2d0', usual: '#ecd6a4', dark: '#c8a878', line: '#a88860' };
const TEAL = { light: '#58c8b8', usual: '#2c9c94', dark: '#1c6c70' };
const GOLD = { light: '#ffe890', usual: '#f4bc3c', dark: '#b87c20' };
const NIGHT = '#3c3054';

/** A keep of pale stone with teal roofs, banners and a golden star. */
export function tower() {
  const { png, dot, block, outline } = canvas(64, 112);
  const M = 32;
  const stone = (half) => (x, y) => {
    const across = (x - (M - half)) / (2 * half);
    const row = Math.floor(y / 6);
    if (y % 6 === 5 || (x + (row % 2) * 5) % 10 === 0) return across > 0.75 ? STONE.line : STONE.dark;
    return across < 0.14 ? STONE.light : across > 0.8 ? STONE.dark : STONE.usual;
  };
  const trim = ({ light, usual, dark }, top, bottom) => (_, y) => (y === top ? light : y === bottom ? dark : usual);

  // The turret, with its pointed roof and a pennant.
  block(M, 1, 1, 8, GOLD.dark);
  [6, 5, 3].forEach((length, y) => Array.from({ length }, (_, x) => dot(M + 1 + x, y + 2, y === 0 ? GOLD.light : GOLD.usual)));
  for (let y = 8; y <= 19; y += 1) block(M, Math.round((y - 6) * 1.25), y, y, (x) => (x < M - (y - 8) * 0.5 ? TEAL.light : x > M + (y - 8) * 0.4 ? TEAL.dark : TEAL.usual));
  block(M, 12, 20, 32, stone(12));
  for (const x of [M - 6, M + 6]) block(x, 2, 23, 29, (_, y) => (y === 23 ? NIGHT : GOLD.light));

  // The battlements.
  for (let x = M - 25; x < M + 25; x += 10) for (let y = 28; y <= 33; y += 1) for (let i = 0; i < 6 && x + i < M + 25; i += 1) dot(x + i + 2, y, y === 28 ? STONE.light : i > 4 ? STONE.dark : STONE.usual);
  block(M, 26, 34, 38, trim(TEAL, 34, 38));
  block(M, 24, 39, 39, STONE.line);

  // The keep, wider towards the ground.
  for (let y = 40; y <= 101; y += 1) {
    const half = 20 + Math.floor((y - 40) / 14);
    block(M, half, y, y, stone(half));
  }
  for (const side of [-1, 1]) {
    const x = M + side * 15;
    for (let y = 44; y <= 72; y += 1) {
      for (let i = -3; i < 3; i += 1) {
        const tail = y - 69;
        if (tail > 0 && Math.abs(i + 0.5) < tail) continue;
        dot(x + i, y, y < 46 ? GOLD.usual : i === -3 ? TEAL.light : i === 2 ? TEAL.dark : TEAL.usual);
      }
    }
  }
  // The star, on a round shield.
  const [cx, cy] = [M - 0.5, 57.5];
  for (let y = 46; y < 70; y += 1) {
    for (let x = M - 12; x < M + 12; x += 1) {
      const [dx, dy] = [x - cx, y - cy];
      const far = Math.hypot(dx, dy);
      if (far > 10.2) continue;
      const turn = ((Math.atan2(dx, -dy) * 5) / (2 * Math.PI) + 5) % 1;
      const star = 3.4 + 5 * Math.abs(turn - 0.5) * 2 * Math.abs(turn - 0.5) * 2;
      dot(x, y, far > 9.2 ? GOLD.dark : far > 8.6 ? GOLD.usual : far < star ? (dx + dy < 0 ? GOLD.light : GOLD.usual) : NIGHT);
    }
  }
  // The door, under an arch.
  for (let y = 78; y <= 101; y += 1) {
    const half = y < 86 ? Math.round(Math.sqrt(81 - (86 - y) ** 2)) : 9;
    block(M, half, y, y, STONE.light);
    const inner = y < 80 ? 0 : y < 86 ? Math.round(Math.sqrt(Math.max(0, 49 - (86 - y) ** 2))) : 7;
    block(M, inner, y, y, (x) => (x === M - 1 || x === M ? NIGHT : (x - M + 7) % 4 === 0 ? TEAL.dark : TEAL.usual));
  }
  for (const x of [M - 3, M + 2]) block(x, 1, 93, 94, GOLD.light);
  block(M, 27, 102, 104, trim({ light: STONE.light, usual: STONE.usual, dark: STONE.line }, 102, 104));
  block(M, 30, 105, 109, trim({ light: STONE.light, usual: STONE.usual, dark: STONE.line }, 105, 109));
  outline();
  return png;
}

/** A small clinic: white walls, a green gable and a heart. */
export function clinic() {
  const { png, dot, block, outline } = canvas(52, 48);
  const M = 26;
  const [wall, shade, roof, roofLight, roofDark, pink, sky] = ['#fbf8f0', '#d4d4e0', '#48b078', '#80d8a0', '#2c7c58', '#f06888', '#90d0f0'];
  for (let y = 2; y <= 20; y += 1) block(M, Math.min(24, 5 + Math.round((y - 2) * 1.15)), y, y, (x) => (y > 18 ? roofDark : y % 5 === 1 ? roofDark : x < M - 4 ? roofLight : roof));
  block(M, 21, 21, 45, (x, y) => (y === 21 || x >= M + 18 ? shade : y > 42 ? shade : wall));
  // The heart, on a white round sign.
  for (let y = 4; y < 20; y += 1) for (let x = M - 8; x < M + 8; x += 1) if (Math.hypot(x - M + 0.5, y - 11.5) < 7.6) dot(x, y, Math.hypot(x - M + 0.5, y - 11.5) > 6.6 ? roofDark : wall);
  ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'].forEach((row, y) => [...row].forEach((c, x) => c === '#' && dot(M - 4 + x, 9 + y, pink)));
  for (const x of [M - 14, M + 13]) {
    block(x, 4, 26, 34, (i, y) => (y === 26 || y === 34 || i === x - 4 || i === x + 3 ? roofDark : i + y < x + 29 ? '#e0f6ff' : sky));
    block(x, 5, 35, 37, (i, y) => (y === 35 ? (i % 3 === 0 ? pink : roofLight) : '#a86c48'));
  }
  block(M, 6, 28, 45, (x, y) => (y === 28 || x === M - 6 || x === M + 5 ? roofDark : x === M - 1 || x === M ? roofDark : (x + y) % 9 < 2 ? '#ffffff' : sky));
  outline();
  return png;
}

/** '#' is the line around; d, m and l, from dark to light. */
const SHAPES = {
  star: ['.....##.....', '....#ll#....', '....#lm#....', '.####lm####.', '#llllmmmmmd#', '.#lmmmmmmd#.', '..#mmmmmd#..', '..#mmmmmd#..', '.#mmmddmmd#.', '.#mdd##ddd#.', '.###....###.', '............'],
  flame: ['.....#......', '....#d#.....', '....#dd#....', '...#dmd#.#..', '..#dmmd##d#.', '..#dmmmddd#.', '.#dmmlmmdd#.', '.#dmlllmmd#.', '.#dmlllmmd#.', '..#dmllmd#..', '...#dddd#...', '....####....'],
  drop: ['.....##.....', '.....##.....', '....#mm#....', '....#mm#....', '...#lmmm#...', '..#lmmmmd#..', '.#lmmmmmmd#.', '.#lmmmmmmd#.', '.#lmmmmmdd#.', '..#mmmmdd#..', '...#dddd#...', '....####....'],
  bolt: ['.....#####..', '....#lllm#..', '...#lllm#...', '..#lllm#....', '.#lllm####..', '.#lllllmm#..', '..####lm#...', '....#lm#....', '...#lm#.....', '...#m#......', '..#m#.......', '..##........'],
  leaf: ['.......####.', '.....##mmm#.', '....#mmmlm#.', '...#mmmlmm#.', '..#mmmlmmd#.', '..#mmlmmd#..', '.#mmlmmdd#..', '.#mlmmdd#...', '.#lmddd#....', '.#####......', '#d#.........', '##..........'],
  crystal: ['.....##.....', '....#ll#....', '...#llmm#...', '..#lllmmd#..', '.#llllmmdd#.', '.#llllmmdd#.', '.#llllmmdd#.', '.#mlllmmdd#.', '..#mllmdd#..', '...#mlmd#...', '....#md#....', '.....##.....'],
  orb: ['....####....', '..##mmmm##..', '.#mllmmmmd#.', '.#mllmmmmd#.', '#mmllmmmmmd#', '#mmmmmmmmmd#', '#mmmmmmmmdd#', '#mmmmmmmmdd#', '.#mmmmmddd#.', '.#dmmddddd#.', '..##dddd##..', '....####....'],
  rock: ['....#####...', '..##llmmm#..', '.#lllmmmmd#.', '#lllmmmmmdd#', '#llmmmmdmdd#', '#lmmmmmmddd#', '#mmmdmmmddd#', '#mmmmmmdddd#', '.#mmmmddddd#', '.#dmmddddd#.', '..##ddddd#..', '....#####...'],
  gust: ['...######...', '..#llllll#..', '.#ll####ml#.', '.##....#mm#.', '.......#mm#.', '.######mm#..', '#llllllm#...', '.######mm#..', '......#mm#..', '..##..#mm#..', '..#mmmmm#...', '...#####....'],
  ring: ['....####....', '..##mmmm##..', '.#mm####ml#.', '.#m#....#m#.', '#mm#....#mm#', '#m#......#m#', '#m#......#m#', '#mm#....#mm#', '.#m#....#m#.', '.#mm####mm#.', '..##dddd##..', '....####....'],
  needle: ['..........##', '.........#l#', '........#lm#', '.......#lm#.', '......#lm#..', '.....#lmd#..', '....#lmd#...', '...#lmd#....', '..#lmd#.....', '.#mmd#......', '.#dd#.......', '..##........'],
  clash: ['.....##.....', '.#...##...#.', '.##.#ll#.##.', '..##llll##..', '...#lmml#...', '###lmmmml###', '###lmmmml###', '...#lmml#...', '..##llll##..', '.##.#ll#.##.', '.#...##...#.', '.....##.....'],
  fang: ['.##########.', '.#llllllmm#.', '.#lllllmmm#.', '.#lllllmmd#.', '..#llllmd#..', '..#lllmmd#..', '...#llmd#...', '...#llmd#...', '....#lm#....', '....#lm#....', '.....##.....', '............'],
};
/** Each type of move: its shape and its colours, from dark to light. */
export const EFFECTS = {
  normal: ['star', '#c8a040', '#f8e070', '#fffbe0'], fire: ['flame', '#e04828', '#f89030', '#ffe878'], water: ['drop', '#2868c0', '#50a8f0', '#d0f0ff'],
  electric: ['bolt', '#d09010', '#f8d030', '#fff8b0'], grass: ['leaf', '#308040', '#60b850', '#b8e888'], ice: ['crystal', '#58a8c8', '#98dcf0', '#f0ffff'],
  fighting: ['clash', '#a83028', '#e86040', '#ffd8b0'], poison: ['orb', '#783890', '#b060c8', '#e8b0f0'], ground: ['rock', '#987038', '#d0a858', '#f0dca0'],
  flying: ['gust', '#7088c0', '#b0c8f0', '#f4f8ff'], psychic: ['ring', '#c03878', '#f070a8', '#ffd0e4'], bug: ['needle', '#688018', '#a8c030', '#e8f0a0'],
  rock: ['rock', '#685838', '#a89060', '#d8c8a0'], ghost: ['orb', '#483868', '#705898', '#b8a0e0'], dragon: ['flame', '#4838b0', '#7868f0', '#d0c8ff'],
  dark: ['fang', '#504850', '#a098a8', '#f0ecf4'], steel: ['orb', '#707088', '#a8a8c0', '#f0f0f8'], unknown: ['star', '#808080', '#c0c0c0', '#ffffff'],
};
export function effect(type) {
  const [shape, d, m, l] = EFFECTS[type];
  const rows = SHAPES[shape];
  const { png, dot } = canvas(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => dot(x, y, { '#': INK, d, m, l }[c])));
  return png;
}

/** What everyone on the map stands on: their shadow, or a green mark when there is nothing left to do. */
export const SPOTS = { shadow: [16, 24, 32, 96], done: [56, 200, 104, 200] };
export function spot(name) {
  const [width, height] = [28, 12];
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (((x + 0.5) / (width / 2) - 1) ** 2 + ((y + 0.5) / (height / 2) - 1) ** 2 <= 1) png.data.set(SPOTS[name], (y * width + x) * 4);
  return png;
}
