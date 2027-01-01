// Génération procédurale de textures pixel-art (canvas, côté interface)

export type TextureStyle = 'stone' | 'ore' | 'deepslate_ore' | 'planks' | 'bricks' | 'glass' | 'glow' | 'gem' | 'ingot' | 'sword' | 'food' | 'dust' | 'solid';

export const TEXTURE_STYLES: { id: TextureStyle; label: string; for: ('block' | 'item')[] }[] = [
  { id: 'stone', label: 'Pierre', for: ['block'] },
  { id: 'ore', label: 'Minerai', for: ['block'] },
  { id: 'deepslate_ore', label: 'Minerai deepslate', for: ['block'] },
  { id: 'planks', label: 'Planches', for: ['block'] },
  { id: 'bricks', label: 'Briques', for: ['block'] },
  { id: 'glass', label: 'Verre', for: ['block'] },
  { id: 'glow', label: 'Lumineux', for: ['block'] },
  { id: 'solid', label: 'Uni', for: ['block', 'item'] },
  { id: 'gem', label: 'Gemme', for: ['item'] },
  { id: 'ingot', label: 'Lingot', for: ['item'] },
  { id: 'sword', label: 'Épée', for: ['item'] },
  { id: 'food', label: 'Fruit', for: ['item'] },
  { id: 'dust', label: 'Poudre', for: ['item'] },
];

type RGB = [number, number, number];
export const hexToRgb = (h: string): RGB => {
  const v = parseInt(h.replace('#', ''), 16) || 0;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
export const rgbToHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const shade = (c: RGB, f: number): RGB => c.map((x) => Math.max(0, Math.min(255, x * f))) as RGB;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  return { c, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, c: RGB, a = 255) {
  ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a / 255})`;
  ctx.fillRect(x, y, 1, 1);
}

export function generateTexture(style: TextureStyle, color: string, seed = 1, size = 16): string {
  return generateTextureCanvas(style, color, seed, size).toDataURL('image/png');
}

/** Dessine une texture procédurale et renvoie le canvas */
export function generateTextureCanvas(style: TextureStyle, color: string, seed = 1, size = 16): HTMLCanvasElement {
  const { c, ctx } = makeCanvas(size, size);
  const r = rng(seed * 7919 + style.length);
  const base = hexToRgb(color);
  const stone: RGB = [125, 125, 125];
  const deep: RGB = [72, 72, 78];
  const noise = (b: RGB, amt = 0.18) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) px(ctx, x, y, shade(b, 1 - amt + r() * amt * 2)); };
  const S = size / 16;
  switch (style) {
    case 'stone': noise(base); break;
    case 'solid': for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) px(ctx, x, y, base); break;
    case 'glow': {
      noise(base, 0.1);
      for (let i = 0; i < 10 * S * S; i++) px(ctx, Math.floor(r() * size), Math.floor(r() * size), shade(base, 1.5));
      break;
    }
    case 'ore':
    case 'deepslate_ore': {
      noise(style === 'ore' ? stone : deep, 0.15);
      const clusters = 4 + Math.floor(r() * 2);
      for (let k = 0; k < clusters; k++) {
        const cx = 2 + Math.floor(r() * (size - 4)), cy = 2 + Math.floor(r() * (size - 4));
        const n = 3 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const x = cx + Math.floor(r() * 3) - 1, y = cy + Math.floor(r() * 3) - 1;
          px(ctx, x, y, shade(base, 0.8 + r() * 0.5));
          if (r() > 0.6) px(ctx, x + 1, y, shade(base, 1.3));
        }
      }
      break;
    }
    case 'planks': {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const plank = Math.floor(y / (4 * S));
        const seam = y % (4 * S) === 0 || (x === ((plank * 7 * S) % size));
        px(ctx, x, y, seam ? shade(base, 0.6) : shade(base, 0.92 + r() * 0.12));
      }
      break;
    }
    case 'bricks': {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const row = Math.floor(y / (4 * S));
        const off = row % 2 ? 4 * S : 0;
        const mortar = y % (4 * S) === 0 || (x + off) % (8 * S) === 0;
        px(ctx, x, y, mortar ? [180, 175, 165] : shade(base, 0.85 + r() * 0.25));
      }
      break;
    }
    case 'glass': {
      ctx.clearRect(0, 0, size, size);
      for (let i = 0; i < size; i++) { px(ctx, i, 0, base); px(ctx, i, size - 1, base); px(ctx, 0, i, base); px(ctx, size - 1, i, base); }
      for (let i = 0; i < 4 * S; i++) { px(ctx, 3 * S + i, 3 * S + i, shade(base, 1.4), 200); px(ctx, 4 * S + i, 3 * S + i, shade(base, 1.4), 120); }
      break;
    }
    case 'gem': {
      const pts = ['......XX......', '....XXXXXX....', '..XXXXXXXXXX..', '.XXXXXXXXXXXX.', '..XXXXXXXXXX..', '...XXXXXXXX...', '....XXXXXX....', '.....XXXX.....', '......XX......'];
      drawShape(ctx, pts, base, 1, 3);
      break;
    }
    case 'ingot': {
      const pts = ['....XXXXXXXX..', '...XXXXXXXXXX.', '..XXXXXXXXXX..', '.XXXXXXXXXX...', 'XXXXXXXXXX....'];
      drawShape(ctx, pts, base, 1, 5);
      break;
    }
    case 'sword': {
      for (let i = 0; i < 10; i++) { px(ctx, 4 + i, 11 - i, shade(base, 1.2)); px(ctx, 5 + i, 11 - i, base); px(ctx, 4 + i, 10 - i, shade(base, 0.8)); }
      const handle: RGB = [110, 75, 40];
      px(ctx, 2, 13, handle); px(ctx, 3, 12, handle); px(ctx, 1, 14, handle);
      for (let i = 0; i < 4; i++) { px(ctx, 2 + i, 10 + i, [70, 70, 70]); }
      break;
    }
    case 'food': {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 8.5);
        if (d < 6) px(ctx, x, y, shade(base, 1.15 - d / 12 + (x < 6 && y < 7 ? 0.25 : 0)));
      }
      px(ctx, 8, 2, [90, 60, 30]); px(ctx, 8, 1, [90, 60, 30]); px(ctx, 9, 1, [60, 160, 60]); px(ctx, 10, 1, [60, 160, 60]);
      break;
    }
    case 'dust': {
      for (let i = 0; i < 50; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 6;
        px(ctx, Math.round(8 + Math.cos(a) * d), Math.round(9 + Math.sin(a) * d * 0.7), shade(base, 0.7 + r() * 0.6));
      }
      break;
    }
  }
  return c;
}

function drawShape(ctx: CanvasRenderingContext2D, rows: string[], base: RGB, ox: number, oy: number) {
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== 'X') return;
      const left = row[x - 1] !== 'X', top = rows[y - 1]?.[x] !== 'X';
      const right = row[x + 1] !== 'X', bottom = rows[y + 1]?.[x] !== 'X';
      const c = left || top ? shade(base, 1.35) : right || bottom ? shade(base, 0.6) : base;
      px(ctx, x + ox, y + oy, c);
    });
  });
}

// ---------------------------------------------------------------- Patrons UV des créatures
export interface UvBox { name: string; u: number; v: number; w: number; h: number; d: number }
export const MOB_UV: Record<string, { width: number; height: number; boxes: UvBox[] }> = {
  humanoid: {
    width: 64, height: 64,
    boxes: [
      { name: 'Tête', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { name: 'Chapeau', u: 32, v: 0, w: 8, h: 8, d: 8 },
      { name: 'Corps', u: 16, v: 16, w: 8, h: 12, d: 4 },
      // En jeu (modèle du zombie), le bras et la jambe gauches reprennent en miroir ceux de droite :
      // les zones « gauche » du bas de l'image (32,48 et 16,48) ne servent pas, on ne les montre plus.
      { name: 'Bras (droit = gauche)', u: 40, v: 16, w: 4, h: 12, d: 4 },
      { name: 'Jambe (droite = gauche)', u: 0, v: 16, w: 4, h: 12, d: 4 },
    ],
  },
  pig: {
    width: 64, height: 64,
    boxes: [
      { name: 'Tête', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { name: 'Groin', u: 16, v: 16, w: 4, h: 3, d: 1 },
      { name: 'Corps', u: 28, v: 8, w: 10, h: 16, d: 8 },
      { name: 'Pattes', u: 0, v: 16, w: 4, h: 6, d: 4 },
    ],
  },
  cow: {
    width: 64, height: 32,
    boxes: [
      { name: 'Tête', u: 0, v: 0, w: 8, h: 8, d: 6 },
      { name: 'Cornes', u: 22, v: 0, w: 1, h: 3, d: 1 },
      { name: 'Corps', u: 18, v: 4, w: 12, h: 18, d: 10 },
      { name: 'Pis', u: 52, v: 0, w: 4, h: 6, d: 1 },
      { name: 'Pattes', u: 0, v: 16, w: 4, h: 12, d: 4 },
    ],
  },
};

/** Les 6 faces dépliées d'une boîte (format Minecraft) */
export function boxFaces(b: UvBox) {
  const { u, v, w, h, d } = b;
  return [
    { face: 'dessus', x: u + d, y: v, w, h: d },
    { face: 'dessous', x: u + d + w, y: v, w, h: d },
    { face: 'droite', x: u, y: v + d, w: d, h },
    { face: 'devant', x: u + d, y: v + d, w, h },
    { face: 'gauche', x: u + d + w, y: v + d, w: d, h },
    { face: 'dos', x: u + d + w + d, y: v + d, w, h },
  ];
}

/** Texture de créature de départ : chaque partie colorée avec un ombrage et des yeux. */
export function generateMobTexture(model: string, primary: string, secondary: string, seed = 3): string {
  const layout = MOB_UV[model] || MOB_UV.pig;
  const { c, ctx } = makeCanvas(layout.width, layout.height);
  const r = rng(seed);
  const p = hexToRgb(primary), s = hexToRgb(secondary);
  for (const box of layout.boxes) {
    if (box.name === 'Chapeau') continue;
    const col = /Groin|Pis|Cornes|Pattes|Jambe/.test(box.name) ? s : p;
    for (const f of boxFaces(box)) {
      const k = f.face === 'dessus' ? 1.15 : f.face === 'dessous' ? 0.7 : f.face === 'devant' ? 1 : 0.88;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) px(ctx, f.x + x, f.y + y, shade(col, k * (0.93 + r() * 0.14)));
    }
    if (box.name === 'Tête') {
      const front = boxFaces(box)[3];
      const ey = front.y + Math.floor(front.h / 2) - 1;
      px(ctx, front.x + 1, ey, [255, 255, 255]); px(ctx, front.x + 2, ey, [20, 20, 20]);
      px(ctx, front.x + front.w - 2, ey, [255, 255, 255]); px(ctx, front.x + front.w - 3, ey, [20, 20, 20]);
    }
  }
  return c.toDataURL('image/png');
}

// ---------------------------------------------------------------- Faces de machines
/** Face avant d'une machine : ouverture sombre (éteinte) ou rougeoyante (allumée) */
export function generateMachineFront(color: string, lit: boolean, seed = 5): string {
  const { c, ctx } = makeCanvas(16, 16);
  const r = rng(seed);
  const base = hexToRgb(color);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(ctx, x, y, shade(base, 0.85 + r() * 0.2));
  // cadre
  for (let i = 0; i < 16; i++) { px(ctx, i, 0, shade(base, 0.6)); px(ctx, i, 15, shade(base, 0.6)); px(ctx, 0, i, shade(base, 0.6)); px(ctx, 15, i, shade(base, 0.6)); }
  // ouverture
  for (let y = 8; y < 14; y++) for (let x = 3; x < 13; x++) {
    if (lit) {
      const k = (y - 8) / 6;
      px(ctx, x, y, [255, Math.round(80 + 150 * (1 - k) * r()), Math.round(20 * r())]);
    } else px(ctx, x, y, [25 + Math.round(r() * 10), 22, 22]);
  }
  for (let x = 3; x < 13; x++) px(ctx, x, 7, shade(base, 0.5));
  // grille du haut
  for (let x = 4; x < 12; x += 2) for (let y = 3; y < 5; y++) px(ctx, x, y, shade(base, 0.55));
  return c.toDataURL('image/png');
}

// ---------------------------------------------------------------- Animations (bande verticale de frames)
export type AnimKind = 'pulse' | 'scroll' | 'sparkle' | 'hue' | 'flicker';
export const ANIM_KINDS: { id: AnimKind; label: string; emoji: string }[] = [
  { id: 'pulse', label: 'Pulsation lumineuse', emoji: '💓' },
  { id: 'scroll', label: 'Défilement (lave, eau)', emoji: '⬇️' },
  { id: 'sparkle', label: 'Scintillement', emoji: '✨' },
  { id: 'hue', label: 'Arc-en-ciel', emoji: '🌈' },
  { id: 'flicker', label: 'Flamme vacillante', emoji: '🔥' },
];

/** Construit une bande d'animation à partir d'une image source (canvas déjà chargé) */
export function animateFromCanvas(src: HTMLCanvasElement | HTMLImageElement, kind: AnimKind, frames = 8): string {
  const w = src.width, h = src.width; // frame carrée
  const { c, ctx } = makeCanvas(w, h * frames);
  ctx.imageSmoothingEnabled = false;
  const r = rng(77);
  for (let f = 0; f < frames; f++) {
    const t = f / frames;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, f * h, w, h); ctx.clip();
    if (kind === 'pulse') { ctx.filter = `brightness(${(0.75 + 0.45 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2))).toFixed(3)})`; ctx.drawImage(src, 0, 0, w, h, 0, f * h, w, h); }
    else if (kind === 'hue') { ctx.filter = `hue-rotate(${Math.round(t * 360)}deg)`; ctx.drawImage(src, 0, 0, w, h, 0, f * h, w, h); }
    else if (kind === 'flicker') { ctx.filter = `brightness(${(0.8 + r() * 0.4).toFixed(3)}) saturate(${(1 + r() * 0.3).toFixed(3)})`; ctx.drawImage(src, 0, 0, w, h, 0, f * h + (r() > 0.5 ? 1 : 0), w, h); }
    else if (kind === 'scroll') {
      const off = Math.round(t * h);
      ctx.drawImage(src, 0, 0, w, h, 0, f * h + off, w, h);
      ctx.drawImage(src, 0, 0, w, h, 0, f * h + off - h, w, h);
    } else {
      ctx.drawImage(src, 0, 0, w, h, 0, f * h, w, h);
      for (let i = 0; i < Math.max(2, w / 6); i++) {
        const x = Math.floor(r() * w), y = Math.floor(r() * h);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillRect(x, f * h + y, 1, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x - 1, f * h + y, 1, 1); ctx.fillRect(x + 1, f * h + y, 1, 1); ctx.fillRect(x, f * h + y - 1, 1, 1); ctx.fillRect(x, f * h + y + 1, 1, 1);
      }
    }
    ctx.restore();
  }
  return c.toDataURL('image/png');
}

/** Variante synchrone pour une texture procédurale */
export function generateAnimatedTexture(style: TextureStyle, color: string, kind: AnimKind, frames = 8): string {
  return animateFromCanvas(generateTextureCanvas(style, color, 3), kind, frames);
}

/** Charge un dataURL en image (pour animer une texture dessinée à la main) */
export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
}

/** Découpe une bande verticale en frames (dataURLs) */
export async function splitFrames(url: string): Promise<string[]> {
  const img = await loadImage(url);
  const w = img.width, n = Math.max(1, Math.floor(img.height / w));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const { c, ctx } = makeCanvas(w, w);
    ctx.drawImage(img, 0, i * w, w, w, 0, 0, w, w);
    out.push(c.toDataURL('image/png'));
  }
  return out;
}

/** Assemble des frames en bande verticale */
export async function joinFrames(frames: string[]): Promise<string> {
  const imgs = await Promise.all(frames.map(loadImage));
  const w = imgs[0].width;
  const { c, ctx } = makeCanvas(w, w * imgs.length);
  imgs.forEach((im, i) => ctx.drawImage(im, 0, i * w, w, w));
  return c.toDataURL('image/png');
}
