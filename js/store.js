// Cihazda saklanan ayarlar ve skorlar. Anahtarlar ilk sürümle aynıdır, eski rekorlar korunur.

const PREFIX = 'snake3310-';
const TOP_SIZE = 10;

// Gizli sekmede veya dolu depoda localStorage hata verebilir; oyun yine de çalışmalı.
function read(key) {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, value);
  } catch {
    // Saklanamadı; ayar bu oturum için geçerli kalır.
  }
}

const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

export const settings = {
  walls: read('wall') === 'death',
  difficulty: oneOf(read('difficulty'), ['easy', 'normal', 'hard'], 'normal'),
  theme: oneOf(read('theme'), ['classic', 'blue', 'amber'], 'classic'),
  sound: read('sound') !== 'off',
  vibration: read('vibration') !== 'off',
};

export function saveSettings() {
  write('wall', settings.walls ? 'death' : 'wrap');
  write('difficulty', settings.difficulty);
  write('theme', settings.theme);
  write('sound', settings.sound ? 'on' : 'off');
  write('vibration', settings.vibration ? 'on' : 'off');
}

function readTop() {
  try {
    const list = JSON.parse(read('top10') ?? '[]');
    return Array.isArray(list) ? list.filter((n) => Number.isFinite(n) && n > 0).slice(0, TOP_SIZE) : [];
  } catch {
    return [];
  }
}

export const scores = {
  best: Math.max(0, Number(read('best')) || 0),
  top: readTop(),

  /** Biten oyunun skorunu işler; yeni rekorsa true döner. */
  add(score) {
    if (score <= 0) return false;
    this.top = [...this.top, score].sort((a, b) => b - a).slice(0, TOP_SIZE);
    write('top10', JSON.stringify(this.top));
    if (score <= this.best) return false;
    this.best = score;
    write('best', String(score));
    return true;
  },

  reset() {
    this.best = 0;
    this.top = [];
    write('best', null);
    write('top10', null);
  },
};
