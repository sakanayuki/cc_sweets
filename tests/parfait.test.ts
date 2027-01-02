import { describe, expect, it } from 'vitest';
import { FOODS } from '../src/foods';
import { LAYER_COUNT, LAYER_THICKNESS, layerBand } from '../src/glass';
import { AIM_RANGE, AIM_SPEED, Parfait } from '../src/parfait';

/** テストのたびに同じ結果になる乱数 */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fill(p: Parfait): void {
  for (let i = 0; i < LAYER_COUNT; i++) expect(p.add(FOODS[i]!.id)).toBe('layer');
}

function run(p: Parfait, ms: number): void {
  for (let t = 0; t < ms; t += 16) p.update(16);
}

/** 崩れるまで積み、崩れずに積めた数を返す */
function stackUntilSpill(seed: number, limit = 40): number {
  const random = seeded(seed);
  const p = new Parfait(random);
  fill(p);
  for (let i = 0; i < limit; i++) {
    p.add(FOODS[Math.floor(random() * FOODS.length)]!.id);
    // 押すタイミングはばらばら。矢印の位置を見ずに押す子を想定する
    run(p, 1200 + random() * 2500);
    if (p.spilled) return i;
  }
  return limit;
}

describe('層', () => {
  it('すべて同じ厚みで、すきまなく重なる', () => {
    for (let i = 0; i < LAYER_COUNT; i++) {
      const band = layerBand(i);
      expect(band.bottom - band.top).toBe(LAYER_THICKNESS);
      if (i > 0) expect(band.bottom).toBe(layerBand(i - 1).top);
    }
  });

  it('5層で満杯になり、6個目から具材として積まれる', () => {
    const p = new Parfait(seeded(1));
    fill(p);
    expect(p.isFull).toBe(true);
    expect(p.add('pudding')).toBe('topping');
    expect(p.layers).toHaveLength(LAYER_COUNT);
    expect(p.toppings).toHaveLength(1);
  });
});

describe('積み上げ', () => {
  it.each(FOODS.map((f) => f.id))('%s を1個のせても落ちずに止まる', (id) => {
    for (let seed = 1; seed <= 10; seed++) {
      const p = new Parfait(seeded(seed));
      fill(p);
      run(p, seed * 450); // 落とす位置を左右に散らす
      p.add(id);
      // いちごのように、立ってからゆっくり倒れるものもある
      for (let t = 0; t < 15 && !(t > 1 && p.isSettled); t++) run(p, 1000);
      expect(p.spilled).toBe(false);
      expect(p.isSettled).toBe(true);
    }
  });

  it('やさしめの難易度: 中央値で6〜10個積める', () => {
    const counts = Array.from({ length: 40 }, (_, i) => stackUntilSpill(i + 1)).sort((a, b) => a - b);
    const median = counts[20]!;
    expect(median).toBeGreaterThanOrEqual(6);
    expect(median).toBeLessThanOrEqual(10);
    expect(counts[2]!).toBeGreaterThanOrEqual(3);
    expect(counts.at(-1)!).toBeLessThan(40);
  }, 60_000);
});

/** 全層を同じ食材にして、具材を1個のせる */
function press(layerId: string, toppingId: string, waitMs = 0): Parfait {
  const p = new Parfait(() => 0.5);
  for (let i = 0; i < LAYER_COUNT; i++) p.add(layerId);
  run(p, waitMs);
  p.add(toppingId);
  run(p, 4000);
  return p;
}

const surfaceAt = (p: Parfait, x: number) => p.bed.topOf(LAYER_COUNT - 1, x) - layerBand(LAYER_COUNT - 1).top;
const sink = (p: Parfait) => surfaceAt(p, p.toppings[0]!.body.position.x);

describe('硬さと重さ', () => {
  it('生クリーム、プリンの順に沈みやすく、チョコはほとんど沈まない', () => {
    const order = [...FOODS].sort((a, b) => b.softness - a.softness).map((f) => f.id);
    expect(order.slice(0, 2)).toEqual(['cream', 'pudding']);
    const depths = order.map((id) => sink(press(id, 'pudding')));
    for (let i = 1; i < depths.length; i++) expect(depths[i]!).toBeLessThan(depths[i - 1]!);
    expect(depths[0]!).toBeGreaterThan(15);
    expect(depths.at(-1)!).toBeLessThan(3);
  });

  it('重い具材ほど深く沈む', () => {
    expect(sink(press('cream', 'chocolate'))).toBeGreaterThan(sink(press('cream', 'cornflake')) * 1.5);
  });

  it('沈んだ反対側が盛り上がり、どの層も量は変わらない', () => {
    // 右端の近くに矢印が来るまで待つ
    const p = press('cream', 'pudding', (AIM_RANGE / AIM_SPEED) * 900);
    const x = p.toppings[0]!.body.position.x;
    expect(x).toBeGreaterThan(40);
    expect(surfaceAt(p, x)).toBeGreaterThan(8);
    expect(surfaceAt(p, -x)).toBeLessThan(-5);
    const fresh = new Parfait();
    for (let i = 0; i < LAYER_COUNT; i++) fresh.add('cream');
    for (let i = 0; i < LAYER_COUNT; i++) expect(p.bed.areaOf(i)).toBeCloseTo(fresh.bed.areaOf(i), 4);
  });
});

describe('矢印', () => {
  it('同じ速さで左右に往復し、選んだ時の位置から落ちる', () => {
    const p = new Parfait(seeded(1));
    fill(p);
    let min = 0;
    let max = 0;
    let turns = 0;
    let prev = p.aimX();
    for (let t = 0; t < 12_000; t += 100) {
      p.update(100);
      const x = p.aimX();
      if (Math.abs(Math.abs(x - prev) - AIM_SPEED / 10) > 1) turns++;
      min = Math.min(min, x);
      max = Math.max(max, x);
      prev = x;
    }
    expect(min).toBeLessThan(-AIM_RANGE * 0.9);
    expect(max).toBeGreaterThan(AIM_RANGE * 0.9);
    expect(turns).toBeLessThanOrEqual(6);
    const x = p.aimX();
    p.add('pudding');
    expect(p.toppings[0]!.body.position.x).toBeCloseTo(x, 6);
  });
});

describe('ひとつもどす', () => {
  it('具材、層の順に1つずつ、空になるまで戻る', () => {
    const p = new Parfait(seeded(3));
    fill(p);
    p.add('chocolate');
    run(p, 2000);
    const before = { ...p.toppings[0]!.body.position };
    const surface = surfaceAt(p, 0);
    p.add('pudding');
    run(p, 2000);

    expect(p.undo()).toBe(true);
    expect(p.toppings.map((t) => t.food.id)).toEqual(['chocolate']);
    expect(p.toppings[0]!.body.position.x).toBeCloseTo(before.x, 3);
    expect(p.toppings[0]!.body.position.y).toBeCloseTo(before.y, 3);
    expect(surfaceAt(p, 0)).toBeCloseTo(surface, 6);

    expect(p.undo()).toBe(true);
    expect(p.toppings).toHaveLength(0);
    for (let i = LAYER_COUNT; i > 0; i--) {
      expect(p.layers).toHaveLength(i);
      expect(p.undo()).toBe(true);
    }
    expect(p.isEmpty).toBe(true);
    expect(p.undo()).toBe(false);
  });
});
