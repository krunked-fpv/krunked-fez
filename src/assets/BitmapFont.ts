// ============================================================================
// krunked FEZ — Crisp 5x7 Pixel Bitmap Font, Zuish Block Glyphs & Tetrominoes
// Deterministic, zero anti-aliasing blur, Node-safe metadata & Canvas2D renderer.
// ============================================================================

import type { CodeInput } from '../contracts/index.ts';

export interface BitmapFontMetrics {
  glyphWidth: number;
  glyphHeight: number;
  letterSpacing: number;
  lineHeight: number;
  latinGlyphCount: number;
  zuishGlyphCount: number;
  tetrominoGlyphCount: number;
}

export interface PixelTextOptions {
  scale?: number;
  color?: string;
  shadowColor?: string;
  letterSpacing?: number;
  align?: 'left' | 'center' | 'right';
}

// 5x7 crisp bitmap glyphs (each string row is 5 pixels wide, '#' = lit)
export const PIXEL_FONT_BITMAPS: Readonly<Record<string, readonly string[]>> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..##.', '..##.'],
  ',': ['.....', '.....', '.....', '.....', '..##.', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  ':': ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  '%': ['##..#', '##.#.', '..#..', '..#..', '.#.##', '#..##', '.....'],
  '#': ['.#.#.', '#####', '.#.#.', '.#.#.', '#####', '.#.#.', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
};

// 5x5 Zuish / Krunked geometric square block glyphs (iconic FEZ stone-carving vibe)
export const ZUISH_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ['#####', '#...#', '#.#.#', '#...#', '#####'],
  B: ['#####', '#...#', '#...#', '##.##', '#####'],
  C: ['#####', '#....', '#.###', '#....', '#####'],
  D: ['#####', '#...#', '###.#', '#...#', '#####'],
  E: ['#####', '#...#', '#.###', '#...#', '#####'],
  F: ['#####', '#...#', '#....', '#.###', '#####'],
  G: ['##.##', '#...#', '#...#', '#...#', '#####'],
  H: ['#####', '#...#', '#...#', '#...#', '##.##'],
  I: ['#####', '#.#.#', '#.#.#', '#...#', '#####'],
  J: ['#####', '#...#', '###.#', '#.#.#', '#####'],
  K: ['#####', '#.#.#', '###.#', '#...#', '#####'],
  L: ['#####', '#...#', '#.###', '#.#.#', '#####'],
  M: ['##.##', '#...#', '#.#.#', '#...#', '#####'],
  N: ['#####', '#...#', '#.#.#', '#...#', '##.##'],
  O: ['#####', '#...#', '#...#', '#...#', '#####'],
  P: ['#####', '#.##.', '#...#', '#...#', '#####'],
  Q: ['#####', '#...#', '#...#', '.##.#', '#####'],
  R: ['#####', '#.#.#', '#...#', '#.#.#', '#####'],
  S: ['#####', '.#..#', '#...#', '#..#.', '#####'],
  T: ['#####', '#...#', '.###.', '#...#', '#####'],
  U: ['#####', '#.#.#', '#...#', '#...#', '##.##'],
  V: ['##.##', '#...#', '#...#', '#.#.#', '#####'],
  W: ['#####', '#...#', '#.#.#', '#.#.#', '#####'],
  X: ['#####', '#.#.#', '..#..', '#.#.#', '#####'],
  Y: ['#####', '#.#.#', '#.#.#', '..#..', '#####'],
  Z: ['#####', '#..##', '#.#.#', '##..#', '#####'],
};

// 4x4 iconic Tetromino code input glyphs for puzzles & UI prompts
export const TETROMINO_GLYPHS: Readonly<Record<CodeInput, readonly string[]>> = {
  None: ['....', '....', '....', '....'],
  Up: ['.#..', '###.', '....', '....'],
  Down: ['###.', '.#..', '....', '....'],
  Left: ['.#..', '##..', '.#..', '....'],
  Right: ['.#..', '.##.', '.#..', '....'],
  SpinLeft: ['##..', '.##.', '....', '....'],
  SpinRight: ['.##.', '##..', '....', '....'],
  Jump: ['##..', '##..', '....', '....'],
};

export const GLYPH_METRICS: BitmapFontMetrics = {
  glyphWidth: 5,
  glyphHeight: 7,
  letterSpacing: 1,
  lineHeight: 9,
  latinGlyphCount: Object.keys(PIXEL_FONT_BITMAPS).length,
  zuishGlyphCount: Object.keys(ZUISH_GLYPHS).length,
  tetrominoGlyphCount: Object.keys(TETROMINO_GLYPHS).length,
};

export function measurePixelText(text: string, scale = 2, letterSpacing = 1): { width: number; height: number } {
  const lines = text.toUpperCase().split('\n');
  let maxCols = 0;
  for (const line of lines) {
    maxCols = Math.max(maxCols, line.length);
  }
  const width = maxCols > 0 ? (maxCols * (5 + letterSpacing) - letterSpacing) * scale : 0;
  const height = lines.length * 7 * scale + Math.max(0, lines.length - 1) * 2 * scale;
  return { width, height };
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: PixelTextOptions = {},
): void {
  const scale = Math.max(1, Math.round(opts.scale ?? 2));
  const spacing = opts.letterSpacing ?? 1;
  const color = opts.color ?? '#f4f1e8';
  const shadow = opts.shadowColor;
  const align = opts.align ?? 'left';
  const lines = text.toUpperCase().split('\n');

  ctx.imageSmoothingEnabled = false;

  lines.forEach((line, lineIdx) => {
    const lineWidth = line.length > 0 ? (line.length * (5 + spacing) - spacing) * scale : 0;
    let startX = Math.round(x);
    if (align === 'center') startX = Math.round(x - lineWidth / 2);
    else if (align === 'right') startX = Math.round(x - lineWidth);
    const startY = Math.round(y + lineIdx * (7 + 2) * scale);

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const bitmap = PIXEL_FONT_BITMAPS[ch] ?? PIXEL_FONT_BITMAPS[' '];
      const gx = startX + i * (5 + spacing) * scale;
      for (let row = 0; row < bitmap.length; row++) {
        const lineStr = bitmap[row];
        for (let col = 0; col < lineStr.length; col++) {
          if (lineStr[col] !== '#') continue;
          const px = gx + col * scale;
          const py = startY + row * scale;
          if (shadow) {
            ctx.fillStyle = shadow;
            ctx.fillRect(px + scale, py + scale, scale, scale);
          }
          ctx.fillStyle = color;
          ctx.fillRect(px, py, scale, scale);
        }
      }
    }
  });
}

export function renderPixelTextToCanvas(
  text: string,
  opts: PixelTextOptions = {},
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const scale = Math.max(1, Math.round(opts.scale ?? 2));
  const spacing = opts.letterSpacing ?? 1;
  const { width, height } = measurePixelText(text, scale, spacing);
  const pad = opts.shadowColor ? scale : 0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width + pad);
  canvas.height = Math.max(1, height + pad);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawPixelText(ctx, text, 0, 0, { ...opts, align: 'left' });
  }
  return canvas;
}

export function drawZuishColumn(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  pixelScale = 2,
  color = '#ffbe24',
): void {
  const clean = text.toUpperCase().replace(/[^A-Z]/g, '');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = color;
  const stepY = 7 * pixelScale;

  for (let idx = 0; idx < clean.length; idx++) {
    const glyph = ZUISH_GLYPHS[clean[idx]] ?? ZUISH_GLYPHS['O'];
    const gy = Math.round(y + idx * stepY);
    for (let r = 0; r < glyph.length; r++) {
      for (let c = 0; c < glyph[r].length; c++) {
        if (glyph[r][c] === '#') {
          ctx.fillRect(Math.round(x + c * pixelScale), gy + r * pixelScale, pixelScale, pixelScale);
        }
      }
    }
  }
}

export function drawTetrominoGlyph(
  ctx: CanvasRenderingContext2D,
  code: CodeInput,
  x: number,
  y: number,
  cellSize = 4,
  color = '#38f2ff',
): void {
  const glyph = TETROMINO_GLYPHS[code] ?? TETROMINO_GLYPHS.None;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = color;
  for (let r = 0; r < glyph.length; r++) {
    for (let c = 0; c < glyph[r].length; c++) {
      if (glyph[r][c] === '#') {
        ctx.fillRect(
          Math.round(x + c * cellSize),
          Math.round(y + r * cellSize),
          Math.max(1, cellSize - 1),
          Math.max(1, cellSize - 1),
        );
      }
    }
  }
}
