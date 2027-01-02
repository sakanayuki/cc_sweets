import { FOODS, svgOf, toppingScale, type Food } from './foods';
import { BOWL_BOTTOM, LAYER_THICKNESS, RIM_HALF, TABLE_Y, bowlPath, footPath, contentsPath, layerBand, layerWave, rimWave } from './glass';
import type { LayerBed } from './bed';
import type { Parfait } from './parfait';
import { cookieRadius } from './shapes';

export interface View {
  width: number;
  height: number;
  /** 画面上端に見せるワールド座標のy */
  top: number;
  /** 画面の下側で、ほかの部品に隠れる高さ */
  inset?: number;
}

const FALL_MS = 240;
const GROW_MS = 420;
export const LAYER_ANIM_MS = FALL_MS + GROW_MS;

const sprites = new Map<string, HTMLCanvasElement>();

async function rasterize(inner: string, px: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svgOf(inner, px))}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  canvas.getContext('2d')!.drawImage(img, 0, 0, px, px);
  return canvas;
}

/** 食材の絵を先に画像化しておく */
export async function loadSprites(): Promise<void> {
  await Promise.all(
    FOODS.flatMap((f) => [
      rasterize(f.art, 384).then((c) => sprites.set(f.id, c)),
      ...(f.layer.piece ? [rasterize(f.layer.piece, 192).then((c) => sprites.set(`${f.id}:piece`, c))] : []),
    ]),
  );
}

const bowl = bowlPath();
const foot = footPath();
const contents = contentsPath();

/** 高さに合わせて引いていく表示倍率 */
export function viewScale({ width, height, top, inset = 0 }: View): number {
  return Math.min(width / 400, (height - inset) / (TABLE_Y + 26 - top));
}

/** 空の容器でも上に残す余白 */
export const viewTopFor = (pileTop: number): number => Math.min(pileTop - 150, -138);

function backdrop(ctx: CanvasRenderingContext2D, view: View, tableY: number): void {
  const { width, height } = view;
  ctx.fillStyle = '#fff8f0';
  ctx.fillRect(0, 0, width, height);

  // Expressiveの「クッキー」形を、パフェの後ろの飾りにする
  const cx = width / 2;
  const cy = tableY * 0.52;
  const r = Math.min(width * 0.47, tableY * 0.5);
  ctx.beginPath();
  for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI * 2;
    const rr = r * cookieRadius(a, 12, 0.045);
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.fillStyle = '#ffe9ea';
  ctx.fill();

  // テーブルクロス
  const edge = tableY - height * 0.03;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, edge, width, height - edge);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, edge, width, height - edge);
  const cell = width / 18;
  ctx.fillStyle = 'rgba(255, 150, 165, 0.38)';
  for (let x = 0; x < width; x += cell * 2) ctx.fillRect(x, edge, cell, height - edge);
  for (let y = edge; y < height; y += cell * 2) ctx.fillRect(0, y, width, cell);
  ctx.restore();
}

function drawLayer(ctx: CanvasRenderingContext2D, food: Food, bed: LayerBed, index: number, grow: number): void {
  /** 層の中の高さ。fは上端が0、下端が1 */
  const at = (f: number, x: number) => {
    const bottom = bed.topOf(index - 1, x);
    return bottom - (bottom - bed.topOf(index, x)) * grow * (1 - f) + layerWave(x);
  };

  ctx.save();
  ctx.beginPath();
  for (let x = -RIM_HALF; x <= RIM_HALF; x += 4) ctx.lineTo(x, at(0, x));
  if (index === 0) {
    ctx.lineTo(RIM_HALF, at(1, 0) + 14);
    ctx.lineTo(-RIM_HALF, at(1, 0) + 14);
  } else {
    // 下の層との間に細い線が見えないように、少しだけ重ねる
    for (let x = RIM_HALF; x >= -RIM_HALF; x -= 4) ctx.lineTo(x, at(1, x) + 0.6);
  }
  ctx.closePath();
  ctx.fillStyle = food.layer.base;
  ctx.fill();
  ctx.clip();

  const piece = sprites.get(`${food.id}:piece`);
  if (piece) {
    const size = LAYER_THICKNESS;
    const step = LAYER_THICKNESS * (food.layer.step ?? 0.8);
    const n = Math.ceil(RIM_HALF / step) + 1;
    for (let i = -n; i <= n; i++) {
      const x = i * step + (index % 2) * step * 0.5;
      const y = at(0.52, x);
      // 押された所では具材もつぶれ、坂に沿って傾く
      const squash = Math.max(0.45, (at(1, x) - at(0, x)) / LAYER_THICKNESS);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(at(0.5, x + 6) - at(0.5, x - 6) - layerWave(x + 6) + layerWave(x - 6), 12));
      ctx.scale(1, grow < 1 ? 1 : squash);
      ctx.rotate(Math.sin(i * 12.9 + index * 4.1) * (food.layer.spin ?? 0));
      ctx.drawImage(piece, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  } else {
    const wave = (y: number, amp: number, phase: number) => {
      ctx.beginPath();
      for (let x = -RIM_HALF; x <= RIM_HALF; x += 4) {
        ctx.lineTo(x, at(y, x) + amp * Math.sin(x / 31 + phase));
      }
    };
    wave(0.72, 5, index);
    ctx.lineTo(RIM_HALF, BOWL_BOTTOM + 20);
    ctx.lineTo(-RIM_HALF, BOWL_BOTTOM + 20);
    ctx.closePath();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = food.layer.shade;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = food.layer.light;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.setLineDash([26, 40]);
    wave(0.36, 3, index + 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 層の上のつや
  ctx.beginPath();
  for (let x = -RIM_HALF; x <= RIM_HALF; x += 4) ctx.lineTo(x, at(0, x) + 1.5);
  ctx.strokeStyle = food.layer.light;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

/** ばねのように少し行きすぎてから止まる動き */
function spring(t: number): number {
  if (t >= 1) return 1;
  return 1 - Math.exp(-6 * t) * Math.cos(t * 9);
}

/**
 * パフェ全体を描く。
 * layerAges は、各層を入れてからの経過ミリ秒(省略すると完成した状態)
 * aimX は、食材を落とす位置の矢印(省略すると出さない)
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  parfait: Parfait,
  view: View,
  layerAges?: readonly number[],
  aimX?: number,
): void {
  const scale = viewScale(view);
  const tableY = view.height - (view.inset ?? 0) - 22 * scale;
  backdrop(ctx, view, tableY);

  ctx.save();
  ctx.translate(view.width / 2, tableY);
  ctx.scale(scale, scale);
  ctx.translate(0, -TABLE_Y);

  // 影
  ctx.fillStyle = 'rgba(103, 59, 51, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, TABLE_Y, 98, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(214, 236, 247, 0.55)';
  ctx.fill(bowl);

  for (const { food, body, origin } of parfait.toppings) {
    const k = toppingScale(food);
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    ctx.drawImage(sprites.get(food.id)!, -origin.x, -origin.y, 100 * k, 100 * k);
    ctx.restore();
  }

  ctx.save();
  ctx.clip(contents);
  parfait.layers.forEach((food, i) => {
    const age = layerAges?.[i] ?? Infinity;
    if (age > FALL_MS) drawLayer(ctx, food, parfait.bed, i, spring((age - FALL_MS) / GROW_MS));
  });
  ctx.restore();

  parfait.layers.forEach((food, i) => {
    const age = layerAges?.[i] ?? Infinity;
    if (age > FALL_MS) return;
    const t = age / FALL_MS;
    const y = view.top + (layerBand(i).top - view.top) * t * t;
    ctx.drawImage(sprites.get(food.id)!, -36, y - 36, 72, 72);
  });

  drawGlass(ctx);
  if (aimX !== undefined) drawArrow(ctx, aimX, view.top + 34);
  ctx.restore();
}

const arrow = new Path2D('M-9 -22H9V-2H23L0 23L-23 -2H-9Z');

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 15;
  ctx.stroke(arrow);
  ctx.strokeStyle = ctx.fillStyle = '#bd0044';
  ctx.lineWidth = 7;
  ctx.stroke(arrow);
  ctx.fill(arrow);
  ctx.restore();
}

function drawGlass(ctx: CanvasRenderingContext2D): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(205, 230, 243, 0.85)';
  ctx.fill(foot);
  for (const [width, color] of [[9, 'rgba(188, 220, 236, 0.9)'], [2.5, '#6d94a9']] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(foot);
    ctx.stroke(bowl);
  }
  // 縁の光
  ctx.beginPath();
  for (let x = -RIM_HALF + 8; x <= RIM_HALF - 8; x += 4) ctx.lineTo(x, rimWave(x) - 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // 側面のつや
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-112, 52);
  ctx.bezierCurveTo(-106, 100, -92, 140, -72, 172);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(112, 62);
  ctx.quadraticCurveTo(108, 92, 100, 116);
  ctx.stroke();
}
