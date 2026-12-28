// Ekranları, girişleri ve oyun döngüsünü birbirine bağlar.

import { DIRECTIONS, Game } from './game.js';
import { Renderer } from './renderer.js';
import { saveSettings, scores, settings } from './store.js';
import { canVibrate, playSound, unlockAudio, vibrate } from './feedback.js';

const $ = (id) => document.getElementById(id);
const SWIPE_DISTANCE = 22; // CSS pikseli
const DEATH_PAUSE = 950; // ms; sonuç ekranından önce yılan yanıp söner

const canvas = $('game');
const renderer = new Renderer(canvas);

/** @type {'ready'|'playing'|'paused'|'dying'|'over'} */
let screen = 'ready';
let game = null;
let record = false;
let deathTimer = 0;
let lastFrame = 0;

// --- Geri bildirim ----------------------------------------------------------

const sound = (name) => settings.sound && playSound(name);
const buzz = (name) => settings.vibration && vibrate(name);

function onGameEvent(type, data) {
  if (type === 'eat' || type === 'bonus') {
    renderer.addPopup(data.at, data.points);
    sound(type);
    buzz(type);
    return;
  }
  // Yılan öldü ya da alan tamamen doldu.
  record = scores.add(game.score);
  deathTimer = DEATH_PAUSE;
  sound(type === 'win' ? 'bonus' : 'die');
  buzz(type === 'win' ? 'bonus' : 'die');
  show('dying');
}

// --- Ekran akışı ------------------------------------------------------------

const MESSAGES = {
  ready: () => ['Oyna', 'Yılan oyunu. Başlamak için Oyna düğmesine bas.'],
  paused: () => ['Devam et', 'Oyun duraklatıldı.'],
  over: () => [
    'Tekrar oyna',
    `Oyun bitti. Skorun ${game.score}. ${record ? 'Yeni rekor!' : `En iyi skorun ${scores.best}.`}`,
  ],
};

function show(next) {
  screen = next;
  const running = next === 'playing' || next === 'dying';
  $('lcdButton').hidden = running;
  $('pauseLabel').textContent = next === 'paused' ? 'Devam et' : 'Duraklat';
  $('pause').disabled = next !== 'playing' && next !== 'paused';
  $('pause').classList.toggle('is-paused', next === 'paused');
  const message = MESSAGES[next]?.();
  if (message) $('lcdButton').setAttribute('aria-label', message[0]);
  $('announcer').textContent = message?.[1] ?? '';
}

function newGame() {
  game = null;
  renderer.fit();
  renderer.popups = [];
  game = new Game({
    ...renderer.gridSize(),
    walls: settings.walls,
    difficulty: settings.difficulty,
    onEvent: onGameEvent,
  });
  record = false;
  show('playing');
}

function pause() {
  if (screen === 'playing') show('paused');
}

function resume() {
  if (screen === 'paused') show('playing');
}

/** 5 tuşu, boşluk ve ekrandaki düğme: duruma göre başlat, duraklat, sürdür. */
function primaryAction() {
  if (screen === 'playing') pause();
  else if (screen === 'paused') resume();
  else if (screen !== 'dying') newGame();
}

function togglePause() {
  if (screen === 'playing') pause();
  else resume();
}

// --- Döngü ------------------------------------------------------------------

const DIFFICULTY_LABEL = { easy: 'KOLAY', normal: 'NORMAL', hard: 'ZOR' };

function frame(now) {
  requestAnimationFrame(frame);
  const ms = Math.min(now - lastFrame, 250);
  lastFrame = now;
  if (screen === 'playing') game.advance(ms);
  else if (screen === 'dying') {
    deathTimer -= ms;
    if (deathTimer <= 0) show('over');
  }
  renderer.render({
    screen,
    game,
    record,
    best: scores.best,
    info: `${settings.walls ? 'DUVARLI' : 'DUVARSIZ'} : ${DIFFICULTY_LABEL[settings.difficulty]}`,
    ms,
  });
  placeLcdButton();
}

let placedAt = '';
function placeLcdButton() {
  const box = renderer.buttonBox();
  if (!box) return;
  const css = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  if (css !== placedAt) $('lcdButton').style.cssText = placedAt = css;
}

const gameInProgress = () => ['playing', 'paused', 'dying'].includes(screen);
new ResizeObserver(() => renderer.fit(gameInProgress() ? game : null)).observe(canvas);

document.addEventListener('visibilitychange', () => document.hidden && pause());

// --- Tuş takımı -------------------------------------------------------------

const KEY_ACTIONS = {
  1: () => game?.steerUpLeft(),
  2: () => steer('up'),
  4: () => steer('left'),
  5: primaryAction,
  6: () => steer('right'),
  8: () => steer('down'),
  9: () => game?.steerDownRight(),
  0: toggleFullscreen,
  '*': newGame,
  '#': togglePause,
};
const STEERING_KEYS = ['1', '2', '4', '6', '8', '9'];

function steer(name) {
  if (screen === 'playing') game.steer(DIRECTIONS[name]);
}

function pressLook(button) {
  button.classList.add('pressed');
  const release = () => setTimeout(() => button.classList.remove('pressed'), 80);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    button.addEventListener(type, release, { once: true });
  }
}

for (const button of document.querySelectorAll('.key')) {
  const { key } = button.dataset;
  const action = KEY_ACTIONS[key];
  const steering = STEERING_KEYS.includes(key);
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pressLook(button);
    if (steering) action(); // yön tuşları parmağın kalkmasını beklemez
  });
  button.addEventListener('click', (event) => {
    const fromKeyboard = event.detail === 0;
    if (!steering || fromKeyboard) action?.();
  });
}

// Titreşim parmak değdiği anda gelir. Yakalama aşamasında dinlendiği için tuşun kendi işinden önce çalışır.
document.addEventListener(
  'pointerdown',
  ({ target }) => target.closest('.key, .softkey, .icon-button, .lcd-button') && buzz('key'),
  { capture: true },
);

const fullscreenRoot = document.documentElement;
const canFullscreen = typeof fullscreenRoot.requestFullscreen === 'function' && document.fullscreenEnabled;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone || 'Capacitor' in window;
$('fullscreenHint').hidden = !canFullscreen;
$('installHint').hidden = canFullscreen || Boolean(installed);

async function toggleFullscreen() {
  if (!canFullscreen) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await fullscreenRoot.requestFullscreen();
  } catch {
    // Tarayıcı izin vermedi; oyun aynı boyutta sürer.
  }
}

$('lcdButton').addEventListener('click', primaryAction);
$('pause').addEventListener('click', togglePause);

// --- Kaydırma ve klavye -----------------------------------------------------

let swipe = null;
const lcdArea = $('lcd');
lcdArea.addEventListener('pointerdown', (event) => {
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
lcdArea.addEventListener('pointermove', (event) => {
  if (event.pointerId !== swipe?.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
  if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? 'right' : 'left');
  else steer(dy > 0 ? 'down' : 'up');
  // Parmak kalkmadan ikinci dönüş yapılabilsin.
  swipe.x = event.clientX;
  swipe.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (swipe = null));

const ARROWS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

document.addEventListener('keydown', (event) => {
  unlockAudio();
  if (settingsOpen()) {
    if (event.key === 'Escape') closeSettings();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const direction = ARROWS[event.code];
  if (direction) {
    event.preventDefault();
    steer(direction);
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) primaryAction();
  } else if (event.key === '#' || event.key === 'Escape') togglePause();
  else if (event.key === '1' || event.key === '9') KEY_ACTIONS[event.key]();
});

for (const type of ['pointerdown', 'pointerup']) document.addEventListener(type, unlockAudio, { capture: true });
document.addEventListener('contextmenu', (event) => event.preventDefault());

// --- Ayarlar ----------------------------------------------------------------

const panel = $('settings');
const settingsOpen = () => !panel.hidden;

function openSettings() {
  pause();
  renderScores();
  panel.hidden = false;
  $('phone').inert = true;
  $('closeSettings').focus({ preventScroll: true });
}

function closeSettings() {
  disarmReset();
  panel.hidden = true;
  $('phone').inert = false;
  $('openSettings').focus({ preventScroll: true });
}

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  renderer.setTheme(settings.theme);
  $('soundLabel').textContent = settings.sound ? 'Ses açık' : 'Ses kapalı';
  $('sound').setAttribute('aria-pressed', String(settings.sound));
  $('soundSwitch').checked = settings.sound;
  $('vibrationSwitch').checked = settings.vibration && canVibrate;
  for (const [name, value] of [
    ['walls', settings.walls ? 'on' : 'off'],
    ['difficulty', settings.difficulty],
    ['theme', settings.theme],
  ]) {
    panel.querySelector(`input[name="${name}"][value="${value}"]`).checked = true;
  }
}

function changeSetting(name, value) {
  settings[name] = value;
  saveSettings();
  applySettings();
  if (game && !game.over && (name === 'walls' || name === 'difficulty')) game[name] = value;
  sound('tap');
}

const toggleSound = () => changeSetting('sound', !settings.sound);

function renderScores() {
  const list = $('scoreList');
  list.replaceChildren(
    ...scores.top.map((score) => {
      const item = document.createElement('li');
      item.textContent = score.toLocaleString('tr-TR');
      return item;
    }),
  );
  $('noScores').hidden = scores.top.length > 0;
  $('resetScores').hidden = scores.top.length === 0 && scores.best === 0;
}

let resetArmed = 0;
function disarmReset() {
  clearTimeout(resetArmed);
  resetArmed = 0;
  $('resetScores').textContent = 'Skorları sıfırla';
}

$('resetScores').addEventListener('click', () => {
  if (!resetArmed) {
    $('resetScores').textContent = 'Emin misin? Silmek için yeniden bas';
    resetArmed = setTimeout(disarmReset, 4000);
    return;
  }
  disarmReset();
  scores.reset();
  renderScores();
});

$('openSettings').addEventListener('click', openSettings);
$('closeSettings').addEventListener('click', closeSettings);
$('sound').addEventListener('click', toggleSound);
$('soundSwitch').addEventListener('change', toggleSound);
$('vibrationSwitch').addEventListener('change', (event) => {
  changeSetting('vibration', event.target.checked);
  buzz('eat');
});
panel.addEventListener('change', ({ target }) => {
  if (target.type !== 'radio') return;
  changeSetting(target.name, target.name === 'walls' ? target.value === 'on' : target.value);
});
$('vibrationSwitch').disabled = !canVibrate;
$('vibrationNote').hidden = canVibrate;

// --- Başlat -----------------------------------------------------------------

applySettings();
show('ready');
requestAnimationFrame((now) => {
  lastFrame = now;
  frame(now);
});

if (window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
