// Material 3 Expressive の図形。頂点の数をそろえてあるので、CSSだけで形を変化させられる。

/** クッキー形の半径(最大1) */
export function cookieRadius(angle: number, bumps: number, depth: number): number {
  return (1 + depth * Math.cos(angle * bumps)) / (1 + depth);
}

function polygon(radius: (angle: number) => number): string {
  const n = 120;
  const points = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const r = 50 * radius((i / n) * Math.PI * 2);
    return `${(50 + Math.cos(a) * r).toFixed(2)}% ${(50 + Math.sin(a) * r).toFixed(2)}%`;
  });
  return `polygon(${points.join(',')})`;
}

const SHAPES: Record<string, string> = {
  circle: polygon(() => 1),
  cookie12: polygon((a) => cookieRadius(a, 12, 0.05)),
  cookie9: polygon((a) => cookieRadius(a, 9, 0.07)),
  clover: polygon((a) => cookieRadius(a, 4, 0.14)),
  flower: polygon((a) => cookieRadius(a, 8, 0.13)),
  sunny: polygon((a) => cookieRadius(a, 8, 0.05)),
};

/** var(--shape-xxx) としてCSSから使えるようにする */
export function installShapes(): void {
  for (const [name, value] of Object.entries(SHAPES)) {
    document.documentElement.style.setProperty(`--shape-${name}`, value);
  }
}
