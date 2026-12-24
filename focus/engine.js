/* HoverTime Focus: shared timer/music engine.
   A verbatim copy of modules 1–4 of ../index.html (timer core, synth library, music tracks, audio engine).
   Don't edit it here: change ../index.html, then copy those modules over again. */
'use strict';
/* ============================================================
   MODULE 1 of 5: TIMER CORE (no DOM, no audio).
   Counts down against an absolute end timestamp, so background-tab
   throttling can never make it drift.
   ============================================================ */
const TimerCore = (() => {
  const MAX_MS = (9 * 3600 + 59 * 60 + 59) * 1000;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function create(now = () => performance.now()) {
    let loaded = 5 * 60000;   // what Reset returns to
    let total = loaded;       // denominator for progress (grows/shrinks with ±1)
    let remaining = loaded;   // valid while not running
    let endAt = 0;            // valid while running (ms, same clock as now())
    let running = false, finished = false;
    const subs = new Set();
    const emit = reason => subs.forEach(f => f(reason));

    const api = {
      on(f) { subs.add(f); return () => subs.delete(f); },
      get running() { return running; },
      get finished() { return finished; },
      get loaded() { return loaded; },
      get total() { return total; },
      get endAt() { return running ? endAt : null; },
      remaining() { return running ? Math.max(0, endAt - now()) : remaining; },

      /** Load a duration. Never starts the timer. */
      load(ms) {
        ms = clamp(Math.round(ms / 1000) * 1000, 0, MAX_MS);
        running = false; finished = false;
        loaded = total = remaining = ms;
        emit('load');
      },
      start() {
        if (running) return;
        if (remaining <= 0) {                       // finished → restart from the loaded time
          if (loaded <= 0) return;
          total = remaining = loaded;
        }
        finished = false;
        endAt = now() + remaining;
        running = true;
        emit('start');
      },
      pause() {
        if (!running) return;
        remaining = Math.max(0, endAt - now());
        running = false;
        emit('pause');
      },
      toggle() { running ? api.pause() : api.start(); },
      reset() {
        running = false; finished = false;
        total = remaining = loaded;
        emit('reset');
      },
      /** ±time while running or paused. Never goes below zero. */
      adjust(deltaMs) {
        const r = api.remaining();
        const nr = clamp(r + deltaMs, 0, MAX_MS);
        const d = nr - r;
        if (d === 0) return;
        total = Math.max(nr, total + d);
        if (running) endAt += d;
        else { remaining = nr; if (nr > 0) finished = false; }
        emit('adjust');
        if (running && nr <= 0) api.tick();
      },
      tick() {
        if (running && now() >= endAt) {
          running = false; remaining = 0; finished = true;
          emit('finish');
        }
      },
    };
    return api;
  }

  /** "5" → 5 min, "5:00", "1:30", "90s", "2m", "1m30s", "1.5", "1:02:03", "1h". Returns ms or null. */
  function parse(str) {
    let s = String(str || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return null;
    let ms = null;
    if (/^\d+(\.\d+)?:?$/.test(s)) ms = parseFloat(s) * 60000;
    else if (/^\d*:\d{1,2}$/.test(s)) {
      const [m, sec] = s.split(':');
      ms = ((+m || 0) * 60 + (+sec)) * 1000;
    } else if (/^\d+:\d{1,2}:\d{1,2}$/.test(s)) {
      const [h, m, sec] = s.split(':').map(Number);
      ms = (h * 3600 + m * 60 + sec) * 1000;
    } else {
      const re = /(\d+(?:\.\d+)?)(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)/g;
      if (s.replace(re, '') !== '') return null;
      ms = 0; let m;
      while ((m = re.exec(s))) {
        const v = parseFloat(m[1]), u = m[2][0];
        ms += v * (u === 'h' ? 3600000 : u === 'm' ? 60000 : 1000);
      }
    }
    if (ms == null || !isFinite(ms) || ms <= 0) return null;
    return clamp(Math.round(ms / 1000) * 1000, 1000, MAX_MS);
  }

  /** Whole seconds shown are rounded up, so 0:00 appears exactly at the end. */
  function format(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000 - 1e-9));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const ss = String(s).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }

  return { create, parse, format };
})();

/* ============================================================
   MODULE 1b: ROTATION + PARTNER PROMPTS (pure logic, no DOM, no audio).
   Rotation splits the countdown into turns. Turn switches are measured
   backward from the end, so ±1 on the current turn never moves later turns.
   ============================================================ */
const Rotation = (() => {
  function create() {
    let enabled = false, turns = 2, lens = [];
    const suffix = i => { let s = 0; for (let k = i; k < lens.length; k++) s += lens[k]; return s; };
    const api = {
      get enabled() { return enabled; },
      get turns() { return turns; },
      setEnabled(on) { enabled = !!on; },
      /** split a total countdown into n equal turns (whole seconds; any remainder goes to the last turn) */
      configure(total, n = turns) {
        turns = n;
        const base = Math.floor(total / n / 1000) * 1000;
        lens = Array(n).fill(base); lens[n - 1] += total - base * n;
        return total;
      },
      /** which turn a given overall remaining time falls in */
      at(rem) {
        const n = lens.length;
        for (let i = 0; i < n; i++) if (rem > suffix(i + 1) || i === n - 1) return { index: i, count: n, turnLeft: Math.max(0, rem - suffix(i + 1)) };
      },
      /** −1 stops at the end of the current turn instead of eating into the next one */
      clampDelta(rem, d) {
        const { index } = api.at(rem);
        return d < 0 && index < lens.length - 1 ? Math.max(d, -(rem - suffix(index + 1))) : d;
      },
      applyDelta(rem, d) { lens[api.at(rem).index] += d; },
      /** ms before the end at which each turn switch happens */
      switches() { return lens.slice(1).map((_, k) => suffix(k + 1)); },
      get lastTurnMs() { return lens[lens.length - 1]; },
    };
    api.configure(300000, 2);
    return api;
  }
  return { create };
})();

/** Partner-finding prompts: a shuffle bag, so none repeats until all have been used. */
const PartnerPrompts = (() => {
  const LIST = [
    'Find someone wearing the same color shirt as you',
    'Find someone born in the same month as you',
    'Find someone who had the same morning drink as you (coffee, tea, water, or nothing)',
    'Find someone whose first name starts with the same letter as yours',
    'Find someone with the same number of letters in their first name',
    'Find someone wearing the same type of shoes as you',
    'Find someone with the same number of siblings as you',
    'Find someone who has the same kind or number of pets as you.',
    'Find someone sitting at a different table than you',
    'Find someone you haven\'t talked to yet today',
    'Find someone whose phone battery is within 10% of yours',
  ];
  function create(rand = Math.random) {
    let bag = [], last = null;
    return {
      next() {
        if (!bag.length) {
          bag = LIST.slice();
          for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
          if (bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];   // no repeat across refills
        }
        return (last = bag.pop());
      },
    };
  }
  return { LIST, create };
})();

/* ============================================================
   MODULE 2 of 5: SYNTH LIBRARY (instrument voices + effects).
   Everything takes a BaseAudioContext, so the same code runs live
   and inside an OfflineAudioContext for measurement.
   ============================================================ */
const SynthLib = (() => {
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function create(ctx) {
    const sr = ctx.sampleRate;
    const cache = {};

    /* ---------- node helpers ---------- */
    const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };
    const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type, f, Q = 0.707, db = 0) => {
      const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; b.gain.value = db; return b;
    };
    const panner = p => { const s = ctx.createStereoPanner(); s.pan.value = p; return s; };
    const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
    const cleanupOn = (src, nodes) => {
      src.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch (e) {} } try { src.disconnect(); } catch (e) {} };
    };

    /* ---------- shared buffers (built once per context) ---------- */
    function noise(kind = 'white', seconds = 4) {
      const key = kind + seconds;
      if (cache[key]) return cache[key];
      const n = Math.floor(sr * seconds), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w;
        else if (kind === 'pink') {         // Paul Kellet refined
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
      return (cache[key] = b);
    }
    function crackleBuf(seconds, density) {
      const n = Math.floor(sr * seconds), b = ctx.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch), count = Math.floor(seconds * density * (0.8 + Math.random() * 0.4));
        for (let k = 0; k < count; k++) {
          const pos = Math.floor(Math.random() * (n - 400));
          const amp = Math.pow(Math.random(), 2.2) * 0.55;            // mostly tiny, a few soft pops
          const len = 2 + Math.floor(Math.random() * 28);
          for (let j = 0; j < len; j++) d[pos + j] += amp * (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.3));
        }
      }
      return b;
    }
    /** Stereo, decorrelated, exponentially decaying noise with a darkening tail and pre-delay. */
    function makeIR({ rt60 = 1.6, pre = 0.015, lpStart = 7000, lpEnd = 1500 } = {}) {
      const p = Math.floor(pre * sr), len = p + Math.floor(rt60 * 1.15 * sr);
      const ir = ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch); let y = 0;
        for (let i = 0; i < len - p; i++) {
          const t = i / sr, env = Math.exp(-6.91 * t / rt60);
          const fc = lpEnd * Math.pow(lpStart / lpEnd, Math.exp(-3 * t / rt60));
          const a = Math.exp(-2 * Math.PI * fc / sr);
          y = (1 - a) * (Math.random() * 2 - 1) + a * y;
          d[p + i] = y * env * Math.min(1, i / (0.004 * sr));
        }
      }
      return ir;
    }
    function periodic(name, amps) {
      if (cache['pw' + name]) return cache['pw' + name];
      const imag = new Float32Array(amps), real = new Float32Array(amps.length);
      return (cache['pw' + name] = ctx.createPeriodicWave(real, imag));
    }
    function curve(kind, drive = 1.5) {
      const key = kind + drive;
      if (cache[key]) return cache[key];
      const n = 2048, c = new Float32Array(n), k = Math.tanh(drive);
      for (let i = 0; i < n; i++) { const x = i * 2 / (n - 1) - 1; c[i] = Math.tanh(x * drive) / k; }
      return (cache[key] = c);
    }

    /* ---------- a scope tracks long-lived nodes for a track so it can be torn down ---------- */
    function scope() {
      const nodes = [], srcs = [];
      const S = {
        add(n) { nodes.push(n); return n; },
        gain(v) { return S.add(gain(v)); },
        filter(...a) { return S.add(filter(...a)); },
        panner(p) { return S.add(panner(p)); },
        lfo(param, rate, depth, type = 'sine') {
          const o = osc(type, rate), g = gain(depth);
          o.connect(g); g.connect(param); o.start();
          srcs.push(o); nodes.push(o, g); return o;
        },
        source(n) { srcs.push(n); nodes.push(n); return n; },
        reverb(opt = {}) {
          const input = S.gain(1), conv = S.add(ctx.createConvolver());
          conv.normalize = true; conv.buffer = makeIR(opt);
          const h = S.filter('highpass', opt.hp || 220, 0.6), l = S.filter('lowpass', opt.lp || 8000, 0.5);
          const output = S.gain(opt.level ?? 1);
          if (opt.shelf) chain(input, conv, h, l, S.filter('highshelf', 5000, 0.7, opt.shelf), output);
          else chain(input, conv, h, l, output);
          return { input, output };
        },
        /** Delay-line wow + flutter: real pitch wobble on everything that passes through. */
        tapeWow({ wow = 6, wow2 = 3, flutter = 1 } = {}) {
          const input = S.gain(1), d = S.add(ctx.createDelay(0.06));
          d.delayTime.value = 0.02; input.connect(d);
          const depthFor = (cents, rate) => (Math.pow(2, cents / 1200) - 1) / (2 * Math.PI * rate);
          S.lfo(d.delayTime, 0.55, depthFor(wow, 0.55));
          S.lfo(d.delayTime, 0.131, depthFor(wow2, 0.131));
          S.lfo(d.delayTime, 7.1, depthFor(flutter, 7.1));
          return { input, output: d };
        },
        chorus({ rate = 0.23, depth = 0.0025, mix = 0.5 } = {}) {
          const input = S.gain(1), output = S.gain(1), dry = S.gain(1);
          input.connect(dry); dry.connect(output);
          [[-0.75, 0.013, 1], [0.75, 0.019, 1.37]].forEach(([p, dt, rm]) => {
            const d = S.add(ctx.createDelay(0.05)); d.delayTime.value = dt;
            const w = S.gain(mix * 0.7), pn = S.panner(p);
            chain(input, d, w, pn, output);
            S.lfo(d.delayTime, rate * rm, depth);
          });
          return { input, output };
        },
        tremolo(rate, depth) {
          const g = S.gain(1 - depth); S.lfo(g.gain, rate, depth); return g;
        },
        autopan(rate, depth) { const p = S.panner(0); S.lfo(p.pan, rate, depth); return p; },
        drive(amount) {
          const w = S.add(ctx.createWaveShaper()); w.curve = curve('tanh', amount); w.oversample = '2x'; return w;
        },
        hiss(dest, level, { hp = 1000, lp = 8000 } = {}) {
          const s = S.source(ctx.createBufferSource()); s.buffer = noise('pink', 5); s.loop = true;
          s.playbackRate.value = 0.97 + Math.random() * 0.06;
          const g = S.gain(level);
          chain(s, S.filter('highpass', hp, 0.5), S.filter('lowpass', lp, 0.5), g, dest);
          S.lfo(g.gain, 0.09, level * 0.2);
          s.start();
        },
        crackle(dest, level, density = 5) {
          const g = S.gain(level), hp = S.filter('highpass', 900, 0.5), lp = S.filter('lowpass', 9000, 0.5);
          chain(hp, lp, g, dest);
          [17.3, 23.1].forEach(sec => {   // co-prime loop lengths: combined pattern repeats every ~400 s
            const s = S.source(ctx.createBufferSource()); s.buffer = crackleBuf(sec, density / 2); s.loop = true;
            s.connect(hp); s.start();
          });
        },
        stop(t) { for (const s of srcs) { try { s.stop(t); } catch (e) {} } },
        disconnect() { for (const n of nodes) { try { n.disconnect(); } catch (e) {} } },
      };
      return S;
    }

    /* ---------- pitched voices ---------- */
    /** FM Rhodes: 1:1 bark modulator with decaying index, 14:1 tine blip, detuned sine for warmth. */
    function rhodes(dest, midi, t, dur, vel = 0.8, o = {}) {
      const f = mtof(midi), hi = Math.min(1, 440 / f);
      const amp = gain(0), car = osc('sine', f), mod = osc('sine', f), mg = gain(0);
      const dev = (o.bark ?? 1.5) * (0.45 + vel * 0.7) * f * hi;
      mg.gain.setValueAtTime(dev, t); mg.gain.setTargetAtTime(dev * 0.14, t, 0.28);
      const tine = osc('sine', f * 14), tg = gain(0), tdev = f * 14 * (o.tine ?? 0.4) * vel * hi * hi;
      tg.gain.setValueAtTime(tdev, t); tg.gain.exponentialRampToValueAtTime(tdev * 0.01 + 0.01, t + 0.045);
      const warm = osc('sine', f); warm.detune.value = o.detune ?? 5; const wg = gain(0.3);
      chain(mod, mg, car.frequency); chain(tine, tg, car.frequency);
      car.connect(amp); chain(warm, wg, amp); amp.connect(dest);
      const peak = (o.level ?? 0.15) * vel, decay = (o.decay ?? 1.3) * Math.pow(440 / f, 0.3), rel = o.release ?? 0.12;
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.004);
      amp.gain.setTargetAtTime(peak * 0.62, t + 0.004, 0.09);
      if (dur > 0.3) amp.gain.setTargetAtTime(0, t + 0.3, decay);
      amp.gain.setTargetAtTime(0, t + dur, rel);
      const end = t + dur + rel * 7;
      for (const n of [car, mod, tine, warm]) { n.start(t); n.stop(end); }
      cleanupOn(car, [mod, mg, tine, tg, warm, wg, amp]);
    }

    /** Felt piano: 4 stretched partials, twin-string beating, hammer thump, closing low-pass. */
    function felt(dest, midi, t, dur, vel = 0.6, o = {}) {
      const f = mtof(midi), B = 0.0004;
      const amp = gain(o.level ?? 0.2), lp = filter('lowpass', (o.bright ?? 1500) * (0.55 + vel * 0.8), 0.5);
      lp.frequency.setTargetAtTime(lp.frequency.value * 0.45, t + 0.02, 0.7);
      chain(amp, lp, dest);
      const decay = (o.decay ?? 2.8) * Math.pow(262 / f, 0.35);
      const srcs = [], nodes = [amp, lp];
      [1, 0.38, 0.14, 0.07].forEach((a, k) => {
        const n = k + 1, fn = n * f * Math.sqrt(1 + B * n * n);
        if (fn > 10000) return;
        const tau = decay / 4 / (1 + 0.8 * k);
        const voices = k === 0 ? [[0, a * 0.62], [1.7, a * 0.45]] : [[0, a]];
        for (const [det, lvl] of voices) {
          const s = osc('sine', fn); s.detune.value = det;
          const g = gain(0);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl * vel, t + 0.007);
          g.gain.setTargetAtTime(0, t + 0.007, tau);
          chain(s, g, amp); srcs.push(s); nodes.push(g);
        }
      });
      const nz = ctx.createBufferSource(); nz.buffer = noise('pink', 5);
      const nlp = filter('lowpass', 600, 0.8), ng = gain(0);
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.25 * vel, t + 0.003); ng.gain.setTargetAtTime(0, t + 0.003, 0.012);
      chain(nz, nlp, ng, amp); nodes.push(nlp, ng);
      nz.start(t, Math.random() * 3); nz.stop(t + 0.12);
      amp.gain.setValueAtTime(o.level ?? 0.2, t + dur); amp.gain.setTargetAtTime(0, t + dur, 0.14);
      const end = t + dur + 1.1;
      srcs.forEach(s => { s.start(t); s.stop(end); });
      cleanupOn(srcs[0], [...srcs.slice(1), ...nodes, nz]);
    }

    /** Wurlitzer-ish reed: odd-heavy PeriodicWave into an enveloped low-pass. */
    function wurli(dest, midi, t, dur, vel = 0.7, o = {}) {
      const f = mtof(midi);
      const wave = periodic('wurli', [0, 1, 0.16, 0.42, 0.06, 0.2, 0.035, 0.09, 0.015, 0.04]);
      const s = ctx.createOscillator(); s.setPeriodicWave(wave); s.frequency.value = f;
      const s2 = ctx.createOscillator(); s2.setPeriodicWave(wave); s2.frequency.value = f; s2.detune.value = 4;
      const g2 = gain(0.4);
      const lp = filter('lowpass', 700 + 2600 * vel, 0.9);
      lp.frequency.setValueAtTime(700 + 2600 * vel, t); lp.frequency.setTargetAtTime(650, t + 0.004, 0.16);
      const amp = gain(0), peak = (o.level ?? 0.12) * vel;
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(peak, t + 0.003);
      amp.gain.setTargetAtTime(0, t + 0.003, 0.5 * Math.pow(440 / f, 0.3));
      amp.gain.setTargetAtTime(0, t + dur, 0.05);
      s.connect(lp); chain(s2, g2, lp); chain(lp, amp, dest);
      const end = t + dur + 0.4;
      s.start(t); s2.start(t); s.stop(end); s2.stop(end);
      cleanupOn(s, [s2, g2, lp, amp]);
    }

    /** Additive mallet (vibraphone, bell, glass) chosen by partial table. */
    const MALLETS = {
      vibe:    { partials: [[1, 1, 1], [4, 0.14, 0.2], [10, 0.025, 0.06]], tau: 0.75, click: 0.05, level: 0.14, attack: 0.005 },
      bell:    { partials: [[1, 1, 1], [2.001, 0.24, 0.6], [3, 0.08, 0.35], [5.4, 0.025, 0.15]], tau: 0.7, click: 0, level: 0.1, attack: 0.006 },
      glass:   { partials: [[1, 1, 1], [2, 0.3, 0.5], [3, 0.1, 0.3], [4.2, 0.04, 0.15]], tau: 0.9, click: 0, level: 0.2, attack: 0.008 },
    };
    function mallet(dest, kind, midi, t, vel = 0.7, o = {}) {
      const m = MALLETS[kind], f = mtof(midi);
      const amp = gain((o.level ?? m.level) * vel); amp.connect(dest);
      const tau = (o.tau ?? m.tau) * Math.pow(440 / f, 0.35), srcs = [], nodes = [amp];
      for (const [ratio, a, ts] of m.partials) {
        if (f * ratio > 12000) continue;
        const s = osc('sine', f * ratio), g = gain(0);
        const att = o.attack ?? m.attack ?? 0.0015;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + att);
        g.gain.setTargetAtTime(0, t + att, tau * ts);
        chain(s, g, amp); srcs.push(s); nodes.push(g);
      }
      if (m.click) {
        const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
        const bp = filter('bandpass', Math.min(f * 6, 5000), 1.2), ng = gain(0);
        ng.gain.setValueAtTime(m.click, t); ng.gain.setTargetAtTime(0, t, 0.0025);
        chain(nz, bp, ng, amp); nz.start(t, Math.random() * 3); nz.stop(t + 0.04); nodes.push(bp, ng, nz);
      }
      const end = t + tau * 7 + 0.05;
      srcs.forEach(s => { s.start(t); s.stop(end); });
      cleanupOn(srcs[0], [...srcs.slice(1), ...nodes]);
    }

    /** Pad note: 2 detuned saws + triangle, spread, gently filtered, slow envelope. */
    function pad(dest, midi, t, dur, level, o = {}) {
      const f = mtof(midi), att = o.attack ?? 3, rel = o.release ?? 5, det = o.detune ?? 8, sp = o.spread ?? 0.55;
      const out = gain(0), lp = filter('lowpass', Math.min(f * (o.bright ?? 4.5), 6000), 0.5);
      lp.connect(out); out.connect(dest);
      const voices = [['sawtooth', -det, -sp, 0.5], ['sawtooth', det, sp, 0.5], ['triangle', 0, 0, 0.6]];
      const srcs = [], nodes = [out, lp];
      for (const [type, d, p, lv] of voices) {
        const s = osc(type, f); s.detune.value = d + (Math.random() - 0.5) * 2;
        const g = gain(lv), pn = panner(p);
        chain(s, g, pn, lp); srcs.push(s); nodes.push(g, pn);
      }
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + att);
      out.gain.setValueAtTime(level, t + Math.max(dur, att)); out.gain.setTargetAtTime(0, t + Math.max(dur, att), rel / 4);
      const end = t + Math.max(dur, att) + rel * 1.4;
      srcs.forEach(s => { s.start(t + Math.random() * 0.03); s.stop(end); });
      cleanupOn(srcs[0], [...srcs.slice(1), ...nodes]);
    }

    /** Bass: sine + 2nd harmonic (so it reads on small speakers), optional filtered saw bite. */
    function bass(dest, midi, t, dur, vel = 0.8, o = {}) {
      const f = mtof(midi), out = gain(0), lp = filter('lowpass', o.lp ?? 600, 0.7);
      chain(lp, out, dest);
      const s1 = osc('sine', f), s2 = osc('sine', f * 2), g2 = gain(o.h2 ?? 0.22);
      s1.connect(lp); chain(s2, g2, lp);
      const srcs = [s1, s2], nodes = [out, lp, g2];
      if (o.saw) {
        const sw = osc('sawtooth', f), sl = filter('lowpass', 320, 1.1), sg = gain(o.saw);
        sl.frequency.setValueAtTime(520, t); sl.frequency.setTargetAtTime(300, t + 0.005, 0.06);
        chain(sw, sl, sg, lp); srcs.push(sw); nodes.push(sl, sg);
      }
      const peak = (o.level ?? 0.32) * vel;
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(peak, t + 0.008);
      out.gain.setTargetAtTime(peak * 0.75, t + 0.01, 0.35);
      out.gain.setTargetAtTime(0, t + dur, 0.045);
      const end = t + dur + 0.35;
      srcs.forEach(s => { s.start(t); s.stop(end); });
      cleanupOn(s1, [...srcs.slice(1), ...nodes]);
    }

    /* ---------- drums ---------- */
    /** Clap: three quick band-passed noise bursts, then a short tail. */
    function clap(dest, t, vel = 1, o = {}) {
      const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
      const bp = filter('bandpass', o.freq ?? 1300, 1.1), hp = filter('highpass', 700, 0.7), g = gain(0);
      const peak = (o.level ?? 0.25) * vel;
      g.gain.setValueAtTime(0, t);
      for (const d of [0, 0.01, 0.02]) { g.gain.setValueAtTime(peak * 0.8, t + d); g.gain.setTargetAtTime(peak * 0.12, t + d + 0.0005, 0.0025); }
      g.gain.setValueAtTime(peak, t + 0.03); g.gain.setTargetAtTime(0, t + 0.0305, o.decay ?? 0.07);
      chain(nz, bp, hp, g, dest);
      nz.start(t, Math.random() * 3); nz.stop(t + 0.5);
      cleanupOn(nz, [bp, hp, g]);
    }
    function kick(dest, t, vel = 1, o = {}) {
      const f0 = o.f0 ?? 120, f1 = o.f1 ?? 48, dec = o.decay ?? 0.32;
      const s = osc('sine', f0), h = osc('sine', f0 * 2), hg = gain(0.12), g = gain(0);
      s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + 0.07);
      h.frequency.setValueAtTime(f0 * 2, t); h.frequency.exponentialRampToValueAtTime(f1 * 2, t + 0.07);
      const peak = (o.level ?? 0.55) * vel;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.setTargetAtTime(0, t + 0.003, dec / 4.5);
      s.connect(g); chain(h, hg, g); g.connect(dest);
      s.start(t); h.start(t); s.stop(t + dec * 1.8); h.stop(t + dec * 1.8);
      cleanupOn(s, [h, hg, g]);
    }
    function snare(dest, t, vel = 1, o = {}) {
      const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
      const bp = filter('bandpass', o.freq ?? 2000, o.Q ?? 1), lp = filter('lowpass', o.lp ?? 6000), ng = gain(0);
      const peak = (o.level ?? 0.3) * vel;
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(peak, t + 0.002);
      ng.gain.setTargetAtTime(0, t + 0.002, (o.decay ?? 0.15) / 3.5);
      chain(nz, bp, lp, ng, dest);
      const b = osc('triangle', 200), bg = gain(0);
      b.frequency.setValueAtTime(210, t); b.frequency.exponentialRampToValueAtTime(170, t + 0.05);
      bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(peak * 0.55, t + 0.002); bg.gain.setTargetAtTime(0, t + 0.002, 0.018);
      chain(b, bg, dest);
      nz.start(t, Math.random() * 3); nz.stop(t + 0.35); b.start(t); b.stop(t + 0.15);
      cleanupOn(nz, [bp, lp, ng, b, bg]);
    }
    function hat(dest, t, vel = 1, o = {}) {
      const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
      const hp = filter('highpass', o.hp ?? 7500, 0.7), bp = filter('bandpass', o.bp ?? 10000, 0.8), g = gain(0);
      const dec = o.decay ?? 0.045, peak = (o.level ?? 0.12) * vel;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.0015);
      g.gain.setTargetAtTime(0, t + 0.0015, dec / 3);
      const nodes = [hp, bp, g];
      if (o.lp) { const l = filter('lowpass', o.lp, 0.5); chain(nz, hp, bp, l, g, dest); nodes.push(l); }
      else chain(nz, hp, bp, g, dest);
      nz.start(t, Math.random() * 3); nz.stop(t + dec * 3 + 0.02);
      cleanupOn(nz, nodes);
    }
    function rim(dest, t, vel = 1, o = {}) {
      const a = osc('triangle', 820), b = osc('triangle', 1720), g = gain(0);
      const peak = (o.level ?? 0.16) * vel;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.001); g.gain.setTargetAtTime(0, t + 0.001, 0.011);
      a.connect(g); b.connect(g);
      const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
      const bp = filter('bandpass', 1800, 4), ng = gain(0);
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(peak * 1.4, t + 0.001); ng.gain.setTargetAtTime(0, t + 0.001, 0.012);
      chain(nz, bp, ng, dest); g.connect(dest);
      for (const s of [a, b]) { s.start(t); s.stop(t + 0.12); }
      nz.start(t, Math.random() * 3); nz.stop(t + 0.12);
      cleanupOn(a, [b, g, nz, bp, ng]);
    }
    function shaker(dest, t, vel = 1, o = {}) {
      const nz = ctx.createBufferSource(); nz.buffer = noise('white', 4);
      const hp = filter('highpass', 5200, 0.7), bp = filter('bandpass', 7800, 0.9), g = gain(0);
      const peak = (o.level ?? 0.1) * vel;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.setTargetAtTime(0, t + 0.012, 0.022);
      chain(nz, hp, bp, g, dest);
      nz.start(t, Math.random() * 3); nz.stop(t + 0.16);
      cleanupOn(nz, [hp, bp, g]);
    }

    return { ctx, mtof, osc, gain, filter, panner, chain, noise, scope, rhodes, felt, wurli, mallet, pad, bass, kick, snare, clap, hat, rim, shaker, curve };
  }
  return { create, mtof };
})();

/* ============================================================
   MODULE 3 of 5: MUSIC TRACKS.
   Each track: create(ctx, out, R, L, startStep) → { step(i, t), dispose(t) }
   step() is called once per 16th note with its un-swung grid time.
   R() is a seeded RNG, L the synth library.
   ============================================================ */
const Tracks = (() => {
  /* ---- shared musical helpers ---- */
  const helpers = R => ({
    rr: (a, b) => a + R() * (b - a),
    chance: p => R() < p,
    pick: a => a[Math.floor(R() * a.length)],
    weighted(obj) {                        // {key: weight}
      const ks = Object.keys(obj), tot = ks.reduce((s, k) => s + obj[k], 0);
      let x = R() * tot; for (const k of ks) { x -= obj[k]; if (x <= 0) return k; } return ks[ks.length - 1];
    },
    /** choose among inversions of a voicing, the one closest to the previous voicing (with some randomness) */
    voiceLead(base, prev, lo, hi) {
      const cands = [base];
      const up = [...base.slice(1), base[0] + 12], down = [base[base.length - 1] - 12, ...base.slice(0, -1)];
      if (up[up.length - 1] <= hi) cands.push(up);
      if (down[0] >= lo) cands.push(down);
      if (!prev) return cands[Math.floor(R() * cands.length)];
      const dist = v => v.reduce((s, n, i) => s + Math.abs(n - (prev[i] ?? n)), 0);
      cands.sort((a, b) => dist(a) - dist(b));
      return R() < 0.75 ? cands[0] : cands[Math.min(cands.length - 1, 1)];
    },
    /** keep only scale notes that don't rub a semitone against the current chord */
    fit(scale, chordNotes) {
      const pcs = new Set(chordNotes.map(n => ((n % 12) + 12) % 12));
      const ok = scale.filter(n => { const pc = n % 12; return pcs.has(pc) || !(pcs.has((pc + 1) % 12) || pcs.has((pc + 11) % 12)); });
      return ok.length >= 3 ? ok : scale;
    },
    /** melodic phrase generator: mostly steps, small leaps that resolve back, never a stored hook */
    phrase(scale, len, startIdx, history) {
      for (let tries = 0; tries < 6; tries++) {
        let idx = startIdx, notes = [scale[idx]], leapDir = 0;
        for (let k = 1; k < len; k++) {
          let move;
          if (leapDir) { move = -leapDir; leapDir = 0; }
          else if (R() < 0.72) move = R() < 0.5 ? -1 : 1;
          else { move = (R() < 0.5 ? -1 : 1) * (2 + Math.floor(R() * 2)); leapDir = Math.sign(move); }
          idx = Math.max(0, Math.min(scale.length - 1, idx + move));
          notes.push(scale[idx]);
        }
        const sig = notes.map((n, i) => i ? n - notes[i - 1] : 0).join(',');
        if (!history.includes(sig) || tries === 5) {
          history.push(sig); if (history.length > 4) history.shift();
          return notes;
        }
      }
    },
  });

  /* =========================================================
     TRACK 1: LO-FI (86 BPM, C major, soft tape-synth chords over a dusty groove, with three written
     electric-piano tunes that return with small twists, and rests between them; see TUNES and FORM)
     ========================================================= */
  const lofi = {
    id: 'lofi', name: 'Lo-fi', bpm: 86, tonic: 72, trim: 1.87,
    create(ctx, out, R, L, startStep = 0) {
      const H = helpers(R), S = L.scope(), s16 = 60 / 86 / 4;
      const swing = (2 * 0.57 - 1) * s16;
      const sw = k => (k % 2 ? swing : 0);
      const hum = ms => (R() * 2 - 1) * ms / 1000;

      const verb = S.reverb({ rt60: 1.5, pre: 0.015, lpStart: 6000, lpEnd: 1400, hp: 240, lp: 6000, level: 0.9 });
      verb.output.connect(out);
      // keys: a soft, held tape-synth chord (barely-there wow) → LPF (slow drift) → presence dip → slow pan → out (+ reverb send)
      const keys = S.gain(1), tape = S.tapeWow({ wow: 2, wow2: 1, flutter: 0.5 });
      const kLP = S.filter('lowpass', 2400, 0.6), kDip = S.filter('peaking', 3000, 0.8, -3.5), kHP = S.filter('highpass', 110, 0.6);
      const pan = S.autopan(0.15, 0.25), kSend = S.gain(0.24);
      L.chain(keys, tape.input); L.chain(tape.output, kHP, kLP, kDip, pan, out); pan.connect(kSend); kSend.connect(verb.input);
      S.lfo(kLP.frequency, 0.0111, 700);                // ~90 s filter drift
      S.lfo(kSend.gain, 0.017, 0.05);
      const drums = S.gain(1), dLP = S.filter('lowpass', 7600, 0.5), dSat = S.drive(1.4), dSend = S.gain(0.07);
      L.chain(drums, dSat, dLP, out); dLP.connect(dSend); dSend.connect(verb.input);
      S.lfo(dLP.frequency, 0.037, 1300);
      const bassBus = S.gain(0.3), bLP = S.filter('lowpass', 520, 0.6); L.chain(bassBus, bLP, out);
      S.crackle(out, 0.22, 6);                          // a little less dust, so the music sits in front
      S.hiss(out, 0.005, { hp: 1000, lp: 8000 });
      // melody: a warm electric piano an octave above the chords, with its own touch of room
      const lead = S.gain(1), lLP = S.filter('lowpass', 3400, 0.6), lSend = S.gain(0.3);
      L.chain(lead, lLP, out); lLP.connect(lSend); lSend.connect(verb.input);
      let shaker = false;

      // consonant voicings: a clean triad over the bass note (no half-step rubs anywhere)
      const Fmaj7 = { b: 41, v: [57, 60, 64] }, Em7 = { b: 40, v: [55, 59, 62] }, Dm7 = { b: 38, v: [57, 60, 65] };
      const Cmaj7 = { b: 36, v: [55, 59, 64] }, Am7 = { b: 45, v: [55, 60, 64] }, G = { b: 43, v: [55, 59, 62] };
      const A = [Fmaj7, Em7, Dm7, Cmaj7], B = [Dm7, G, Cmaj7, Am7], C = [Am7, Fmaj7, Cmaj7, G];
      /* Three original 8-bar tunes, one bar per row: [16th step, MIDI note, length in 16ths]. Each chord lasts two bars.
         A is the hook (a small rise that settles back), B is one falling sigh stepped down through the chords, C asks and answers. */
      const TUNES = {
        A: { bank: C, notes: [                                                     // Am7 Fmaj7 Cmaj7 G
          [[2, 76, 2], [4, 79, 2], [6, 76, 6]], [[2, 74, 2], [4, 72, 4], [10, 69, 4]],
          [[2, 76, 2], [4, 79, 2], [6, 81, 6]], [[2, 79, 2], [4, 76, 6]],
          [[2, 76, 2], [4, 79, 2], [6, 76, 6]], [[2, 74, 2], [4, 72, 4], [10, 67, 4]],
          [[0, 74, 3], [3, 76, 3], [6, 74, 4], [12, 71, 4]], [[0, 74, 8]]] },
        B: { bank: A, notes: [                                                     // Fmaj7 Em7 Dm7 Cmaj7
          [[0, 81, 6], [6, 79, 2], [8, 76, 6]], [[4, 72, 2], [6, 76, 6]],
          [[0, 79, 6], [6, 76, 2], [8, 74, 6]], [[4, 71, 2], [6, 74, 6]],
          [[0, 77, 6], [6, 74, 2], [8, 72, 6]], [[4, 69, 2], [6, 72, 6]],
          [[0, 76, 6], [6, 74, 2], [8, 72, 6]], [[4, 67, 4], [8, 72, 8]]] },
        C: { bank: B, notes: [                                                     // Dm7 G Cmaj7 Am7
          [[3, 69, 3], [6, 72, 2], [8, 77, 6]], [[0, 77, 2], [2, 74, 2], [4, 72, 8]],
          [[3, 71, 3], [6, 74, 2], [8, 79, 6]], [[0, 76, 2], [2, 74, 2], [4, 71, 8]],
          [[3, 72, 3], [6, 76, 2], [8, 79, 6]], [[0, 81, 2], [2, 79, 2], [4, 76, 8]],
          [[3, 76, 3], [6, 72, 2], [8, 69, 6]], [[0, 72, 2], [2, 74, 2], [4, 76, 8]]] },
      };
      const FORM = [null, 'A', null, 'B', 'A', null, 'C', 'A'];                      // 8 bars each; null = chords and beat only, so the ear can rest
      let bank = A, prevV = null, part = null, secBar = -1, twist = 0;
      let noBeat = 0, noHats = 0, cur = A[0], kv = 0, ghostP = 0.12, quick = false, turn = false, fillBar = -1;
      const TURN = [G, Dm7, Em7];
      const KICKS = [[0, 7, 10], [0, 10], [0, 7, 10, 13], [0, 3, 10]];
      const KEYS_LEVEL = 0.034, TOUCH_LEVEL = 0.06;

      function onBar(bar, t) {
        if (noBeat > 0) noBeat--; if (noHats > 0) noHats--;   // count down first, so a rest set below lasts its full length in step() too
        const cycleBar = bar % 8;
        if (cycleBar === 0 || secBar < 0) {                // a new section (or joining mid-song)
          const sec = Math.floor(bar / 8), loop = Math.floor(sec / FORM.length);
          part = FORM[sec % FORM.length];
          if (loop && (part === 'B' || part === 'C')) part = H.pick(['B', 'C']);
          if (part) bank = TUNES[part].bank; else if (sec) bank = H.pick([A, B, C].filter(b => b !== bank));
          twist = loop ? H.pick([0, 1, 2]) : part === 'A' && sec === 4 ? 1 : part === 'A' && sec === 7 ? 2 : 0;   // a returning tune: a soft second voice below, or a quiet echo after each line
          quick = !part && sec > 0 && H.chance(0.35);      // some melody-free sections move one chord per bar
          shaker = sec > 0 && H.chance(0.5); secBar = bar;
        }
        if (bar % 16 === 0 && bar > 0) {                  // density shifts: one layer at a time
          if (H.chance(0.25)) noBeat = 4; else if (H.chance(0.15)) noHats = 8;
        }
        const isTurn = turn && cycleBar === 7;
        if (quick || bar % 2 === 0 || isTurn) {
          if (isTurn) cur = H.pick(TURN.filter(c => c.b !== cur.b));  // turnaround chord closing the cycle
          else {
            cur = bank[quick ? bar % 4 : (cycleBar >> 1) % 4];
            if (cur === Em7 && !part && H.chance(0.25)) cur = Am7;
          }
          turn = !quick && !part && cycleBar === 6 && H.chance(0.35);
          const span = quick || isTurn || turn ? 16 : 32;
          const v = H.voiceLead(cur.v, prevV, 52, 72); prevV = v;
          // soft synth chord that lets go an 8th before the next change, so each change is heard
          v.forEach((m, k) => L.pad(keys, m, t + k * 0.012, (span - 2) * s16, KEYS_LEVEL, { attack: 0.12, release: 0.35, detune: 6, spread: 0.4, bright: 2.2 }));
          // plus a light, dark electric-piano touch on the change (and sometimes on the next bar), steady, no random hits
          const touches = span === 32 && H.chance(0.5) ? [0, 16] : [0];
          touches.forEach(off => v.forEach((m, k) => L.rhodes(keys, m, t + off * s16 + k * 0.012, 5 * s16, off ? 0.42 : 0.5, { level: TOUCH_LEVEL, bark: 0.7, tine: 0.1, decay: 1.0, release: 0.15 })));
        }
        // bass follows the kick, ~15 ms behind
        const bt = t + 0.015, root = cur.b, fifth = cur.b + 7;
        L.bass(bassBus, root, bt, 6 * s16, 0.9);
        if (H.chance(0.7)) L.bass(bassBus, root, bt + 7 * s16 + sw(7), 2.5 * s16, 0.6);
        L.bass(bassBus, H.chance(0.6) ? fifth : root, bt + 10 * s16, 5 * s16, 0.75);
        if (bar % 4 === 0) { kv = H.chance(0.55) ? 0 : 1 + Math.floor(R() * 3); ghostP = H.rr(0.06, 0.22); }
        if (part) TUNES[part].notes[cycleBar].forEach(([p, m, len], k, row) => {
          const play = (mm, at, l, vel) => L.rhodes(lead, mm, t + at * s16 + sw(at) + hum(6), l * s16 * 0.95, vel, { level: 0.08, bark: 0.35, tine: 0.32, decay: 1.3, release: 0.22 });
          const vel = len >= 6 ? H.rr(0.56, 0.64) : H.rr(0.48, 0.56);
          play(m, p, len, vel);
          if (twist === 1 && len >= 4) {                   // a soft second voice: the chord tone a third to a sixth below
            const low = cur.v.flatMap(n => [n, n + 12]).filter(n => m - n >= 3 && m - n <= 9).sort((x, y) => y - x)[0];
            if (low) play(low, p, len, vel * 0.5);
          }
          if (twist === 2 && cycleBar % 2 && k === row.length - 1) play(m + 12 <= 84 ? m + 12 : m, Math.min(14, p + 4), 2, vel * 0.5);
        });
      }

      return {
        step(i, t) {
          const bar = Math.floor(i / 16), s = i % 16;
          if (s === 0) onBar(bar, t);
          const var4 = bar % 4 === 3, beat = noBeat === 0, tt = t + sw(s);
          if (beat) {
            const kicks = var4 ? [0, 8, 10] : KICKS[kv];
            if (kicks.includes(s)) L.kick(drums, tt + hum(4), H.rr(0.85, 1), { level: 0.14, f1: 52 });
            if (s === 4 || s === 12) L.snare(drums, tt + 0.012 + hum(3), H.rr(0.8, 0.95), { freq: 1900, decay: 0.16, lp: 5200, level: 0.21 });
            if (s === 15 && H.chance(0.5)) L.snare(drums, tt + 0.01, H.rr(0.15, 0.25), { freq: 2100, decay: 0.08, lp: 5200, level: 0.21 });
            if (var4 && s === 10 && H.chance(0.3)) L.snare(drums, tt + 0.01, 0.2, { freq: 2100, decay: 0.08, lp: 5200, level: 0.21 });
            if (bar % 8 === 7 && s >= 13 && fillBar === bar) L.snare(drums, tt + 0.008, 0.22 + (s - 13) * 0.1, { freq: 2100, decay: 0.07, lp: 5600, level: 0.21 });   // a small fill into the next section
          }
          if (s === 0 && bar % 8 === 7) fillBar = H.chance(0.55) ? bar : -1;
          if (shaker && beat && s % 2 === 1) L.shaker(drums, tt + hum(4), s % 4 === 3 ? 0.5 : 0.32, { level: 0.08 });
          if (noHats === 0) {
            const open = bar % 5 === 4 && s === 14;
            if (s % 2 === 0) L.hat(drums, tt + hum(5), (s % 4 === 0 ? 0.55 : 0.36) + hum(80), { lp: 8500, decay: open ? 0.16 : 0.045, level: 0.21 });
            else if (H.chance(ghostP)) L.hat(drums, tt + hum(5), 0.18, { lp: 8500, level: 0.21 });
          }
        },
        dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
      };
    },
  };

  /* =========================================================
     TRACK 2: OFF-BEAT (94 BPM, Eb, loose drums + a mellow electric piano, with three written vibraphone tunes; see TUNES and FORM)
     ========================================================= */
  const offbeat = {
    id: 'offbeat', name: 'Off-beat', bpm: 94, tonic: 75, trim: 1.39,
    create(ctx, out, R, L, startStep = 0) {
      const H = helpers(R), S = L.scope(), s16 = 60 / 94 / 4;
      const swingAt = (pct, k) => (k % 2 ? (2 * pct - 1) * s16 : 0);
      const hum = ms => (R() * 2 - 1) * ms / 1000;

      const verb = S.reverb({ rt60: 1.1, pre: 0.012, lpStart: 7000, lpEnd: 1800, hp: 260, lp: 7000, level: 0.85 });
      verb.output.connect(out);
      const keys = S.gain(1), kDrive = S.drive(1.1), kLP = S.filter('lowpass', 2600, 0.6), kHP = S.filter('highpass', 120, 0.6);
      const trem = S.tremolo(4.4, 0.1), kPan = S.autopan(0.13, 0.3), kSend = S.gain(0.18);
      L.chain(keys, kDrive, kHP, kLP, trem, kPan, out); kPan.connect(kSend); kSend.connect(verb.input);
      S.lfo(kLP.frequency, 0.0093, 800);
      const drums = S.gain(1), dLP = S.filter('lowpass', 9500, 0.5), dSend = S.gain(0.06);
      L.chain(drums, dLP, out); dLP.connect(dSend); dSend.connect(verb.input);
      S.lfo(dLP.frequency, 0.029, 1500);
      const bassBus = S.gain(0.4), bLP = S.filter('lowpass', 700, 0.6); L.chain(bassBus, bLP, out);
      S.crackle(out, 0.14, 3.5);
      S.hiss(out, 0.0035, { hp: 1500, lp: 9000 });
      const lead = S.gain(1), lSend = S.gain(0.28); lead.connect(out); lead.connect(lSend); lSend.connect(verb.input);
      let fillBar = -1;

      // consonant voicings: a clean triad over the bass note
      const PROG = [
        { b: 44, v: [60, 63, 67] },              // Abmaj7 (IV)
        { b: 43, v: [58, 62, 65] },              // Gm7 (iii)
        { b: 41, v: [56, 60, 63] },              // Fm7 (ii)
        { b: 46, v: [56, 60, 63] },              // Fm/Bb = Bb11 (V)
      ];
      const SUB_I = { b: 39, v: [58, 62, 67] }, SUB_vi = { b: 36, v: [55, 58, 63] };   // Ebmaj7, Cm7
      const PROG_B = [SUB_I, SUB_vi, PROG[0], PROG[3]];                                   // I–vi–IV–V, alternates by 8-bar section
      /* Three original 8-bar tunes, one bar per row: [16th step, MIDI note]. One chord per bar.
         A is the hook (a nudged, repeated note), B rolls down through the chords, C drops in late and leaves space. */
      const TUNES = {
        A: { b: true, notes: [                                                     // Eb Cm Ab Bb11
          [[0, 79], [3, 79], [6, 82], [10, 79]], [[0, 75], [3, 75], [6, 79], [10, 75]],
          [[0, 72], [3, 72], [6, 75], [8, 79], [12, 75]], [[2, 77], [4, 75], [8, 72]],
          [[0, 79], [3, 79], [6, 82], [10, 79]], [[0, 75], [3, 75], [6, 79], [10, 75]],
          [[0, 84], [3, 82], [6, 79], [10, 75]], [[0, 77], [6, 77], [8, 82]]] },
        B: { b: false, notes: [                                                    // Ab Gm Fm Bb11
          [[2, 75], [4, 79], [6, 84], [10, 79]], [[0, 82], [3, 79], [6, 77], [10, 74]],
          [[2, 72], [4, 75], [6, 80], [10, 77]], [[0, 75], [3, 72], [6, 70], [8, 72]],
          [[2, 75], [4, 79], [6, 84], [10, 87]], [[0, 86], [3, 82], [6, 79], [10, 82]],
          [[0, 80], [3, 77], [6, 75], [10, 72]], [[0, 70], [6, 72], [8, 75]]] },
        C: { b: true, notes: [                                                     // Eb Cm Ab Bb11
          [[4, 82], [6, 79], [10, 74]], [[4, 79], [6, 75], [10, 70]],
          [[4, 75], [6, 72], [8, 79]], [[4, 77], [6, 75], [8, 72]],
          [[4, 82], [6, 79], [10, 74]], [[4, 79], [6, 75], [10, 70]],
          [[2, 72], [4, 75], [6, 79], [10, 84]], [[0, 82]]] },
      };
      const FORM = [null, 'A', 'B', null, 'A', 'C', null, 'A'];                      // 8 bars each; null = chords and beat only, so the ear can rest
      let part = null, secBar = -1, twist = 0;
      // one steady comping figure per 4-bar phrase: [16th offset, length in 16ths]
      const FIGS = [[[0, 6], [10, 5]], [[0, 3], [6, 8]], [[2, 5], [10, 5]], [[0, 14]], [[0, 7], [8, 7]]];
      let prevV = null, fig = 0, kickLate = 0.02, snareOff = 0.02, useB = false;
      let dropHats = 0, dropKick = 0, cur = PROG[0], next = PROG[1];

      function chordFor(bar) {
        if (useB) return PROG_B[bar % 4];
        const c = PROG[bar % 4];
        if (part) return c;                                // written tunes keep their own chords
        if (bar % 4 === 0 && bar % 7 >= 5) return SUB_I;
        if (bar % 4 === 1 && bar % 11 >= 8) return SUB_vi;
        return c;
      }
      function onBar(bar, t) {
        if (dropHats > 0) dropHats--; if (dropKick > 0) dropKick--;   // count down first, so a rest set below lasts its full length in step() too
        if (bar % 8 === 0 || secBar < 0) {                 // a new section (or joining mid-song)
          const sec = Math.floor(bar / 8), loop = Math.floor(sec / FORM.length);
          part = FORM[sec % FORM.length];
          if (loop && (part === 'B' || part === 'C')) part = H.pick(['B', 'C']);
          useB = part ? TUNES[part].b : sec > 0 && H.chance(0.45);
          twist = loop ? H.pick([0, 1, 2]) : part === 'A' && sec === 4 ? 1 : part === 'A' && sec === 7 ? 2 : 0;   // a returning tune: a soft second voice below, or a quiet echo after each line
          secBar = bar;
        }
        cur = chordFor(bar); next = chordFor(bar + 1);
        kickLate = H.rr(0.015, 0.03);
        if (bar % 8 === 0) snareOff = H.chance(0.5) ? -H.rr(0.005, 0.01) : H.rr(0.018, 0.025);
        if (bar % 8 === 0 && bar > 0) { if (H.chance(0.2)) dropHats = 4; else if (H.chance(0.15)) dropKick = 2; }
        const v = H.voiceLead(cur.v, prevV, 55, 72); prevV = v;
        if (bar % 4 === 0) { let f; do { f = Math.floor(R() * FIGS.length); } while (f === fig); fig = f; }
        FIGS[fig].forEach(([off, len], k) => {          // tight and steady: the looseness lives in the drums and bass
          const tt = t + off * s16 + swingAt(0.56, off);
          v.forEach((m, j) => L.rhodes(keys, m, tt + j * 0.012, len * s16 * 0.95, k === 0 ? 0.55 : 0.45, { level: 0.102, bark: 0.6, tine: 0.08, decay: 1.4, release: 0.12 }));
        });
        // syncopated bass: root, follow-kick, push on the "and" of 4
        const bt = t + kickLate + 0.008;
        L.bass(bassBus, cur.b, bt, 2.2 * s16, 0.9, { saw: 0.35, lp: 700 });
        if (H.chance(0.75)) L.bass(bassBus, cur.b, bt + 3 * s16 + swingAt(0.55, 3), 1.6 * s16, 0.65, { saw: 0.35, lp: 700 });
        L.bass(bassBus, H.chance(0.5) ? cur.b + 12 : cur.b + 7, bt + 10 * s16, 2 * s16, 0.7, { saw: 0.35, lp: 700 });
        const approach = H.chance(0.5) ? next.b : cur.b + 7;   // chord tones only (no chromatic passing notes)
        L.bass(bassBus, approach, bt + 14 * s16 + swingAt(0.55, 14), 1.6 * s16, 0.6, { saw: 0.35, lp: 700 });
        if (bar % 8 === 7) fillBar = H.chance(0.6) ? bar : -1;
        if (part) TUNES[part].notes[bar % 8].forEach(([p, m], k, row) => {
          const play = (mm, at, vel) => L.mallet(lead, 'vibe', mm, t + at * s16 + swingAt(0.58, at) + hum(5), vel, { level: 0.1 });
          const vel = p % 4 === 0 ? H.rr(0.6, 0.68) : H.rr(0.54, 0.62);
          play(m, p, vel);
          if (twist === 1 && p % 2 === 0) {                // a soft second voice: a chord tone a third to a sixth below
            const low = cur.v.flatMap(n => [n, n + 12]).filter(n => [3, 4, 5, 8, 9].includes(m - n)).sort((x, y) => y - x)[0];
            if (low) play(low, p, vel * 0.48);
          }
          if (twist === 2 && k === row.length - 1) play(m, Math.min(15, p + 3), vel * 0.48);
        });
      }

      const HATS = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0];
      return {
        step(i, t) {
          const bar = Math.floor(i / 16), s = i % 16;
          if (s === 0) onBar(bar, t);
          if (dropKick === 0) {
            const k = [0, 3, 10, 13];
            if (k.includes(s) && !(s === 13 && H.chance(0.4))) L.kick(drums, t + swingAt(0.52, s) + kickLate + hum(4), H.rr(0.8, 1), { f0: 115, f1: 52, decay: 0.28, level: 0.32 });
          }
          if (s === 4 || s === 12) L.snare(drums, t + snareOff + hum(3), H.rr(0.75, 0.9), { freq: 2300, decay: 0.12, lp: 7000, level: 0.4 });
          if (fillBar === bar && (s === 13 || s === 14 || s === 15)) L.snare(drums, t + swingAt(0.56, s) + 0.006, 0.25 + (s - 13) * 0.12, { freq: 2400, decay: 0.07, lp: 7000, level: 0.4 });   // a small fill into the next section
          if ((s === 7 || s === 14) && H.chance(0.6)) L.rim(drums, t + swingAt(0.6, s) + H.rr(0.005, 0.02), H.rr(0.2, 0.35), { level: 0.26 });
          if (dropHats === 0 && HATS[s] && H.chance(0.75)) {
            const acc = s % 4 === 2 ? 0.6 : s % 2 === 0 ? 0.5 : 0.3;
            L.hat(drums, t + swingAt(0.6, s) + hum(6), acc * H.rr(0.85, 1.1), { decay: 0.035, level: 0.4, hp: 8000 });
          }
        },
        dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
      };
    },
  };

  /* =========================================================
     TRACK 3: AIRY (72 BPM, D Lydian pads, felt arpeggio, bells; three sparse, quiet felt-piano tunes, each followed by a rest; see TUNES and FORM)
     ========================================================= */
  const airy = {
    id: 'airy', name: 'Airy', bpm: 72, tonic: 74, trim: 1.36,
    create(ctx, out, R, L, startStep = 0) {
      const H = helpers(R), S = L.scope(), s16 = 60 / 72 / 4;
      const hum = ms => (R() * 2 - 1) * ms / 1000;

      const verb = S.reverb({ rt60: 5, pre: 0.05, lpStart: 12000, lpEnd: 4500, hp: 260, lp: 12000, level: 0.8, shelf: 5 });
      verb.output.connect(out);
      const pads = S.gain(1), pHP = S.filter('highpass', 160, 0.6), pLP = S.filter('lowpass', 2300, 0.5);
      const pShelf = S.filter('lowshelf', 250, 0.7, -2), cho = S.chorus({ rate: 0.19, depth: 0.003, mix: 0.55 }), pSend = S.gain(0.45);
      L.chain(pads, pHP, pLP, pShelf, cho.input); cho.output.connect(out); cho.output.connect(pSend); pSend.connect(verb.input);
      S.lfo(pLP.frequency, 0.06, 600); S.lfo(pLP.frequency, 0.023, 350);
      S.lfo(pads.gain, 0.11, 0.08);
      const arp = S.gain(1), aHP = S.filter('highpass', 180, 0.6), aSend = S.gain(0.5), aPan = S.autopan(0.07, 0.35);
      L.chain(arp, aHP, aPan, out); aPan.connect(aSend); aSend.connect(verb.input);
      const bells = S.gain(1.5), bSend = S.gain(0.9); L.chain(bells, out); bells.connect(bSend); bSend.connect(verb.input);
      const sub = S.gain(1), sLP = S.filter('lowpass', 200, 0.6); L.chain(sub, sLP, out);
      const shim = S.gain(1), shHP = S.filter('highpass', 700, 0.6), shLP = S.filter('lowpass', 7500, 0.5), shSend = S.gain(0.7);
      L.chain(shim, shHP, shLP, out); shLP.connect(shSend); shSend.connect(verb.input);
      S.lfo(shim.gain, 0.031, 0.35);
      S.hiss(out, 0.008, { hp: 3500, lp: 13000 });
      const mel = S.gain(1), mHP = S.filter('highpass', 220, 0.6), mSend = S.gain(0.55);
      L.chain(mel, mHP, out); mHP.connect(mSend); mSend.connect(verb.input);
      const perc = S.gain(1), pcLP = S.filter('lowpass', 7000, 0.5), pcSend = S.gain(0.25);
      L.chain(perc, pcLP, out); pcLP.connect(pcSend); pcSend.connect(verb.input);
      let melody = false, shaker = false;

      const CH = {
        D:  { b: 38, v: [57, 61, 64, 66, 73] },
        Bm: { b: 47, v: [57, 62, 64, 66, 74] },
        G:  { b: 43, v: [57, 59, 62, 66, 73] },
        A:  { b: 45, v: [57, 59, 62, 64, 71] },
        Em: { b: 40, v: [59, 62, 66, 67, 71] },
      };
      const NEXT = {
        D: { Bm: 3, G: 4, Em: 2, A: 1 }, Bm: { G: 4, Em: 2, A: 2 }, G: { D: 3, A: 3, Em: 2, Bm: 1 },
        A: { D: 4, Bm: 3, G: 2 }, Em: { A: 3, G: 2, D: 2 },
      };
      const BELL = [74, 76, 78, 81, 83, 86, 88];       // D pentatonic, D5–E6
      /* Three original 8-bar tunes, one bar per row: [16th step, MIDI note]. Each sits on two chords, four bars apiece.
         About one note a bar, so there's air between them. A drifts down and floats back up, B climbs, C starts high and settles. */
      const TUNES = {
        A: { ch: ['D', 'G'], notes: [
          [[0, 81], [8, 78]], [[4, 74]], [[0, 81], [8, 83]], [],
          [[0, 83], [8, 78]], [[4, 74]], [[0, 76], [8, 74]], []] },
        B: { ch: ['Bm', 'A'], notes: [
          [[0, 74], [8, 78]], [[0, 83]], [[8, 81]], [[0, 78]],
          [[0, 76], [8, 81]], [[0, 83]], [[8, 76]], [[0, 69]]] },
        C: { ch: ['Em', 'G'], notes: [
          [[0, 86], [8, 83]], [[8, 79]], [[8, 76]], [],
          [[0, 83], [8, 81]], [[8, 78]], [[0, 76]], [[0, 74]]] },
      };
      const FORM = [null, 'A', null, 'B', null, 'A', null, 'C'];                     // 8 bars each; null = pads and ripples only, so every tune is followed by a rest
      let part = null, secBar = -1;
      let chord = 'D', arpMode = 1, arpIdx = 0, arpDir = 1, arpTones = [];

      function onChord(t) {
        const c = CH[chord], dur = 64 * s16;
        c.v.forEach(m => L.pad(pads, m, t, dur, 0.05, { attack: 3, release: 5.5, detune: 8, bright: 7 }));
        c.v.slice(-2).forEach(m => L.pad(shim, m + 12, t + 0.8, dur, 0.014, { attack: 4, release: 5, detune: 5, spread: 0.8, bright: 6 }));  // airy octave shimmer
        L.pad(sub, c.b, t, dur, 0.05, { attack: 3, release: 4, detune: 0, spread: 0, bright: 1.2 });
        const tones = [...c.v.slice(0, 4), c.b + 24, c.b + 36].filter(n => n >= 60 && n <= 81).sort((a, b) => a - b);
        arpTones = [...new Set(tones)];
      }
      return {
        step(i, t) {
          const bar = Math.floor(i / 16), s = i % 16;
          if (s === 0 && (bar % 8 === 0 || secBar < 0)) {  // a new section (or joining mid-song)
            const sec = Math.floor(bar / 8), loop = Math.floor(sec / FORM.length);
            part = FORM[sec % FORM.length]; melody = !!part;
            if (loop && (part === 'B' || part === 'C')) part = H.pick(['B', 'C']);
            shaker = sec > 0 && H.chance(0.45); secBar = bar;
          }
          if (i % 64 === 0 || i === startStep) {
            if (part) chord = TUNES[part].ch[(bar % 8) >> 2];
            else if (i > startStep) chord = H.weighted(NEXT[chord]);
            onChord(t);
          }
          if (s === 0 && bar % 16 === 0 && bar > 0) arpMode = H.weighted({ 0: 1, 1: 4, 2: 2 }) | 0;
          if (s === 0 && part) TUNES[part].notes[bar % 8].forEach(([p, m]) => {   // soft, and left to ring
            L.felt(mel, m, t + p * s16 + hum(8), s16 * 10, p === 0 ? H.rr(0.5, 0.58) : H.rr(0.43, 0.52), { bright: 1700, level: 0.16, decay: 3.8 });
          });
          if (shaker && s % 2 === 0) L.shaker(perc, t + hum(6), s % 4 === 2 ? 0.5 : 0.28, { level: 0.06 });
          if (s % 2 === 0 && arpMode > 0 && arpTones.length) {
            const dens = ((arpMode === 2 ? 0.62 : 0.48) + 0.14 * Math.sin(2 * Math.PI * bar / 13)) * (melody ? 0.35 : 1);   // the ripple thins out under the melody
            if (H.chance(dens)) {
              arpIdx += arpDir;
              if (arpIdx >= arpTones.length - 1 || arpIdx <= 0 || H.chance(0.15)) arpDir *= -1;
              arpIdx = Math.max(0, Math.min(arpTones.length - 1, arpIdx));
              const acc = s % 8 === 0 ? 0.5 : 0.36;
              L.felt(arp, arpTones[arpIdx], t + hum(8), s16 * 3, acc * H.rr(0.8, 1.1), { bright: 1100, level: 0.2, decay: 3.2 });
            }
          }
          if (s % 2 === 0 && H.chance(melody ? 0.05 : 0.12)) L.mallet(bells, H.chance(0.5) ? 'bell' : 'glass', H.pick(H.fit(BELL, CH[chord].v)), t + hum(10), H.rr(0.35, 0.55));
        },
        dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 12000); },
      };
    },
  };

  /* =========================================================
     TRACK 4: UPBEAT (112 BPM, Bb, warm chill-house / nu-disco)
     four-on-the-floor soft kick, offbeat hats, funky bass,
     pumping chord stabs, and three written 8-bar tunes on an echoing
     glass lead that return with small twists (see TUNES and FORM)
     ========================================================= */
  const upbeat = {
    id: 'upbeat', name: 'Upbeat', bpm: 112, tonic: 70, trim: 2.8,
    create(ctx, out, R, L, startStep = 0) {
      const H = helpers(R), S = L.scope(), s16 = 60 / 112 / 4;
      const swing = (2 * 0.54 - 1) * s16, sw = k => (k % 2 ? swing : 0);
      const hum = ms => (R() * 2 - 1) * ms / 1000;

      const verb = S.reverb({ rt60: 1.4, pre: 0.02, lpStart: 9000, lpEnd: 2500, hp: 300, lp: 9000, level: 0.8 });
      verb.output.connect(out);
      // sidechain-style pump shared by pads + stabs (ducks on each kick)
      const pump = S.gain(1); pump.connect(out);
      const pads = S.gain(0.59), pHP = S.filter('highpass', 220, 0.6), pLP = S.filter('lowpass', 2200, 0.5), pSend = S.gain(0.3);
      L.chain(pads, pHP, pLP, pump); pLP.connect(pSend); pSend.connect(verb.input);
      S.lfo(pLP.frequency, 0.021, 600);
      const stabs = S.gain(1), stHP = S.filter('highpass', 200, 0.6), stLP = S.filter('lowpass', 2800, 0.6), stDip = S.filter('peaking', 3000, 0.8, -3), stSend = S.gain(0.2);
      const stTrem = S.tremolo(4.8, 0.12);
      L.chain(stabs, stHP, stLP, stDip, stTrem, pump);
      S.lfo(stLP.frequency, 0.017, 500); stDip.connect(stSend); stSend.connect(verb.input);
      // lead with a dotted-8th echo
      const lead = S.gain(1), leHP = S.filter('highpass', 300, 0.6), lePan = S.autopan(0.11, 0.35), leSend = S.gain(0.25);
      const dly = S.add(ctx.createDelay(1)); dly.delayTime.value = 3 * s16;
      const fb = S.gain(0.32), echoLP = S.filter('lowpass', 3000, 0.5), echoOut = S.gain(0.35);
      L.chain(lead, leHP, lePan, out); lePan.connect(leSend); leSend.connect(verb.input);
      lePan.connect(dly); L.chain(dly, echoLP, fb, dly); echoLP.connect(echoOut); echoOut.connect(out);
      const drums = S.gain(1), drLP = S.filter('lowpass', 12000, 0.5), drSend = S.gain(0.07);
      L.chain(drums, drLP, out); drLP.connect(drSend); drSend.connect(verb.input);
      const bassBus = S.gain(0.18), bLP = S.filter('lowpass', 900, 0.7); L.chain(bassBus, bLP, out);
      S.hiss(out, 0.004, { hp: 3000, lp: 12000 });

      const Gm9 = { b: 43, v: [58, 62, 65, 69] }, Cm9 = { b: 36, v: [58, 62, 63, 67] }, F13 = { b: 41, v: [57, 63, 67, 74] };
      const Bb9 = { b: 46, v: [57, 60, 62, 65] }, Eb9 = { b: 39, v: [58, 62, 65, 67] }, Dm7 = { b: 38, v: [57, 60, 62, 65] };
      const F69 = { b: 41, v: [57, 60, 62, 67] };
      const BANKS = [[Gm9, Cm9, F13, Bb9], [Eb9, Dm7, Gm9, F69], [Gm9, Eb9, Bb9, F13]];
      // [16th offset, length in 16ths, interval above root]
      const BASS = [
        [[0, 2, 0], [3, 1, 12], [6, 2, 0], [8, 1, 0], [10, 2, 12], [14, 2, 0]],
        [[0, 3, 0], [4, 1, 0], [6, 2, 7], [10, 2, 0], [11, 1, 12], [14, 2, 0]],
        [[0, 2, 0], [2, 1, 12], [6, 2, 0], [9, 2, 0], [12, 2, 7], [15, 1, 12]],
        [[0, 2, 0], [4, 2, 0], [7, 1, 12], [8, 2, 0], [12, 1, 0], [14, 2, 10]],
      ];
      const STABS = [
        [[2, 2], [6, 1], [10, 2], [13, 2]],
        [[0, 2], [3, 2], [8, 2], [11, 2]],
        [[2, 1], [3, 1], [10, 2], [14, 1]],
        [[6, 2], [14, 2]],
        [[2, 2], [7, 2], [10, 1], [11, 2]],
      ];
      const HATS16 = [[0, 0, 1, 0, 0, 0, 1, 0], [1, 0, 1, 0, 1, 0, 1, 1], [0, 1, 0, 0, 0, 1, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0]];
      let bankIdx = 2, prevV = null, cur = Gm9, bp = 0, sp = 0, hv = 0, breakdown = 0, noStabs = 0;
      let shaker = false, fillBar = -1, crashNext = false;
      /* Three original 8-bar tunes, one bar per row: [16th step, MIDI note]. Each is written over its own chords.
         A is the hook (a rising call, a falling answer), B climbs in off-beat steps, C is high and spare. */
      const TUNES = {
        A: { bank: 2, notes: [                                                     // Gm9 Eb9 Bb9 F13
          [[0, 74], [3, 77], [6, 79], [10, 77], [12, 74]], [[0, 79], [3, 77], [6, 74], [10, 70]],
          [[0, 74], [3, 77], [6, 79], [10, 82]],           [[0, 81], [3, 79], [6, 77], [10, 72]],
          [[0, 74], [3, 77], [6, 79], [10, 77], [12, 74]], [[0, 79], [3, 77], [6, 74], [10, 70]],
          [[0, 74], [3, 77], [6, 82], [10, 84], [12, 82]], [[0, 81], [4, 79], [8, 77]]] },
        B: { bank: 1, notes: [                                                     // Eb9 Dm7 Gm9 F6/9
          [[2, 70], [4, 74], [6, 77], [8, 79]],            [[0, 77], [3, 74], [6, 72]],
          [[2, 70], [4, 74], [6, 79], [8, 82]],            [[0, 81], [3, 79], [6, 77], [10, 79]],
          [[2, 70], [4, 74], [6, 77], [8, 79], [12, 82]],  [[0, 81], [3, 77], [6, 74], [10, 77]],
          [[0, 79], [3, 77], [6, 74], [8, 70], [12, 74]],  [[0, 72], [3, 74], [6, 77]]] },
        C: { bank: 0, notes: [                                                     // Gm9 Cm9 F13 Bb9
          [[0, 82], [3, 79], [8, 77], [10, 79]],           [[0, 79], [3, 75], [8, 74], [10, 75]],
          [[0, 81], [3, 77], [8, 74], [10, 72]],           [[0, 74], [3, 77], [8, 82]],
          [[0, 82], [3, 79], [8, 77], [10, 79]],           [[0, 79], [3, 75], [8, 74], [10, 72]],
          [[0, 81], [3, 84], [8, 81], [10, 77]],           [[0, 82]]] },
      };
      const FORM = [null, 'A', 'B', 'A', 'break', 'C', 'A', 'B'];                    // 8 bars each; 'break' = groove, then a breakdown that drops into the next tune
      let part = null, secBar = -1, twist = 0;
      function riser(t, dur) {                            // filtered noise sweeping up out of a breakdown
        const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4); src.loop = true;
        const bpf = L.filter('bandpass', 500, 1.3), g = L.gain(0);
        bpf.frequency.setValueAtTime(500, t); bpf.frequency.exponentialRampToValueAtTime(7000, t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
        L.chain(src, bpf, g, out); g.connect(pSend); src.start(t); src.stop(t + dur + 0.1);
        src.onended = () => [src, bpf, g].forEach(n => n.disconnect());
      }

      function onBar(bar, t) {
        if (breakdown > 0) breakdown--; if (noStabs > 0) noStabs--;   // count down first, so a rest set below lasts its full length in step() too
        const b8 = bar % 8;
        if (b8 === 0 || secBar < 0) {                      // a new section (or joining mid-song)
          const sec = Math.floor(bar / 8), loop = Math.floor(sec / FORM.length);
          part = FORM[sec % FORM.length];
          if (sec && !part) part = 'break';                // the plain intro is only for the start
          if (loop && (part === 'B' || part === 'C')) part = H.pick(['B', 'C']);
          bankIdx = TUNES[part] ? TUNES[part].bank : part ? H.pick([0, 1, 2]) : 2;
          twist = loop ? H.pick([0, 1, 2]) : part === 'A' && sec === 3 ? 1 : part === 'A' && sec === 6 ? 2 : 0;   // a returning tune: a soft octave above, or a lifted ending
          shaker = sec > 0 && H.chance(0.5); secBar = bar;
        }
        if (part === 'break' && b8 === 4) {                  // 4-bar breakdown: no kick, pads open up, and the next tune lands on the drop
          breakdown = 4;
          pLP.frequency.cancelScheduledValues(t); pLP.frequency.setValueAtTime(900, t);
          pLP.frequency.linearRampToValueAtTime(3000, t + 64 * s16);
          pLP.frequency.setTargetAtTime(2200, t + 64 * s16, 0.4);
        }
        if (b8 === 7) fillBar = part !== 'break' && H.chance(0.7) ? bar : -1;
        if (bar % 4 === 0) {
          bp = Math.floor(R() * BASS.length); hv = Math.floor(R() * HATS16.length);
          let n; do { n = Math.floor(R() * STABS.length); } while (n === sp); sp = n;
        }
        cur = BANKS[bankIdx][bar % 4];
        if (cur === Cm9 && !TUNES[part] && H.chance(0.2)) cur = Eb9;
        const v = H.voiceLead(cur.v, prevV, 55, 76); prevV = v;
        v.forEach(m => L.pad(pads, m, t, 16 * s16, breakdown ? 0.04 : 0.026, { attack: breakdown ? 1.2 : 0.25, release: 0.8, detune: 9, bright: 4 }));
        if (!noStabs && !breakdown) {
          STABS[sp].forEach(([off, len], k) => {
            if (k > 0 && H.chance(0.2)) return;
            const notes = H.chance(0.3) ? v.slice(1) : v;
            notes.forEach((m, j) => L.rhodes(stabs, m, t + off * s16 + sw(off) + j * 0.006, len * s16 * 0.9, H.rr(0.5, 0.65), { level: 0.045, bark: 0.8, tine: 0.2, decay: 0.9, release: 0.09 }));
          });
        }
        if (breakdown !== 1 && !(breakdown && bar % 2)) {
          BASS[bp].forEach(([off, len, iv]) =>
            L.bass(bassBus, cur.b + iv, t + off * s16 + sw(off) + 0.004, len * s16 * 0.85, off === 0 ? 0.95 : H.rr(0.65, 0.85), { saw: 0.55, lp: 900, level: 0.3 }));
        }
        if (breakdown === 1) { riser(t, 16 * s16); crashNext = true; }   // build out of the breakdown, crash on the drop
        if (TUNES[part]) TUNES[part].notes[b8].forEach(([p, m], k, row) => {
          const gap = (row[k + 1] ? row[k + 1][0] : 16) - p, up = twist === 2 && b8 >= 6 && m + 12 <= 94 ? 12 : 0;   // long notes ring longer
          const at = t + p * s16 + sw(p) + hum(4), vel = p % 4 === 0 ? H.rr(0.6, 0.68) : H.rr(0.5, 0.58);
          L.mallet(lead, 'glass', m + up, at, vel, { level: 0.068, tau: 0.35 + Math.min(gap, 8) * 0.05 });
          if (twist === 1) L.mallet(lead, 'glass', m + 12, at, vel * 0.45, { level: 0.068, tau: 0.35 });
        });
      }

      return {
        step(i, t) {
          const bar = Math.floor(i / 16), s = i % 16;
          if (s === 0) onBar(bar, t);
          const tt = t + sw(s), inBreak = breakdown > 0;
          if (s === 0 && crashNext && !inBreak) { crashNext = false; L.hat(drums, t, 0.7, { decay: 0.55, level: 0.16, hp: 5000 }); }
          if (!inBreak && fillBar === bar && s >= 12) L.snare(drums, tt + 0.004, 0.3 + (s - 12) * 0.15, { freq: 2100, decay: 0.08, lp: 7000, level: 0.2 });   // a fill into the next section
          if (shaker && !inBreak && s % 2 === 1) L.shaker(drums, tt + hum(3), s % 4 === 3 ? 0.5 : 0.32, { level: 0.07 });
          if (!inBreak && s % 4 === 0) {
            L.kick(drums, t + hum(2), H.rr(0.9, 1), { f0: 125, f1: 54, decay: 0.24, level: 0.135 });
            pump.gain.setTargetAtTime(0.5, t, 0.006);
            pump.gain.setTargetAtTime(1, t + 0.035, 0.09);
          }
          if (!inBreak && (s === 4 || s === 12)) L.clap(drums, tt + 0.005, H.rr(0.8, 0.95), { level: 0.26 });
          if (s % 4 === 2) L.hat(drums, tt + hum(3), H.rr(0.5, 0.65), { decay: 0.085, level: 0.17, hp: 7500 });
          else if (s % 2 === 1 && HATS16[hv][s >> 1] && H.chance(0.8)) L.hat(drums, tt + hum(3), H.rr(0.25, 0.4), { decay: 0.03, level: 0.12, hp: 9000 });
        },
        dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
      };
    },
  };

  /* =========================================================
     TRACK 5: ARCADE (116 BPM, A minor, an original chiptune for 8-bit mode)
     pulse-wave lead + twinkly arpeggios, triangle bass, noise drums.
     Two composed tunes plus melody-free breather sections, reshuffled
     every 8 bars so it never plays as a straight loop.
     ========================================================= */
  const arcade = {
    id: 'arcade', name: 'Arcade', bpm: 116, tonic: 69, trim: 1.9, retroOnly: true, tempoFollow: true,
    create(ctx, out, R, L, startStep = 0) {
      const H = helpers(R), S = L.scope(), BASE16 = 60 / 116 / 4;
      let s16 = BASE16;                                    // shortens when the tempo steps up near the end
      const sw = k => (k % 2 ? (2 * 0.52 - 1) * s16 : 0);
      /** band-limited pulse wave with the given duty cycle (the classic handheld square channels) */
      const pulse = duty => {
        const n = 40, re = new Float32Array(n), im = new Float32Array(n);
        for (let k = 1; k < n; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k); }
        return ctx.createPeriodicWave(re, im);
      };
      const P50 = pulse(0.5), P25 = pulse(0.25), P12 = pulse(0.125);

      const verb = S.reverb({ rt60: 0.9, pre: 0.01, lpStart: 7000, lpEnd: 2500, hp: 300, lp: 7000, level: 0.7 });
      verb.output.connect(out);
      const lead = S.gain(1), leLP = S.filter('lowpass', 2800, 0.6), leSend = S.gain(0.12);
      const echo = S.add(ctx.createDelay(1)); echo.delayTime.value = 3 * s16;
      const fb = S.gain(0.25), eLP = S.filter('lowpass', 2500, 0.5), eOut = S.gain(0.28);
      L.chain(lead, leLP, out); leLP.connect(leSend); leSend.connect(verb.input);
      leLP.connect(echo); L.chain(echo, eLP, fb, echo); eLP.connect(eOut); eOut.connect(out);
      const arps = S.gain(1), aLP = S.filter('lowpass', 3500, 0.6), aPan = S.autopan(0.2, 0.4), aSend = S.gain(0.15);
      L.chain(arps, aLP, aPan, out); aPan.connect(aSend); aSend.connect(verb.input);
      const bassBus = S.gain(1), bLP = S.filter('lowpass', 1200, 0.6); L.chain(bassBus, bLP, out);
      const drums = S.gain(1), dLP = S.filter('lowpass', 10000, 0.5); L.chain(drums, dLP, out);

      /** one chip note: fast attack, a little handheld-style decay, optional delayed vibrato */
      function chip(dest, wave, midi, t, dur, level, vib = 0) {
        const o = ctx.createOscillator();
        if (wave === 'tri') o.type = 'triangle'; else o.setPeriodicWave(wave);
        o.frequency.value = L.mtof(midi);
        const g = L.gain(0), nodes = [g];
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.004);
        g.gain.setTargetAtTime(level * 0.7, t + 0.004, 0.12);
        g.gain.setTargetAtTime(0, t + dur, 0.02);
        o.connect(g); g.connect(dest);
        if (vib && dur > 0.25) {
          const lf = L.osc('sine', 5.5), lg = L.gain(0);
          lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.25);
          lf.connect(lg); lg.connect(o.detune); lf.start(t); lf.stop(t + dur + 0.2); nodes.push(lf, lg);
        }
        o.start(t); o.stop(t + dur + 0.2);
        o.onended = () => { o.disconnect(); nodes.forEach(n => n.disconnect()); };
      }
      function noiseHit(t, hp, bp, dec, level) {
        const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
        const h = L.filter('highpass', hp, 0.7), b = L.filter('bandpass', bp, 0.9), g = L.gain(0);
        g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, dec / 3);
        L.chain(src, h, b, g, drums); src.start(t, Math.random() * 3); src.stop(t + dec * 2 + 0.02);
        src.onended = () => [src, h, b, g].forEach(n => n.disconnect());
      }
      function kick(t, level) {
        const o = L.osc('triangle', 160), g = L.gain(0);
        o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.09);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.003); g.gain.setTargetAtTime(0, t + 0.003, 0.05);
        L.chain(o, g, drums); o.start(t); o.stop(t + 0.3); o.onended = () => [o, g].forEach(n => n.disconnect());
      }

      // chords: [bass root, chord tones]
      const C = { Am: [45, [57, 60, 64]], F: [41, [57, 60, 65]], G: [43, [55, 59, 62]], E7: [40, [56, 59, 62, 64]], C: [48, [55, 60, 64]], Dm: [38, [57, 62, 65]] };
      const PROG_A = ['Am', 'F', 'G', 'E7', 'Am', 'F', 'E7', 'Am'];
      const PROG_B = ['Dm', 'G', 'C', 'Am', 'Dm', 'E7', 'Am', 'Am'];
      // two original tunes, one bar per row: [16th step, MIDI note, length in 16ths]
      const TUNE_A = [
        [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 76, 4]],
        [[0, 77, 4], [4, 76, 2], [6, 74, 2], [8, 72, 6]],
        [[0, 71, 2], [2, 74, 2], [4, 79, 4], [8, 77, 2], [10, 76, 2], [12, 74, 4]],
        [[0, 76, 6], [6, 74, 2], [8, 71, 4], [12, 68, 4]],
        [[0, 69, 2], [2, 72, 2], [4, 76, 2], [6, 81, 6], [12, 79, 2], [14, 76, 2]],
        [[0, 77, 2], [2, 76, 2], [4, 72, 4], [8, 69, 4], [12, 72, 4]],
        [[0, 71, 4], [4, 68, 2], [6, 71, 2], [8, 76, 4], [12, 74, 2], [14, 71, 2]],
        [[0, 69, 12]],
      ];
      const TUNE_B = [
        [[0, 74, 4], [4, 77, 4], [8, 81, 6]],
        [[0, 79, 4], [4, 77, 2], [6, 74, 2], [8, 71, 8]],
        [[0, 72, 4], [4, 76, 4], [8, 79, 4], [12, 76, 4]],
        [[0, 81, 8], [8, 76, 8]],
        [[0, 77, 2], [2, 76, 2], [4, 74, 4], [8, 69, 4], [12, 74, 4]],
        [[0, 76, 4], [4, 80, 4], [8, 83, 4], [12, 74, 4]],
        [[0, 84, 4], [4, 83, 2], [6, 81, 2], [8, 76, 8]],
        [[0, 81, 12]],
      ];
      // section types, 8 bars each: which progression, which tune (if any), and what plays
      const SECTIONS = {
        A:  { prog: PROG_A, tune: TUNE_A, oct: 0,   wave: P50, arps: 1,   drums: 1 },
        A2: { prog: PROG_A, tune: TUNE_A, oct: -12, wave: P25, arps: 1,   drums: 0.6 },
        B:  { prog: PROG_B, tune: TUNE_B, oct: 0,   wave: P50, arps: 0.6, drums: 1 },
        C:  { prog: PROG_A, tune: null,   oct: 0,   wave: P50, arps: 1,   drums: 1 },
        D:  { prog: PROG_B, tune: null,   oct: 0,   wave: P50, arps: 0.5, drums: 0.6 },
      };
      const WEIGHTS = { A: 2, A2: 1.5, B: 2, C: 2, D: 1 };
      let sec = SECTIONS.C, secName = 'C', cur = C.Am, arpDir = 1, arpIdx = 0;
      const seen = { C: 1 };
      let vary = 0, fill = false;

      function onBar(bar, t) {
        if (bar % 8 === 0 && bar > 0) {
          let next; do { next = H.weighted(WEIGHTS); } while (next === secName);
          secName = next; sec = SECTIONS[next];
          seen[next] = (seen[next] || 0) + 1;
          vary = seen[next] > 1 ? H.pick([0, 1, 2]) : 0;           // a tune you've heard comes back with a twist: a new tone color, or an octave up
        }
        const b8 = bar % 8;
        cur = C[sec.prog[b8]];
        fill = b8 === 7 && sec.drums === 1 && H.chance(0.6);
        // tune
        if (sec.tune) sec.tune[b8].forEach(([st, m, len]) => {
          const wave = vary === 1 ? (sec.wave === P50 ? P25 : P50) : sec.wave, up = vary === 2 && b8 >= 4 && m + sec.oct + 12 <= 93 ? 12 : 0;
          chip(lead, wave, m + sec.oct + up, t + st * s16 + sw(st), len * s16 * 0.92, LEAD, 6);
        });
        if (!sec.tune && b8 === 7) {                        // a "power-up" sweep out of a breather section
          const c = cur[1];
          for (let k = 0; k < 8; k++) chip(arps, P12, c[k % c.length] + 12 + 12 * Math.floor(k / c.length), t + 12 * s16 + k * s16 / 2, s16 * 0.45, ARP * 1.4);
        }
        // triangle bass: octave bounce on 8ths, a 5th on beat 4 some bars
        const root = cur[0];
        for (let st = 0; st < 16; st += 2) {
          const m = st === 12 && b8 % 2 ? root + 7 : (st % 4 === 2 ? root + 12 : root);
          chip(bassBus, 'tri', m, t + st * s16 + sw(st), 1.7 * s16, BASS);
        }
      }

      const KICK = 0.26, SNARE = 0.1, HAT = 0.045, LEAD = 0.036, ARP = 0.028, BASS = 0.12;
      return {
        setTempo(mult, t) { s16 = BASE16 / mult; echo.delayTime.setValueAtTime(3 * s16, t); },
        step(i, t) {
          const bar = Math.floor(i / 16), s = i % 16;
          if (s === 0) onBar(bar, t);
          const tt = t + sw(s);
          // twinkly 16th arpeggio over chord tones, walking up and down
          if (H.chance(sec.arps)) {
            const tones = cur[1].map(n => n + 12);
            arpIdx += arpDir;
            if (arpIdx >= tones.length - 1 || arpIdx <= 0) arpDir *= -1;
            arpIdx = Math.max(0, Math.min(tones.length - 1, arpIdx));
            chip(arps, P12, tones[arpIdx], tt, s16 * 0.8, ARP * (s % 4 === 0 ? 1 : 0.75));
          }
          if (sec.drums === 1) {
            if (s === 0 || s === 8 || (s === 10 && bar % 2)) kick(tt, KICK);
            if ((s === 4 || s === 12) && !(fill && s === 12)) noiseHit(tt, 900, 1800, 0.09, SNARE);
            if (s % 2 === 0) noiseHit(tt, 7000, 9000, s % 4 === 2 ? 0.06 : 0.025, HAT);
            if (fill && s >= 12) noiseHit(tt, 900, 1900, 0.07, SNARE * (0.5 + (s - 12) * 0.17));   // snare roll into the next section
          } else {                                          // lighter sections: a softer steady beat (it used to drop hits at random)
            if (s === 0) kick(tt, KICK * 0.8);
            if (s === 12) noiseHit(tt, 900, 1800, 0.08, SNARE * 0.7);
            if (s % 4 === 2) noiseHit(tt, 7000, 9000, 0.04, HAT * 0.8);
          }
        },
        dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
      };
    },
  };

  /* =========================================================
     8-BIT SONGBOOK: a small chiptune engine for the extra 8-bit tracks.
     Each song is data: chords, 8-bar tunes, and section recipes. All melodies are original.
     Techniques follow classic console practice: pulse-width color, a second-channel "echo" voice,
     triangle bass and timpani, noise percussion, fast arpeggio fills, slides and delayed vibrato.
     ========================================================= */
  function makeChipTrack(song) {
    const SPB = song.stepsPerBar || 16;
    return {
      id: song.id, name: song.name, bpm: song.bpm, tonic: song.tonic, trim: song.trim, retroOnly: true, tempoFollow: true, stepsPerBar: SPB,
      create(ctx, out, R, L, startStep = 0) {
        const H = helpers(R), S = L.scope(), BASE = 60 / song.bpm / 4;     // one grid step (a 16th, or a triplet 8th in 12/8 songs)
        let st = BASE;
        const swing = (pct, k) => (SPB === 16 && k % 2 ? (2 * pct - 1) * st : 0);
        const pulse = duty => {
          const n = 40, re = new Float32Array(n), im = new Float32Array(n);
          for (let k = 1; k < n; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k); }
          return ctx.createPeriodicWave(re, im);
        };
        const WAVES = { p50: pulse(0.5), p25: pulse(0.25), p12: pulse(0.125), tri: 'tri' };

        const verb = S.reverb({ rt60: 1.0, pre: 0.01, lpStart: 7000, lpEnd: 2500, hp: 300, lp: 7000, level: 0.7 });
        verb.output.connect(out);
        const lead = S.gain(1), leLP = S.filter('lowpass', song.leadLP || 2800, 0.6), leSend = S.gain(0.1);
        L.chain(lead, leLP, out); leLP.connect(leSend); leSend.connect(verb.input);
        const harm = S.gain(1), hLP = S.filter('lowpass', 2200, 0.6), hPan = S.autopan(0.15, 0.35), hSend = S.gain(0.18);
        L.chain(harm, hLP, hPan, out); hPan.connect(hSend); hSend.connect(verb.input);
        const bassBus = S.gain(1), bLP = S.filter('lowpass', 1200, 0.6); L.chain(bassBus, bLP, out);
        const drums = S.gain(1), dLP = S.filter('lowpass', 10000, 0.5), dSend = S.gain(0.08);
        L.chain(drums, dLP, out); dLP.connect(dSend); dSend.connect(verb.input);

        /** one chip note. opts: vib (cents, delayed), slide (semitones below to glide up from), pluck (fast steel-drum-like decay) */
        function chip(dest, wave, midi, t, dur, level, o = {}) {
          const osc = ctx.createOscillator();
          if (wave === 'tri') osc.type = 'triangle'; else osc.setPeriodicWave(wave);
          const f = L.mtof(midi);
          if (o.slide) { osc.frequency.setValueAtTime(L.mtof(midi - o.slide), t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.035); }
          else osc.frequency.value = f;
          const g = L.gain(0), nodes = [g];
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.004);
          if (o.pluck) g.gain.setTargetAtTime(level * 0.25, t + 0.004, 0.07);
          else g.gain.setTargetAtTime(level * 0.7, t + 0.004, 0.12);
          g.gain.setTargetAtTime(0, t + dur, 0.02);
          osc.connect(g); g.connect(dest);
          if (o.vib && dur > 0.3) {
            const lf = L.osc('sine', 5.5), lg = L.gain(0);
            lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.2); lg.gain.linearRampToValueAtTime(o.vib, t + 0.4);
            lf.connect(lg); lg.connect(osc.detune); lf.start(t); lf.stop(t + dur + 0.2); nodes.push(lf, lg);
          }
          osc.start(t); osc.stop(t + dur + 0.2);
          osc.onended = () => { osc.disconnect(); nodes.forEach(n => n.disconnect()); };
        }
        function noiseHit(t, hp, bp, dec, level) {
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const h = L.filter('highpass', hp, 0.7), b = L.filter('bandpass', bp, 0.9), g = L.gain(0);
          g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, dec / 3);
          L.chain(src, h, b, g, drums); src.start(t, Math.random() * 3); src.stop(t + dec * 2 + 0.02);
          src.onended = () => [src, h, b, g].forEach(n => n.disconnect());
        }
        function tone(t, f0, f1, dec, level) {                   // triangle kick / tom / bongo / timpani
          const o = L.osc('triangle', f0), g = L.gain(0);
          o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + Math.min(0.09, dec));
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.003); g.gain.setTargetAtTime(0, t + 0.003, dec / 3);
          L.chain(o, g, drums); o.start(t); o.stop(t + dec * 2 + 0.05); o.onended = () => [o, g].forEach(n => n.disconnect());
        }

        const V = song.levels;
        let secName = song.first, sec = song.sections[secName], arpIdx = 0, arpDir = 1;
        const half = SPB / 2;
        const chordAt = (bar, s) => { const c = sec.prog[bar % 8]; return song.chords[Array.isArray(c) ? c[s < half ? 0 : 1] : c]; };
        const has = h => sec.harm === h || (Array.isArray(sec.harm) && sec.harm.includes(h));   // sections can layer parts, e.g. ['pad', 'arps']

        const seen = { [secName]: 1 };
        let vary = 0, fill = false;
        function onBar(bar, t) {
          if (bar % 8 === 0 && bar > 0) {
            let next; do { next = H.weighted(song.weights); } while (next === secName);
            secName = next; sec = song.sections[next];
            seen[next] = (seen[next] || 0) + 1;
            vary = seen[next] > 1 ? H.pick([0, 1, 2]) : 0;         // a returning tune: a new pulse width, or its second half up an octave
          }
          const b8 = bar % 8, mSw = song.melodySwing || 0.5;
          fill = b8 === 7 && (sec.drums === 'bouncy' || sec.drums === 'calypso') && H.chance(0.6);
          if (sec.tune) song.tunes[sec.tune][b8].forEach(([s, m, len]) => {
            const tt = t + s * st + swing(mSw, s), d = len * st * (song.staccato || 0.9), long = len >= (song.slideMin || 99);
            const w = sec.wave || song.leadWave || 'p50', up = vary === 2 && b8 >= 4 && m + (sec.oct || 0) + 12 <= 93 ? 12 : 0;
            m += up;
            chip(lead, WAVES[vary === 1 ? (w === 'p25' ? 'p50' : 'p25') : w], m + (sec.oct || 0), tt, d, V.lead,
                 { vib: song.vib || 0, slide: long ? 1 : (song.grace && R() < song.grace ? 2 : 0), pluck: song.pluck });
            if (song.echo) chip(lead, WAVES.p25, m + (sec.oct || 0), tt + song.echo * st, d, V.lead * 0.32, { pluck: song.pluck });   // second-channel echo
          });
          song.bass[sec.bass].forEach(([s, iv, len]) => chip(bassBus, 'tri', chordAt(bar, s)[0] + iv, t + s * st + swing(song.bassSwing || 0.5, s), len * st, V.bass));
          if (has('pad')) {
            [0, half].forEach(s => {
              const c = chordAt(bar, s); if (s === half && c === chordAt(bar, 0)) return;
              const len = s === 0 && c !== chordAt(bar, half) ? half - 0.5 : SPB - 0.5 - s;
              c[1].forEach(m => chip(harm, WAVES.p25, m, t + s * st, len * st, V.pad));
            });
          }
          if (has('stabs')) (song.stabSteps || [2, 6, 10, 14]).forEach(s => chordAt(bar, s)[1].forEach(m => chip(harm, WAVES.p25, m, t + s * st + swing(song.percSwing || 0.5, s), 1.2 * st, V.stab)));
          if (song.coin && sec.tune && b8 === 7) {                  // sparkly "coin" arpeggio fill at the phrase end
            const c = chordAt(bar, SPB - 1)[1];
            for (let k = 0; k < 8; k++) chip(harm, WAVES.p12, c[k % c.length] + 12 + 12 * Math.floor(k / c.length), t + (SPB - 4) * st + k * st / 2, st * 0.45, V.arp * 1.3);
          }
        }
        return {
          setTempo(mult) { st = BASE / mult; },
          step(i, t) {
            const bar = Math.floor(i / SPB), s = i % SPB;
            if (s === 0) onBar(bar, t);
            const pSw = song.percSwing || 0.5, tt = t + swing(pSw, s);
            if (has('arps')) {
              const tones = chordAt(bar, s)[1].map(n => n + 12);
              arpIdx += arpDir; if (arpIdx >= tones.length - 1 || arpIdx <= 0) arpDir *= -1;
              arpIdx = Math.max(0, Math.min(tones.length - 1, arpIdx));
              chip(harm, WAVES.p12, tones[arpIdx], tt, st * 0.8, V.arp * (sec.arpMul ?? 1) * (s % (SPB / 4) === 0 ? 1 : 0.75));
            }
            const root = chordAt(bar, s)[0];
            switch (sec.drums) {
              case 'gallop':    // 12/8 heroic march: kick on 1 & 3, snare on 2 & 4, triplet rolls, triangle timpani at phrase ends
                if (s === 0 || s === 6) tone(tt, 150, 50, 0.3, V.kick);
                if (s === 3 || s === 9) noiseHit(tt, 900, 1800, 0.1, V.snare);
                if (bar % 2 === 1 && s >= 9) noiseHit(tt, 900, 2000, 0.06, V.snare * (0.5 + (s - 9) * 0.2));
                if (bar % 4 === 3 && s >= 6) tone(tt, L.mtof(root) * 2, L.mtof(root) * 1.9, 0.18, V.kick * 0.7);   // timpani roll
                if (s % 3 === 1) noiseHit(tt, 7000, 9000, 0.03, V.hat);
                break;
              case 'calypso':   // swung Latin feel: soft four-on-the-floor, bongos in a tresillo figure, shaker 16ths
                if (s % 4 === 0) tone(tt, 130, 55, 0.22, V.kick);
                if ([0, 3, 6, 10, 12].includes(s)) tone(tt, s === 3 || s === 10 ? 520 : 360, s === 3 || s === 10 ? 480 : 330, 0.09, V.bongo);
                if (s % 2 === 1 || H.chance(0.4)) noiseHit(tt, 6000, 8500, 0.035, V.hat * (s % 2 ? 1 : 0.6));
                if (s === 14 && bar % 2 === 1) noiseHit(tt, 2500, 4000, 0.05, V.snare);   // timbale-like flick
                break;
              case 'bouncy':    // shuffled platformer beat: light kick on 1 and 3, snappy noise snare on 2 and 4, 8th-note hats
                if (s === 0 || s === 8) tone(tt, 140, 60, 0.16, V.kick);
                if (s === 4 || s === 12) noiseHit(tt, 1200, 2600, 0.07, V.snare);
                if (s % 2 === 0) noiseHit(tt, 7000, 9000, 0.025, V.hat * (s % 4 === 0 ? 0.6 : 1));
                break;
              case 'soft':
                if (s === 0) tone(tt, 150, 50, 0.3, V.kick * 0.7);
                if (s === half) noiseHit(tt, 7000, 9000, 0.04, V.hat * 0.8);
                break;
            }
            if (fill && s >= SPB - 4) noiseHit(tt, 1100, 2400, 0.06, V.snare * (0.5 + (s - SPB + 4) * 0.17));   // a snare fill into the next section
          },
          dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
        };
      },
    };
  }

  /* TRACK 6: QUEST (12/8 at ~80 dotted-quarter beats, Bb major with borrowed Ab and Gb): a galloping adventure march
     in the spirit of classic top-down adventure games (I–bVII "call to adventure" moves, one chord per bar, triplet rolls).
     The gallop never stops: melody sections keep the drums, galloping bass and a softer arpeggio under the tune. */
  const quest = makeChipTrack({
    id: 'quest', name: 'Quest', bpm: 60, stepsPerBar: 12, tonic: 70, trim: 1.66,
    staccato: 0.92, slideMin: 5, vib: 14, echo: 1, leadWave: 'p50', leadLP: 3000,
    chords: { Bb: [46, [62, 65, 70]], Ab: [44, [60, 63, 68]], Eb: [39, [58, 63, 67]], Gb: [42, [61, 66, 70]], F: [41, [60, 65, 69]], Gm: [43, [58, 62, 67]] },
    tunes: {
      A: [
        [[0, 70, 3], [3, 74, 3], [6, 77, 5], [11, 79, 1]],
        [[0, 80, 6], [6, 75, 3], [9, 72, 3]],
        [[0, 79, 3], [3, 82, 3], [6, 79, 3], [9, 75, 3]],
        [[0, 77, 9], [9, 74, 3]],
        [[0, 70, 3], [3, 77, 3], [6, 82, 5], [11, 84, 1]],
        [[0, 84, 3], [3, 80, 3], [6, 75, 6]],
        [[0, 78, 3], [3, 73, 3], [6, 78, 3], [9, 82, 3]],
        [[0, 81, 9], [9, 77, 3]],
      ],
      B: [
        [[0, 79, 6], [6, 74, 3], [9, 70, 3]],
        [[0, 75, 6], [6, 79, 6]],
        [[0, 77, 6], [6, 82, 3], [9, 77, 3]],
        [[0, 81, 9], [9, 77, 3]],
        [[0, 74, 3], [3, 79, 3], [6, 82, 6]],
        [[0, 82, 3], [3, 79, 3], [6, 75, 6]],
        [[0, 80, 3], [3, 84, 3], [6, 80, 3], [9, 75, 3]],
        [[0, 77, 12]],
      ],
    },
    // galloping long–short triangle bass on every beat
    bass: { gallop: [[0, 0, 2], [2, 0, 1], [3, 7, 2], [5, 7, 1], [6, 12, 2], [8, 12, 1], [9, 7, 2], [11, 7, 1]],
            steady: [[0, 0, 5], [6, 7, 5]] },
    sections: {
      A: { prog: ['Bb', 'Ab', 'Eb', 'Bb', 'Bb', 'Ab', 'Gb', 'F'], tune: 'A', harm: ['pad', 'arps'], arpMul: 0.6, bass: 'gallop', drums: 'gallop' },
      B: { prog: ['Gm', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'Ab', 'F'], tune: 'B', harm: ['pad', 'arps'], arpMul: 0.6, bass: 'gallop', drums: 'gallop' },
      C: { prog: ['Bb', 'Ab', 'Eb', 'Bb', 'Bb', 'Ab', 'Gb', 'F'], tune: null, harm: 'arps', bass: 'gallop', drums: 'gallop' },
      D: { prog: ['Gm', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'Ab', 'F'], tune: null, harm: ['pad', 'arps'], bass: 'gallop', drums: 'gallop' },
    },
    weights: { A: 2, B: 2, C: 1.5, D: 1 }, first: 'C',
    levels: { lead: 0.03, bass: 0.13, pad: 0.011, arp: 0.022, kick: 0.24, snare: 0.09, hat: 0.035 },
  });

  /* TRACK 7: BOUNCE (C major, 132 BPM, shuffled): a sunny platformer overworld tune. Short bright square-wave melody
     with rests and leaps, oom-pah triangle bass on the beats, offbeat chord "hops" on the second channel, a light
     shuffle beat, secondary dominants (D7, A7) for that cheerful bounce, and sparkly "coin" fills. All melodies are original. */
  const bounce = makeChipTrack({
    id: 'bounce', name: 'Bounce', bpm: 132, tonic: 72, trim: 2.2,
    staccato: 0.62, grace: 0.12, leadWave: 'p25', leadLP: 3600, melodySwing: 0.62, percSwing: 0.62, bassSwing: 0.62, coin: true,
    stabSteps: [2, 6, 10, 14],
    chords: { C: [48, [64, 67, 72]], F: [41, [65, 69, 72]], G7: [43, [65, 67, 71]], D7: [38, [66, 69, 72]], A7: [45, [64, 67, 73]], Dm: [38, [65, 69, 74]] },
    tunes: {
      A: [
        [[0, 72, 2], [3, 76, 1], [4, 79, 2], [8, 84, 2], [11, 79, 1], [12, 76, 2]],
        [[0, 77, 1], [2, 76, 1], [4, 74, 2], [6, 72, 2], [10, 67, 2], [12, 72, 2]],
        [[0, 77, 2], [3, 81, 1], [4, 84, 2], [7, 81, 1], [8, 77, 2], [12, 76, 1], [14, 77, 2]],
        [[0, 79, 4], [6, 76, 2], [8, 72, 2], [12, 74, 1], [14, 76, 2]],
        [[0, 77, 2], [3, 74, 1], [4, 71, 2], [8, 74, 1], [10, 77, 2], [12, 79, 2], [14, 77, 1]],
        [[0, 76, 2], [2, 79, 2], [4, 84, 4], [10, 83, 1], [12, 84, 2]],
        [[0, 81, 2], [3, 78, 1], [4, 74, 2], [8, 72, 1], [10, 74, 2], [12, 78, 2]],
        [[0, 79, 2], [4, 74, 1], [6, 71, 1], [8, 67, 4], [14, 71, 1]],
      ],
      B: [
        [[0, 81, 2], [4, 81, 1], [6, 79, 1], [8, 77, 2], [12, 72, 2]],
        [[0, 74, 1], [2, 77, 1], [4, 81, 2], [8, 84, 4]],
        [[0, 84, 2], [3, 79, 1], [4, 76, 2], [8, 79, 2], [12, 72, 2]],
        [[0, 73, 2], [3, 76, 1], [4, 79, 2], [8, 81, 2], [12, 85, 2]],
        [[0, 86, 2], [4, 84, 1], [6, 81, 1], [8, 77, 2], [12, 74, 2]],
        [[0, 79, 1], [2, 77, 1], [4, 74, 2], [6, 71, 2], [8, 74, 2], [10, 77, 2], [12, 83, 2]],
        [[0, 84, 4], [6, 79, 1], [8, 76, 2], [12, 72, 2]],
        [[0, 72, 1], [2, 67, 1], [4, 72, 2], [8, 72, 2]],
      ],
    },
    // oom-pah: root on 1 and 3, the fifth below on 2 and 4; "walk" climbs root–fifth–octave–fifth
    bass: { oompah: [[0, 0, 2], [4, -5, 2], [8, 0, 2], [12, -5, 2]], walk: [[0, 0, 2], [4, 7, 2], [8, 12, 2], [12, 7, 2]] },
    sections: {
      A: { prog: ['C', 'C', 'F', 'C', 'G7', 'C', 'D7', 'G7'], tune: 'A', harm: 'stabs', bass: 'oompah', drums: 'bouncy' },
      B: { prog: ['F', 'F', 'C', 'A7', 'Dm', 'G7', 'C', 'C'], tune: 'B', harm: 'stabs', bass: 'walk',   drums: 'bouncy' },
      C: { prog: ['C', 'C', 'F', 'C', 'G7', 'C', 'D7', 'G7'], tune: null, harm: ['stabs', 'arps'], arpMul: 0.8, bass: 'oompah', drums: 'bouncy' },
      D: { prog: ['F', 'F', 'C', 'A7', 'Dm', 'G7', 'C', 'C'], tune: null, harm: ['stabs', 'arps'], arpMul: 0.7, bass: 'walk',   drums: 'bouncy' },
    },
    weights: { A: 2, B: 2, C: 1.2, D: 1 }, first: 'A',
    levels: { lead: 0.036, bass: 0.13, stab: 0.02, arp: 0.018, kick: 0.2, snare: 0.075, hat: 0.035 },
  });

  /* =========================================================
     SYNTHWAVE SET: retro-synth songs for the Synthwave mode (a sibling to Arcade).
     Detuned-saw pads that pump with the kick, a rolling 16th saw bass, a dotted-8th echo
     arpeggio, a big roomy snare, and a soft two-saw lead. Each song is data: chords,
     two 8-bar tunes, and section recipes reshuffled every 8 bars. All melodies are original.
     Tempo follows the timer like Arcade (steps up near the end, on bar lines).
     ========================================================= */
  function makeSynthTrack(song) {
    return {
      id: song.id, name: song.name, bpm: song.bpm, tonic: song.tonic, trim: song.trim, set: 'synth', tempoFollow: true,
      create(ctx, out, R, L, startStep = 0) {
        const H = helpers(R), S = L.scope(), BASE16 = 60 / song.bpm / 4, V = song.levels;
        let s16 = BASE16;
        const hall = S.reverb({ rt60: 2.4, pre: 0.025, lpStart: 8000, lpEnd: 1800, hp: 260, lp: 8500, level: 0.75 });
        const room = S.reverb({ rt60: 0.8, pre: 0.004, lpStart: 9000, lpEnd: 3500, hp: 450, lp: 9500, level: 0.8 });   // the snare's big-but-short space
        hall.output.connect(out); room.output.connect(out);
        const echo = S.add(ctx.createDelay(2)); echo.delayTime.value = 3 * s16;                                   // dotted 8th
        const fb = S.gain(0.34), eLP = S.filter('lowpass', 3000, 0.5), eHP = S.filter('highpass', 350, 0.5), eOut = S.gain(0.32);
        L.chain(echo, eLP, eHP, fb, echo); eHP.connect(eOut); eOut.connect(out);
        const pump = S.gain(1); pump.connect(out);                                                                // pads + arp duck on each kick
        const padBus = S.gain(1), padLP = S.filter('lowpass', song.padLP || 2000, 0.6), cho = S.chorus({ rate: 0.27, depth: 0.0032, mix: 0.6 }), padSend = S.gain(0.4);
        L.chain(padBus, padLP, cho.input); cho.output.connect(pump); cho.output.connect(padSend); padSend.connect(hall.input);
        const arpBus = S.gain(1), arpHP = S.filter('highpass', 280, 0.6), arpPan = S.autopan(0.16, 0.35), arpEcho = S.gain(0.55), arpSend = S.gain(0.18);
        L.chain(arpBus, arpHP, arpPan, pump); arpHP.connect(arpEcho); arpEcho.connect(echo); arpPan.connect(arpSend); arpSend.connect(hall.input);
        const leadBus = S.gain(1), leadLP = S.filter('lowpass', 3200, 0.5), leadSend = S.gain(0.3), leadEcho = S.gain(0.3);
        L.chain(leadBus, leadLP, out); leadLP.connect(leadSend); leadSend.connect(hall.input); leadLP.connect(leadEcho); leadEcho.connect(echo);
        const bassBus = S.gain(1), bassHP = S.filter('highpass', 38, 0.6); L.chain(bassBus, bassHP, out);
        const drums = S.gain(1), dLP = S.filter('lowpass', 11000, 0.5); L.chain(drums, dLP, out);
        const snSend = S.gain(0.6); snSend.connect(room.input);

        /** a stack of detuned oscillators through an optional enveloped lowpass */
        function voice(dest, type, midi, t, dur, level, { det = [0], atk = 0.006, rel = 0.12, cut = 0, env = 0, q = 1, vib = 0 } = {}) {
          const g = L.gain(0), nodes = [g];
          let head = g;
          if (cut) {
            const f = L.filter('lowpass', cut + env, q);
            f.frequency.setValueAtTime(cut + env, t); f.frequency.setTargetAtTime(cut, t + 0.005, Math.max(0.02, dur * 0.35));
            g.connect(f); head = f; nodes.push(f);
          }
          head.connect(dest);
          const oscs = det.map(c => { const o = L.osc(type, L.mtof(midi)); o.detune.value = c; o.connect(g); return o; });
          if (vib && dur > 0.3) {
            const lf = L.osc('sine', 5.2), lg = L.gain(0);
            lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.3);
            lf.connect(lg); oscs.forEach(o => lg.connect(o.detune)); lf.start(t); lf.stop(t + dur + rel * 3); nodes.push(lf, lg);
          }
          const peak = level / Math.sqrt(det.length);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk);
          g.gain.setValueAtTime(peak, t + Math.max(atk, dur)); g.gain.setTargetAtTime(0, t + Math.max(atk, dur), rel / 3);
          const end = t + Math.max(atk, dur) + rel * 2 + 0.05;
          oscs.forEach(o => { o.start(t); o.stop(end); });
          oscs[0].onended = () => [...oscs, ...nodes].forEach(n => n.disconnect());
        }
        function kick(t, level) {
          const o = L.osc('sine', 150), g = L.gain(0), c = L.osc('triangle', 900), cg = L.gain(0);
          o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.003); g.gain.setTargetAtTime(0, t + 0.02, 0.09);
          cg.gain.setValueAtTime(level * 0.25, t); cg.gain.setTargetAtTime(0, t, 0.006);
          L.chain(o, g, drums); L.chain(c, cg, drums);
          o.start(t); o.stop(t + 0.6); c.start(t); c.stop(t + 0.05);
          o.onended = () => [o, g, c, cg].forEach(n => n.disconnect());
          const p = pump.gain; p.setValueAtTime(0.42, t); p.setTargetAtTime(1, t + 0.02, 0.1);
        }
        function snare(t, level) {
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const b = L.filter('bandpass', 2200, 0.7), h = L.filter('highpass', 700, 0.7), g = L.gain(0);
          g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, 0.06);
          L.chain(src, b, h, g, drums); g.connect(snSend);
          const o = L.osc('triangle', 196), og = L.gain(0);
          og.gain.setValueAtTime(level * 0.9, t); og.gain.setTargetAtTime(0, t, 0.04); o.frequency.setTargetAtTime(160, t, 0.05);
          L.chain(o, og, drums); og.connect(snSend);
          src.start(t, Math.random() * 3); src.stop(t + 0.5); o.start(t); o.stop(t + 0.3);
          src.onended = () => [src, b, h, g, o, og].forEach(n => n.disconnect());
        }
        function crash(t, level) {                                       // a soft, airy crash that marks a new section
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const h = L.filter('highpass', 5200, 0.6), g = L.gain(0);
          g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, 0.45);
          L.chain(src, h, g, drums); g.connect(snSend); src.start(t, Math.random() * 2); src.stop(t + 2.4);
          src.onended = () => [src, h, g].forEach(n => n.disconnect());
        }
        function riser(t, dur, level) {                                  // filtered noise that sweeps up into the drums coming back
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4); src.loop = true;
          const bp = L.filter('bandpass', 400, 1.4), g = L.gain(0);
          bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(6500, t + dur);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
          L.chain(src, bp, g, out); g.connect(padSend); src.start(t); src.stop(t + dur + 0.1);
          src.onended = () => [src, bp, g].forEach(n => n.disconnect());
        }
        function hat(t, level, open = false) {
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const h = L.filter('highpass', 7500, 0.8), g = L.gain(0);
          g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, open ? 0.08 : 0.018);
          L.chain(src, h, g, drums); src.start(t, Math.random() * 3); src.stop(t + (open ? 0.5 : 0.12));
          src.onended = () => [src, h, g].forEach(n => n.disconnect());
        }

        const SECTIONS = song.sections, WEIGHTS = song.weights;
        let secName = song.first, sec = SECTIONS[secName], cur = song.chords[sec.prog[0]], arpI = 0;
        const seen = { [secName]: 1 };
        let vary = 0, fill = false, sixteenths = false;
        const plays = d => d === 'full' || d === 'half';
        function onBar(bar, t) {
          if (bar % 8 === 0 && bar > 0) {
            let next; do { next = H.weighted(WEIGHTS); } while (next === secName);
            const wasQuiet = !plays(sec.drums);
            secName = next; sec = SECTIONS[next];
            seen[next] = (seen[next] || 0) + 1;
            vary = seen[next] > 1 ? H.pick([0, 1, 1, 2]) : 0;          // a tune you've heard gets a small twist the next time
            sixteenths = sec.drums === 'full' && H.chance(0.45);
            if (plays(sec.drums) && (wasQuiet || H.chance(0.6))) crash(t, V.hat * 1.6);
          }
          const b8 = bar % 8, barLen = 16 * s16;
          cur = song.chords[sec.prog[b8]];
          fill = b8 === 7 && plays(sec.drums) && H.chance(0.6);
          if (b8 === 6 && !plays(sec.drums)) riser(t, 2 * barLen, V.hat * 0.5);   // build into the next section
          cur[1].forEach(m => voice(padBus, 'sawtooth', m, t, barLen * 0.96, V.pad * sec.pad, { det: [-11, 0, 11], atk: 0.18, rel: 0.7 }));
          if (sec.tune) sec.tune[b8].forEach(([st, m, len]) => {
            const play = (mm, at, l) => voice(leadBus, 'sawtooth', mm, t + at * s16, l * s16 * 0.94, V.lead, { det: [-7, 7], atk: 0.012, rel: 0.25, cut: 2400, env: 1600, q: 0.8, vib: 9 });
            if (vary === 2 && b8 >= 4 && m + 12 <= 91) { play(m + 12, st, len); return; }      // lift the second half an octave
            if (vary === 1 && len >= 8) {                                                     // a long note turns to a neighbouring chord tone at the end
              const near = cur[1].flatMap(n => [n + 12, n + 24]).filter(n => n !== m && Math.abs(n - m) <= 5).sort((a, b) => Math.abs(a - m) - Math.abs(b - m))[0];
              if (near) { play(m, st, len - 3); play(near, st + len - 3, 3); return; }
            }
            play(m, st, len);
          });
        }
        return {
          setTempo(mult, t) { s16 = BASE16 / mult; echo.delayTime.setValueAtTime(3 * s16, t); },
          step(i, t) {
            const bar = Math.floor(i / 16), s = i % 16;
            if (s === 0) onBar(bar, t);
            const root = cur[0];
            // bass: rolling 16ths (octave pops on the off-beats), straight 8ths, or held roots
            if (sec.bass === 'roll') voice(bassBus, 'sawtooth', s % 4 === 3 ? root + 12 : root, t, s16 * 0.8, V.bass * (s % 4 === 0 ? 1 : 0.8), { cut: 320, env: 900, q: 1.4, rel: 0.04 });
            else if (sec.bass === 'eighth' && s % 2 === 0) voice(bassBus, 'sawtooth', root, t, s16 * 1.6, V.bass, { cut: 300, env: 700, q: 1.2, rel: 0.05 });
            else if (sec.bass === 'hold' && s === 0) voice(bassBus, 'sawtooth', root, t, s16 * 15, V.bass * 0.9, { cut: 260, env: 400, q: 0.9, atk: 0.05, rel: 0.3 });
            // arpeggio: chord tones over two octaves, up then down
            if (sec.arp && H.chance(sec.arp)) {
              const tones = [...cur[1], ...cur[1].map(n => n + 12)], seq = [...tones, ...tones.slice(1, -1).reverse()];
              arpI = (arpI + 1) % seq.length;
              voice(arpBus, 'square', seq[arpI] + 12, t, s16 * 0.6, V.arp * (s % 4 === 0 ? 1 : 0.7), { cut: 1500, env: 2600, q: 2, rel: 0.05 });
            }
            const d = sec.drums;
            if (d === 'full') {
              if (s % 4 === 0) kick(t, V.kick);
              if ((s === 4 || s === 12) && !(fill && s === 12)) snare(t, V.snare);
              if (s % 2 === 0) hat(t, V.hat * (s % 4 === 2 ? 1 : 0.6), s % 4 === 2 && bar % 2 === 1 && s === 14);
              else if (sixteenths) hat(t, V.hat * 0.32);                   // light 16ths in some sections
            } else if (d === 'half') {
              if (s === 0 || (s === 10 && H.chance(0.5))) kick(t, V.kick);
              if (s === 8) snare(t, V.snare);
              if (s % 2 === 0) hat(t, V.hat * 0.7);
            }
            if (fill && s >= 12) snare(t, V.snare * (0.45 + (s - 12) * 0.17));   // a snare fill into the next section
            if (d === 'hats') {
              if (s === 0) kick(t, V.kick * 0.6);
              if (s % 2 === 0) hat(t, V.hat * 0.6);
            }
          },
          dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 12000); },
        };
      },
    };
  }
  const synthSongs = [
    { id: 'nightdrive', name: 'Night Drive', bpm: 100, tonic: 69, trim: 1.24, first: 'C',
      levels: { pad: 0.022, lead: 0.05, bass: 0.1, arp: 0.02, kick: 0.36, snare: 0.2, hat: 0.045 },
      chords: { Am: [45, [57, 60, 64]], F: [41, [57, 60, 65]], C: [36, [55, 60, 64]], G: [43, [55, 59, 62]], Em: [40, [55, 59, 64]] },
      sections: {},
      progs: { A: ['Am', 'Am', 'F', 'F', 'C', 'C', 'G', 'G'], B: ['F', 'G', 'Am', 'Am', 'F', 'G', 'C', 'C'] },
      tunes: {
        A: [
          [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
          [[0, 72, 4], [4, 74, 4], [8, 76, 8]],
          [[0, 77, 6], [6, 76, 2], [8, 74, 4], [12, 72, 4]],
          [[0, 69, 8], [8, 72, 4], [12, 74, 4]],
          [[0, 76, 6], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
          [[0, 74, 4], [4, 72, 4], [8, 67, 8]],
          [[0, 71, 4], [4, 74, 4], [8, 79, 4], [12, 74, 4]],
          [[0, 71, 12]],
        ],
        B: [
          [[0, 81, 4], [4, 79, 2], [6, 77, 2], [8, 76, 8]],
          [[0, 74, 4], [4, 76, 2], [6, 79, 2], [8, 83, 8]],
          [[0, 81, 12], [12, 79, 4]],
          [[0, 76, 8], [8, 72, 4], [12, 76, 4]],
          [[0, 77, 4], [4, 81, 4], [8, 84, 6], [14, 81, 2]],
          [[0, 79, 4], [4, 83, 4], [8, 86, 4], [12, 83, 4]],
          [[0, 84, 8], [8, 79, 4], [12, 76, 4]],
          [[0, 72, 12]],
        ],
      } },
    { id: 'neonrun', name: 'Neon Run', bpm: 116, tonic: 64, trim: 1.26, first: 'C',
      levels: { pad: 0.02, lead: 0.048, bass: 0.1, arp: 0.02, kick: 0.36, snare: 0.2, hat: 0.048 },
      chords: { Em: [40, [55, 59, 64]], C: [36, [55, 60, 64]], G: [43, [55, 59, 62]], D: [38, [54, 57, 62]], B: [47, [54, 59, 63]] },
      sections: {},
      progs: { A: ['Em', 'C', 'G', 'D', 'Em', 'C', 'D', 'D'], B: ['C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'B'] },
      tunes: {
        A: [
          [[0, 71, 2], [2, 74, 2], [4, 76, 4], [8, 79, 4], [12, 76, 4]],
          [[0, 76, 6], [6, 74, 2], [8, 72, 8]],
          [[0, 74, 2], [2, 71, 2], [4, 74, 4], [8, 79, 6], [14, 78, 2]],
          [[0, 78, 8], [8, 74, 4], [12, 69, 4]],
          [[0, 71, 2], [2, 74, 2], [4, 76, 4], [8, 83, 6], [14, 81, 2]],
          [[0, 79, 4], [4, 76, 4], [8, 72, 4], [12, 76, 4]],
          [[0, 74, 4], [4, 78, 4], [8, 81, 4], [12, 78, 4]],
          [[0, 74, 12]],
        ],
        B: [
          [[0, 79, 8], [8, 76, 4], [12, 79, 4]],
          [[0, 81, 8], [8, 78, 4], [12, 74, 4]],
          [[0, 83, 6], [6, 81, 2], [8, 79, 4], [12, 76, 4]],
          [[0, 79, 12]],
          [[0, 76, 4], [4, 79, 4], [8, 84, 8]],
          [[0, 86, 4], [4, 84, 2], [6, 81, 2], [8, 78, 8]],
          [[0, 78, 4], [4, 83, 4], [8, 87, 4], [12, 83, 4]],
          [[0, 78, 12]],
        ],
      } },
    { id: 'horizon', name: 'Horizon', bpm: 88, tonic: 62, trim: 1.7, first: 'C',
      levels: { pad: 0.026, lead: 0.05, bass: 0.1, arp: 0.018, kick: 0.38, snare: 0.22, hat: 0.04 },
      chords: { Dm: [38, [57, 62, 65]], Bb: [46, [58, 62, 65]], F: [41, [57, 60, 65]], C: [36, [55, 60, 64]], Gm: [43, [55, 58, 62]], A: [45, [57, 61, 64]] },
      sections: {}, half: true,
      progs: { A: ['Dm', 'Dm', 'Bb', 'Bb', 'F', 'F', 'C', 'C'], B: ['Gm', 'Gm', 'Bb', 'C', 'Dm', 'Dm', 'A', 'A'] },
      tunes: {
        A: [
          [[0, 69, 8], [8, 72, 4], [12, 74, 4]],
          [[0, 77, 12], [12, 74, 4]],
          [[0, 74, 8], [8, 70, 8]],
          [[0, 72, 4], [4, 74, 4], [8, 77, 8]],
          [[0, 76, 8], [8, 72, 8]],
          [[0, 69, 12], [12, 72, 4]],
          [[0, 76, 6], [6, 74, 2], [8, 72, 8]],
          [[0, 67, 14]],
        ],
        B: [
          [[0, 74, 8], [8, 79, 8]],
          [[0, 77, 4], [4, 74, 4], [8, 70, 8]],
          [[0, 74, 8], [8, 77, 8]],
          [[0, 79, 12], [12, 76, 4]],
          [[0, 81, 8], [8, 77, 8]],
          [[0, 74, 14]],
          [[0, 73, 8], [8, 76, 8]],
          [[0, 69, 14]],
        ],
      } },
  ];
  // section recipes, 8 bars each (Horizon swaps the four-on-the-floor for a half-time groove)
  synthSongs.forEach(s => {
    const beat = s.half ? 'half' : 'full';
    s.sections = {
      A: { prog: s.progs.A, tune: s.tunes.A, pad: 1,   arp: 1,   bass: 'roll',   drums: beat },
      B: { prog: s.progs.B, tune: s.tunes.B, pad: 1,   arp: 0.7, bass: 'roll',   drums: beat },
      C: { prog: s.progs.A, tune: null,      pad: 1.1, arp: 1,   bass: 'roll',   drums: beat },
      D: { prog: s.progs.B, tune: null,      pad: 1.2, arp: 0.6, bass: 'eighth', drums: 'hats' },
      E: { prog: s.progs.A, tune: null,      pad: 1.3, arp: 0.5, bass: 'hold',   drums: 'none' },
    };
    s.weights = { A: 2, B: 2, C: 1.5, D: 1, E: 0.6 };
  });
  const [nightdrive, neonrun, horizon] = synthSongs.map(makeSynthTrack);

  /* =========================================================
     GAME SHOW SET: two studio songs for the Game Show mode. A brass section (stacked detuned saws
     through an opening filter) plays Spotlight's tune. "Lightning Round" is the upbeat one (in G, 132 BPM):
     four-on-the-floor, claps, a warm two-saw synth lead answered by synth-brass stabs, electric-piano comps,
     fills, a riser, and a whole-step key lift every 16 bars. "Spotlight" is a big-money-question suspense bed: ticking clock,
     heartbeat kick, a driving synth pulse, dark string pads and big hits.
     Tempo follows the timer like Arcade (steps up near the end, on bar lines). All melodies are original.
     ========================================================= */
  function makeShowTrack(song) {
    return {
      id: song.id, name: song.name, bpm: song.bpm, tonic: song.tonic, trim: song.trim, set: 'show', tempoFollow: true,
      create(ctx, out, R, L, startStep = 0) {
        const H = helpers(R), S = L.scope(), BASE16 = 60 / song.bpm / 4, V = song.levels;
        let s16 = BASE16;
        const sw = k => (song.swing && k % 4 === 2 ? (2 * song.swing - 1) * 2 * s16 : 0);   // swung 8ths: the "and" of each beat lands late
        const hall = S.reverb({ rt60: 1.5, pre: 0.02, lpStart: 8000, lpEnd: 2400, hp: 300, lp: 9000, level: 0.6 });
        hall.output.connect(out);
        const brass = S.gain(1), bLP = S.filter('lowpass', 5200, 0.5), bSend = S.gain(0.22), bPan = S.panner(0.12);
        L.chain(brass, bLP, bPan, out); bLP.connect(bSend); bSend.connect(hall.input);
        const keys = S.gain(1), kPan = S.panner(-0.2), kSend = S.gain(0.18);
        L.chain(keys, kPan, out); kPan.connect(kSend); kSend.connect(hall.input);
        const bassBus = S.gain(1); bassBus.connect(out);
        const drums = S.gain(1), dSend = S.gain(0.1); drums.connect(out); drums.connect(dSend); dSend.connect(hall.input);

        /** a brass voice: detuned saws, filter swells open on the attack, a little delayed vibrato on long notes */
        function horn(midi, t, dur, level, stab = false) {
          const g = L.gain(0), f = L.filter('lowpass', 600, 1.2), nodes = [g, f];
          f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(stab ? 3200 : 2600, t + 0.05);
          f.frequency.setTargetAtTime(stab ? 1200 : 1900, t + 0.06, stab ? 0.08 : 0.3);
          g.connect(f); f.connect(brass);
          const oscs = [-8, 0, 8].map(c => { const o = L.osc('sawtooth', L.mtof(midi)); o.detune.value = c; o.connect(g); return o; });
          if (!stab && dur > 0.35) {
            const lf = L.osc('sine', 5.6), lg = L.gain(0);
            lg.gain.setValueAtTime(0, t + 0.2); lg.gain.linearRampToValueAtTime(14, t + 0.45);
            lf.connect(lg); oscs.forEach(o => lg.connect(o.detune)); lf.start(t); lf.stop(t + dur + 0.4); nodes.push(lf, lg);
          }
          const peak = level / 1.7;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.018);
          g.gain.setTargetAtTime(peak * (stab ? 0.35 : 0.8), t + 0.03, stab ? 0.05 : 0.25);
          g.gain.setTargetAtTime(0, t + dur, 0.05);
          const end = t + dur + 0.35;
          oscs.forEach(o => { o.start(t); o.stop(end); });
          oscs[0].onended = () => [...oscs, ...nodes].forEach(n => n.disconnect());
        }

        /** dark strings: two detuned saws, slow bow, rolled-off top */
        function strings(midi, t, dur, level) {
          const g = L.gain(0), f = L.filter('lowpass', 1100, 0.7), oscs = [-10, 10].map(c => { const o = L.osc('sawtooth', L.mtof(midi)); o.detune.value = c; o.connect(g); return o; });
          g.connect(f); f.connect(keys);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.6); g.gain.setValueAtTime(level, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.25);
          oscs.forEach(o => { o.start(t); o.stop(t + dur + 1.2); });
          oscs[0].onended = () => [...oscs, g, f].forEach(n => n.disconnect());
        }
        /** the synth pulse: a short filtered saw pluck */
        function pulse(midi, t, level) {
          const o = L.osc('sawtooth', L.mtof(midi)), g = L.gain(0), f = L.filter('lowpass', 2400, 3);
          f.frequency.setValueAtTime(2600, t); f.frequency.setTargetAtTime(500, t + 0.005, 0.05);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, 0.06);
          L.chain(o, f, g, keys); o.start(t); o.stop(t + 0.4); o.onended = () => [o, f, g].forEach(n => n.disconnect());
        }

        /** quiz-show voices (Lightning Round): a punchy synth-brass stab, a bright square hook lead with a dotted-8th echo, a noise riser */
        const leadBus = S.gain(1), echo = S.add(ctx.createDelay(2)), eFb = S.gain(0.28), eLP = S.filter('lowpass', 3500, 0.5), eOut = S.gain(0.22), lSend = S.gain(0.15);
        echo.delayTime.value = 3 * s16; leadBus.connect(out); leadBus.connect(echo); L.chain(echo, eLP, eFb, echo); eLP.connect(eOut); eOut.connect(out); leadBus.connect(lSend); lSend.connect(hall.input);
        function stab(midi, t, dur, level) {
          const g = L.gain(0), f = L.filter('lowpass', 1600, 2.2), o1 = L.osc('sawtooth', L.mtof(midi)), o2 = L.osc('square', L.mtof(midi));
          o2.detune.value = 6; f.frequency.setValueAtTime(3800, t); f.frequency.setTargetAtTime(1200, t + 0.004, 0.06);
          o1.connect(g); o2.connect(g); g.connect(f); f.connect(brass);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.004); g.gain.setTargetAtTime(level * 0.5, t + 0.01, 0.06); g.gain.setTargetAtTime(0, t + dur, 0.03);
          [o1, o2].forEach(o => { o.start(t); o.stop(t + dur + 0.3); }); o1.onended = () => [o1, o2, g, f].forEach(n => n.disconnect());
        }
        function pluck(midi, t, dur, level) {
          const g = L.gain(0), f = L.filter('lowpass', 3000, 1), o = L.osc('square', L.mtof(midi)), o2 = L.osc('sawtooth', L.mtof(midi + 12)), g2 = L.gain(0.22);
          f.frequency.setValueAtTime(6500, t); f.frequency.setTargetAtTime(2600, t + 0.005, 0.1);
          o.connect(g); o2.connect(g2); g2.connect(g); g.connect(f); f.connect(leadBus);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.003); g.gain.setTargetAtTime(level * 0.55, t + 0.01, 0.12); g.gain.setTargetAtTime(0, t + dur, 0.035);
          [o, o2].forEach(x => { x.start(t); x.stop(t + dur + 0.3); }); o.onended = () => [o, o2, g2, g, f].forEach(n => n.disconnect());
        }
        function synLead(midi, t, dur, level) {                          // a warm two-saw lead with a soft sub-octave and a little vibrato
          const g = L.gain(0), f = L.filter('lowpass', 2000, 0.9), oscs = [[-8, 0], [8, 0], [0, -12]].map(([cents, oct]) => {
            const o = L.osc(oct ? 'square' : 'sawtooth', L.mtof(midi + oct)); o.detune.value = cents; const og = L.gain(oct ? 0.28 : 0.5); o.connect(og); og.connect(g); return [o, og];
          });
          f.frequency.setValueAtTime(3600, t); f.frequency.setTargetAtTime(1900, t + 0.01, 0.12);
          if (dur > 0.3) { const lf = L.osc('sine', 5.3), lg = L.gain(0); lg.gain.setValueAtTime(0, t + 0.18); lg.gain.linearRampToValueAtTime(10, t + 0.4); lf.connect(lg); oscs.forEach(([o]) => lg.connect(o.detune)); lf.start(t); lf.stop(t + dur + 0.3); lf.onended = () => { lf.disconnect(); lg.disconnect(); }; }
          g.connect(f); f.connect(leadBus);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.006); g.gain.setTargetAtTime(level * 0.75, t + 0.02, 0.15); g.gain.setTargetAtTime(0, t + dur, 0.05);
          oscs.forEach(([o]) => { o.start(t); o.stop(t + dur + 0.35); });
          oscs[0][0].onended = () => { oscs.forEach(([o, og]) => { o.disconnect(); og.disconnect(); }); g.disconnect(); f.disconnect(); };
        }
        function cello(midi, t, dur, level) {                            // Spotlight's melody: a low, bowed synth-cello that swells in under the pulse
          const g = L.gain(0), f = L.filter('lowpass', 700, 0.8), oscs = [['sawtooth', -7], ['sawtooth', 7], ['triangle', -1200]].map(([type, c], k) => {
            const o = L.osc(type, L.mtof(midi)); o.detune.value = c; const og = L.gain(k === 2 ? 0.6 : 0.45); o.connect(og); og.connect(g); return [o, og];
          });
          f.frequency.setValueAtTime(450, t); f.frequency.linearRampToValueAtTime(1000, t + Math.min(0.5, dur * 0.6));
          const lf = L.osc('sine', 4.8), lg = L.gain(0); lg.gain.setValueAtTime(0, t + 0.25); lg.gain.linearRampToValueAtTime(8, t + 0.6);
          lf.connect(lg); oscs.forEach(([o]) => lg.connect(o.detune)); lf.start(t); lf.stop(t + dur + 0.5); lf.onended = () => { lf.disconnect(); lg.disconnect(); };
          g.connect(f); f.connect(brass);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + Math.min(0.14, dur * 0.4)); g.gain.setValueAtTime(level, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.12);
          oscs.forEach(([o]) => { o.start(t); o.stop(t + dur + 0.7); });
          oscs[0][0].onended = () => { oscs.forEach(([o, og]) => { o.disconnect(); og.disconnect(); }); g.disconnect(); f.disconnect(); };
        }
        function riser(t, dur, level) {
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const bp = L.filter('bandpass', 300, 2), g = L.gain(0);
          bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
          L.chain(src, bp, g, drums); src.start(t, Math.random()); src.stop(t + dur + 0.1); src.onended = () => [src, bp, g].forEach(n => n.disconnect());
        }
        let lift = 0;                                                    // the key steps up a whole tone every 16 bars (Lightning Round), then resets

        const SECTIONS = song.sections;
        let secName = song.first, sec = SECTIONS[secName], cur = song.chords[sec.prog[0]], nextRoot = cur[0];
        const chordAt = (bar, s) => { const c = sec.prog[bar % 8]; return song.chords[Array.isArray(c) ? c[s < 8 ? 0 : 1] : c]; };
        const seen = { [secName]: 1 };
        let vary = 0;
        function onBar(bar, t) {
          if (bar % 8 === 0 && bar > 0) {
            let next; do { next = H.weighted(song.weights); } while (next === secName);
            secName = next; sec = SECTIONS[next];
            seen[next] = (seen[next] || 0) + 1;
            vary = seen[next] > 1 && H.chance(0.5) ? 1 : 0;         // a returning tune sometimes climbs an octave for its last two bars
          }
          if (song.lift && bar % 16 === 0 && bar > 0) lift = (lift + 2) % 6;
          const b8 = bar % 8;
          cur = chordAt(bar, 0); nextRoot = song.chords[[].concat(sec.prog[(b8 + 1) % 8])[0]][0];
          const lead = { saw: synLead, pluck, cello }[song.leadVoice] || horn, shift = song.shift || 0;
          if (sec.tune) song.tunes[sec.tune][b8].forEach(([st, m, len]) => lead(m + lift + shift + (vary && b8 >= 6 && m + lift + shift + 12 <= 88 ? 12 : 0), t + st * s16 + sw(st), len * s16 * 0.9, V.lead));
          if (song.groove === 'tension' && !sec.tune && b8 === 6 && H.chance(0.5)) riser(t, 32 * s16, V.crash * 0.25);   // suspense builds out of the quiet sections
          if (sec.pad) cur[1].forEach(m => strings(m - 12, t, 16 * s16 * 0.98, V.pad));
          if (sec.hits && b8 % sec.hits === 0) {                       // the big hit: low boom + crash + a brass chord
            L.kick(drums, t, V.boom, { f0: 90, f1: 38, decay: 0.9 });
            L.hat(drums, t, V.crash, { hp: 2500, bp: 6000, decay: 1.2 });
            cur[1].forEach(m => horn(m - 12, t, s16 * 3, V.stab, true));
          }
        }
        return {
          setTempo(mult, t) { s16 = BASE16 / mult; echo.delayTime.setValueAtTime(3 * s16, t); },
          step(i, t) {
            const bar = Math.floor(i / 16), s = i % 16;
            if (s === 0) onBar(bar, t);
            const tt = t + sw(s), c = chordAt(bar, s), root = c[0];
            // ----- rhythm section, per groove -----
            if (song.groove === 'tension') {                               // suspense: clock ticks, heartbeat, synth pulse, driving bass 8ths
              if (sec.tick && s % 2 === 0) L.rim(drums, tt, V.tick * (s % 4 === 0 ? 1 : 0.7), { freq: 4200 });
              if (sec.beat && (s === 0 || s === 3 || s === 8 || s === 11)) L.kick(drums, tt, V.kick * (s % 8 === 0 ? 1 : 0.7), { f0: 110, f1: 45, decay: 0.28 });
              if (sec.pulse) { const seq = [0, 12, c[2][1], 12, 0, 12, c[2][0] + 12, c[2][1]]; pulse(root + 24 + seq[s % 8], tt, V.pulse * (s % 4 === 0 ? 1 : 0.75)); }
              if (sec.beat && s % 2 === 0) L.bass(bassBus, root, tt, s16 * 1.5, V.bass * (s % 8 === 0 ? 1 : 0.8), { lp: 500 });
              if (sec.beat && bar % 8 === 7 && s >= 8) L.kick(drums, tt, V.kick * (0.3 + (s - 8) * 0.06), { f0: 150, f1: 80, decay: 0.12 });   // a suspense drumroll into the next section
            } else if (song.groove === 'rush') {                          // upbeat quiz show: four-on-the-floor, claps, 16th hats, octave bass, stabs + sparkle
              const k0 = lift + (song.shift || 0), R0 = root + k0;
              if (s % 4 === 0) L.kick(drums, tt, V.kick, { f0: 150, f1: 50, decay: 0.26 });
              if (s === 4 || s === 12) { L.clap(drums, tt, V.clap); L.snare(drums, tt, V.snare * 0.5); }
              L.hat(drums, tt, V.hat * (s % 4 === 2 ? 1 : s % 2 ? 0.4 : 0.65), { decay: s === 14 && bar % 2 === 1 ? 0.15 : 0.03 });
              if (s % 2 === 0) L.bass(bassBus, s % 4 === 2 ? R0 + 12 : R0, tt, s16 * 1.2, V.bass, { lp: 1100, saw: 0.45 });   // octave-bouncing 8ths
              if (sec.sparkle && (s === 6 || s === 14)) c[1].forEach((m, j) => L.rhodes(keys, m + k0, tt + j * 0.008, s16 * 1.6, 0.55, { level: V.sparkle, bark: 0.7, tine: 0.12, decay: 0.8, release: 0.1 }));   // electric-piano comps on the offbeats
              if (sec.hits && sec.hits.includes(s)) c[1].forEach(m => stab(m + k0, tt, s16 * 1.3, V.stab));
              if (bar % 8 === 7 && s >= 12) L.snare(drums, tt, V.snare * (0.45 + (s - 12) * 0.15));   // snare roll into the next section
              if (sec.riser && bar % 8 === 6 && s === 0) riser(t, 32 * s16, V.riser);               // a two-bar sweep up into the next section
            }
            if (sec.stabs && sec.stabs.includes(s)) c[1].forEach(m => horn(m, tt, s16 * 1.1, V.stab, true));   // horn-section hits
            if (sec.vibes && s % 4 === 2 && H.chance(0.6)) L.mallet(keys, 'vibe', c[1][(s / 4 | 0) % c[1].length] + 12, tt, V.vibes);
          },
          dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 9000); },
        };
      },
    };
  }
  const showSongs = [
    { id: 'lightning', name: 'Lightning Round', bpm: 132, swing: 0, groove: 'rush', tonic: 67, trim: 1.12, first: 'A', leadVoice: 'saw', lift: true, shift: -5,   // down a fourth: G, not C
      chords: { C: [36, [64, 67, 72], [4, 7]], G: [43, [62, 67, 71], [4, 7]], Am: [45, [64, 69, 72], [3, 7]], F: [41, [65, 69, 72], [4, 7]],
                Em: [40, [64, 67, 71], [3, 7]] },
      progs: { A: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'], B: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'] },
      tunes: {
        A: [                                                             // a two-bar call, answered by the stabs
          [[0, 79, 2], [2, 79, 1], [4, 76, 2], [6, 79, 2], [8, 84, 4], [12, 83, 2], [14, 81, 2]],
          [[0, 79, 6], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
          [[0, 81, 2], [2, 81, 1], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 74, 2], [14, 76, 2]],
          [[0, 77, 6], [8, 81, 2], [10, 79, 2], [12, 77, 2], [14, 76, 2]],
          [[0, 79, 2], [2, 79, 1], [4, 76, 2], [6, 79, 2], [8, 84, 4], [12, 83, 2], [14, 81, 2]],
          [[0, 83, 4], [4, 81, 2], [6, 79, 2], [8, 86, 6]],
          [[0, 84, 2], [2, 84, 1], [4, 81, 2], [6, 77, 2], [8, 81, 4], [12, 79, 4]],
          [[0, 79, 2], [2, 83, 2], [4, 86, 2], [6, 83, 2], [8, 79, 6]],
        ],
        B: [
          [[0, 77, 4], [4, 81, 4], [8, 84, 6], [14, 81, 2]],
          [[0, 83, 4], [4, 79, 4], [8, 74, 8]],
          [[0, 76, 4], [4, 79, 4], [8, 83, 6], [14, 81, 2]],
          [[0, 84, 8], [8, 81, 8]],
          [[0, 81, 2], [2, 84, 2], [4, 86, 4], [8, 84, 2], [10, 81, 2], [12, 77, 4]],
          [[0, 79, 2], [2, 83, 2], [4, 86, 4], [8, 83, 2], [10, 79, 2], [12, 74, 4]],
          [[0, 84, 4], [4, 79, 2], [6, 84, 2], [8, 88, 8]],
          [[0, 84, 4]],
        ],
      },
      sectionsFor: p => ({
        A: { prog: p.A, tune: 'A', hits: [6, 10], sparkle: true },
        B: { prog: p.B, tune: 'B', hits: [0, 14], sparkle: true },
        C: { prog: p.A, tune: null, hits: [0, 3, 6, 10, 14] },           // stab break
        D: { prog: p.B, tune: null, hits: [0], sparkle: true, riser: true } }),   // the build
      levels: { lead: 0.08, stab: 0.05, bass: 0.35, kick: 0.55, clap: 0.5, snare: 0.4, hat: 0.7, sparkle: 0.07, riser: 0.05 } },
    { id: 'spotlight', name: 'Spotlight', bpm: 92, swing: 0, groove: 'tension', tonic: 69, trim: 1.95, first: 'A', leadVoice: 'cello', shift: -12,   // the melody sits an octave down, under the pulse
      chords: { Am: [33, [69, 72, 76], [3, 7]], F: [29, [69, 72, 77], [4, 7]], Dm: [38, [69, 74, 77], [3, 7]], E: [28, [68, 71, 76], [4, 7]],
                G: [31, [67, 71, 74], [4, 7]] },
      progs: { A: ['Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'E', 'E'], B: ['Am', 'G', 'F', 'E', 'Am', 'G', 'F', 'E'] },
      tunes: {
        A: [
          [[0, 69, 6], [6, 72, 2], [8, 76, 8]],
          [[0, 74, 4], [4, 72, 4], [8, 69, 8]],
          [[0, 72, 6], [6, 74, 2], [8, 77, 8]],
          [[0, 76, 4], [4, 74, 4], [8, 72, 8]],
          [[0, 74, 6], [6, 77, 2], [8, 81, 8]],
          [[0, 79, 4], [4, 77, 4], [8, 74, 8]],
          [[0, 76, 8], [8, 80, 8]],
          [[0, 83, 12], [12, 80, 4]],
        ],
        B: [
          [[0, 81, 8], [8, 79, 4], [12, 76, 4]],
          [[0, 79, 8], [8, 74, 8]],
          [[0, 77, 8], [8, 76, 4], [12, 72, 4]],
          [[0, 71, 8], [8, 68, 8]],
          [[0, 72, 4], [4, 76, 4], [8, 81, 8]],
          [[0, 83, 6], [6, 81, 2], [8, 79, 8]],
          [[0, 77, 6], [6, 76, 2], [8, 74, 8]],
          [[0, 76, 16]],
        ],
      },
      sectionsFor: p => ({
        A: { prog: p.A, tune: null, pad: true, pulse: true, tick: true, beat: true, hits: 4 },
        B: { prog: p.A, tune: 'A', pad: true, pulse: true, tick: true, beat: true, hits: 4 },
        C: { prog: p.B, tune: 'B', pad: true, pulse: true, tick: true, beat: true, hits: 2 },
        D: { prog: p.B, tune: null, pad: true, pulse: true, tick: true, beat: false } }),
      levels: { lead: 0.05, stab: 0.06, pad: 0.035, pulse: 0.085, bass: 0.26, kick: 0.38, tick: 0.65, boom: 0.3, crash: 0.35 } },
  ];
  showSongs.forEach(s => { s.sections = s.sectionsFor(s.progs); s.weights = { A: 2, B: 2, C: 1.4, D: 1 }; });
  const [lightning, spotlight] = showSongs.map(makeShowTrack);

  /* =========================================================
     AMBIENT SET: deep synth drones for the Sci-Fi mode. A sub drone on the root, slow-blooming
     detuned pads through a long hall, a pink-noise "air" bed that breathes, sparse glass pings,
     and (in Orbit) a soft filtered pulse through a dotted-8th echo. Steady tempo: it never speeds up.
     ========================================================= */
  function makeAmbientTrack(song) {
    return {
      id: song.id, name: song.name, bpm: song.bpm, tonic: song.tonic, trim: song.trim, set: 'ambient',
      create(ctx, out, R, L, startStep = 0) {
        const H = helpers(R), S = L.scope(), s16 = 60 / song.bpm / 4, V = song.levels;
        const hall = S.reverb({ rt60: 5.5, pre: 0.04, lpStart: 6000, lpEnd: 1200, hp: 180, lp: 7000, level: 0.9 });
        hall.output.connect(out);
        const padBus = S.gain(1), padLP = S.filter('lowpass', 1400, 0.5), padSend = S.gain(0.6);
        S.lfo(padLP.frequency, 0.045, 500);                              // the pads slowly open and close
        L.chain(padBus, padLP, out); padLP.connect(padSend); padSend.connect(hall.input);
        const droneBus = S.gain(1), dLP = S.filter('lowpass', 240, 0.7); L.chain(droneBus, dLP, out);
        const bellBus = S.gain(1), bSend = S.gain(0.8); bellBus.connect(out); bellBus.connect(bSend); bSend.connect(hall.input);
        const pulseBus = S.gain(1), pLP = S.filter('lowpass', 900, 3), echo = S.add(ctx.createDelay(2)), fb = S.gain(0.38), eLP = S.filter('lowpass', 2400, 0.5), eOut = S.gain(0.4);
        S.lfo(pLP.frequency, 0.07, 500);
        echo.delayTime.value = 3 * s16;
        L.chain(pulseBus, pLP, out); pLP.connect(echo); L.chain(echo, eLP, fb, echo); eLP.connect(eOut); eOut.connect(out); eOut.connect(hall.input);
        // the air: looping pink noise, band-passed, breathing slowly
        const air = S.source(ctx.createBufferSource()); air.buffer = L.noise('pink', 4); air.loop = true;
        const aBP = S.filter('bandpass', 1800, 0.6), aG = S.gain(V.air);
        S.lfo(aBP.frequency, 0.03, 900); S.lfo(aG.gain, 0.05, V.air * 0.6);
        L.chain(air, aBP, aG, out); aG.connect(hall.input); air.start(ctx.currentTime, Math.random() * 3);

        function pad(midi, t, dur, level) {                              // a slow bloom: detuned sine + triangle, long release
          const g = L.gain(0), oscs = [['sine', -6], ['triangle', 5], ['sine', 1200 + 3]].map(([type, c], k) => {
            const o = L.osc(type, L.mtof(midi)); o.detune.value = c; const og = L.gain(k === 2 ? 0.12 : 0.5); o.connect(og); og.connect(g); return [o, og];
          });
          g.connect(padBus);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + dur * 0.35); g.gain.setValueAtTime(level, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur * 1.15);
          oscs.forEach(([o]) => { o.start(t); o.stop(t + dur * 1.2); });
          oscs[0][0].onended = () => { oscs.forEach(([o, og]) => { o.disconnect(); og.disconnect(); }); g.disconnect(); };
        }
        function drone(midi, t, dur, level) {                            // the sub: a sine with a touch of saw for body
          const g = L.gain(0), o = L.osc('sine', L.mtof(midi)), o2 = L.osc('sawtooth', L.mtof(midi)), g2 = L.gain(0.12);
          o.connect(g); o2.connect(g2); g2.connect(g); g.connect(droneBus);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 2.5); g.gain.setValueAtTime(level, t + dur - 1); g.gain.linearRampToValueAtTime(0, t + dur + 2);
          [o, o2].forEach(x => { x.start(t); x.stop(t + dur + 2.2); }); o.onended = () => [o, o2, g2, g].forEach(n => n.disconnect());
        }
        function thump(t, level) {                                       // a soft, distant engine heartbeat
          const o = L.osc('sine', 78), g = L.gain(0);
          o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.setTargetAtTime(0, t + 0.03, 0.12);
          L.chain(o, g, out); o.start(t); o.stop(t + 0.8); o.onended = () => [o, g].forEach(n => n.disconnect());
        }
        function tick(t, level) {                                        // a quiet telemetry tick
          const src = ctx.createBufferSource(); src.buffer = L.noise('white', 4);
          const h = L.filter('highpass', 8500, 0.8), g = L.gain(0);
          g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t, 0.012);
          L.chain(src, h, g, out); g.connect(bSend); src.start(t, Math.random() * 3); src.stop(t + 0.1);
          src.onended = () => [src, h, g].forEach(n => n.disconnect());
        }
        function pulse(midi, t, level) {
          const o = L.osc('triangle', L.mtof(midi)), g = L.gain(0);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.01); g.gain.setTargetAtTime(0, t + 0.02, 0.12);
          L.chain(o, g, pulseBus); o.start(t); o.stop(t + 0.7); o.onended = () => [o, g].forEach(n => n.disconnect());
        }
        let prog = song.prog;
        const barsPer = song.barsPerChord, SEC = barsPer * prog.length;      // a section = one pass through the chords (8 bars)
        let cur = song.chords[prog[0]];
        // sections: the pulse pattern, a heartbeat, and a slow melody change from section to section
        let pmode = song.pulseModes[0], beat = false, melody = false;
        const history = [];
        function onBar(bar, t) {
          if (bar % SEC === 0 && bar > 0) {
            prog = song.progB && H.chance(0.4) ? song.progB : song.prog;
            pmode = H.pick(song.pulseModes.filter(m => m !== pmode));
            beat = pmode !== 'off' && H.chance(song.beatChance);
            melody = H.chance(melody ? 0.35 : 0.6);
          }
          const slot = Math.floor(bar / barsPer) % prog.length;
          cur = song.chords[prog[slot]];
          if (melody && bar % 2 === 0) {                                 // two or three long, ringing notes over two bars
            const sc = H.fit(song.melody, cur[1].map(n => n + 12));
            const pos = H.pick([[0, 8], [0, 12, 20], [4, 16], [0, 10, 24]]), notes = H.phrase(sc, pos.length, Math.min(sc.length - 1, 1 + Math.floor(R() * 3)), history);
            notes.forEach((m, k) => L.mallet(bellBus, song.melodyVoice, m, t + pos[k] * s16 + (R() - 0.5) * 0.02, H.rr(0.5, 0.62), { level: V.mel, tau: song.melodyTau }));
          }
          if (bar % barsPer === 0) {
            const dur = barsPer * 16 * s16;
            cur[1].forEach(m => pad(m, t, dur, V.pad));
            drone(cur[0], t, dur, V.drone);
          }
        }
        if (startStep % (16 * barsPer)) {                                // joining mid-chord (Shuffle): sound the current chord right away
          const bar = Math.floor(startStep / 16), slot = Math.floor(bar / barsPer) % prog.length, c = song.chords[prog[slot]], dur = barsPer * 16 * s16;
          c[1].forEach(m => pad(m, ctx.currentTime + 0.05, dur, V.pad)); drone(c[0], ctx.currentTime + 0.05, dur, V.drone); cur = c;
        }
        return {
          setTempo() {},
          step(i, t) {
            const bar = Math.floor(i / 16), s = i % 16;
            if (s === 0) onBar(bar, t);
            if (pmode !== 'off' && s % 2 === 0) {                          // the pulse, in this section's pattern
              const tones = [...cur[1], ...cur[1].map(n => n + 12)], k = i / 2 | 0;
              let n = null;
              if (pmode === 'up') n = tones[k % tones.length];
              else if (pmode === 'updown') { const seq = [...tones, ...tones.slice(1, -1).reverse()]; n = seq[k % seq.length]; }
              else if (pmode === 'pairs') n = k % 2 ? tones[2 + (k >> 1) % 2] : tones[0];
              else if (pmode === 'sparse') n = s % 4 === 0 || s === 6 || s === 14 ? tones[(k * 3) % tones.length] : null;
              else if (pmode === 'slow') n = s % 8 === 0 ? tones[(k >> 2) % tones.length] : null;
              if (n != null) pulse(n + 12, t, V.pulse * (s % 8 === 0 ? 1 : 0.7));
            }
            if (beat) { if (s % song.beatEvery === 0) thump(t, V.thump); if (song.ticks && s % 4 === 2) tick(t, V.tick * (s === 14 ? 1 : 0.7)); }
            if (s % 4 === 0 && H.chance(melody ? song.bells * 0.4 : song.bells)) L.mallet(bellBus, 'glass', H.pick(cur[1]) + 24, t, V.bell);
          },
          dispose(t) { S.stop(t); setTimeout(() => S.disconnect(), 12000); },
        };
      },
    };
  }
  const [deepspace, orbit] = [
    { id: 'deepspace', name: 'Deep Space', bpm: 60, tonic: 62, trim: 0.86, barsPerChord: 2, bells: 0.14,
      chords: { Dm9: [38, [53, 57, 60, 64]], Bbmaj7: [34, [50, 53, 57, 62]], Fadd9: [41, [53, 55, 57, 60]], Csus2: [36, [52, 55, 60, 62]] },
      prog: ['Dm9', 'Bbmaj7', 'Fadd9', 'Csus2'], progB: ['Dm9', 'Fadd9', 'Bbmaj7', 'Csus2'],
      pulseModes: ['off', 'off', 'slow', 'sparse'], beatChance: 0.35, beatEvery: 16, ticks: false,   // mostly still; some sections get a slow pulse and a very slow heartbeat
      melody: [74, 76, 77, 79, 81, 84, 86], melodyVoice: 'bell', melodyTau: 1.1,
      levels: { pad: 0.11, drone: 0.1, air: 0.09, bell: 0.75, pulse: 0.06, thump: 0.12, tick: 0, mel: 0.08 } },     // soft chimes
    { id: 'orbit', name: 'Orbit', bpm: 84, tonic: 64, trim: 0.93, barsPerChord: 2, bells: 0.1,
      chords: { Em9: [40, [55, 59, 62, 66]], Cmaj7: [36, [55, 59, 60, 64]], G6: [43, [55, 59, 62, 64]], Dsus: [38, [54, 57, 62, 64]] },
      prog: ['Em9', 'Cmaj7', 'G6', 'Dsus'], progB: ['Em9', 'G6', 'Cmaj7', 'Dsus'],
      pulseModes: ['up', 'up', 'updown', 'pairs', 'sparse', 'off'], beatChance: 0.5, beatEvery: 8, ticks: true,   // the pulse changes pattern each section; some sections add a heartbeat
      melody: [71, 74, 76, 78, 79, 83, 86, 88], melodyVoice: 'glass', melodyTau: 1,
      levels: { pad: 0.1, drone: 0.09, air: 0.08, bell: 0.675, pulse: 0.09, thump: 0.14, tick: 0.022, mel: 0.1 } },   // soft chimes
  ].map(makeAmbientTrack);

  const list = [lofi, offbeat, airy, upbeat, arcade, quest, bounce, nightdrive, neonrun, horizon, spotlight, lightning, deepspace, orbit];
  const byId = Object.fromEntries(list.map(t => [t.id, t]));
  return { list, byId };
})();

/* ============================================================
   MODULE 4 of 5: AUDIO ENGINE (master chain, music player, cues).
   All cue timing lives on the AudioContext clock.
   ============================================================ */
const AudioEngine = (() => {
  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  /** Master chain: music bus (with fade stage) + cue bus → HPF → limiter → soft clip → volume. */
  function createMasterChain(ctx) {
    const musicIn = ctx.createGain(), musicFade = ctx.createGain(), cueIn = ctx.createGain(), sum = ctx.createGain();
    musicIn.gain.value = 0.5;             // headroom for the tracks
    cueIn.gain.value = 1.6;               // chimes sit clearly above the music
    const duck = ctx.createGain();        // dips the music under each chime and turn switch
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 32; hp.Q.value = 0.6;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -6; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    const clip = ctx.createWaveShaper(); clip.oversample = '4x';
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {         // linear to 0.7, then a soft knee into 0.98
      const x = i * 2 / (n - 1) - 1, a = Math.abs(x);
      c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
    }
    clip.curve = c;
    const volume = ctx.createGain();
    musicIn.connect(duck); duck.connect(musicFade); musicFade.connect(sum); cueIn.connect(sum);
    sum.connect(hp); hp.connect(lim); lim.connect(clip); clip.connect(volume); volume.connect(ctx.destination);
    return { musicIn, musicFade, cueIn, duck, volume, limiter: lim };
  }

  /* ---------- cue sounds (return the source nodes so they can be cancelled) ---------- */
  function cueChime(L, dest, t, midi) {
    const f = L.mtof(midi), out = L.gain(0.3), nodes = [out], srcs = [];
    out.connect(dest);
    for (const [r, a, tau] of [[1, 1, 0.9], [2, 0.28, 0.5], [3, 0.1, 0.3], [5.4, 0.03, 0.12]]) {
      const s = L.osc('sine', f * r), g = L.gain(0);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.006); g.gain.setTargetAtTime(0, t + 0.006, tau);
      s.connect(g); g.connect(out); s.start(t); s.stop(t + 6); srcs.push(s); nodes.push(g);
    }
    srcs[0].onended = () => [...srcs, ...nodes].forEach(n => n.disconnect());
    return srcs;
  }
  function cueClick(L, dest, t) {
    const out = L.gain(1), srcs = [];
    out.connect(dest);
    const s = L.osc('sine', 1900), g = L.gain(0);
    s.frequency.setValueAtTime(1900, t); s.frequency.exponentialRampToValueAtTime(1450, t + 0.02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42, t + 0.0008); g.gain.setTargetAtTime(0, t + 0.0008, 0.008);
    s.connect(g); g.connect(out);
    const nz = L.ctx.createBufferSource(); nz.buffer = L.noise('white', 4);
    const hp = L.filter('highpass', 3000, 0.7), bp = L.filter('bandpass', 5200, 1.1), ng = L.gain(0);
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.5, t + 0.0005); ng.gain.setTargetAtTime(0, t + 0.0005, 0.0035);
    nz.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(out);
    s.start(t); s.stop(t + 0.12); nz.start(t, Math.random() * 3); nz.stop(t + 0.06);
    srcs.push(s, nz);
    s.onended = () => [s, g, nz, hp, bp, ng, out].forEach(n => n.disconnect());
    return srcs;
  }
  function cueFinale(L, dest, t, tonic) {
    const srcs = [];
    [[0, 0, 0.9, 0.6], [4, 0.17, 0.9, 0.6], [7, 0.34, 1, 1.6], [12, 0.345, 0.3, 1.2]].forEach(([iv, dt, vel, tauMul]) => {
      const f = L.mtof(tonic + iv), tt = t + dt, out = L.gain(0.42 * vel), local = [out];
      out.connect(dest);
      for (const [r, a, tau] of [[1, 1, 0.7], [2, 0.4, 0.35], [3, 0.17, 0.2], [4, 0.08, 0.08]]) {
        const s = L.osc('sine', f * r), g = L.gain(0);
        g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(a, tt + 0.004); g.gain.setTargetAtTime(0, tt + 0.004, tau * tauMul);
        s.connect(g); g.connect(out); s.start(tt); s.stop(tt + 6); srcs.push(s); local.push(g, s);
      }
      local[1].onended = () => local.forEach(n => n.disconnect());
    });
    return srcs;
  }

  /** 8-bit finish: a short pulse-wave "level complete" fanfare (root–3rd–5th–octave, then a held major chord). */
  const chipWaves = new WeakMap();
  function chipWave(ctx, duty) {
    let m = chipWaves.get(ctx); if (!m) chipWaves.set(ctx, m = {});
    if (m[duty]) return m[duty];
    const n = 40, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k); }
    return (m[duty] = ctx.createPeriodicWave(re, im));
  }
  /** 8-bit one-minute cue: a quick rising "level up" run (two octaves of the major arpeggio) with a sparkly top note. */
  function cueChimeChip(L, dest, t, tonic) {
    const ctx = L.ctx, srcs = [], wave = chipWave(ctx, 0.25), S = 0.045;
    const note = (midi, tt, dur, level) => {
      const o = ctx.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = L.mtof(midi);
      const g = L.gain(0);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(level, tt + 0.003);
      g.gain.setTargetAtTime(level * 0.7, tt + 0.003, 0.08); g.gain.setTargetAtTime(0, tt + dur, 0.03);
      o.connect(g); g.connect(dest); o.start(tt); o.stop(tt + dur + 0.3);
      o.onended = () => { o.disconnect(); g.disconnect(); }; srcs.push(o);
    };
    const base = tonic - 12;
    [0, 4, 7, 12, 16, 19].forEach((iv, k) => note(base + iv, t + k * S, S * 0.9, 0.26));
    note(base + 24, t + 6 * S, 0.12, 0.26);                          // top note…
    note(base + 24, t + 6 * S + 0.16, 0.07, 0.14);                   // …and two quick sparkles
    note(base + 24, t + 6 * S + 0.26, 0.07, 0.08);
    return srcs;
  }
  function cueFinaleChip(L, dest, t, tonic) {
    const ctx = L.ctx, srcs = [];
    const note = (wave, midi, tt, dur, level) => {
      const o = ctx.createOscillator(); if (wave === 'tri') o.type = 'triangle'; else o.setPeriodicWave(wave);
      o.frequency.value = L.mtof(midi);
      const g = L.gain(0);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(level, tt + 0.004);
      g.gain.setTargetAtTime(level * 0.75, tt + 0.004, 0.15); g.gain.setTargetAtTime(0, tt + dur, 0.06);
      o.connect(g); g.connect(dest); o.start(tt); o.stop(tt + dur + 0.5);
      o.onended = () => { o.disconnect(); g.disconnect(); }; srcs.push(o);
    };
    const lead = chipWave(ctx, 0.25), harm = chipWave(ctx, 0.5), S = 0.08;
    [[0, 0], [1, 4], [2, 7], [3, 12], [4, 7]].forEach(([k, iv]) => note(lead, tonic + iv, t + k * S, S * 0.85, 0.22));
    note(lead, tonic + 12, t + 5 * S, 0.9, 0.22);          // held top note
    note(harm, tonic + 4, t + 5 * S, 0.9, 0.1);            // major 3rd under it
    note('tri', tonic - 12, t, 4 * S, 0.4);                // bass pickup
    note('tri', tonic - 12, t + 5 * S, 0.9, 0.4);          // bass under the held chord
    return srcs;
  }

  /** Turn-switch cue: a soft, low, descending two-note "ding–dong" (5th → root), rounder than the chime. */
  function cueSwitch(L, dest, t, tonic) {
    const srcs = [];
    [[-5, 0, 1], [-12, 0.3, 0.9]].forEach(([iv, dt, vel]) => {
      const f = L.mtof(tonic + iv), tt = t + dt, out = L.gain(0.29 * vel), local = [out];
      out.connect(dest);
      for (const [r, a, tau] of [[1, 1, 0.55], [2, 0.22, 0.3], [3, 0.05, 0.15]]) {
        const s = L.osc('sine', f * r), g = L.gain(0);
        g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(a, tt + 0.012); g.gain.setTargetAtTime(0, tt + 0.012, tau);
        s.connect(g); g.connect(out); s.start(tt); s.stop(tt + 4); srcs.push(s); local.push(g, s);
      }
      local[1].onended = () => local.forEach(n => n.disconnect());
    });
    return srcs;
  }

  /** Game Show cues: bright studio bells ("ding-ding" at one minute, a rising two-tone at each turn switch)
      and a brass "ta-da!" with a bell sparkle at the finish. */
  function showBell(L, dest, midi, t, level, srcs) {
    const f = L.mtof(midi), out = L.gain(level), local = [out];
    out.connect(dest);
    for (const [r, a, tau] of [[1, 1, 0.6], [2.76, 0.32, 0.25], [5.4, 0.12, 0.1], [8.9, 0.04, 0.05]]) {
      const o = L.osc('sine', f * r), g = L.gain(0);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.002); g.gain.setTargetAtTime(0, t + 0.002, tau);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 3); srcs.push(o); local.push(g, o);
    }
    local[2].onended = () => local.forEach(n => n.disconnect());
  }
  function cueChimeShow(L, dest, t, tonic) {
    const srcs = [];
    showBell(L, dest, tonic + 19, t, 0.31, srcs); showBell(L, dest, tonic + 19, t + 0.2, 0.31, srcs);
    return srcs;
  }
  function cueSwitchShow(L, dest, t, tonic) {
    const srcs = [];
    showBell(L, dest, tonic + 7, t, 0.24, srcs); showBell(L, dest, tonic + 12, t + 0.16, 0.24, srcs);
    return srcs;
  }
  function cueFinaleShow(L, dest, t, tonic) {
    const srcs = [];
    const horn = (midi, tt, dur, level) => {
      const g = L.gain(0), f = L.filter('lowpass', 700, 1.2), oscs = [-9, 0, 9].map(c => { const o = L.osc('sawtooth', L.mtof(midi)); o.detune.value = c; o.connect(g); return o; });
      f.frequency.setValueAtTime(700, tt); f.frequency.linearRampToValueAtTime(3000, tt + 0.04); f.frequency.setTargetAtTime(1600, tt + 0.05, 0.3);
      g.connect(f); f.connect(dest);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(level, tt + 0.015); g.gain.setTargetAtTime(level * 0.75, tt + 0.03, 0.3); g.gain.setTargetAtTime(0, tt + dur, 0.12);
      oscs.forEach(o => { o.start(tt); o.stop(tt + dur + 0.8); srcs.push(o); });
      oscs[0].onended = () => [...oscs, g, f].forEach(n => n.disconnect());
    };
    [-5, -1, 2].forEach(iv => horn(tonic + iv, t, 0.12, 0.09));                 // "ta" (the V chord, short)
    [0, 4, 7, 12].forEach(iv => horn(tonic + iv, t + 0.2, 1.1, 0.09));           // "da!" (held I chord)
    [12, 16, 19, 24].forEach((iv, k) => showBell(L, dest, tonic + 12 + iv, t + 0.26 + k * 0.07, 0.16, srcs));   // sparkle on top
    return srcs;
  }
  /** Sci-Fi (HUD) cues: soft interface tones. One minute: a rising double ping. Turn switch: a gentle
      two-tone "blip". Finish: a warm chord swell with an airy shimmer on top. */
  function hudTone(L, dest, midi, t, dur, level, srcs, glide = 0) {
    const f = L.mtof(midi), out = L.gain(0), o = L.osc('sine', f * (1 - glide)), o2 = L.osc('triangle', f * 2), g2 = L.gain(0.12);
    if (glide) o.frequency.setTargetAtTime(f, t, 0.02);
    o.connect(out); o2.connect(g2); g2.connect(out); out.connect(dest);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(level, t + 0.008); out.gain.setTargetAtTime(0, t + 0.01, dur / 3);
    [o, o2].forEach(x => { x.start(t); x.stop(t + dur * 2 + 0.2); srcs.push(x); });
    o.onended = () => [o, o2, g2, out].forEach(n => n.disconnect());
  }
  function cueChimeHud(L, dest, t, tonic) {
    const srcs = [];
    hudTone(L, dest, tonic + 24, t, 0.45, 0.38, srcs, 0.03); hudTone(L, dest, tonic + 31, t + 0.15, 0.6, 0.38, srcs, 0.03);
    return srcs;
  }
  function cueSwitchHud(L, dest, t, tonic) {
    const srcs = [];
    hudTone(L, dest, tonic + 19, t, 0.35, 0.46, srcs); hudTone(L, dest, tonic + 12, t + 0.14, 0.6, 0.46, srcs);
    return srcs;
  }
  function cueFinaleHud(L, dest, t, tonic) {
    const srcs = [];
    [12, 19, 24, 28].forEach((iv, k) => {                                 // the swell
      const f = L.mtof(tonic + iv), o = L.osc('sine', f), o2 = L.osc('triangle', f * 1.003), g = L.gain(0), g2 = L.gain(0.35);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.12 + k * 0.03); g.gain.setTargetAtTime(0, t + 0.5, 0.55);
      [o, o2].forEach(x => { x.start(t); x.stop(t + 3.5); srcs.push(x); }); o.onended = () => [o, o2, g2, g].forEach(n => n.disconnect());
    });
    [31, 36, 40].forEach((iv, k) => hudTone(L, dest, tonic + iv, t + 0.25 + k * 0.12, 0.8, 0.17, srcs));   // shimmer
    return srcs;
  }
  const CUE_SETS = {                                                   // cue style → the sound for each moment
    default: { chime: cueChime, switch: cueSwitch, end: cueFinale },
    chip: { chime: cueChimeChip, switch: cueChimeChip, end: cueFinaleChip },   // 8-bit: the "level up" sound also marks each turn
    show: { chime: cueChimeShow, switch: cueSwitchShow, end: cueFinaleShow },
    hud: { chime: cueChimeHud, switch: cueSwitchHud, end: cueFinaleHud },
  };

  /* ---------- music player with lookahead scheduling ---------- */
  function createPlayer(ctx, dest, L, seed, tempoAt = null) {   // tempoAt(t) → multiplier for tracks with tempoFollow
    let cur = null;
    function spawn(id, when, startStep, fadeIn = 0.35) {
      const def = Tracks.byId[id];
      const out = ctx.createGain();
      out.gain.setValueAtTime(0, when); out.gain.setTargetAtTime(def.trim, when, fadeIn);
      out.connect(dest);
      const R = mulberry32((seed + startStep * 7919 + id.length * 104729) >>> 0);
      const inst = def.create(ctx, out, R, L, startStep);
      return { id, def, inst, out, step: startStep, next: when, s16: 60 / def.bpm / 4, base16: 60 / def.bpm / 4, mult: 1 };
    }
    function retire(s, fade = 0.5) {
      const t = ctx.currentTime;
      s.out.gain.cancelScheduledValues(t); s.out.gain.setValueAtTime(s.out.gain.value, t);
      s.out.gain.setTargetAtTime(0, t, fade / 3);
      s.inst.dispose(t + fade * 3);
      setTimeout(() => { try { s.out.disconnect(); } catch (e) {} }, (fade * 3 + 10) * 1000);
    }
    return {
      get current() { return cur ? cur.id : null; },
      get stepIndex() { return cur ? cur.step : 0; },
      get stepsPerBar() { return cur ? cur.def.stepsPerBar || 16 : 16; },
      start(id, startStep = 0, when = ctx.currentTime + 0.06, xfade = null) {   // xfade: {out, in} seconds for a slower crossfade
        if (cur) retire(cur, xfade ? xfade.out : undefined);
        cur = id ? spawn(id, when, startStep, xfade ? xfade.in : undefined) : null;
      },
      stop(fade = 0.5) { if (cur) retire(cur, fade); cur = null; },
      /** schedule every 16th that falls inside the horizon */
      tick(horizon) {
        if (!cur) return;
        const now = ctx.currentTime;
        if (cur.next < now - 0.1) {          // fell behind (tab stalled): skip missed steps silently
          const missed = Math.ceil((now + 0.05 - cur.next) / cur.s16);
          cur.step += missed; cur.next += missed * cur.s16;
        }
        while (cur.next < now + horizon) {
          if (tempoAt && cur.def.tempoFollow && cur.step % (cur.def.stepsPerBar || 16) === 0) {   // tempo changes land on the bar line
            const m = tempoAt(cur.next);
            if (m !== cur.mult) { cur.mult = m; cur.s16 = cur.base16 / m; cur.inst.setTempo(m, cur.next); }
          }
          cur.inst.step(cur.step, cur.next);
          cur.step++; cur.next += cur.s16;
        }
      },
    };
  }

  /* ---------- live engine (singleton) ---------- */
  let ctx = null, chain = null, L = null, player = null;
  let trackId = 'lofi', volume = 0.75, musicWanted = false, resumeStep = 0;
  let cues = [], cueEnd = null, cuePerfEnd = null, onResumeCb = null;
  let cuePlan = null, switchTimes = [], cueStyle = 'default';   // a CUE_SETS key   // rotation plan: {switches: [ms before end], lastTurnMs} or null
  const cueSet = () => CUE_SETS[cueStyle] || CUE_SETS.default;
  const seed = (Math.random() * 2 ** 32) >>> 0;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'playback' });
    chain = createMasterChain(ctx);
    setVolume(volume);
    L = SynthLib.create(ctx);
    // Arcade speeds up like a falling-blocks game: ~12% faster at 1:00 left, ~25% faster at 0:30
    // with rotation on, only the final 10 s speeds up
    player = createPlayer(ctx, chain.musicIn, L, seed, t => (cueEnd == null ? 1 : cuePlan ? (t >= cueEnd - 10 ? 1.25 : 1) : t >= cueEnd - 30 ? 1.25 : t >= cueEnd - 60 ? 1.12 : 1));
    // if audio starts (first gesture) or comes back (device change, sleep) mid-run, re-arm music + cues
    ctx.addEventListener('statechange', () => { if (ctx.state === 'running' && onResumeCb) onResumeCb(); });
    return ctx;
  }
  function unlock() {
    ensure();
    if (ctx.state !== 'running') return ctx.resume().catch(() => {});
    return Promise.resolve();
  }
  function setVolume(v) {
    volume = v;
    if (!chain) return;
    const g = v <= 0 ? 0 : Math.pow(v, 2) * 1.25;          // perceptual taper
    chain.volume.gain.setTargetAtTime(g, ctx.currentTime, 0.03);
  }
  /** performance.now() ms → AudioContext time at which that moment is heard */
  function ctxTimeFor(perfMs) {
    try {
      const ts = ctx.getOutputTimestamp && ctx.getOutputTimestamp();
      if (ts && ts.performanceTime > 0 && ts.contextTime > 0) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
    } catch (e) {}
    return ctx.currentTime + (perfMs - performance.now()) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0);
  }
  const tonic = () => (trackId && Tracks.byId[trackId] ? Tracks.byId[trackId].tonic : 72);

  function cancelCues() {
    const now = ctx ? ctx.currentTime : 0;
    cues = cues.filter(c => {
      if (c.t > now + 0.005) { c.srcs.forEach(s => { try { s.stop(0); } catch (e) {} }); return false; }
      return false;                                          // already sounding: let it ring out
    });
    cueEnd = cuePerfEnd = null;
    if (chain) {
      const g = chain.musicFade.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
    }
  }
  /** Pre-schedule every end-of-timer cue from the end timestamp.
      With a rotation plan, also each turn switch; the chime and ticks only fall inside the last turn. */
  function scheduleCues(perfEnd, plan = null) {
    cancelCues();
    const end = ctxTimeFor(perfEnd), now = ctx.currentTime;
    cueEnd = end; cuePerfEnd = perfEnd; cuePlan = plan;
    const add = (t, fn, minLead = 0.01, kind = '') => { if (t > now + minLead) cues.push({ t, srcs: fn(t), kind }); };
    const lastSec = plan ? plan.lastTurnMs / 1000 : Infinity;
    if (!plan) add(end - 60, t => cueSet().chime(L, chain.cueIn, t, tonic()), 0.4, 'chime');
    for (let s = 10; s >= 1; s--) if (s < lastSec) add(end - s, t => cueClick(L, chain.cueIn, t), 0.01, 'tick');   // ticks on the final 10 seconds
    add(end, t => cueSet().end(L, chain.cueIn, t, tonic()), 0.01, 'end');
    switchTimes = plan ? plan.switches.map(ms => end - ms / 1000) : [];
    const switchCue = cueSet().switch;
    for (const t of switchTimes) add(t, tt => switchCue(L, chain.cueIn, tt, tonic()), 0.01, 'switch');
    const dg = chain.duck.gain;                                  // music dips about 8 dB under the chime and each switch, then comes back
    if (dg.cancelAndHoldAtTime) dg.cancelAndHoldAtTime(now); else dg.cancelScheduledValues(now);
    dg.setTargetAtTime(1, now, 0.05);
    for (const t of [...(plan ? [] : [end - 60]), ...switchTimes]) if (t > now + 0.05) { dg.setTargetAtTime(0.4, t - 0.04, 0.025); dg.setTargetAtTime(1, t + 1.1, 0.35); }
    const g = chain.musicFade.gain;
    g.setTargetAtTime(musicWanted ? 1 : 0, now, 0.12);
    if (end > now) g.setTargetAtTime(0, end, 0.35);
  }

  return {
    Tracks, createMasterChain, cueChime, cueClick, cueFinale, cueSwitch, createPlayer, mulberry32,
    get context() { return ctx; },
    get track() { return trackId; },
    /** Inspection hook for tests: scheduled cue times relative to the audio clock. */
    debug() { return { now: ctx && ctx.currentTime, cueEnd, cues: cues.map(c => c.t), kinds: cues.map(c => c.kind), chain, ctxTimeFor: p => ctxTimeFor(p) }; },
    /** Play the turn-switch cue right away (−1 ended a turn early). */
    switchNow() { if (ctx && ctx.state === 'running') cues.push({ t: ctx.currentTime + 0.02, srcs: cueSet().switch(L, chain.cueIn, ctx.currentTime + 0.02, tonic()), kind: 'switch' }); },
    unlock, setVolume,
    onResume(cb) { onResumeCb = cb; },
    setCueStyle(style) { cueStyle = style; },
    cueFinaleChip, cueChimeChip, cueChimeShow, cueSwitchShow, cueFinaleShow, cueChimeHud, cueSwitchHud, cueFinaleHud,
    /** Called by the UI whenever the timer changes state. */
    onTimer(state) {                 // {running, endAt, finished, rot}
      if (!ctx || ctx.state !== 'running') return;
      if (state.running) {
        musicWanted = true;
        if (trackId && player.current !== trackId) player.start(trackId, resumeStep);
        scheduleCues(state.endAt, state.rot || null);
      } else {
        cancelCues();
        musicWanted = false;
        const g = chain.musicFade.gain;
        if (state.finished) g.setTargetAtTime(0, ctx.currentTime, 0.35);
        else g.setTargetAtTime(0, ctx.currentTime, 0.12);
        if (player.current) {
          resumeStep = state.finished ? 0 : Math.ceil(player.stepIndex / player.stepsPerBar) * player.stepsPerBar;
          player.stop(state.finished ? 1.2 : 0.4);
        }
        if (state.reset) resumeStep = 0;
      }
    },
    setTrack(id, running, endAt, smooth = false) {
      trackId = id; resumeStep = 0;
      if (!ctx || ctx.state !== 'running') return;
      if (running) {
        player.start(id, 0, undefined, smooth ? { out: 2.4, in: 0.8 } : null);   // shuffle: gentle ~2 s crossfade
        scheduleCues(endAt, cuePlan);        // re-pitch the chimes to the new key
      } else player.stop(0.4);
    },
    /** Lookahead tick (driven by a worker so hidden tabs keep scheduling). */
    tick(hidden, perfEnd) {
      if (!ctx || ctx.state !== 'running') return;
      player.tick(hidden ? 2.5 : 1.2);          // 1.2 s ahead: a page freeze shorter than that can't make a beat late
      // clock-drift guard: keep cues aligned to the page clock (only while nothing is imminent)
      if (perfEnd != null && cueEnd != null) {
        const want = ctxTimeFor(perfEnd), rem = cueEnd - ctx.currentTime;
        const nearSwitch = switchTimes.some(t => Math.abs(t - ctx.currentTime) < 1.5);
        if (Math.abs(want - cueEnd) > 0.025 && rem > 11.5 && (rem < 59 || rem > 61.5) && !nearSwitch) scheduleCues(perfEnd, cuePlan);
      }
    },
    /** Render a track offline (for measurement). */
    async renderTrack(id, seconds = 180, seedValue = 12345, sampleRate = 48000) {
      const off = new OfflineAudioContext(2, Math.floor(seconds * sampleRate), sampleRate);
      const ch = createMasterChain(off); ch.volume.gain.value = 1;
      const Lo = SynthLib.create(off);
      const p = createPlayer(off, ch.musicIn, Lo, seedValue);
      p.start(id, 0, 0.05);
      // schedule incrementally, like the live lookahead, so the graph never holds minutes of pending notes
      p.tick(3);
      for (let t = 2; t < seconds; t += 2) off.suspend(t).then(() => { p.tick(3); off.resume(); });
      return off.startRendering();
    },
  };
})();
