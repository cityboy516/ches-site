// Game-complete celebration: fireworks, confetti, the hero dancing, and an original 80s-style chiptune.
// The music is synthesised with the Web Audio API — no audio files. M (or the overlay button) mutes it.

let celebrating = false;
let celebT = 0;
let rockets = [], sparks = [], confetti = [];

const PARTY_COLOURS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c', '#ffffff'];
const BPM = 150;
const BEAT_FRAMES = 3600 / BPM; // frames per beat at 60fps

function startCelebration() {
  celebrating = true;
  celebT = 0;
  rockets = []; sparks = [];
  confetti = Array.from({ length: 140 }, () => newConfetti(true));
  document.getElementById('winOverlay').classList.add('celebrate');
  updateMusicButton();
  startMusic();
}

function stopCelebration() {
  if (!celebrating) return;
  celebrating = false;
  rockets = []; sparks = []; confetti = [];
  document.getElementById('winOverlay').classList.remove('celebrate');
  stopMusic();
}

function newConfetti(anywhere) {
  return {
    x: Math.random() * canvas.width,
    y: anywhere ? Math.random() * canvas.height - canvas.height : -12,
    vy: 1 + Math.random() * 1.8,
    sway: Math.random() * Math.PI * 2,
    rot: Math.random() * Math.PI * 2,
    spin: 0.05 + Math.random() * 0.12,
    colour: PARTY_COLOURS[Math.floor(Math.random() * PARTY_COLOURS.length)],
  };
}

function updateCelebration(dt) {
  celebT += dt;
  // launch a rocket roughly every half second, a volley on every 8th beat
  if (Math.random() < 0.035 * dt || (Math.floor(celebT / BEAT_FRAMES) % 8 === 0 && Math.random() < 0.08 * dt)) {
    rockets.push({
      x: canvas.width * (0.1 + Math.random() * 0.8),
      y: canvas.height + 10,
      vy: -(7 + Math.random() * 3),
      burstY: canvas.height * (0.12 + Math.random() * 0.35),
      colour: PARTY_COLOURS[Math.floor(Math.random() * PARTY_COLOURS.length)],
    });
  }
  for (const r of rockets) {
    r.y += r.vy * dt;
    r.vy *= 0.99;
    if (r.y <= r.burstY) {
      r.done = true;
      const n = 46 + Math.floor(Math.random() * 20);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, sp = 1.5 + Math.random() * 3.2;
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 0.012 + Math.random() * 0.01, colour: r.colour });
      }
    }
  }
  rockets = rockets.filter(r => !r.done);
  for (const p of sparks) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.045 * dt;
    p.life -= p.decay * dt;
  }
  sparks = sparks.filter(p => p.life > 0);
  for (const c of confetti) {
    c.y += c.vy * dt;
    c.sway += 0.04 * dt;
    c.x += Math.sin(c.sway) * 0.8 * dt;
    c.rot += c.spin * dt;
  }
  confetti = confetti.map(c => (c.y > canvas.height + 12 ? newConfetti(false) : c));
}

function drawDancer(cx, cy) {
  const beat = celebT / BEAT_FRAMES;
  const phase = beat % 1;
  const n = Math.floor(beat);
  const hop = -Math.abs(Math.sin(phase * Math.PI)) * 34;
  const squash = phase < 0.15 ? 1 - (0.15 - phase) * 1.4 : 1;
  const dir = n % 2 === 0 ? 1 : -1;
  const spin = n % 8 === 7 ? phase * Math.PI * 2 : 0; // a full spin every 8 beats
  const w = 84, h = 84;

  ctx.save();
  // shadow on the floor
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + h / 2 + 24, w / 2 + hop * 0.3, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy + hop);
  ctx.rotate(spin);
  ctx.scale(dir * (2 - squash), squash);

  // legs — kicking out on alternate beats
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const kick = Math.sin(phase * Math.PI) * 14;
  ctx.beginPath();
  ctx.moveTo(-18, h / 2 - 4); ctx.lineTo(-22 - (n % 2 ? kick : 0), h / 2 + 22);
  ctx.moveTo(18, h / 2 - 4); ctx.lineTo(22 + (n % 2 ? 0 : kick), h / 2 + 22);
  ctx.stroke();

  // arms — up on one beat, out on the next
  const armUp = n % 2 === 0;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, 4); ctx.lineTo(-w / 2 - 22, armUp ? -34 : 14);
  ctx.moveTo(w / 2 - 4, 4); ctx.lineTo(w / 2 + 22, armUp ? 14 : -34);
  ctx.stroke();

  // body, same look as in the game
  roundRect(-w / 2, -h / 2, w, h, 14);
  ctx.fillStyle = '#e74c3c';
  ctx.fill();
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5;
  ctx.stroke();
  roundRect(-w / 2 + 9, -h / 2 + 6, w - 18, 22, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(w / 2 - 21, -6, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(w / 2 - 18, -6, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(w / 2 - 30, 14, 11, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawCelebration() {
  ctx.fillStyle = 'rgba(6,6,18,0.45)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of rockets) {
    ctx.fillStyle = r.colour;
    ctx.fillRect(r.x - 2, r.y - 2, 4, 9);
  }
  for (const p of sparks) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  drawDancer(canvas.width / 2, canvas.height / 2 - 10);

  for (const c of confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.scale(Math.cos(c.rot * 1.7), 1);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-3, -5, 6, 10);
    ctx.restore();
  }

  const pulse = 1 + 0.06 * Math.sin(celebT * 0.15);
  ctx.save();
  ctx.translate(canvas.width / 2, 58);
  ctx.scale(pulse, pulse);
  ctx.font = 'bold 34px Courier New';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7f4f00';
  ctx.fillText('YOU BEAT THE COURTYARD!', 3, 3);
  ctx.fillStyle = '#f0b429';
  ctx.fillText('YOU BEAT THE COURTYARD!', 0, 0);
  ctx.restore();
}

// ── Music ────────────────────────────────────────────────────────────────────
let audioCtx = null, masterGain = null, noiseBuf = null, musicTimer = null, nextNoteTime = 0, musicStep = 0;
let musicMuted = false;
try { musicMuted = localStorage.getItem('courtyard_muted') === '1'; } catch (e) { /* storage blocked */ }

function getAudio() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = musicMuted ? 0 : 0.7;
  masterGain.connect(audioCtx.destination);
  noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.25, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return audioCtx;
}

// Browsers only allow sound after the player has pressed something — wake audio up on the first input
function unlockAudio() {
  const a = getAudio();
  if (a && a.state === 'suspended') a.resume();
}
for (const ev of ['keydown', 'touchstart', 'mousedown'])
  window.addEventListener(ev, unlockAudio, { passive: true });

function noteFreq(name) {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  const semis = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  const midi = 12 * (Number(m[3]) + 1) + semis;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Original tune: 8 bars of eighth notes over C - G - Am - F - C - G - F - G.
// '=' holds the previous note, '-' is a rest.
const LEAD = [
  'E5 G5 C6 G5 E5 G5 C6 D6', 'B5 G5 D5 G5 B5 D6 B5 G5',
  'C6 A5 E5 A5 C6 E6 D6 C6', 'A5 F5 C5 F5 A5 C6 A5 G5',
  'E6 = D6 C6 = G5 E5 G5',   'D6 = B5 G5 = D6 E6 D6',
  'C6 = A5 F5 A5 C6 F6 E6',  'D6 C6 B5 A5 G5 = - -',
].join(' ').split(' ');
const BASS_ROOTS = ['C', 'G', 'A', 'F', 'C', 'G', 'F', 'G'];

function playTone(type, freq, start, dur, vol) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.006);
  g.gain.exponentialRampToValueAtTime(vol * 0.55, start + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(masterGain);
  o.start(start); o.stop(start + dur + 0.02);
}

function playNoise(start, dur, vol, cutoff) {
  const s = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
  s.buffer = noiseBuf;
  f.type = 'highpass'; f.frequency.value = cutoff;
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  s.connect(f); f.connect(g); g.connect(masterGain);
  s.start(start); s.stop(start + dur + 0.02);
}

function playKick(start) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.frequency.setValueAtTime(150, start);
  o.frequency.exponentialRampToValueAtTime(40, start + 0.12);
  g.gain.setValueAtTime(0.5, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
  o.connect(g); g.connect(masterGain);
  o.start(start); o.stop(start + 0.16);
}

function scheduleStep(step, t) {
  const stepDur = 60 / BPM / 2;
  const bar = Math.floor(step / 8), pos = step % 8;
  const note = LEAD[step];
  if (note !== '-' && note !== '=') {
    let len = 1;
    while (LEAD[(step + len) % LEAD.length] === '=') len++;
    playTone('square', noteFreq(note), t, stepDur * len * 0.92, 0.07);
  }
  const root = BASS_ROOTS[bar];
  playTone('triangle', noteFreq(root + (pos % 2 ? '3' : '2')), t, stepDur * 0.9, 0.22);
  if (pos === 0 || pos === 4) playKick(t);
  if (pos === 2 || pos === 6) playNoise(t, 0.12, 0.2, 1200);
  playNoise(t, 0.03, 0.05, 7000);
}

function startMusic() {
  const a = getAudio();
  if (!a) return;
  if (a.state === 'suspended') a.resume();
  stopMusic();
  musicStep = 0;
  nextNoteTime = a.currentTime + 0.1;
  musicTimer = setInterval(() => {
    while (nextNoteTime < audioCtx.currentTime + 0.15) {
      scheduleStep(musicStep, nextNoteTime);
      nextNoteTime += 60 / BPM / 2;
      musicStep = (musicStep + 1) % LEAD.length;
    }
  }, 30);
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

function setMusicMuted(m) {
  musicMuted = m;
  try { localStorage.setItem('courtyard_muted', m ? '1' : '0'); } catch (e) { /* storage blocked */ }
  if (masterGain) masterGain.gain.value = m ? 0 : 0.7;
  updateMusicButton();
}

function updateMusicButton() {
  const b = document.getElementById('musicBtn');
  if (b) b.textContent = musicMuted ? '♪ Music: off' : '♪ Music: on';
}

window.addEventListener('keydown', e => {
  if (e.key === 'm' || e.key === 'M') setMusicMuted(!musicMuted);
});
document.getElementById('musicBtn').addEventListener('click', () => setMusicMuted(!musicMuted));

// Dev mode helper (key C): jump straight to the celebration
function devCelebrate() {
  loadLevel(levels.length - 1);
  player.won = true;
  document.getElementById('winMsg').textContent = 'You completed the game!';
  document.getElementById('nextBtn').textContent = 'Play Again';
  document.getElementById('winOverlay').classList.add('active');
  startCelebration();
}
