/* Arrangement audit: plays every track's real code against a silent stand-in for Web Audio (no browser, no sound)
   and checks that drums drop out and come back on phrase lines, crashes and risers land on them, and nothing drifts.
     node tests/music-arrangement.js [path/to/index.html] [plays per track = 200] [minutes per play = 10] [only these tracks, e.g. lofi,upbeat] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '../index.html'), PLAYS = +process.argv[3] || 200, MIN = +process.argv[4] || 10, ONLY = process.argv[5] ? process.argv[5].split(',') : null;
const html = fs.readFileSync(file, 'utf8');
const code = html.slice(html.indexOf('const SynthLib = (() => {'), html.indexOf('const AudioEngine = (() => {'));
const { SynthLib, Tracks } = vm.runInNewContext(code.slice(0, code.lastIndexOf('/* ====')) + '\n;({ SynthLib, Tracks })', { Math, setTimeout: () => 0, console });
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- a silent AudioContext that only writes down what would sound, and when ---------- */
function fakeContext(log) {
  const param = () => ({ value: 0, ramp: null, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {},
    exponentialRampToValueAtTime(v, t) { this.ramp = v; if (v >= 6500) log.push({ kind: 'riserEnd', t }); } });
  const node = extra => ({ to: null, connect(n) { this.to = this.to || n; return n; }, disconnect() {}, gain: param(), frequency: param(), detune: param(), Q: param(), pan: param(), delayTime: param(), ...extra });
  const source = noise => node({ noise, loop: false, playbackRate: param(), setPeriodicWave() {}, start(t = 0) { this.at = t; }, stop(t) { if (this.at) classify(this, t - this.at); } });
  function classify(s, dur) {
    let kind = 'note';
    if (!s.noise) { const f = s.frequency.ramp; if (f >= 42 && f <= 60) kind = 'kick'; }
    else if (!s.loop) {
      const f = s.to, hz = f && f.frequency.value;
      if (f.type === 'lowpass') kind = 'note';                                     // the felt piano's hammer thump
      else if (dur > 1.5 && f.type === 'highpass') kind = 'crash';
      else if (f.type === 'highpass' && hz >= 6800) kind = 'hat';
      else if (f.type === 'highpass' && hz === 5200) kind = 'shaker';
      else kind = 'snare';
    }
    log.push({ kind, t: s.at });
  }
  return { sampleRate: 200, currentTime: 0, createGain: node, createStereoPanner: node, createBiquadFilter: node, createConvolver: node, createWaveShaper: node, createDelay: node,
    createPeriodicWave: () => ({}), createOscillator: () => source(false), createBufferSource: () => source(true),
    createBuffer: (c, n) => { const d = Array.from({ length: c }, () => new Float32Array(n)); return { getChannelData: i => d[i] }; } };
}

let failed = 0;
console.log(`${PLAYS} plays of ${MIN} minutes per track\n`);
console.log('track'.padEnd(11), 'layer changes'.padStart(13), 'off the phrase'.padStart(15), 'crash/riser'.padStart(12), 'misplaced'.padStart(10), 'worst kick offset, first → last minute');
for (const def of Tracks.list.filter(d => !ONLY || ONLY.includes(d.id))) {
  const spb = def.stepsPerBar || 16, s16 = 60 / def.bpm / 4, barLen = spb * s16, bars = Math.ceil(MIN * 60 / barLen);
  let changes = 0, offPhrase = 0, accents = 0, misplaced = 0, first = 0, last = 0, example = '';
  for (let seed = 1; seed <= PLAYS; seed++) {
    const log = [], ctx = fakeContext(log), t0 = 1;
    const song = def.create(ctx, ctx.createGain(), rng(seed * 7919), SynthLib.create(ctx), 0);
    for (let i = 0; i < bars * spb; i++) song.step(i, t0 + i * s16);
    const has = { kick: new Set(), snare: new Set(), hat: new Set(), shaker: new Set() };
    for (const e of log) {
      const pos = (e.t - t0) / barLen, bar = Math.floor(pos + 0.03 / barLen);      // 30 ms of grace: some hits are played slightly early on purpose
      if (has[e.kind]) has[e.kind].add(bar);
      if (e.kind === 'kick') {
        const off = Math.abs(((e.t - t0) / s16) - Math.round((e.t - t0) / s16)) * s16 * 1000;
        if (e.t < 60) first = Math.max(first, off); else if (e.t > MIN * 60 - 60) last = Math.max(last, off);
      }
      if (e.kind === 'crash' || e.kind === 'riserEnd') {
        accents++;
        const line = Math.round(pos), phrase = def.id === 'spotlight' ? 2 : 4;       // Spotlight's big hits fall every 2 bars by design
        if (Math.abs(pos - line) * barLen > 0.03 || line % phrase) { misplaced++; example = example || `play ${seed}: ${e.kind} at bar ${pos.toFixed(2)}`; }
      }
    }
    for (const k in has) for (let b = 1; b < bars; b++) if (has[k].has(b) !== has[k].has(b - 1)) {
      changes++;
      const phrase = def.id === 'offbeat' && k === 'kick' ? 2 : 4;                   // Off-beat's kick rests for 2 bars by design
      if (b % phrase) { offPhrase++; example = example || `play ${seed}: ${k} ${has[k].has(b) ? 'returns' : 'stops'} at bar ${b} (${Math.round(b * barLen)} s)`; }
    }
  }
  const bad = offPhrase || misplaced || last > first + 3 || last > 60;
  if (bad) failed++;
  console.log(def.id.padEnd(11), String(changes).padStart(13), String(offPhrase).padStart(15), String(accents).padStart(12), String(misplaced).padStart(10),
    `  ${first.toFixed(1)} → ${last.toFixed(1)} ms`.padEnd(20), bad ? 'FAIL  ' + example : 'pass');
}
console.log(failed ? `\n${failed} track(s) FAILED` : '\nAll tracks passed');
process.exit(failed ? 1 : 0);
