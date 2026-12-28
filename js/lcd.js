// Düşük çözünürlüklü, tek mürekkepli LCD paneli: piksel, yazı ve şekil çizer.

const glyph = (rows) => rows.split('/');

// 5×7 büyük harf yazı tipi. Türkçe işaretler aşağıda ayrıca eklenir.
const FONT = {
  A: glyph('.###./#...#/#...#/#####/#...#/#...#/#...#'),
  B: glyph('####./#...#/#...#/####./#...#/#...#/####.'),
  C: glyph('.###./#...#/#..../#..../#..../#...#/.###.'),
  D: glyph('####./#...#/#...#/#...#/#...#/#...#/####.'),
  E: glyph('#####/#..../#..../####./#..../#..../#####'),
  F: glyph('#####/#..../#..../####./#..../#..../#....'),
  G: glyph('.###./#...#/#..../#.###/#...#/#...#/.####'),
  H: glyph('#...#/#...#/#...#/#####/#...#/#...#/#...#'),
  I: glyph('###/.#./.#./.#./.#./.#./###'),
  J: glyph('..###/...#./...#./...#./...#./#..#./.##..'),
  K: glyph('#...#/#..#./#.#../##.../#.#../#..#./#...#'),
  L: glyph('#..../#..../#..../#..../#..../#..../#####'),
  M: glyph('#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#'),
  N: glyph('#...#/##..#/##..#/#.#.#/#..##/#..##/#...#'),
  O: glyph('.###./#...#/#...#/#...#/#...#/#...#/.###.'),
  P: glyph('####./#...#/#...#/####./#..../#..../#....'),
  R: glyph('####./#...#/#...#/####./#.#../#..#./#...#'),
  S: glyph('.####/#..../#..../.###./....#/....#/####.'),
  T: glyph('#####/..#../..#../..#../..#../..#../..#..'),
  U: glyph('#...#/#...#/#...#/#...#/#...#/#...#/.###.'),
  V: glyph('#...#/#...#/#...#/#...#/#...#/.#.#./..#..'),
  Y: glyph('#...#/#...#/.#.#./..#../..#../..#../..#..'),
  Z: glyph('#####/....#/...#./..#../.#.../#..../#####'),
  0: glyph('.###./#...#/#...#/#...#/#...#/#...#/.###.'),
  1: glyph('..#../.##../..#../..#../..#../..#../.###.'),
  2: glyph('.###./#...#/....#/...#./..#../.#.../#####'),
  3: glyph('#####/...#./..#../...#./....#/#...#/.###.'),
  4: glyph('...#./..##./.#.#./#..#./#####/...#./...#.'),
  5: glyph('#####/#..../####./....#/....#/#...#/.###.'),
  6: glyph('..##./.#.../#..../####./#...#/#...#/.###.'),
  7: glyph('#####/....#/...#./..#../.#.../.#.../.#...'),
  8: glyph('.###./#...#/#...#/.###./#...#/#...#/.###.'),
  9: glyph('.###./#...#/#...#/.####/....#/...#./.##..'),
  ':': glyph('./#/#/./#/#/.'),
  '!': glyph('#/#/#/#/#/./#'),
  '+': glyph('...../..#../..#../#####/..#../..#../.....'),
  ' ': glyph('.../.../.../.../.../.../...'),
};

const DOTS = { y: -2, rows: glyph('.#.#.') };
const BREVE = { y: -3, rows: glyph('.#.#./..#..') };
const CEDILLA = { y: 7, rows: glyph('..#../.##..') };
const ACCENTED = {
  Ç: ['C', CEDILLA],
  Ş: ['S', CEDILLA],
  Ğ: ['G', BREVE],
  Ö: ['O', DOTS],
  Ü: ['U', DOTS],
  İ: ['I', { y: -2, rows: glyph('.#.') }],
};

const TINY_DIGITS = {
  '+': glyph('.../.#./###/.#./...'),
  0: glyph('###/#.#/#.#/#.#/###'),
  1: glyph('.#./##./.#./.#./###'),
  5: glyph('###/#../###/..#/###'),
};

export const LINE_HEIGHT = 7;

const lookup = (char) => {
  const [base, mark] = ACCENTED[char] ?? [char];
  return { rows: FONT[base] ?? FONT[' '], mark };
};

export function textWidth(text, scale = 1) {
  let width = 0;
  for (const char of text) width += lookup(char).rows[0].length + 1;
  return (width - 1) * scale;
}

export class Lcd {
  constructor() {
    this.bitmap = document.createElement('canvas');
    this.resize(1, 1);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.ink = new Uint8Array(width * height); // istenen görüntü (0/1)
    this.level = new Uint8Array(width * height); // ekranda görünen koyuluk (0–255)
    this.bitmap.width = width;
    this.bitmap.height = height;
    this.context = this.bitmap.getContext('2d');
    this.image = this.context.createImageData(width, height);
    this.stale = true; // panel baştan basılmalı
  }

  setInkColor([r, g, b]) {
    const { data } = this.image;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    this.stale = true;
  }

  clear() {
    this.ink.fill(0);
  }

  pixel(x, y, on = 1) {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.ink[y * this.width + x] = on;
  }

  rect(x, y, width, height, on = 1) {
    for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) this.pixel(i, j, on);
  }

  frame(x, y, width, height) {
    this.rect(x, y, width, 1);
    this.rect(x, y + height - 1, width, 1);
    this.rect(x, y, 1, height);
    this.rect(x + width - 1, y, 1, height);
  }

  shape(rows, x, y, scale = 1, on = 1) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#') this.rect(x + i * scale, y + j * scale, scale, scale, on);
      }
    });
  }

  text(text, x, y, { scale = 1, on = 1 } = {}) {
    for (const char of text) {
      const { rows, mark } = lookup(char);
      this.shape(rows, x, y, scale, on);
      if (mark) this.shape(mark.rows, x, y + mark.y * scale, scale, on);
      x += (rows[0].length + 1) * scale;
    }
  }

  textCentered(text, y, options = {}) {
    this.text(text, Math.round((this.width - textWidth(text, options.scale)) / 2), y, options);
  }

  tinyText(text, x, y) {
    for (const char of text) {
      this.shape(TINY_DIGITS[char], x, y);
      x += 4;
    }
  }

  /**
   * Görünen koyuluğu istenen görüntüye yaklaştırır; eski LCD'lerdeki hafif iz böyle oluşur.
   * Görüntü değiştiyse true döner.
   */
  settle(ms, instant = false) {
    const { ink, level, image } = this;
    const fadeIn = instant ? 255 : Math.max(1, ms * 9);
    const fadeOut = instant ? 255 : Math.max(1, ms * 3.2);
    let changed = this.stale;
    this.stale = false;
    for (let i = 0; i < ink.length; i++) {
      const now = level[i];
      const next = ink[i] ? Math.min(255, now + fadeIn) : Math.max(0, now - fadeOut);
      if (next !== now) {
        level[i] = next;
        image.data[i * 4 + 3] = level[i];
        changed = true;
      }
    }
    if (changed) this.context.putImageData(image, 0, 0);
    return changed;
  }
}
