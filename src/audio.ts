// 効果音はすべてその場で合成する(音声ファイルは使わない)

const KEY = 'cc-sweets:muted';
let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(KEY) === '1';
} catch {
  // 保存領域が使えない環境では、毎回「音あり」で始める
}

export const isMuted = (): boolean => muted;

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // 上と同じ理由で無視する
  }
}

/** スマホでは、指の操作の中で呼ばないと音が出ない */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    ctx = null;
  }
}

interface Note {
  from: number;
  to?: number;
  at?: number;
  length: number;
  volume?: number;
  type?: OscillatorType;
}

function play(notes: Note[]): void {
  if (muted || !ctx || ctx.state !== 'running') return;
  for (const { from, to = from, at = 0, length, volume = 0.18, type = 'sine' } of notes) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
}

const SCALE = [523, 587, 659, 784, 880, 1047];
let lastImpact = 0;

export const sound = {
  /** 食材を入れる音。続けて入れると音階が上がる */
  drop: (count: number) => {
    const f = SCALE[count % SCALE.length]!;
    play([{ from: f, to: f * 1.35, length: 0.14 }, { from: f * 0.5, to: f * 0.3, at: 0.2, length: 0.14 }]);
  },
  impact: (speed: number) => {
    const now = performance.now();
    if (now - lastImpact < 70) return;
    lastImpact = now;
    play([{ from: 190, to: 85, length: 0.1, volume: Math.min(0.2, speed * 0.025) }]);
  },
  undo: () => play([{ from: 660, to: 330, length: 0.16 }]),
  tap: () => play([{ from: 700, to: 900, length: 0.08, volume: 0.12 }]),
  done: () =>
    play([523, 659, 784, 1047].map((f, i) => ({ from: f, at: i * 0.12, length: i === 3 ? 0.6 : 0.22, type: 'triangle' as const }))),
  fail: () =>
    play([{ from: 392, to: 370, length: 0.25, type: 'triangle' }, { from: 311, to: 233, at: 0.27, length: 0.5, type: 'triangle' }]),
};
