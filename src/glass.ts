// パフェ容器の形。単位は「ワールド座標」で、x=0が中心、y=0が縁、下がプラス。

export const LAYER_COUNT = 5;
export const LAYER_THICKNESS = 40;
/** 一番下の層の底 */
export const BOWL_BOTTOM = 212;
/** 5層目の上面。ここが積み上げの床になる */
export const FILL_TOP = BOWL_BOTTOM - LAYER_COUNT * LAYER_THICKNESS;
export const RIM_HALF = 172;
/** 台の高さ(容器の足が乗る面) */
export const TABLE_Y = 262;

/** index番目(0が一番下)の層の上端と下端。厚みは必ず全層同じ */
export function layerBand(index: number): { top: number; bottom: number } {
  const bottom = BOWL_BOTTOM - index * LAYER_THICKNESS;
  return { top: bottom - LAYER_THICKNESS, bottom };
}

const bezier = (a: number, b: number, c: number, d: number, t: number) =>
  a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;

/** 高さyでの、容器の内側の半分の幅。bowlPath() の側面と同じ曲線 */
export function bowlHalfWidth(y: number): number {
  const upper = y < 108;
  const [ys, xs] = upper
    ? ([[0, 22, 66, 108], [RIM_HALF, 134, 128, 116]] as const)
    : ([[108, 152, 194, BOWL_BOTTOM], [116, 104, 82, 44]] as const);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(ys[0], ys[1], ys[2], ys[3], mid) < y) lo = mid;
    else hi = mid;
  }
  return bezier(xs[0], xs[1], xs[2], xs[3], lo);
}

/** 層の境目のゆらぎ。上端と下端に同じ値を足すので厚みは変わらない */
export function layerWave(x: number): number {
  return 3 * Math.sin(x / 24) + 1.5 * Math.sin(x / 11 + 1);
}

/** 縁の波形 */
export function rimWave(x: number): number {
  return -5 * Math.cos((x / RIM_HALF) * Math.PI * 3);
}

/** 容器の内側 */
export function bowlPath(): Path2D {
  const p = new Path2D();
  p.moveTo(-RIM_HALF, 0);
  for (let x = -RIM_HALF; x <= RIM_HALF; x += 4) p.lineTo(x, rimWave(x) - 5);
  p.lineTo(RIM_HALF, 0);
  p.bezierCurveTo(134, 22, 128, 66, 116, 108);
  p.bezierCurveTo(104, 152, 82, 194, 44, BOWL_BOTTOM);
  p.lineTo(-44, BOWL_BOTTOM);
  p.bezierCurveTo(-82, 194, -104, 152, -116, 108);
  p.bezierCurveTo(-128, 66, -134, 22, -RIM_HALF, 0);
  p.closePath();
  return p;
}

/** 層を描いてよい範囲。盛り上がった層は、縁より少し上にはみ出せる */
export function contentsPath(): Path2D {
  const p = bowlPath();
  p.addPath(new Path2D('M-168 1C-156 -8 -140 -30 -112 -90H112C140 -30 156 -8 168 1Z'));
  return p;
}

/** 容器の足 */
export function footPath(): Path2D {
  const p = new Path2D();
  p.moveTo(-44, BOWL_BOTTOM);
  p.bezierCurveTo(-16, 224, -14, 236, -22, 244);
  p.bezierCurveTo(-40, 250, -72, 250, -76, 257);
  p.quadraticCurveTo(-76, TABLE_Y, -68, TABLE_Y);
  p.lineTo(68, TABLE_Y);
  p.quadraticCurveTo(76, TABLE_Y, 76, 257);
  p.bezierCurveTo(72, 250, 40, 250, 22, 244);
  p.bezierCurveTo(14, 236, 16, 224, 44, BOWL_BOTTOM);
  p.closePath();
  return p;
}
