// 食材の定義。絵はすべて 100x100 のSVG座標で描き、当たり判定も同じ座標で持つ。

export type Collider =
  | { kind: 'polygon'; points: [number, number][] }
  | { kind: 'circles'; circles: [cx: number, cy: number, r: number][] };

export interface Food {
  id: string;
  name: string;
  /** 具材どうしの大きさの比。toppingScale() で倍率にして使う */
  size: number;
  /** やわらかさ。1が一番沈みやすく、0は沈まない */
  softness: number;
  /** 上に積んだ時の重さ。1がふつう */
  weight: number;
  art: string;
  collider: Collider;
  layer: {
    base: string;
    shade: string;
    light: string;
    /** 層の中に並べる具材。なければ、なめらかな帯になる */
    piece?: string;
    /** 具材の間隔(層の厚みに対する比) */
    step?: number;
    spin?: number;
  };
}

/** 具材を大きくすると見やすくなり、積める数は減る。難易度はここで調整する */
const TOPPING_SIZE = 1.25;
/** SVG座標からワールド座標への倍率 */
export const toppingScale = (food: Food): number => (food.size * TOPPING_SIZE) / 100;

/** 楕円を多角形にする */
function ellipse(cx: number, cy: number, rx: number, ry: number, n = 16): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

const around = (n: number, f: (deg: number, i: number) => string) =>
  Array.from({ length: n }, (_, i) => f((360 / n) * i, i)).join('');

const berry = (x: number, y: number, r: number) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="#3b4fa3"/>
  <path d="M${x - r} ${y}a${r} ${r} 0 0 0 ${2 * r} 0a${r * 1.1} ${r * 0.85} 0 0 1 ${-2 * r} 0" fill="#2a3a83"/>
  <path d="M${x - 8} ${y - r * 0.55}l5 3 3-5 3 5 5-3-2 7h-12z" fill="#25306e"/>
  <ellipse cx="${x - r * 0.5}" cy="${y - r * 0.25}" rx="${r * 0.13}" ry="${r * 0.24}" fill="#8fa2e6" transform="rotate(25 ${x - r * 0.5} ${y - r * 0.25})"/>`;

const cherry = (x: number, y: number, r: number) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="#e0263c"/>
  <path d="M${x - r} ${y}a${r} ${r} 0 0 0 ${2 * r} 0a${r * 1.1} ${r * 0.85} 0 0 1 ${-2 * r} 0" fill="#b5152d"/>
  <path d="M${x - 8} ${y - r + 3}q8 6 16 0" stroke="#8f0f24" stroke-width="3" fill="none" stroke-linecap="round"/>
  <ellipse cx="${x - r * 0.45}" cy="${y - r * 0.3}" rx="${r * 0.16}" ry="${r * 0.28}" fill="#ff9aa5" transform="rotate(30 ${x - r * 0.45} ${y - r * 0.3})"/>`;

const kiwi = `
  <circle cx="50" cy="50" r="46" fill="#8a6a35"/><circle cx="50" cy="50" r="42" fill="#7cb928"/>
  <circle cx="50" cy="50" r="31" fill="#98d13c"/>
  ${around(16, (d) => `<ellipse cx="50" cy="27" rx="2" ry="4.6" fill="#2b2a1c" transform="rotate(${d} 50 50)"/>`)}
  <ellipse cx="50" cy="50" rx="14" ry="12" fill="#f3f4c0"/>
  <path d="M20 38q6-14 18-19" stroke="#d4f089" stroke-width="5" fill="none" stroke-linecap="round"/>`;

const banana = `
  <ellipse cx="50" cy="56" rx="46" ry="35" fill="#e3b83c"/><ellipse cx="50" cy="49" rx="46" ry="35" fill="#ffe27a"/>
  <ellipse cx="50" cy="49" rx="39" ry="28.5" fill="#fff3bd"/>
  ${around(3, (d) => `<path d="M50 49q-5-9 0-15 5 6 0 15" fill="#e9c766" transform="rotate(${d} 50 49)"/>`)}
  ${around(6, (d) => `<ellipse cx="50" cy="41" rx="1.4" ry="2.6" fill="#8a6328" transform="rotate(${d + 30} 50 49)"/>`)}`;

const flake = (x: number, y: number, r: number, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">
    <path d="M-22-6q6-12 17-9 8-6 16 1 13 1 11 11 2 11-10 13-8 8-17 1-13 2-15-7-7-4-2-10z" fill="#e79a2b"/>
    <path d="M-17-5q6-8 14-6 8-5 14 1 9 1 8 8-9-6-17-2-10-5-19-1z" fill="#ffc65c"/>
    <circle cx="-5" cy="4" r="2" fill="#c67a18"/><circle cx="8" cy="5" r="2.2" fill="#c67a18"/></g>`;

export const FOODS: Food[] = [
  {
    id: 'strawberry',
    name: 'いちご',
    size: 84,
    softness: 0.28,
    weight: 1,
    art: `
      <path d="M50 96C34 92 10 62 11 41 12 24 28 18 50 22 72 18 88 24 89 41 90 62 66 92 50 96z" fill="#ee2f45"/>
      <path d="M89 41C90 62 66 92 50 96 40 93 30 84 22 72 50 88 76 66 80 25q8 5 9 16z" fill="#c91c37"/>
      ${[[30, 42], [50, 46], [70, 42], [38, 60], [60, 61], [49, 76]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.3" ry="3.6" fill="#ffd98a"/>`).join('')}
      <path d="M50 28Q38 36 24 29 32 25 33 19 24 17 20 11 34 9 43 14 46 4 52 3 53 9 58 14 68 9 80 12 75 18 67 19 69 26 77 30 62 36 50 28z" fill="#4caf3a"/>
      <path d="M50 28Q38 36 24 29 38 28 50 20 62 28 77 30 62 36 50 28z" fill="#33892b"/>
      <ellipse cx="22" cy="46" rx="3.5" ry="8" fill="#ff98a3" transform="rotate(8 22 46)"/>`,
    collider: { kind: 'polygon', points: [[24, 18], [76, 18], [88, 32], [88, 50], [76, 73], [60, 91], [50, 96], [40, 91], [24, 73], [12, 50], [12, 32]] },
    layer: {
      base: '#ffc2cb', shade: '#f58fa0', light: '#ffe3e7', step: 0.7, spin: 0.35,
      piece: `
        <path d="M50 96C30 90 8 62 9 38 10 14 34 8 50 16 66 8 90 14 91 38 92 62 70 90 50 96z" fill="#e8283f"/>
        <path d="M50 87C34 80 18 60 19 40 20 24 38 20 50 27 62 20 80 24 81 40 82 60 66 80 50 87z" fill="#ff7d8b"/>
        <path d="M50 78C40 70 31 57 32 44 34 34 44 34 50 40 56 34 66 34 68 44 69 57 60 70 50 78z" fill="#ffe4e2"/>`,
    },
  },
  {
    id: 'cherry',
    name: 'さくらんぼ',
    size: 88,
    softness: 0.11,
    weight: 0.9,
    art: `
      <path d="M27 48Q32 20 56 8M73 52Q72 26 56 8" stroke="#5b8f2d" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M56 9Q70-2 88 7 76 20 56 9z" fill="#57ad3b"/><path d="M56 9Q72 8 88 7" stroke="#38822a" stroke-width="2" fill="none"/>
      ${cherry(27, 69, 25)}${cherry(74, 72, 25)}`,
    collider: { kind: 'circles', circles: [[27, 69, 25], [74, 72, 25]] },
    layer: { base: '#f9a9b2', shade: '#e06a7c', light: '#ffd9dd', step: 0.74, piece: cherry(50, 50, 45) },
  },
  {
    id: 'blueberry',
    name: 'ブルーベリー',
    size: 80,
    softness: 0.14,
    weight: 0.8,
    art: `${berry(50, 29, 25)}${berry(27, 68, 26)}${berry(74, 68, 26)}`,
    collider: { kind: 'circles', circles: [[50, 29, 25], [27, 68, 26], [74, 68, 26]] },
    layer: { base: '#b9a4e6', shade: '#8a72c8', light: '#e2d8fb', step: 0.72, spin: 0.8, piece: berry(50, 50, 45) },
  },
  {
    id: 'orange',
    name: 'みかん',
    size: 92,
    softness: 0.17,
    weight: 1,
    art: `
      <path d="M4 30H96A46 46 0 0 1 4 30z" fill="#f58a1f"/><path d="M10 30H90A40 40 0 0 1 10 30z" fill="#ffe9c4"/>
      ${[0, 45, 90, 135].map((d) => `<path d="M50 33L84 35Q83 48 75 56z" fill="#ffa733" transform="rotate(${d} 50 31)"/>`).join('')}
      <path d="M17 44q6 14 18 21" stroke="#ffd089" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    collider: { kind: 'polygon', points: [[4, 30], [96, 30], [92, 48], [82, 63], [67, 73], [50, 76], [33, 73], [18, 63], [8, 48]] },
    layer: {
      base: '#ffd9a0', shade: '#f9b45c', light: '#fff0d5', step: 0.72, spin: 0.4,
      piece: `<path d="M6 42Q50 4 94 42 100 62 86 74 74 82 66 68 50 52 34 68 26 82 14 74 0 62 6 42z" fill="#ff9724"/>
        <path d="M12 44Q50 12 88 44 66 34 50 34T12 44z" fill="#ffc06a"/>
        <path d="M34 48l-8 18M50 44v8M66 48l8 18" stroke="#ffcf8c" stroke-width="4" stroke-linecap="round"/>`,
    },
  },
  {
    id: 'kiwi',
    name: 'キウイ',
    size: 76,
    softness: 0.2,
    weight: 1,
    art: kiwi,
    collider: { kind: 'polygon', points: ellipse(50, 50, 46, 46) },
    layer: { base: '#cfe99a', shade: '#9ccc4c', light: '#eaf7cc', step: 0.76, spin: 0.9, piece: kiwi },
  },
  {
    id: 'banana',
    name: 'バナナ',
    size: 80,
    softness: 0.36,
    weight: 0.9,
    art: banana,
    collider: { kind: 'polygon', points: [...ellipse(50, 52.5, 46, 38)] },
    layer: { base: '#ffeeb0', shade: '#f3d46f', light: '#fffbe6', step: 0.78, spin: 0.25, piece: banana },
  },
  {
    id: 'melon',
    name: 'メロン',
    size: 92,
    softness: 0.24,
    weight: 1.3,
    art: `
      <path d="M4 34Q50 60 96 34 88 84 50 86 12 84 4 34z" fill="#c4b77c"/>
      <path d="M12 58l14 20M27 68l10 17M88 58L74 78M73 68L63 85M44 72l12 14M56 72L44 86" stroke="#8b8a4b" stroke-width="2.4"/>
      <path d="M4 34Q50 60 96 34 88 73 50 75 12 73 4 34z" fill="#6fae3a"/>
      <path d="M4 32Q6 24 14 24H86Q94 24 96 32 86 67 50 69 14 67 4 32z" fill="#b5dc62"/>
      <path d="M14 24H86Q94 24 92 30 78 46 50 46 22 46 8 30 6 24 14 24z" fill="#e3f0a0"/>
      <path d="M18 42q8 14 22 18" stroke="#e9f7b8" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    collider: { kind: 'polygon', points: [[8, 24], [92, 24], [96, 34], [90, 58], [76, 77], [58, 86], [42, 86], [24, 77], [10, 58], [4, 34]] },
    layer: {
      base: '#dff0a8', shade: '#b4d868', light: '#f3fad6', step: 0.7, spin: 1.2,
      piece: `<rect x="12" y="12" width="76" height="76" rx="12" fill="#a4d24e"/><path d="M12 24Q12 12 24 12H76Q88 12 88 24V60Q50 70 12 60z" fill="#c9e87f"/>
        <path d="M24 28q4-6 12-6" stroke="#f2fbd0" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    },
  },
  {
    id: 'pudding',
    name: 'プリン',
    size: 92,
    softness: 0.72,
    weight: 1.25,
    art: `
      <path d="M20 22L6 78Q6 90 50 90T94 78L80 22z" fill="#ffcf4a"/>
      <path d="M80 22L94 78Q94 90 50 90 78 84 70 22z" fill="#f2b02e"/>
      <path d="M20 22Q20 12 50 12T80 22L83 35Q79 44 73 36 66 30 61 42 54 52 48 40 41 32 35 40 25 46 17 35z" fill="#8a4316"/>
      <ellipse cx="50" cy="21" rx="29" ry="8" fill="#a9591f"/><ellipse cx="39" cy="19" rx="9" ry="2.6" fill="#dc9a5b"/>
      <path d="M20 52l-5 20" stroke="#fff0b3" stroke-width="5" stroke-linecap="round"/>`,
    collider: { kind: 'polygon', points: [[22, 14], [78, 14], [94, 80], [86, 89], [14, 89], [6, 80]] },
    layer: { base: '#ffd45c', shade: '#a9591f', light: '#fff0b3' },
  },
  {
    id: 'icecream',
    name: 'いちごアイス',
    size: 88,
    softness: 0.5,
    weight: 1,
    art: `
      <path d="M8 74C2 26 28 6 50 6S98 26 92 74Q88 92 76 84 66 95 54 86 42 96 32 86 14 92 8 74z" fill="#ffa3bd"/>
      <path d="M92 74Q88 92 76 84 66 95 54 86 42 96 32 86 14 92 8 74 24 82 34 74 46 84 56 74 68 84 78 72 90 62 88 36 95 52 92 74z" fill="#f27b9d"/>
      <path d="M22 42Q30 18 52 16M34 54Q46 36 72 34" stroke="#ffd6e1" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="66" cy="56" r="3.5" fill="#e2486f"/><circle cx="42" cy="66" r="3" fill="#e2486f"/><circle cx="66" cy="20" r="3" fill="#e2486f"/>`,
    collider: { kind: 'polygon', points: [[50, 6], [68, 10], [83, 23], [92, 44], [92, 76], [84, 87], [16, 87], [8, 76], [8, 44], [17, 23], [32, 10]] },
    layer: { base: '#ffabc3', shade: '#f27b9d', light: '#ffdce6' },
  },
  {
    id: 'cream',
    name: 'なまクリーム',
    size: 88,
    softness: 1,
    weight: 0.55,
    art: `
      <path d="M8 76Q4 60 20 56 14 42 32 37 32 22 46 18 54 14 50 4 70 12 66 30 82 38 76 53 96 58 92 76 88 90 50 90T8 76z" fill="#fffaf0"/>
      <path d="M92 76Q88 90 50 90T8 76Q40 86 62 78 88 70 90 63 94 68 92 76zM76 53Q72 62 48 65 34 66 20 56 46 60 60 52 72 46 70 34 80 42 76 53zM66 30Q62 40 46 42 36 42 32 37 48 38 54 30 60 22 57 10 68 18 66 30z" fill="#ead9c3"/>
      <path d="M8 76Q4 60 20 56 14 42 32 37 32 22 46 18 54 14 50 4 70 12 66 30 82 38 76 53 96 58 92 76 88 90 50 90T8 76z" fill="none" stroke="#dcc7ac" stroke-width="2"/>`,
    collider: { kind: 'polygon', points: [[50, 6], [62, 12], [80, 42], [93, 66], [90, 82], [72, 89], [28, 89], [10, 82], [7, 66], [18, 44], [38, 20]] },
    layer: { base: '#fffaf0', shade: '#eadbc6', light: '#ffffff' },
  },
  {
    id: 'chocolate',
    name: 'チョコ',
    size: 78,
    softness: 0.03,
    weight: 1.35,
    art: `
      <rect x="10" y="10" width="80" height="82" rx="9" fill="#4a2413"/><rect x="10" y="8" width="80" height="78" rx="9" fill="#74401f"/>
      ${[[16, 14], [52, 14], [16, 49], [52, 49]].map(([x, y]) => `<rect x="${x}" y="${y}" width="32" height="31" rx="5" fill="#5a2e16"/><rect x="${x! + 3}" y="${y! + 2}" width="26" height="24" rx="4" fill="#8f552d"/><path d="M${x! + 8} ${y! + 8}h9" stroke="#bd8353" stroke-width="3.5" stroke-linecap="round"/>`).join('')}`,
    collider: { kind: 'polygon', points: [[16, 8], [84, 8], [90, 14], [90, 86], [84, 92], [16, 92], [10, 86], [10, 14]] },
    layer: { base: '#69371b', shade: '#4a2413', light: '#a86a3e' },
  },
  {
    id: 'cornflake',
    name: 'コーンフレーク',
    size: 88,
    softness: 0.07,
    weight: 0.4,
    art: `${flake(50, 32, -8, 1.05)}${flake(27, 52, 24, 1)}${flake(73, 51, -28, 1)}${flake(32, 74, -10, 1.05)}${flake(68, 75, 12, 1.05)}${flake(50, 57, 4, 1.05)}`,
    collider: { kind: 'polygon', points: [[36, 16], [64, 16], [90, 40], [94, 66], [88, 88], [12, 88], [6, 66], [10, 40]] },
    layer: { base: '#f3bd62', shade: '#d18a2b', light: '#ffe0a3', step: 0.6, spin: 3, piece: flake(50, 50, 0, 2) },
  },
];

export const foodById = (id: string): Food => {
  const f = FOODS.find((x) => x.id === id);
  if (!f) throw new Error(`unknown food: ${id}`);
  return f;
};

export const svgOf = (inner: string, px = 100): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}">${inner}</svg>`;
