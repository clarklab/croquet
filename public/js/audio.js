// Synthesised audio: mallet "tock", ball "clack", hoop iron "ting", applause, birdsong, music.
let ctx = null, master, sfxBus, musicBus, ambBus, noiseBuf;
let settings = { sfx: 0.9, music: 0.55 };
let musicTimer = null, musicStep = 0, nextNoteTime = 0, currentSong = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  comp.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = settings.sfx; sfxBus.connect(comp);
  musicBus = ctx.createGain(); musicBus.gain.value = settings.music * 0.5; musicBus.connect(comp);
  ambBus = ctx.createGain(); ambBus.gain.value = settings.sfx * 0.5; ambBus.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
}

export function setVolumes(sfx, music) {
  settings.sfx = sfx; settings.music = music;
  if (!ctx) return;
  sfxBus.gain.value = sfx;
  ambBus.gain.value = sfx * 0.5;
  musicBus.gain.value = music * 0.5;
}

function noise(t, dur, freq, q, gain, type = 'bandpass', bus = sfxBus) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(bus);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
}

function tone(t, freq, dur, gain, type = 'sine', bus = sfxBus, attack = 0.002, slide = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  mallet(power = 0.5) {
    if (!ctx) return; const t = ctx.currentTime;
    const v = 0.25 + power * 0.75;
    // hard wooden knock: short pitched body + click
    tone(t, 520 + power * 160, 0.09, 0.55 * v, 'triangle', sfxBus, 0.001, 0.6);
    tone(t, 1250 + power * 200, 0.05, 0.3 * v, 'sine');
    noise(t, 0.04, 2400, 1.5, 0.6 * v);
    noise(t, 0.12, 380, 2, 0.25 * v);
  },
  clack(speed = 1) {
    if (!ctx) return; const t = ctx.currentTime;
    const v = Math.min(1, 0.15 + speed / 4);
    tone(t, 1900 + Math.random() * 300, 0.06, 0.45 * v, 'sine');
    tone(t, 3100, 0.035, 0.25 * v, 'triangle');
    noise(t, 0.03, 3500, 2, 0.7 * v);
  },
  iron(speed = 1) {
    if (!ctx) return; const t = ctx.currentTime;
    const v = Math.min(1, 0.12 + speed / 3);
    [[1180, 0.5], [2950, 0.35], [4720, 0.25], [6400, 0.15]].forEach(([f, d], i) => tone(t, f * (1 + (Math.random() - 0.5) * 0.02), d * (0.5 + v), 0.18 * v / (i + 1), 'sine'));
    noise(t, 0.02, 5000, 2, 0.3 * v);
  },
  peg(speed = 1) {
    if (!ctx) return; const t = ctx.currentTime;
    const v = Math.min(1, 0.15 + speed / 3);
    tone(t, 330, 0.18, 0.5 * v, 'triangle', sfxBus, 0.001, 0.8);
    noise(t, 0.05, 1200, 2, 0.4 * v);
  },
  thud() { if (!ctx) return; const t = ctx.currentTime; tone(t, 120, 0.12, 0.3, 'sine'); noise(t, 0.06, 600, 1, 0.2); },
  hoopRun() {
    if (!ctx) return; const t = ctx.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, f, 0.5, 0.18, 'square', sfxBus, 0.005));
    [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.07, f * 2, 0.3, 0.06, 'sine', sfxBus, 0.005));
  },
  roquet() {
    if (!ctx) return; const t = ctx.currentTime;
    [523, 659, 784].forEach((f, i) => tone(t + i * 0.05, f, 0.25, 0.15, 'square'));
  },
  bad() {
    if (!ctx) return; const t = ctx.currentTime;
    tone(t, 330, 0.35, 0.15, 'square', sfxBus, 0.01, 0.7); tone(t + 0.18, 247, 0.5, 0.15, 'square', sfxBus, 0.01, 0.7);
  },
  ui() { if (!ctx) return; const t = ctx.currentTime; tone(t, 880, 0.06, 0.12, 'square'); tone(t + 0.03, 1320, 0.05, 0.08, 'square'); },
  back() { if (!ctx) return; const t = ctx.currentTime; tone(t, 660, 0.06, 0.12, 'square'); tone(t + 0.03, 440, 0.06, 0.08, 'square'); },
  tick() { if (!ctx) return; const t = ctx.currentTime; tone(t, 2400, 0.015, 0.05, 'square'); },
  whoosh(p = 0.5) { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.18, 900 + p * 900, 0.8, 0.12 + p * 0.2, 'bandpass'); },
  applause(amount = 1, dur = 2.5) {
    if (!ctx) return; const t0 = ctx.currentTime;
    const claps = Math.floor(40 * amount * dur);
    for (let i = 0; i < claps; i++) {
      const tt = t0 + Math.pow(Math.random(), 1.4) * dur;
      noise(tt, 0.03 + Math.random() * 0.02, 1100 + Math.random() * 1600, 1.2, 0.12 * amount * (1 - (tt - t0) / dur * 0.7), 'bandpass', ambBus);
    }
    if (amount > 0.8) { // a polite "hear hear"
      noise(t0 + 0.1, 1.4, 500, 0.8, 0.12 * amount, 'bandpass', ambBus);
    }
  },
  groan() {
    if (!ctx) return; const t = ctx.currentTime;
    noise(t, 1.0, 380, 1.4, 0.16, 'bandpass', ambBus);
    tone(t, 220, 0.9, 0.04, 'sawtooth', ambBus, 0.15, 0.8);
  },
  gasp() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.5, 900, 0.9, 0.14, 'bandpass', ambBus); },
  fanfare() {
    if (!ctx) return; const t = ctx.currentTime;
    const notes = [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.75], [1047, 0.9]];
    notes.forEach(([f, d]) => { tone(t + d, f, 0.5, 0.16, 'square', sfxBus, 0.01); tone(t + d, f / 2, 0.5, 0.1, 'triangle', sfxBus, 0.01); });
  },
};

// --- Continuous beds: ball rolling on grass, crowd murmur ---
let rollGain = null, murmurGain = null;
function loopNoise(freq, q, type = 'bandpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f); f.connect(g); src.start();
  return { g, f };
}
export function setRoll(speed) {
  if (!ctx) return;
  if (!rollGain) { const n = loopNoise(260, 0.7, 'lowpass'); n.g.connect(sfxBus); rollGain = n; }
  const v = Math.min(0.22, speed * 0.05);
  rollGain.g.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
  rollGain.f.frequency.setTargetAtTime(160 + speed * 90, ctx.currentTime, 0.05);
}

// --- Ambience: birdsong & distant murmur ---
let ambTimer = null;
export function startAmbience(night = false) {
  stopAmbience();
  if (!ctx) return;
  if (!murmurGain) { const n = loopNoise(420, 0.9); n.g.connect(ambBus); murmurGain = n; }
  murmurGain.g.gain.setTargetAtTime(0.035, ctx.currentTime, 0.8);
  const tick = () => {
    const t = ctx.currentTime;
    if (night) {
      // crickets
      for (let i = 0; i < 6; i++) tone(t + i * 0.06, 4200 + Math.random() * 200, 0.03, 0.02, 'sine', ambBus);
    } else if (Math.random() < 0.55) {
      // bird chirp
      const base = 2400 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) tone(t + i * 0.09, base * (1 + Math.random() * 0.2), 0.07, 0.035, 'sine', ambBus, 0.01, 1.3);
    }
    ambTimer = setTimeout(tick, 900 + Math.random() * 2600);
  };
  tick();
}
export function stopAmbience() {
  if (ambTimer) clearTimeout(ambTimer); ambTimer = null;
  if (murmurGain) murmurGain.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  if (rollGain) rollGain.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

// --- Music: a jaunty PS1-style lounge loop sequenced in WebAudio ---
const SONGS = {
  menu: {
    bpm: 104,
    // chords (MIDI roots + quality) per bar
    prog: [[53, 'maj7'], [50, 'm7'], [55, 'm7'], [48, '7'], [53, 'maj7'], [58, 'maj7'], [55, 'm7'], [48, '7']],
    lead: [72, 0, 76, 0, 79, 77, 76, 0, 74, 0, 72, 74, 76, 0, 0, 0, 74, 0, 77, 0, 81, 79, 77, 0, 76, 74, 72, 0, 67, 0, 0, 0,
      72, 0, 76, 0, 79, 81, 79, 0, 77, 0, 74, 0, 77, 76, 74, 0, 72, 0, 74, 76, 79, 0, 77, 76, 74, 0, 72, 0, 0, 0, 0, 0],
  },
  match: {
    bpm: 92,
    prog: [[50, 'm7'], [55, '7'], [48, 'maj7'], [57, 'm7'], [50, 'm7'], [55, '7'], [52, 'm7'], [57, '7']],
    lead: null,
  },
  victory: {
    bpm: 128,
    prog: [[48, 'maj7'], [53, 'maj7'], [55, '7'], [48, 'maj7']],
    lead: [72, 76, 79, 84, 0, 79, 84, 0, 77, 81, 84, 89, 0, 84, 89, 0, 79, 83, 86, 91, 0, 86, 83, 79, 84, 0, 0, 0, 0, 0, 0, 0],
    once: true,
  },
};
const Q = { maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10] };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export function playMusic(name) {
  if (!ctx) { currentSong = name; return; }
  if (currentSong === name && musicTimer) return;
  stopMusic();
  currentSong = name;
  if (!name) return;
  musicStep = 0;
  nextNoteTime = ctx.currentTime + 0.1;
  const song = SONGS[name];
  const step = 60 / song.bpm / 4; // 16ths
  const sched = () => {
    while (nextNoteTime < ctx.currentTime + 0.25) {
      playStep(song, musicStep, nextNoteTime, step);
      musicStep++;
      nextNoteTime += step * (musicStep % 2 ? 1.12 : 0.88); // swing
      if (song.once && musicStep >= song.prog.length * 16) { musicTimer && clearInterval(musicTimer); musicTimer = null; return; }
    }
  };
  musicTimer = setInterval(sched, 50);
  sched();
}
export function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; currentSong = null; }

function playStep(song, s, t, step) {
  const bar = Math.floor(s / 16) % song.prog.length;
  const pos = s % 16;
  const [root, q] = song.prog[bar];
  const ch = Q[q].map(i => root + i);
  const B = musicBus;
  // bass: root on 1, fifth on 3 (bossa feel)
  if (pos === 0 || pos === 6) tone(t, mtof(root - 12), step * 5, 0.22, 'triangle', B, 0.005);
  if (pos === 8 || pos === 14) tone(t, mtof(root - 5), step * 3, 0.16, 'triangle', B, 0.005);
  // comping chords (soft square, short)
  if ([2, 5, 10, 13].includes(pos)) ch.forEach(n => tone(t, mtof(n + 12), step * 1.6, 0.032, 'square', B, 0.004));
  // pad
  if (pos === 0) ch.forEach(n => tone(t, mtof(n), step * 15, 0.025, 'sine', B, 0.2));
  // drums: rim, shaker, kick
  if (pos % 2 === 0) noise(t, 0.03, 8000, 1, pos % 4 === 0 ? 0.05 : 0.03, 'highpass', B);
  if (pos === 0 || pos === 10) { tone(t, 110, 0.12, 0.25, 'sine', B, 0.001, 0.4); }
  if (pos === 4 || pos === 12) noise(t, 0.05, 1800, 3, 0.1, 'bandpass', B);
  // lead (vibraphone-ish)
  if (song.lead) {
    const idx = s % song.lead.length;
    const n = song.lead[idx];
    if (n) {
      tone(t, mtof(n), step * 3, 0.07, 'sine', B, 0.003);
      tone(t, mtof(n + 12), step * 1.2, 0.02, 'triangle', B, 0.003);
    }
  }
}
