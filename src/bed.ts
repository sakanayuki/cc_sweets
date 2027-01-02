import type { Food } from './foods';
import { BOWL_BOTTOM, LAYER_THICKNESS, RIM_HALF, bowlHalfWidth, layerBand } from './glass';

/** 層の上に乗っている具材1個分の荷重 */
export interface Load {
  x: number;
  halfWidth: number;
  weight: number;
}

const STEP = 8;
const NODES = Math.round((RIM_HALF * 2) / STEP) + 1;
const nodeX = (n: number) => -RIM_HALF + n * STEP;
/** 一番やわらかい層でも、厚みのこの割合までしかへこまない */
const MAX_DENT = 0.6;
const GAIN = 0.62;
/** 変形が目標に追いつく速さ(ms)。ゆっくり沈むほうが「のせた感じ」が出る */
const LAG_MS = 220;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * 容器の中の層の変形。
 * 層ごとに、荷重のかかる場所をへこませ、同じ量だけほかの場所を盛り上げる。
 * そのため、層の量(断面積)は変形しても変わらない。
 */
export class LayerBed {
  /** offsets[層][節点]: 元の厚みからの増減 */
  private offsets: Float64Array[] = [];
  private targets: Float64Array[] = [];

  sync(count: number): void {
    while (this.offsets.length < count) {
      this.offsets.push(new Float64Array(NODES));
      this.targets.push(new Float64Array(NODES));
    }
    this.offsets.length = this.targets.length = count;
  }

  snapshot(): Float64Array[] {
    return this.offsets.map((o) => o.slice());
  }

  restore(offsets: Float64Array[]): void {
    this.offsets = offsets.map((o) => o.slice());
    this.targets = offsets.map((o) => o.slice());
  }

  setLoads(layers: readonly Food[], loads: readonly Load[]): void {
    layers.forEach((food, i) => this.aim(i, layers.length - 1 - i, food.softness, loads));
  }

  private aim(index: number, depth: number, softness: number, loads: readonly Load[]): void {
    const out = this.targets[index]!;
    out.fill(0);
    if (loads.length === 0) return;
    const { first, last, half } = layerSpan(index);
    // 深い層ほど、荷重は広がって弱くなる
    const blur = 14 + depth * 10;
    const fade = 1 / (1 + depth * 0.35);
    const pressure = new Float64Array(NODES);
    let moment = 0;
    let total = 0;
    for (const { x, halfWidth, weight } of loads) {
      for (let n = first; n <= last; n++) {
        const d = nodeX(n) - x;
        pressure[n]! += weight * fade * 0.5 * (Math.tanh((d + halfWidth) / blur) - Math.tanh((d - halfWidth) / blur));
      }
      moment += weight * x;
      total += weight;
    }
    const peak = Math.max(...pressure);
    const lean = Math.max(-1, Math.min(1, moment / total / half));

    let dented = 0;
    let shares = 0;
    const share = new Float64Array(NODES);
    for (let n = first; n <= last; n++) {
      const dent = LAYER_THICKNESS * MAX_DENT * Math.tanh(softness * GAIN * pressure[n]!);
      out[n] = -dent;
      dented += dent;
      // 押しのけられた分は、荷重から遠いほう、特に反対側へ多く寄る。ガラスの際は控えめ
      const r = nodeX(n) / half;
      const s = (1.08 - pressure[n]! / (peak || 1)) * (1 - 0.85 * lean * r) * (1 - 0.8 * Math.abs(r) ** 3);
      share[n] = s;
      shares += s;
    }
    for (let n = first; n <= last; n++) out[n]! += (dented * share[n]!) / shares;
    // 層の端より外側は、端と同じ高さで続ける
    for (let n = 0; n < first; n++) out[n] = out[first]!;
    for (let n = last + 1; n < NODES; n++) out[n] = out[last]!;
  }

  /** 目標の形へ近づける。まだ動いていればtrue */
  update(ms: number): boolean {
    const k = 1 - Math.exp(-ms / LAG_MS);
    let moving = false;
    this.offsets.forEach((o, i) => {
      const t = this.targets[i]!;
      for (let n = 0; n < NODES; n++) {
        const gap = t[n]! - o[n]!;
        if (Math.abs(gap) > 0.3) moving = true;
        o[n]! += gap * k;
      }
    });
    return moving;
  }

  /** index番目の層の上端。-1なら容器の底 */
  topOf(index: number, x: number): number {
    if (index < 0) return BOWL_BOTTOM;
    const p = clamp01((x + RIM_HALF) / (RIM_HALF * 2)) * (NODES - 1);
    const n = Math.min(Math.floor(p), NODES - 2);
    const f = p - n;
    let y = layerBand(index).top;
    for (let i = 0; i <= index; i++) {
      const o = this.offsets[i];
      if (o) y -= o[n]! * (1 - f) + o[n + 1]! * f;
    }
    return y;
  }

  /** 層の量(断面積) */
  areaOf(index: number): number {
    const { first, last } = layerSpan(index);
    let area = 0;
    for (let n = first; n <= last; n++) area += (LAYER_THICKNESS + this.offsets[index]![n]!) * STEP;
    return area;
  }
}

/** その層が容器の中で占める節点の範囲 */
function layerSpan(index: number): { first: number; last: number; half: number } {
  const { top, bottom } = layerBand(index);
  const half = bowlHalfWidth((top + bottom) / 2);
  const first = Math.ceil((RIM_HALF - half) / STEP);
  return { first, last: NODES - 1 - first, half };
}
