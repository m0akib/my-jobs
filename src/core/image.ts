export interface Size { width: number; height: number; maxKb: number }
export type ImageKind = 'photo' | 'signature';
export type Images = Partial<Record<ImageKind, string>>;

/** What the saved originals use. These match Bangladesh Bank's own resizer. */
export const MASTER: Record<ImageKind, Size> = {
  photo: { width: 600, height: 600, maxKb: 200 },
  signature: { width: 300, height: 80, maxKb: 60 },
};
/** What Teletalk forms usually ask for. A size written on the form wins. */
export const TELETALK: Record<ImageKind, Size> = {
  photo: { width: 300, height: 300, maxKb: 100 },
  signature: { width: 300, height: 80, maxKb: 60 },
};

export const readImages = (raw: unknown): Images => {
  const out: Images = {};
  for (const kind of ['photo', 'signature'] as const) {
    const value = (raw as Images | undefined)?.[kind];
    if (typeof value === 'string' && value.startsWith('data:image/jpeg;base64,')) out[kind] = value;
  }
  return out;
};

type Pixels = Uint8ClampedArray;

/** Turns paper white and ink dark. Anything brighter than `threshold` counts as paper. */
export function whitenSignature(px: Pixels, threshold: number) {
  const soft = 25;
  for (let i = 0; i < px.length; i += 4) {
    const gray = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const paper = Math.min(1, Math.max(0, (gray - threshold + soft) / soft));
    const ink = gray * 0.4;
    px[i] = px[i + 1] = px[i + 2] = ink + paper * (255 - ink);
  }
}

/** Whitens a plain background by spreading inward from the top and upper sides, stopping at edges. */
export function whitenPhoto(px: Pixels, width: number, height: number, strength: number) {
  const corner = (x0: number) => {
    const size = Math.max(1, Math.round(width * 0.06));
    const sum = [0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) sum[c] += px[(y * width + x0 + x) * 4 + c];
    return { size, color: sum.map((s) => s / (size * size)) };
  };
  const left = corner(0);
  const walls = [left.color, corner(width - left.size).color];
  const gap = (i: number, color: ArrayLike<number>, at = 0) =>
    Math.max(Math.abs(px[i] - color[at]), Math.abs(px[i + 1] - color[at + 1]), Math.abs(px[i + 2] - color[at + 2]));
  const isWall = (p: number) => Math.min(gap(p * 4, walls[0]), gap(p * 4, walls[1])) <= strength * 1.6;

  const mask = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (p: number, from = -1) => {
    if (mask[p] || !isWall(p) || (from >= 0 && gap(p * 4, px, from * 4) > strength * 0.7)) return;
    mask[p] = 1;
    queue.push(p);
  };
  for (let x = 0; x < width; x++) visit(x);
  for (let y = 0; y < height * 0.6; y++) { visit(y * width); visit(y * width + width - 1); }
  while (queue.length) {
    const p = queue.pop()!;
    const x = p % width;
    if (x > 0) visit(p - 1, p);
    if (x < width - 1) visit(p + 1, p);
    if (p >= width) visit(p - width, p);
    if (p < width * (height - 1)) visit(p + width, p);
  }
  // Blend the outline over three pixels so hair and shoulders don't look cut out.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let near = 0, seen = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
      seen++;
      near += mask[(y + dy) * width + x + dx];
    }
    const i = (y * width + x) * 4;
    const white = mask[y * width + x] ? 1 : near / seen;
    for (let c = 0; c < 3; c++) px[i + c] += (255 - px[i + c]) * white;
  }
}

/** JPEG at the best quality that fits the size limit. */
export async function encode(canvas: HTMLCanvasElement, maxKb: number): Promise<Blob> {
  for (let quality = 0.95; ; quality -= 0.08) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (!blob) throw new Error('The browser could not save this picture');
    if (blob.size <= maxKb * 1024 || quality < 0.3) return blob;
  }
}
export async function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
}
/** A saved picture, resized for one form. Decoded by hand because pages can block fetching data URLs. */
export async function resized(dataUrl: string, size: Size): Promise<Blob> {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size.width, size.height);
  g.imageSmoothingQuality = 'high';
  const scale = Math.min(size.width / bitmap.width, size.height / bitmap.height);
  const [w, height] = [bitmap.width * scale, bitmap.height * scale];
  g.drawImage(bitmap, (size.width - w) / 2, (size.height - height) / 2, w, height);
  bitmap.close();
  return encode(canvas, size.maxKb);
}
