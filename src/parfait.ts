import Matter from 'matter-js';
import { foodById, toppingScale, type Food } from './foods';
import { FILL_TOP, LAYER_COUNT, TABLE_Y } from './glass';

const { Bodies, Body, Composite, Engine, Events, Vertices } = Matter;

const STEP_MS = 1000 / 120;
/** これより下に具材の中心が来たら、容器の外に落ちたとみなす */
const SPILL_Y = 58;
const SPILL_X = 230;

export interface Topping {
  food: Food;
  body: Matter.Body;
  /** 絵の原点(0,0)から見た重心の位置(ワールド単位) */
  origin: { x: number; y: number };
  /** 落とした時刻(シミュレーション時間) */
  bornAt: number;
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
  private history: Pose[][] = [];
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
      // 満杯になった容器は、浅い皿のような1つの台として扱う
      solid([[-146, FILL_TOP], [146, FILL_TOP], [112, 120], [46, TABLE_Y], [-46, TABLE_Y], [-112, 120]]),
      solid([[-172, -6], [-138, FILL_TOP], [-128, 66], [-178, 0]]),
      solid([[172, -6], [178, 0], [128, 66], [138, FILL_TOP]]),
      solid([[-2000, TABLE_Y], [2000, TABLE_Y], [2000, TABLE_Y + 200], [-2000, TABLE_Y + 200]]),
    ]);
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
      return 'layer';
    }
    this.history.push(this.poses());
    const x = (this.random() - 0.5) * 110;
    const angle = (this.random() - 0.5) * 0.4;
    this.spawn({ foodId, x, y: this.pileTop() - 95, angle }, this.time);
    this.quietSteps = 0;
    return 'topping';
  }

  /** 直前の1手を取り消す */
  undo(): boolean {
    if (this.spilled) return false;
    const poses = this.history.pop();
    if (poses) {
      for (const t of this.toppings) Composite.remove(this.engine.world, t.body);
      this.toppings.length = 0;
      for (const p of poses) this.spawn(p, -Infinity);
      this.quietSteps = 0;
      return true;
    }
    return this.layers.pop() !== undefined;
  }

  /** 積んだ山の一番高いところ(yが小さいほど高い) */
  pileTop(): number {
    let top = FILL_TOP;
    for (const t of this.toppings) {
      // 落下中の具材は山に数えない
      if (this.time - t.bornAt < 700) continue;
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
    Engine.update(this.engine, STEP_MS);
    for (const { body } of this.toppings) {
      if (Body.getSpeed(body) > 0.25 || Math.abs(Body.getAngularVelocity(body)) > 0.008) moving = true;
      if (body.position.y > SPILL_Y || Math.abs(body.position.x) > SPILL_X) this.spilled = true;
    }
    this.quietSteps = moving ? 0 : this.quietSteps + 1;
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
    Body.setPosition(body, { x: pose.x, y: pose.y });
    Body.setAngle(body, pose.angle);
    Composite.add(this.engine.world, body);
    this.toppings.push({ food, body, origin, bornAt });
  }
}
