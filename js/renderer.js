// Oyunu ve menü ekranlarını LCD paneline çizer.

import { BONUS_LIFETIME } from './game.js';
import { Lcd, LINE_HEIGHT, textWidth } from './lcd.js';

export const THEMES = {
  classic: { screen: '#c7d5a0', ink: [38, 53, 29] },
  blue: { screen: '#a9c9d8', ink: [24, 55, 71] },
  amber: { screen: '#e0c58b', ink: [73, 53, 27] },
};

const CELL = 8; // bir oyun hücresi, LCD pikseli
const HEADER = 11; // üstteki skor satırı
const FRAME = 2; // alan çerçevesi ve iç boşluğu
const TARGET_WIDTH = 170; // panelin yaklaşık genişliği, LCD pikseli
const MIN_HEIGHT = 112;
const MIN_COLS = 12;
const MIN_ROWS = 10;
const BODY = 6; // gövde kalınlığı
const POPUP_TIME = 700;

const sprite = (rows) => rows.split('/');

const FOOD = sprite('....##../...#..../.##.###./#######./#.#####./#.#####./.#####../..#.#...');
const DIAMOND = sprite('...##.../..####../.######./########/########/.######./..####../...##...');
const DIAMOND_LIGHT = sprite('...##.../..#..#../.#....#./#......#/#......#/.#....#./..#..#../...##...');
const CROWN = sprite('#..#..#/##.#.##/#######/#######/......./#######');

// Baş sağa bakarken; öbür yönler döndürülerek bulunur.
const HEAD = {
  closed: sprite('.#####../###.###./########/########/########/########/###.###./.#####..'),
  open: sprite('.######./###.####/#####.../####..../####..../#####.../###.####/.######.'),
};
const TONGUE = [[8, 3], [8, 4], [9, 3], [9, 4], [10, 2], [10, 5]];

const step = (from, to, size) => {
  const d = to - from;
  return d > 1 ? d - size : d < -1 ? d + size : d; // kenardan geçişi komşu hücre say
};

const pad = (n) => String(n).padStart(4, '0');

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
    this.mesh = document.createElement('canvas'); // pikseller arası ince boşluklar
    this.lcd = new Lcd();
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.clock = 0;
    this.popups = [];
    this.button = null; // ekrandaki düğmenin yeri, LCD pikseli
    this.setTheme('classic');
  }

  setTheme(name) {
    this.theme = THEMES[name] ?? THEMES.classic;
    this.lcd.setInkColor(this.theme.ink);
    this.drawMesh();
  }

  /**
   * Paneli kanvasın boyutuna oturtur.
   * @param {Game|null} game Süren oyun varsa alan boyutu korunur, yalnızca ölçek değişir.
   */
  fit(game) {
    const box = this.canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 3);
    const width = Math.max(1, Math.round(box.width * density));
    const height = Math.max(1, Math.round(box.height * density));
    let dot = Math.min(Math.round(width / TARGET_WIDTH), Math.floor(height / MIN_HEIGHT));
    if (game) {
      const field = this.panelSize(game.cols, game.rows);
      dot = Math.min(Math.floor(width / field.width), Math.floor(height / field.height));
    }
    dot = Math.max(1, dot);

    this.canvas.width = width;
    this.canvas.height = height;
    this.density = density;
    this.dot = dot;
    this.lcd.resize(Math.floor(width / dot), Math.floor(height / dot));
    this.lcd.setInkColor(this.theme.ink);
    this.left = Math.floor((width - this.lcd.width * dot) / 2);
    this.top = Math.floor((height - this.lcd.height * dot) / 2);
    this.drawMesh();
  }

  panelSize(cols, rows) {
    return { width: cols * CELL + FRAME * 2, height: rows * CELL + FRAME * 2 + HEADER };
  }

  /** Ekranı dolduran alanın hücre sayısı. */
  gridSize() {
    return {
      cols: Math.max(MIN_COLS, Math.floor((this.lcd.width - FRAME * 2) / CELL)),
      rows: Math.max(MIN_ROWS, Math.floor((this.lcd.height - FRAME * 2 - HEADER) / CELL)),
    };
  }

  /** Ekrandaki düğmenin kanvas içindeki yeri, CSS pikseli. */
  buttonBox() {
    if (!this.button) return null;
    const toCss = (value, offset = 0) => (value * this.dot + offset) / this.density;
    const { x, y, width, height } = this.button;
    return { left: toCss(x, this.left), top: toCss(y, this.top), width: toCss(width), height: toCss(height) };
  }

  addPopup(cell, points) {
    this.popups.push({ cell, text: `+${points}`, age: 0 });
  }

  /** @param {{screen:string, game:Game, best:number, record:boolean, info:string, ms:number}} view */
  render(view) {
    this.clock += view.ms;
    this.button = null;
    this.lcd.clear();
    if (view.screen === 'ready') this.drawTitle(view);
    else if (view.screen === 'over') this.drawResult(view);
    else {
      this.drawHeader(view);
      this.drawField(view);
      if (view.screen === 'paused') this.drawPause();
    }
    if (this.lcd.settle(view.ms, this.reducedMotion.matches)) this.present();
  }

  // --- Oyun alanı ---------------------------------------------------------

  drawHeader({ game, best }) {
    const { lcd } = this;
    lcd.text(pad(game.score), 2, 1);
    const bestText = pad(Math.max(best, game.score));
    const x = lcd.width - 2 - textWidth(bestText);
    lcd.text(bestText, x, 1);
    lcd.shape(CROWN, x - 10, 1);

    if (game.bonus) {
      const barWidth = 34;
      const barX = Math.round((lcd.width - barWidth) / 2);
      lcd.frame(barX, 2, barWidth, 5);
      lcd.rect(barX, 2, Math.ceil((barWidth * game.bonusLeft) / BONUS_LIFETIME), 5);
    }
  }

  drawField({ game, screen, ms }) {
    const { lcd } = this;
    const field = this.panelSize(game.cols, game.rows);
    const x = Math.floor((lcd.width - field.width) / 2);
    const y = HEADER + Math.floor((lcd.height - field.height) / 2);
    this.field = { x: x + FRAME, y: y + FRAME, width: game.cols * CELL, height: game.rows * CELL };
    this.drawBorder(x, y, field.width, field.height - HEADER, game.walls);

    // Puan yazıları en altta: yılanı ve yemi kapatmaz.
    if (screen === 'playing') this.drawPopups(ms);

    const { food, bonus } = game;
    if (food) this.stamp(FOOD, food.x * CELL, food.y * CELL);
    if (bonus) {
      const blink = this.clock % (game.bonusLeft < 1500 ? 180 : 360) < (game.bonusLeft < 1500 ? 90 : 180);
      this.stamp(blink ? DIAMOND_LIGHT : DIAMOND, bonus.x * CELL, bonus.y * CELL);
    }

    const blinkedOff = screen === 'dying' && this.clock % 240 < 100;
    if (!blinkedOff) this.drawSnake(game);
  }

  /** Duvarlı modda düz, geçişli modda kesik çizgi. */
  drawBorder(x, y, width, height, solid) {
    const { lcd } = this;
    if (solid) {
      lcd.frame(x, y, width, height);
      return;
    }
    for (let i = 0; i < width; i++) if (i % 4 < 2) [y, y + height - 1].forEach((j) => lcd.pixel(x + i, j));
    for (let j = 0; j < height; j++) if (j % 4 < 2) [x, x + width - 1].forEach((i) => lcd.pixel(i, y + j));
  }

  /** Alan içi piksel; kenardan taşan kısım karşı kenarda görünür. */
  fieldPixel(x, y, on = 1) {
    const { field } = this;
    const px = ((x % field.width) + field.width) % field.width;
    const py = ((y % field.height) + field.height) % field.height;
    this.lcd.pixel(field.x + px, field.y + py, on);
  }

  stamp(rows, x, y) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') this.fieldPixel(x + i, y + j);
    });
  }

  drawSnake(game) {
    const { snake, vacated, dir, cols, rows, progress } = game;

    // Gövdenin orta çizgisi: baş ve kuyruk hücreler arasında kayar.
    const points = [];
    let at = { x: snake[1].x * CELL, y: snake[1].y * CELL };
    points.push({
      x: at.x + step(snake[1].x, snake[0].x, cols) * CELL * progress,
      y: at.y + step(snake[1].y, snake[0].y, rows) * CELL * progress,
    });
    points.push(at);
    const next = (from, to, amount = 1) => ({
      x: at.x + step(from.x, to.x, cols) * CELL * amount,
      y: at.y + step(from.y, to.y, rows) * CELL * amount,
    });
    for (let i = 2; i < snake.length; i++) {
      at = next(snake[i - 1], snake[i]);
      points.push(at);
    }
    if (vacated) points.push(next(snake.at(-1), vacated, 1 - progress));

    this.drawBody(points, (x, y, on) => this.fieldPixel(x, y, on));

    for (const cell of game.swallowed) {
      if (cell !== snake[0]) this.drawSwallowed(cell);
    }

    const near = (cell) =>
      cell && Math.abs(step(snake[0].x, cell.x, cols)) + Math.abs(step(snake[0].y, cell.y, rows)) <= 2;
    const justAte = game.swallowed.includes(snake[0]) && progress < 0.6;
    const mouthOpen = !game.over && (justAte || near(game.food) || near(game.bonus));
    this.drawHead(points[0], dir, mouthOpen, (x, y, on) => this.fieldPixel(x, y, on));
  }

  /** Orta çizgi boyunca yuvarlak köşeli, kuyruğa doğru incelen, pullu gövde. */
  drawBody(points, plot) {
    const line = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const length = Math.round(Math.abs(b.x - a.x) + Math.abs(b.y - a.y));
      const dx = Math.sign(b.x - a.x);
      const dy = Math.sign(b.y - a.y);
      for (let k = 0; k < length; k++) line.push([Math.round(a.x + dx * k), Math.round(a.y + dy * k), dx, dy]);
    }
    const last = line.length - 1;
    line.forEach(([x, y], i) => {
      const left = last - i;
      const size = left < 3 ? 2 : left < 8 ? 4 : BODY;
      const from = (CELL - size) / 2;
      for (let j = 0; j < size; j++) {
        for (let k = 0; k < size; k++) {
          const corner = size === BODY && (j === 0 || j === size - 1) && (k === 0 || k === size - 1);
          if (!corner) plot(x + from + k, y + from + j, 1);
        }
      }
    });
    // Pullar başa göre sabit durur, yılanla birlikte akar.
    for (let i = 10; i < last - 6; i += 5) {
      const [x, y, dx, dy] = line[i];
      const side = (i / 5) % 2 ? 1 : -1;
      const cx = x + CELL / 2 + (dy ? side : 0);
      const cy = y + CELL / 2 + (dx ? side : 0);
      plot(cx, cy, 0);
      plot(cx - 1, cy, 0);
      plot(cx, cy - 1, 0);
      plot(cx - 1, cy - 1, 0);
    }
  }

  drawSwallowed(cell) {
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) {
        const corner = (j === 0 || j === CELL - 1) && (i === 0 || i === CELL - 1);
        const core = j > 2 && j < 5 && i > 2 && i < 5;
        if (!corner) this.fieldPixel(cell.x * CELL + i, cell.y * CELL + j, core ? 0 : 1);
      }
    }
  }

  drawHead(at, dir, mouthOpen, plot) {
    const x0 = Math.round(at.x);
    const y0 = Math.round(at.y);
    const turn = (i, j) => {
      if (dir.x === 1) return [i, j];
      if (dir.x === -1) return [CELL - 1 - i, j];
      if (dir.y === 1) return [j, i];
      return [j, CELL - 1 - i];
    };
    const put = (i, j, on) => {
      const [x, y] = turn(i, j);
      plot(x0 + x, y0 + y, on);
    };
    (mouthOpen ? HEAD.open : HEAD.closed).forEach((row, j) => {
      for (let i = 0; i < CELL; i++) {
        // Baştaki boşluklar (göz, ağız) altındaki gövdeyi de siler.
        if (row[i] === '#') put(i, j, 1);
        else if (i > 1) put(i, j, 0);
      }
    });
    if (!mouthOpen && this.clock % 2600 < 260) TONGUE.forEach(([i, j]) => put(i, j, 1));
  }

  drawPopups(ms) {
    if (this.reducedMotion.matches) {
      this.popups = [];
      return;
    }
    const { lcd, field } = this;
    this.popups = this.popups.filter((popup) => popup.age < POPUP_TIME);
    for (const popup of this.popups) {
      popup.age += ms;
      const width = popup.text.length * 4 - 1;
      const x = Math.min(field.x + field.width - width - 1, field.x + popup.cell.x * CELL);
      const y = Math.max(field.y + 1, field.y + popup.cell.y * CELL - 7 - Math.round(popup.age / 110));
      lcd.tinyText(popup.text, x, y);
    }
  }

  // --- Menü ekranları -----------------------------------------------------

  drawTitle({ info, best }) {
    const { lcd } = this;
    const title = 'YILAN';
    const scale = Math.max(2, Math.min(4, Math.floor((lcd.width - 44) / textWidth(title))));
    const titleHeight = LINE_HEIGHT * scale;
    const loopHeight = titleHeight + 34;
    const showBest = lcd.height > loopHeight + 70;
    const content = loopHeight + 8 + (showBest ? 14 : 0) + LINE_HEIGHT + 10 + 17;
    let y = Math.max(1, Math.floor((lcd.height - content) / 2));

    lcd.textCentered(title, y + 17, { scale });
    this.drawParade(y, textWidth(title, scale) + 38, loopHeight);
    y += loopHeight + 8;
    if (showBest) {
      this.drawBest(best, y);
      y += 14;
    }
    lcd.textCentered(info, y);
    this.drawButton('OYNA', y + LINE_HEIGHT + 10);
  }

  /** Başlığın çevresinde dolanan yılan. */
  drawParade(top, width, height) {
    const left = Math.round((this.lcd.width - width) / 2);
    const w = width - CELL;
    const h = height - CELL;
    const total = 2 * (w + h);
    const position = this.reducedMotion.matches ? w - 10 : (this.clock * 0.05) % total;
    const place = (distance) => {
      const d = ((distance % total) + total) % total;
      if (d < w) return { x: left + d, y: top, dir: { x: 1, y: 0 } };
      if (d < w + h) return { x: left + w, y: top + d - w, dir: { x: 0, y: 1 } };
      if (d < 2 * w + h) return { x: left + w - (d - w - h), y: top + h, dir: { x: -1, y: 0 } };
      return { x: left, y: top + h - (d - 2 * w - h), dir: { x: 0, y: -1 } };
    };
    const plot = (x, y, on) => this.lcd.pixel(x, y, on);
    const head = Math.round(position);
    const length = Math.round(total * 0.45);
    const points = [place(head)];
    // Köşeler ayrı nokta olmalı ki gövde çizgisi düz parçalardan oluşsun.
    const corners = [0, w, w + h, 2 * w + h].flatMap((c) => [c, c - total]);
    corners
      .filter((c) => c < head && c > head - length)
      .sort((a, b) => b - a)
      .forEach((c) => points.push(place(c)));
    points.push(place(head - length));
    this.drawBody(points, plot);
    this.drawHead(points[0], points[0].dir, false, plot);
  }

  drawPause() {
    const { lcd } = this;
    const title = 'DURAKLATILDI';
    const width = textWidth(title) + 28;
    const height = 54;
    const x = Math.round((lcd.width - width) / 2);
    const y = Math.round((lcd.height - height) / 2);
    lcd.rect(x - 2, y - 2, width + 4, height + 4, 0);
    lcd.frame(x, y, width, height);
    lcd.textCentered(title, y + 11);
    this.drawButton('DEVAM ET', y + 27);
  }

  drawResult({ game, best, record }) {
    const { lcd } = this;
    const title = game.food ? 'OYUN BİTTİ' : 'TEBRİKLER!';
    const score = String(game.score);
    const titleScale = lcd.height > 150 && textWidth(title, 2) < lcd.width - 12 ? 2 : 1;
    const content = LINE_HEIGHT * titleScale + 14 + LINE_HEIGHT * 4 + 14 + LINE_HEIGHT + 14 + 17;
    let y = Math.max(6, Math.floor((lcd.height - content) / 2));
    lcd.textCentered(title, y, { scale: titleScale });
    y += LINE_HEIGHT * titleScale + 14;
    lcd.textCentered(score, y, { scale: 4 });
    y += LINE_HEIGHT * 4 + 14;
    if (!record) this.drawBest(best, y);
    else if (this.reducedMotion.matches || this.clock % 700 < 480) lcd.textCentered('YENİ REKOR!', y);
    this.drawButton('TEKRAR OYNA', y + LINE_HEIGHT + 14);
  }

  drawBest(best, y) {
    const text = `EN İYİ ${pad(best)}`;
    const x = Math.round((this.lcd.width - textWidth(text) - 11) / 2);
    this.lcd.shape(CROWN, x, y);
    this.lcd.text(text, x + 11, y);
  }

  drawButton(label, y) {
    const { lcd } = this;
    const width = textWidth(label) + 24;
    const height = 17;
    const x = Math.round((lcd.width - width) / 2);
    lcd.rect(x, y, width, height);
    for (const i of [x, x + width - 1]) for (const j of [y, y + height - 1]) lcd.pixel(i, j, 0);
    lcd.textCentered(label, y + 5, { on: 0 });
    this.button = { x, y, width, height };
  }

  // --- Panelin ekrana basılması -------------------------------------------

  drawMesh() {
    if (!this.dot) return;
    const { mesh, dot } = this;
    mesh.width = this.canvas.width;
    mesh.height = this.canvas.height;
    if (dot < 3) return; // çok küçük piksellerde aralık çamur gibi görünür
    const context = mesh.getContext('2d');
    context.fillStyle = this.theme.screen;
    context.globalAlpha = 0.42;
    for (let x = this.left; x <= mesh.width; x += dot) context.fillRect(x, 0, 1, mesh.height);
    for (let y = this.top; y <= mesh.height; y += dot) context.fillRect(0, y, mesh.width, 1);
  }

  present() {
    const { context, canvas, lcd, dot, left, top } = this;
    const width = lcd.width * dot;
    const height = lcd.height * dot;
    const shadow = Math.max(1, Math.round(dot * 0.55));
    context.fillStyle = this.theme.screen;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.globalAlpha = 0.16;
    context.drawImage(lcd.bitmap, left + shadow, top + shadow, width, height);
    context.globalAlpha = 1;
    context.drawImage(lcd.bitmap, left, top, width, height);
    context.drawImage(this.mesh, 0, 0);
  }
}
