import './style.css';
import { isMuted, setMuted, sound, unlockAudio } from './audio';
import { FOODS, foodById, svgOf } from './foods';
import { Parfait } from './parfait';
import { savePhoto, takePhoto } from './photo';
import { LAYER_ANIM_MS, drawScene, loadSprites, viewTopFor } from './renderer';
import { installShapes } from './shapes';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const LAYER_COOLDOWN_MS = 350;
const TOPPING_COOLDOWN_MS = 600;
/** トレイの丸い角が重なる高さ。style.css の .tray と合わせる */
const TRAY_OVERLAP = 24;
/** 揺れが続く時でも、この時間で完成にする */
const SETTLE_LIMIT_MS = 4000;
/** 落ちる様子を見せてから「ざんねん…」を出す */
const SPILL_SHOW_MS = 1000;

type Phase = 'title' | 'playing' | 'settling' | 'spilling' | 'failed' | 'done';

const canvas = $<HTMLCanvasElement>('stage');
const ctx = canvas.getContext('2d')!;
const startBtn = $<HTMLButtonElement>('start');
const undoBtn = $<HTMLButtonElement>('undo');
const finishBtn = $<HTMLButtonElement>('finish');
const muteBtn = $<HTMLButtonElement>('mute');
const saveBtn = $<HTMLButtonElement>('save');
const tray = $('tray');
const failDialog = $<HTMLDialogElement>('fail');
const doneDialog = $<HTMLDialogElement>('done');

let phase: Phase = 'title';
let parfait: Parfait;
let layerBornAt: number[] = [];
let cameraTop = viewTopFor(0);
let acceptFrom = 0;
let phaseSince = 0;
let photo: Blob | null = null;
let photoUrl = '';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function setPhase(next: Phase): void {
  phase = next;
  phaseSince = performance.now();
  updateControls();
}

function updateControls(): void {
  const playing = phase === 'playing';
  undoBtn.disabled = !playing || parfait.isEmpty;
  finishBtn.disabled = !playing || parfait.toppings.length === 0;
  finishBtn.classList.toggle('waiting', phase === 'settling');
  tray.inert = !playing;
}

function newGame(): void {
  parfait = new Parfait();
  parfait.onImpact = sound.impact;
  layerBornAt = [];
  cameraTop = viewTopFor(0);
  acceptFrom = 0;
  setPhase('playing');
}

function addFood(id: string): void {
  const now = performance.now();
  if (phase !== 'playing' || now < acceptFrom) return;
  const kind = parfait.add(id);
  if (kind === 'layer') layerBornAt.push(now);
  // 5層目を入れた直後も、層ができあがってから積み始める
  acceptFrom = now + (parfait.isFull ? TOPPING_COOLDOWN_MS : LAYER_COOLDOWN_MS);
  sound.drop(parfait.layers.length - 1 + parfait.toppings.length);
  $('live').textContent = `${foodById(id).name}を いれたよ`;
  updateControls();
}

function undo(): void {
  if (phase !== 'playing') return;
  if (parfait.undo()) {
    layerBornAt.length = parfait.layers.length;
    acceptFrom = 0;
    sound.undo();
  }
  updateControls();
}

function openFail(): void {
  setPhase('failed');
  sound.fail();
  failDialog.showModal();
}

async function openDone(): Promise<void> {
  setPhase('done');
  photo = null;
  saveBtn.disabled = true;
  $('save-status').textContent = '';
  $('done-title').textContent = `${parfait.toppings.length}こ つめたよ!`;
  try {
    photo = await takePhoto(parfait);
    URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(photo);
    $<HTMLImageElement>('photo').src = photoUrl;
    saveBtn.disabled = false;
  } catch {
    $('save-status').textContent = 'しゃしんを つくれませんでした';
  }
  throwConfetti();
  doneDialog.showModal();
  sound.done();
}

function throwConfetti(): void {
  const box = $('confetti');
  box.replaceChildren();
  if (reducedMotion()) return;
  const shapes = ['circle', 'flower', 'clover', 'sunny'];
  const colors = ['#ff6f91', '#ffc24b', '#8fce5a', '#7aa7ff', '#c79bff'];
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement('i');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 5]};clip-path:var(--shape-${shapes[i % 4]});animation-delay:${Math.random() * 0.9}s;--drift:${Math.random() * 120 - 60}px;--size:${12 + Math.random() * 14}px`;
    box.append(bit);
  }
}

function resize(): void {
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
}

let last = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const delta = Math.min(now - last, 100);
  last = now;
  if (phase === 'title' || canvas.width === 0) return;

  if (phase === 'playing' || phase === 'settling' || phase === 'spilling') {
    parfait.update(delta);
    if (parfait.spilled && phase !== 'spilling') setPhase('spilling');
    if (phase === 'spilling' && now - phaseSince > SPILL_SHOW_MS) openFail();
    if (phase === 'settling' && (parfait.isSettled || now - phaseSince > SETTLE_LIMIT_MS)) void openDone();
  }

  cameraTop += (viewTopFor(parfait.pileTop()) - cameraTop) * (1 - Math.exp(-delta / 180));
  const dpr = canvas.width / canvas.clientWidth;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const aim = phase === 'playing' && parfait.isFull ? parfait.aimX() : undefined;
  const ages = layerBornAt.map((t) => (reducedMotion() ? LAYER_ANIM_MS : now - t));
  drawScene(ctx, parfait, { width: canvas.clientWidth, height: canvas.clientHeight, top: cameraTop, inset: TRAY_OVERLAP }, ages, aim);
}

function buildTray(): void {
  for (const food of FOODS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'food';
    b.dataset.food = food.id;
    b.innerHTML = `${svgOf(food.art)}<span>${food.name}</span>`;
    b.querySelector('svg')!.setAttribute('aria-hidden', 'true');
    // 小さな子は指をすべらせながら離すことが多いので、触れた瞬間に反応させる
    b.addEventListener('pointerdown', (e) => {
      if (e.button === 0) addFood(food.id);
    });
    // キーボードや読み上げ機能からの操作
    b.addEventListener('click', (e) => {
      if (e.detail === 0) addFood(food.id);
    });
    tray.append(b);
  }
}

function showMute(): void {
  muteBtn.setAttribute('aria-pressed', String(isMuted()));
}

startBtn.addEventListener('click', () => {
  unlockAudio();
  sound.tap();
  $('title').hidden = true;
  $('game').hidden = false;
  resize();
  newGame();
});
undoBtn.addEventListener('click', undo);
finishBtn.addEventListener('click', () => {
  if (phase === 'playing' && parfait.toppings.length > 0) setPhase('settling');
});
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  showMute();
  sound.tap();
});
$('retry').addEventListener('click', () => {
  failDialog.close();
  sound.tap();
  newGame();
});
$('again').addEventListener('click', () => {
  doneDialog.close();
  sound.tap();
  newGame();
});
saveBtn.addEventListener('click', async () => {
  if (!photo) return;
  saveBtn.disabled = true;
  const result = await savePhoto(photo);
  saveBtn.disabled = false;
  $('save-status').textContent = result === 'cancelled' ? '' : result === 'shared' ? 'できたよ!' : 'ほぞん したよ!';
});
// ボタン以外で閉じると遊びが止まってしまうため、Escでは閉じない
for (const d of [failDialog, doneDialog]) {
  d.addEventListener('cancel', (e) => e.preventDefault());
}
// 長押しメニュー、ピンチ拡大による誤操作を防ぐ(完成写真の長押し保存は残す)
document.addEventListener('contextmenu', (e) => {
  if ((e.target as HTMLElement).id !== 'photo') e.preventDefault();
});
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('pointerdown', unlockAudio);
document.addEventListener('pointerup', unlockAudio);
new ResizeObserver(resize).observe(canvas);

installShapes();
buildTray();
showMute();
$('hero-foods').innerHTML = ['icecream', 'pudding', 'cherry', 'strawberry', 'kiwi'].map((id) => svgOf(foodById(id).art)).join('');
$('fail-art').innerHTML = svgOf(foodById('icecream').art);
void loadSprites().then(() => {
  startBtn.disabled = false;
  requestAnimationFrame(frame);
});
