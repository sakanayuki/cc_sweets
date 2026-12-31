import { describe, expect, it } from 'vitest';
import { FOODS } from '../src/foods';
import { LAYER_COUNT, LAYER_THICKNESS, layerBand } from '../src/glass';
import { Parfait } from '../src/parfait';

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
    run(p, 1500);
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
      p.add(id);
      run(p, 4000);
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

describe('ひとつもどす', () => {
  it('具材、層の順に1つずつ、空になるまで戻る', () => {
    const p = new Parfait(seeded(3));
    fill(p);
    p.add('chocolate');
    run(p, 2000);
    const before = { ...p.toppings[0]!.body.position };
    p.add('pudding');
    run(p, 2000);

    expect(p.undo()).toBe(true);
    expect(p.toppings.map((t) => t.food.id)).toEqual(['chocolate']);
    expect(p.toppings[0]!.body.position.x).toBeCloseTo(before.x, 3);
    expect(p.toppings[0]!.body.position.y).toBeCloseTo(before.y, 3);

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
