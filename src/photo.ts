import { drawScene, viewTopFor } from './renderer';
import type { Parfait } from './parfait';

const W = 1080;
const H = 1440;
const FRAME = 48;
const CAPTION = 210;

export const formatDate = (d: Date): string => `${d.getFullYear()}ねん ${d.getMonth() + 1}がつ ${d.getDate()}にち`;

/** 完成したパフェを、日付入りの記念写真にする */
export async function takePhoto(parfait: Parfait, date = new Date()): Promise<Blob> {
  const family = '"Parfait Rounded", sans-serif';
  await Promise.all([document.fonts.load(`800 72px ${family}`, 'わたしのパフェ'), document.fonts.load(`800 72px ${family}`, '0')]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const width = W - FRAME * 2;
  const height = H - FRAME - CAPTION;
  ctx.save();
  ctx.translate(FRAME, FRAME);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 56);
  ctx.clip();
  drawScene(ctx, parfait, { width, height, top: viewTopFor(parfait.pileTop() + 85) });
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#bd0044';
  ctx.font = `800 72px ${family}`;
  ctx.fillText('わたしの パフェ', W / 2, H - 112);
  ctx.fillStyle = '#574143';
  ctx.font = `800 40px ${family}`;
  ctx.fillText(formatDate(date), W / 2, H - 46);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('画像を作れませんでした'))), 'image/png');
  });
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 共有メニューを開く。使えない端末ではダウンロードする */
export async function savePhoto(blob: Blob, date = new Date()): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  const file = new File([blob], `parfait-${stamp}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // 共有に失敗した時は、下のダウンロードに切り替える
    }
  }
  download(file);
  return 'downloaded';
}
