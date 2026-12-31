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
