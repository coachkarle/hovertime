/* Live audit (needs Playwright): plays tracks through the real page and engine.
     node tests/music-live.js freeze [index.html] [ids]     15 s undisturbed, then 25 s with the page frozen for 0.7 s again and again
     node tests/music-live.js load [index.html] [ids]       10 minutes rendered offline: do sounds pile up over time?
     node tests/music-live.js controls [index.html]         pause, resume, switching, the end-of-timer speed-up and cues */
'use strict';
const path = require('path'), { chromium } = require('playwright');
const mode = process.argv[2], url = 'file://' + path.resolve(process.argv[3] || path.join(__dirname, '../index.html'));
const ALL = 'lofi,offbeat,airy,upbeat,arcade,quest,bounce,nightdrive,neonrun,horizon,spotlight,lightning,deepspace,orbit';
const ids = (process.argv[4] || ALL).split(',');
let failed = 0;
const say = (id, ok, text) => { if (!ok) failed++; console.log(id.padEnd(11), ok ? 'pass' : 'FAIL', '', text); };

async function open() {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage();
  p.on('pageerror', e => say('page', false, e.message));
  await p.route(/^https?:/, r => r.abort());
  await p.goto(url); await p.mouse.click(5, 5);
  await p.evaluate(() => {                                    // record every step the player asks for
    const A = PocketTimer.AudioEngine; window.steps = [];
    window.wait = s => new Promise(r => setTimeout(r, s * 1000));
    for (const T of A.Tracks.list) { const mk = T.create; T.create = function (...a) { const o = mk.apply(this, a), st = o.step; o.step = (i, t) => { steps.push([T.id, i, t]); return st.call(o, i, t); }; return o; }; }
  });
  return { b, p };
}

async function freeze(id) {
  const { b, p } = await open();
  const r = await p.evaluate(async id => {
    const { AudioEngine: A, UI } = PocketTimer; await A.unlock(); const ctx = A.context;
    let late = 0, worst = 0, sounds = 0;
    for (const P of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) { const o = P.start; P.start = function (t, ...a) { if (t > 0) { sounds++; const d = ctx.currentTime - t; if (d > 0.003) { late++; worst = Math.max(worst, d * 1000); } } return o.call(this, t, ...a); }; }
    const T = A.Tracks.byId[id], s16 = 60 / T.bpm / 4;
    UI.setTrack(id); UI.timer.load(20 * 60000); UI.timer.start(); await wait(1);
    const phase = async (sec, frozen) => {
      late = worst = sounds = 0; const from = steps.length - 1;
      const iv = frozen && setInterval(() => { const e = performance.now() + 700; while (performance.now() < e); }, 2630);
      await wait(sec); clearInterval(iv);
      const s = steps.slice(from); let skipped = 0, drift = 0;
      for (let k = 1; k < s.length; k++) { skipped += s[k][1] - s[k - 1][1] - 1; drift = Math.max(drift, Math.abs(s[k][2] - s[0][2] - (s[k][1] - s[0][1]) * s16) * 1000); }
      return { sounds, late, worst: Math.round(worst), skipped, drift: +drift.toFixed(3) };
    };
    return [await phase(15, false), await phase(25, true)];
  }, id);
  await b.close();
  const bad = x => x.late || x.skipped || x.drift > 0.01 || !x.sounds, t = x => `${x.sounds} sounds, ${x.late} late (worst ${x.worst} ms), ${x.skipped} beats skipped, drift ${x.drift} ms`;
  say(id, !r.some(bad), `normal: ${t(r[0])} | frozen: ${t(r[1])}`);
}

async function load(id) {
  const { b, p } = await open();
  const r = await p.evaluate(async id => {
    const { Tracks, AudioEngine: A, SynthLib } = PocketTimer, secs = 600, sr = 8000;      // a low sample rate: same sounds and counts, much quicker
    let alive = 0; const wrap = P => { const o = P.start; P.start = function (...a) { alive++; this.addEventListener('ended', () => alive--); return o.apply(this, a); }; };
    wrap(AudioScheduledSourceNode.prototype); wrap(AudioBufferSourceNode.prototype);
    const off = new OfflineAudioContext(2, secs * sr, sr), ch = A.createMasterChain(off), pl = A.createPlayer(off, ch.musicIn, SynthLib.create(off), 12345);
    pl.start(id, 0, 0.05); pl.tick(3); const rows = [];
    for (let t = 2; t < secs; t += 2) off.suspend(t).then(async () => { rows.push(alive); pl.tick(3); await wait(0); off.resume(); });
    await off.startRendering(); const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    return Array.from({ length: 10 }, (_, m) => Math.round(mean(rows.slice(m * 30, m * 30 + 30))));
  }, id);
  await b.close();
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, early = avg(r.slice(1, 4)), end = avg(r.slice(7));
  say(id, end < early * 1.4 + 5, `sounds alive, minute by minute: ${r.join(' ')}`);
}

async function controls() {
  const { b, p } = await open();
  const r = await p.evaluate(async () => {
    const { AudioEngine: A, UI } = PocketTimer; await A.unlock(); const ctx = A.context, ch = A.debug().chain, out = {};
    const an = ctx.createAnalyser(); an.fftSize = 32768; ch.musicFade.connect(an); const buf = new Float32Array(32768);
    const loud = () => { an.getFloatTimeDomainData(buf); return Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length); };
    UI.setTrack('quest'); UI.timer.load(10 * 60000); UI.timer.start(); await wait(4.3);
    out.playing = loud(); UI.timer.pause(); await wait(2.5); out.paused = loud();
    let n = steps.length; UI.timer.start(); await wait(1.5); out.resumeStep = steps[n][1]; out.resumed = loud();
    n = steps.length; UI.setTrack('upbeat'); await wait(1.5); out.afterSwitch = [...new Set(steps.slice(n).map(s => s[0]))];
    // speed-up: spy on the echo, then let Arcade cross one minute left
    const echoes = [], sv = AudioParam.prototype.setValueAtTime; let spy = false;
    AudioParam.prototype.setValueAtTime = function (v, t) { if (spy && this === echo) echoes.push(t); return sv.call(this, v, t); };
    let echo = null; const cd = ctx.createDelay.bind(ctx); ctx.createDelay = (...a) => { const d = cd(...a); echo = d.delayTime; return d; };
    UI.setTrack(null); UI.timer.reset(); UI.setTrack('arcade'); UI.timer.load(66000); n = steps.length; UI.timer.start(); await wait(1); spy = true;
    const want = A.debug(); out.kinds = want.kinds; out.cueAhead = want.cues[0] - want.now; await wait(9);
    const s = steps.slice(n).filter(x => x[0] === 'arcade'), base = 60 / 116 / 4; let k = 1; while (k < s.length && s[k][2] - s[k - 1][2] > base * 0.95) k++;
    out.speedStep = s[k - 1] && s[k - 1][1] % 16; out.speedAt = s[k - 1] && s[k - 1][2]; out.ratio = base / (s[k][2] - s[k - 1][2]); out.echoAt = echoes[0]; out.chimeAt = want.cues[0];
    return out;
  });
  await b.close();
  say('pause', r.playing > 0.003 && r.paused < r.playing / 100, `level ${r.playing.toFixed(4)} playing → ${r.paused.toFixed(6)} paused`);
  say('resume', r.resumeStep % 12 === 0 && r.resumed > 0.003, `Quest resumes on step ${r.resumeStep} (${r.resumeStep % 12} into its 12-step bar)`);
  say('switch', r.afterSwitch.length === 1 && r.afterSwitch[0] === 'upbeat', `only ${r.afterSwitch} is being played after switching`);
  say('cues', r.kinds.filter(k => k === 'tick').length === 10 && r.kinds.includes('chime') && r.kinds.includes('end'), `scheduled: ${r.kinds.join(' ')}`);
  say('speed-up', r.speedStep === 0 && Math.abs(r.ratio - 1.12) < 0.001 && r.speedAt >= r.chimeAt - 0.001, `×${r.ratio.toFixed(2)}, on a bar line, ${(r.speedAt - r.chimeAt).toFixed(2)} s after the 1-minute chime`);
  say('echo', Math.abs(r.echoAt - r.speedAt) < 0.001, `echo changes ${((r.echoAt - r.speedAt) * 1000).toFixed(0)} ms from the tempo change`);
}

(async () => {
  if (mode === 'controls') await controls();
  else {                                                     // a few at a time, so the tests don't slow each other down
    const queue = [...ids], job = { freeze, load }[mode];
    await Promise.all(Array.from({ length: mode === 'load' ? 3 : 5 }, async () => { while (queue.length) await job(queue.shift()); }));
  }
  console.log(failed ? `\n${failed} FAILED` : '\nAll passed'); process.exit(failed ? 1 : 0);
})();
