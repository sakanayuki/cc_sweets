import Matter from 'matter-js';
import { foodById, toppingScale, type Food } from './foods';
import { LayerBed, type Load } from './bed';
import { FILL_TOP, LAYER_COUNT, TABLE_Y } from './glass';

const { Bodies, Body, Composite, Engine, Events, Vertices } = Matter;

const STEP_MS = 1000 / 120;
/** これより下に具材の中心が来たら、容器の外に落ちたとみなす */
const SPILL_Y = 58;
/** やわらかい層に深く沈んだ具材を「落ちた」と間違えないよう、容器の幅も見る */
const SPILL_INSIDE_X = 135;
const SPILL_X = 230;

/** 変形する床は、細い板を並べて作る */
const PLANK = 16;
const PLANK_COUNT = 18;
const PLANK_DEPTH = 50;
const MASS = 8;
/** 床が沈む間は接触が一瞬途切れるので、この時間(ms)は乗っているとみなす */
const CONTACT_MEMORY = 200;
/** 荷重の位置を更新する最小の動き。へこみと具材が一緒に滑り続けるのを防ぐ */
const LOAD_DEADBAND = 5;

/** 矢印が往復する範囲と速さ(1秒あたりのワールド座標) */
export const AIM_RANGE = 110;
export const AIM_SPEED = 95;
/** 落下を始める高さ(山のてっぺんから) */
const DROP_HEIGHT = 80;

export interface Topping {
  food: Food;
  body: Matter.Body;
  /** 絵の原点(0,0)から見た重心の位置(ワールド単位) */
  origin: { x: number; y: number };
  /** 落とした時刻(シミュレーション時間) */
  bornAt: number;
  /** 最後に層へ重さをかけていた時刻 */
  pressedAt: number;
  /** 層に伝えている荷重の位置と幅 */
  load: Load;
}

interface Pose {
  foodId: string;
  x: number;
  y: number;
  angle: number;
}

const surface = { friction: 0.95, frictionStatic: 1.6, restitution: 0.02 };

function createBody(food: Food): { body: Matter.Body; origin: { x: number; y: number } } {
  const k = toppingScale(food);
  const options: Matter.IChamferableBodyDefinition = { ...surface, density: 0.001, frictionAir: 0.012, slop: 0.04 };
  let body: Matter.Body;
  if (food.collider.kind === 'polygon') {
    const vertices = food.collider.points.map(([x, y]) => ({ x: x * k, y: y * k }));
    body = Body.create({ ...options, position: Vertices.centre(vertices as never), vertices: vertices as never });
  } else {
    const parts = food.collider.circles.map(([x, y, r]) => Bodies.circle(x * k, y * k, r * k, { ...options }));
    body = Body.create({ ...options, parts });
  }
  return { body, origin: { x: body.position.x, y: body.position.y } };
}

function solid(points: [number, number][]): Matter.Body {
  const vertices = points.map(([x, y]) => ({ x, y }));
  return Body.create({
    ...surface,
    isStatic: true,
    position: Vertices.centre(vertices as never),
    vertices: vertices as never,
  });
}

/** 1つのパフェ。層の状態と、上に積んだ具材の物理演算を持つ */
export class Parfait {
  readonly layers: Food[] = [];
  readonly toppings: Topping[] = [];
  /** 具材を置く直前の姿。「ひとつもどす」で使う */
  private history: { poses: Pose[]; bed: Float64Array[] }[] = [];
  readonly bed = new LayerBed();
  private planks: Matter.Body[] = [];
  private fullAt = 0;
  private engine: Matter.Engine;
  private accumulator = 0;
  private quietSteps = 0;
  time = 0;
  spilled = false;
  onImpact: ((speed: number) => void) | null = null;

  constructor(private random: () => number = Math.random) {
    this.engine = Engine.create({ positionIterations: 12, velocityIterations: 10, constraintIterations: 2 });
    this.engine.gravity.y = 1;
    Composite.add(this.engine.world, [
      // 容器の縁、側面、足
      solid([[-172, -6], [-138, 14], [-127, 62], [-140, 66], [-178, 0]]),
      solid([[172, -6], [178, 0], [140, 66], [127, 62], [138, 14]]),
      solid([[-127, 60], [-115, 110], [-96, 156], [-106, 156], [-138, 62]]),
      solid([[127, 60], [138, 62], [106, 156], [96, 156], [115, 110]]),
      solid([[-98, 154], [98, 154], [46, TABLE_Y], [-46, TABLE_Y]]),
      solid([[-2000, TABLE_Y], [2000, TABLE_Y], [2000, TABLE_Y + 200], [-2000, TABLE_Y + 200]]),
    ]);
    for (let i = 0; i < PLANK_COUNT; i++) {
      this.planks.push(Bodies.rectangle(0, 0, PLANK + 3, PLANK_DEPTH, { ...surface, isStatic: true }));
    }
    Composite.add(this.engine.world, this.planks);
    this.shapeFloor();
    Events.on(this.engine, 'collisionStart', (e) => {
      for (const pair of e.pairs) {
        const v = Math.hypot(
          pair.bodyA.velocity.x - pair.bodyB.velocity.x,
          pair.bodyA.velocity.y - pair.bodyB.velocity.y,
        );
        if (v > 1.5) this.onImpact?.(v);
      }
    });
  }

  get isFull(): boolean {
    return this.layers.length >= LAYER_COUNT;
  }

  get isEmpty(): boolean {
    return this.layers.length === 0;
  }

  /** 食材を1つ足す。容器が埋まるまでは層、その後は具材になる */
  add(foodId: string): 'layer' | 'topping' {
    const food = foodById(foodId);
    if (!this.isFull) {
      this.layers.push(food);
      this.bed.sync(this.layers.length);
      this.fullAt = this.time;
      return 'layer';
    }
    this.history.push({ poses: this.poses(), bed: this.bed.snapshot() });
    const x = this.aimX();
    const angle = (this.random() - 0.5) * 0.4;
    this.spawn({ foodId, x, y: this.pileTop() - DROP_HEIGHT, angle }, this.time);
    this.quietSteps = 0;
    return 'topping';
  }

  /** 直前の1手を取り消す */
  undo(): boolean {
    if (this.spilled) return false;
    const before = this.history.pop();
    if (before) {
      for (const t of this.toppings) Composite.remove(this.engine.world, t.body);
      this.toppings.length = 0;
      for (const p of before.poses) this.spawn(p, -Infinity);
      this.bed.restore(before.bed);
      this.shapeFloor();
      this.quietSteps = 0;
      return true;
    }
    const removed = this.layers.pop() !== undefined;
    this.bed.sync(this.layers.length);
    return removed;
  }

  /** 矢印の位置。中央から始まり、同じ速さで左右に往復し続ける */
  aimX(): number {
    const lap = AIM_RANGE * 4;
    const d = (((this.time - this.fullAt) / 1000) * AIM_SPEED + AIM_RANGE) % lap;
    return d < lap / 2 ? d - AIM_RANGE : AIM_RANGE * 3 - d;
  }

  /** 積んだ山の一番高いところ(yが小さいほど高い) */
  pileTop(): number {
    let top = FILL_TOP;
    for (const t of this.toppings) {
      // 落下中の具材は山に数えない
      if (this.time - t.bornAt < 550) continue;
      top = Math.min(top, t.body.bounds.min.y);
    }
    return top;
  }

  /** 具材がすべて止まっているか */
  get isSettled(): boolean {
    return this.quietSteps > 30;
  }

  update(deltaMs: number): void {
    this.accumulator = Math.min(this.accumulator + deltaMs, 100);
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS;
      this.step();
    }
  }

  private step(): void {
    this.time += STEP_MS;
    if (this.toppings.length === 0) return;
    let moving = false;
    for (const { body } of this.toppings) {
      // 丸い具材がいつまでも転がらないように、回転だけ早めに弱める
      Body.setAngularVelocity(body, Body.getAngularVelocity(body) * 0.965);
    }
    this.bed.setLoads(this.layers, this.loads());
    if (this.bed.update(STEP_MS)) {
      moving = true;
      this.shapeFloor();
    }
    Engine.update(this.engine, STEP_MS);
    for (const { body } of this.toppings) {
      if (Body.getSpeed(body) > 0.25 || Math.abs(Body.getAngularVelocity(body)) > 0.008) moving = true;
      const x = Math.abs(body.position.x);
      if ((body.position.y > SPILL_Y && x > SPILL_INSIDE_X) || x > SPILL_X) this.spilled = true;
    }
    this.quietSteps = moving ? 0 : this.quietSteps + 1;
  }

  /** 層に重さがかかっている具材。積み重なった上の具材も、下を通じて数える */
  private loads(): Load[] {
    const links = new Map<Matter.Body, Matter.Body[]>();
    const reached = new Set<Matter.Body>();
    const floor = new Set(this.planks);
    for (const pair of this.engine.pairs.list as Matter.Pair[]) {
      if (!pair.isActive) continue;
      const a = pair.bodyA.parent;
      const b = pair.bodyB.parent;
      if (floor.has(a)) reached.add(b);
      else if (floor.has(b)) reached.add(a);
      else if (!a.isStatic && !b.isStatic) {
        links.set(a, [...(links.get(a) ?? []), b]);
        links.set(b, [...(links.get(b) ?? []), a]);
      }
    }
    // Setは、走査中に加えた要素も続けてたどる
    for (const body of reached) for (const next of links.get(body) ?? []) reached.add(next);
    for (const t of this.toppings) if (reached.has(t.body)) t.pressedAt = this.time;
    return this.toppings
      .filter((t) => this.time - t.pressedAt < CONTACT_MEMORY)
      .map(({ load, body }) => {
        const halfWidth = (body.bounds.max.x - body.bounds.min.x) / 2;
        if (Math.abs(load.x - body.position.x) > LOAD_DEADBAND) load.x = body.position.x;
        if (Math.abs(load.halfWidth - halfWidth) > LOAD_DEADBAND) load.halfWidth = halfWidth;
        return load;
      });
  }

  /** 板を、一番上の層の形に沿わせる */
  private shapeFloor(): void {
    const top = this.layers.length - 1;
    this.planks.forEach((plank, i) => {
      const x0 = (i - PLANK_COUNT / 2) * PLANK;
      const y0 = this.isFull ? this.bed.topOf(top, x0) : FILL_TOP;
      const y1 = this.isFull ? this.bed.topOf(top, x0 + PLANK) : FILL_TOP;
      const angle = Math.atan2(y1 - y0, PLANK);
      Body.setAngle(plank, angle);
      Body.setPosition(plank, {
        x: x0 + PLANK / 2 - (Math.sin(angle) * PLANK_DEPTH) / 2,
        y: (y0 + y1) / 2 + (Math.cos(angle) * PLANK_DEPTH) / 2,
      });
    });
  }

  private poses(): Pose[] {
    return this.toppings.map(({ food, body }) => ({
      foodId: food.id,
      x: body.position.x,
      y: body.position.y,
      angle: body.angle,
    }));
  }

  private spawn(pose: Pose, bornAt: number): void {
    const food = foodById(pose.foodId);
    const { body, origin } = createBody(food);
    Body.setMass(body, food.weight * MASS);
    Body.setPosition(body, { x: pose.x, y: pose.y });
    Body.setAngle(body, pose.angle);
    Composite.add(this.engine.world, body);
    this.toppings.push({ food, body, origin, bornAt, pressedAt: -Infinity, load: { x: Infinity, halfWidth: Infinity, weight: food.weight } });
  }
}
