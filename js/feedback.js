// Ses ve titreşim.

const MASTER_VOLUME = 0.05;

// [frekans (Hz), başlangıç (sn), süre (sn)]
const SOUNDS = {
  eat: [[660, 0, 0.05], [990, 0.05, 0.07]],
  bonus: [[784, 0, 0.06], [988, 0.06, 0.06], [1319, 0.12, 0.14]],
  die: [[330, 0, 0.12], [247, 0.12, 0.12], [165, 0.24, 0.3]],
  tap: [[560, 0, 0.035]],
};

let audio = null; // tek bir AudioContext, ilk dokunuşta açılır
let output = null;

/** iOS sesi yalnızca kullanıcı dokunuşuyla başlatır; her dokunuşta çağrılabilir. */
export function unlockAudio() {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      const soften = audio.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 3600;
      output = audio.createGain();
      output.gain.value = MASTER_VOLUME;
      soften.connect(audio.destination);
      output.connect(soften);
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

export function playSound(name) {
  if (audio?.state !== 'running') return;
  for (const [frequency, delay, length] of SOUNDS[name]) {
    const start = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    tone.type = 'square';
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(1, start + 0.004);
    envelope.gain.setValueAtTime(1, start + length * 0.6);
    envelope.gain.linearRampToValueAtTime(0, start + length);
    tone.connect(envelope).connect(output);
    tone.start(start);
    tone.stop(start + length);
  }
}

// iPhone tarayıcısında titreşim yoktur; iOS paketinde telefonun dokunuş motoru Capacitor üzerinden çalışır.
// quiet: bu süre içinde tuş titreşimi atlanır ki oyunun kendi titreşimi yarıda kesilmesin.
const VIBRATIONS = {
  key: { ms: 8, native: ['impact', { style: 'LIGHT' }], quiet: 0 },
  eat: { ms: 18, native: ['impact', { style: 'MEDIUM' }], quiet: 60 },
  bonus: { ms: 45, native: ['notification', { type: 'SUCCESS' }], quiet: 250 },
  die: { ms: 100, native: ['notification', { type: 'ERROR' }], quiet: 400 },
};

const nativeHaptics = Boolean(window.Capacitor?.PluginHeaders?.some(({ name }) => name === 'Haptics'));

export const canVibrate = nativeHaptics || typeof navigator.vibrate === 'function';

let quietUntil = 0;

export function vibrate(name) {
  const { ms, native, quiet } = VIBRATIONS[name];
  const now = performance.now();
  if (name === 'key' && now < quietUntil) return;
  quietUntil = Math.max(quietUntil, now + quiet);
  if (nativeHaptics) window.Capacitor.nativePromise('Haptics', ...native).catch(() => {});
  else if (canVibrate) navigator.vibrate(ms);
}
