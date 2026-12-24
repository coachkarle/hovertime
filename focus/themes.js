/* HoverTime Focus: visual vibes.
   A verbatim copy of the Themes half of module 5 in ../index.html. Focus uses Sand Timer and Wedge.
   Don't edit it here: change ../index.html, then copy it over again. */
'use strict';
const Themes = (() => {
  const $ = id => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- color math (WCAG 2.x relative luminance + contrast) ---------- */
  const Color = {
    norm(h) {
      if (typeof h !== 'string') return null;
      let s = h.trim().replace(/^#/, '').toLowerCase();
      if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map(ch => ch + ch).join('');
      return /^[0-9a-f]{6}$/.test(s) ? '#' + s : null;
    },
    rgb(h) { const n = parseInt(Color.norm(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; },
    hex(c) { return '#' + c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join(''); },
    mix(a, b, t) { const x = Color.rgb(a), y = Color.rgb(b); return Color.hex(x.map((q, k) => q + (y[k] - q) * t)); },
    lum(h) {
      const [r, g, b] = Color.rgb(h).map(q => { q /= 255; return q <= 0.03928 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
    contrast(a, b) { const x = Color.lum(a), y = Color.lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); },
    /** `prefer` if it passes AA on every background, otherwise white or near-black (pure black as a last resort) */
    pick(bgs, prefer = null, min = 4.5) {
      const ok = c => bgs.every(b => Color.contrast(c, b) >= min);
      if (prefer && ok(prefer)) return prefer;
      const worst = c => Math.min(...bgs.map(b => Color.contrast(c, b)));
      const cands = ['#ffffff', '#091d20'].sort((a, b) => worst(b) - worst(a));
      return ok(cands[0]) ? cands[0] : ['#ffffff', '#000000'].sort((a, b) => worst(b) - worst(a))[0];
    },
    /** the same color, darkened (on light backgrounds) or lightened (on dark ones) only as far as needed to pass as text */
    readable(fg, bgs, min = 4.5) {
      if (bgs.every(b => Color.contrast(fg, b) >= min)) return fg;
      const toward = Color.lum(bgs[0]) > 0.4 ? '#000000' : '#ffffff';
      for (let t = 0.05; t <= 1.001; t += 0.05) { const c = Color.mix(fg, toward, t); if (bgs.every(b => Color.contrast(c, b) >= min)) return c; }
      return Color.pick(bgs);
    },
    /** ease `fg` toward `toward` as far as it can go (from t0) while it still passes on every background */
    soften(fg, toward, bgs, t0, min = 4.6) {
      for (let t = t0; t > 0.001; t -= 0.02) { const c = Color.mix(fg, toward, t); if (bgs.every(b => Color.contrast(c, b) >= min)) return c; }
      return fg;
    },
  };
  const nameOf = c => (Color.lum(c) > 0.5 ? 'white' : 'near-black');

  /* ---------- fonts (Basic + Sand); each stack works offline ---------- */
  const FONTS = [
    { id: 'figtree',  name: 'Figtree',  stack: "'Figtree', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" },
    { id: 'atkinson', name: 'Atkinson', stack: "'Atkinson Hyperlegible', 'Atkinson Hyperlegible Next', Verdana, Tahoma, system-ui, sans-serif" },
    { id: 'slab',     name: 'Roboto Slab', stack: "'Roboto Slab', Rockwell, 'Rockwell Nova', 'Zilla Slab', 'Courier New', Georgia, serif" },
    { id: 'oswald',   name: 'Oswald',   stack: "'Oswald', 'Arial Narrow', 'Avenir Next Condensed', 'Roboto Condensed', 'Helvetica Neue', sans-serif-condensed, sans-serif" },
    { id: 'mono',     name: 'JetBrains Mono',     stack: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, 'Courier New', monospace" },
  ];

  /* ---------- Basic: five user colors ---------- */
  const BASIC = { bg: '#0c1c24', panel: '#13384a', digits: '#ffffff', accent: '#5fd0c6', urgent: '#ff8a6b' };   // Ocean: HoverTime's own calm aqua + coral
  const BASIC_TEAL = { bg: '#091d20', panel: '#093c44', digits: '#ffffff', accent: '#b5cd34', urgent: '#f7941e' };
  const BASIC_TONES = [
    [BASIC,      { deep: '#0c1c24', soft: '#bdeee8', btn: '#1d4f63', btnHover: '#256178', primary: '#bdeee8', primaryHover: '#ffffff', chip: '#3a8fa0', wash1: '#2f8f99', wash2: '#1d4f63' }],
    [BASIC_TEAL, { deep: '#091d20', soft: '#C7DEE0', btn: '#115e6e', btnHover: '#17707f', primary: '#C7DEE0', primaryHover: '#ffffff', chip: '#2f8d98', wash1: '#2f8d98', wash2: '#115e6e' }],
  ];
  /* School colors: the pairings US schools use most (red & white, blue & white, red & black, black & gold,
     green & white, blue & gold, navy & orange, maroon, purple & gold …). Main color = the panel, second = the progress accent. */
  const BASIC_PRESETS = [
    { id: 'ocean',    group: 'Favorites', label: 'Ocean',         c: BASIC },
    { id: 'teal',     group: 'Favorites', label: 'Teal',          c: BASIC_TEAL },
    { id: 'midnight', group: 'Favorites', label: 'Midnight',      c: { bg: '#0b1020', panel: '#1b2340', digits: '#ffffff', accent: '#7aa2ff', urgent: '#ffb454' } },
    { id: 'berry',    group: 'Favorites', label: 'Berry',         c: { bg: '#1a0f1e', panel: '#3a1a3f', digits: '#fff0f7', accent: '#ff6fae', urgent: '#ff9ccb' } },
    { id: 'paper',    group: 'Favorites', label: 'Paper',         c: { bg: '#e9e4d8', panel: '#fbf8f1', digits: '#1f1d1a', accent: '#2f6f5e', urgent: '#b4441c' } },
    { id: 'contrast', group: 'Favorites', label: 'High contrast', c: { bg: '#000000', panel: '#000000', digits: '#ffffff', accent: '#ffe600', urgent: '#ff9d00' } },
    { id: 'redwhite',    group: 'Common school colors', label: 'Red & White',    c: { bg: '#5c0a0f', panel: '#9e1b24', digits: '#ffffff', accent: '#ffffff', urgent: '#ffd6da' } },
    { id: 'bluewhite',   group: 'Common school colors', label: 'Blue & White',   c: { bg: '#0b2459', panel: '#1c4aa8', digits: '#ffffff', accent: '#ffffff', urgent: '#cfe0ff' } },
    { id: 'bluegold',    group: 'Common school colors', label: 'Blue & Gold',    c: { bg: '#0b1f3f', panel: '#143d7a', digits: '#ffffff', accent: '#f2b705', urgent: '#f2b705' } },
    { id: 'redblack',    group: 'Common school colors', label: 'Red & Black',    c: { bg: '#0d0d0d', panel: '#1f1f1f', digits: '#ffffff', accent: '#e0283a', urgent: '#ff5c6c' } },
    { id: 'blackgold',   group: 'Common school colors', label: 'Black & Gold',   c: { bg: '#0a0a0a', panel: '#1f1f1f', digits: '#ffffff', accent: '#f2b705', urgent: '#f2b705' } },
    { id: 'greenwhite',  group: 'Common school colors', label: 'Green & White',  c: { bg: '#0b3d20', panel: '#146b3a', digits: '#ffffff', accent: '#ffffff', urgent: '#d4f5de' } },
    { id: 'greengold',   group: 'Common school colors', label: 'Green & Gold',   c: { bg: '#0e3b24', panel: '#155d38', digits: '#ffffff', accent: '#f2c200', urgent: '#f2c200' } },
    { id: 'maroongold',  group: 'Common school colors', label: 'Maroon & Gold',  c: { bg: '#3a0a14', panel: '#6b1528', digits: '#ffffff', accent: '#f0b323', urgent: '#f0b323' } },
    { id: 'maroongray',  group: 'Common school colors', label: 'Maroon & Gray',  c: { bg: '#2e0a12', panel: '#5e1426', digits: '#ffffff', accent: '#b5b8bd', urgent: '#d9dbe0' } },
    { id: 'purplegold',  group: 'Common school colors', label: 'Purple & Gold',  c: { bg: '#1f0f38', panel: '#46237a', digits: '#ffffff', accent: '#fdb927', urgent: '#fdb927' } },
    { id: 'navyorange',  group: 'Common school colors', label: 'Navy & Orange',  c: { bg: '#0a1a33', panel: '#13294b', digits: '#ffffff', accent: '#f47a20', urgent: '#f47a20' } },
    { id: 'redgray',     group: 'Common school colors', label: 'Red & Gray',     c: { bg: '#3a3b3f', panel: '#a3161f', digits: '#ffffff', accent: '#c7c9cc', urgent: '#e6e7ea' } },
  ];
  function basicTokens(c) {
    const warnings = [], panel = c.panel;
    // Ocean (the default) and Teal keep their hand-picked tones while their panel + digits are untouched
    const hit = BASIC_TONES.find(([p]) => p.panel === c.panel && p.digits === c.digits), base = !!hit, T = hit ? hit[1] : null, same = k => hit && c[k] === hit[0][k];
    let ink = c.digits;
    if (Color.contrast(ink, panel) < 4.5) {
      ink = Color.pick([panel]);
      warnings.push(`Digits were too close to the panel color, so they show in ${nameOf(ink)}.`);
    }
    const darkPanel = Color.lum(panel) < Color.lum(ink);
    const deep = base ? T.deep : Color.mix(panel, '#000000', darkPanel ? 0.5 : 0.07);
    const soft = base ? T.soft : Color.soften(ink, panel, [panel, deep], 0.26);
    let btn = base ? T.btn : '#115e6e', btnHover = base ? T.btnHover : '#17707f';
    if (!base) for (const t of [0.15, 0.11, 0.07, 0.04]) {             // lift the buttons off the panel, but only as far as their text still passes AA
      btn = Color.mix(panel, ink, t); btnHover = Color.mix(panel, ink, t + 0.08);
      if ([btn, btnHover].every(b => Color.contrast(ink, b) >= 4.5)) break;
    }
    const primary = base ? T.primary : Color.mix(ink, panel, 0.2), onPrimary = Color.pick([primary]);
    let primaryHover = base ? T.primaryHover : ink;
    if (Color.contrast(onPrimary, primaryHover) < 4.5) primaryHover = primary;
    const accent = c.accent, urgent = c.urgent;
    if (Color.contrast(accent, panel) < 3 && Color.contrast(accent, deep) < 3) warnings.push('The progress color is hard to see on the panel.');
    let urgentText = urgent;
    if (Color.contrast(urgent, panel) < 4.5) {
      urgentText = ink;
      warnings.push('The urgency color is hard to read on the panel, so the digits keep their color at zero.');
    }
    return { warnings, vars: {
      bg: c.bg, 'bg-ink': Color.pick([c.bg], ink), panel, deep, 'deep-ink': Color.pick([deep], ink), ink, soft,
      btn, 'btn-hover': btnHover, 'btn-ink': Color.pick([btn, btnHover], ink), line: btn, 'chip-line': base ? T.chip : Color.mix(panel, ink, 0.4),
      primary, 'primary-hover': primaryHover, 'on-primary': onPrimary, flash: Color.lum(onPrimary) > 0.5 ? '#000000' : '#ffffff',
      accent, 'on-accent': Color.pick([accent]), urgent, 'on-urgent': Color.pick([urgent]), 'urgent-text': urgentText,
      wash1: base && same('accent') ? T.wash1 : Color.mix(panel, accent, 0.45), wash2: base ? T.wash2 : Color.mix(panel, ink, 0.12), mark: ink,
    } };
  }

  /* ---------- Sand Timer: user sand + background; everything else derived ---------- */
  const SAND = { sand: '#e4b782', bg: '#091d20' };
  const SAND_PRESETS = [
    { id: 'dusk',    label: 'Dusk',         c: SAND },
    { id: 'desert',  label: 'Desert night', c: { sand: '#f2c572', bg: '#1c1433' } },
    { id: 'seaside', label: 'Seaside',      c: { sand: '#f3e1c1', bg: '#0e3a4a' } },
    { id: 'rose',    label: 'Rose',         c: { sand: '#f4b6a6', bg: '#2a1b24' } },
    { id: 'day',     label: 'Daylight',     c: { sand: '#9a6a2e', bg: '#f4efe6' } },
  ];
  function sandTokens(c) {
    const warnings = [], bg = c.bg;
    const darkBg = Color.contrast('#ffffff', bg) >= Color.contrast('#091d20', bg);
    const panel = Color.mix(bg, darkBg ? '#ffffff' : '#000000', darkBg ? 0.05 : 0.035);
    const deep = Color.mix(bg, '#000000', darkBg ? 0.4 : 0.07);
    const ink = Color.pick([panel, bg, deep], darkBg ? '#fff4e7' : '#2a2016');   // White Orange on dark, warm near-black on light
    let sand = c.sand;
    if (Color.contrast(sand, panel) < 3) {                                     // sand must read against the glass (3:1 for graphics)
      for (let t = 0.05; t <= 1.001; t += 0.05) { sand = Color.mix(c.sand, ink, t); if (Color.contrast(sand, panel) >= 3) break; }
      warnings.push(`The sand was too close to the background, so it’s drawn ${darkBg ? 'lighter' : 'darker'} to stay visible.`);
    }
    const soft = Color.soften(ink, sand, [panel, deep], 0.5);
    const btn = Color.mix(panel, sand, 0.16), btnHover = Color.mix(panel, sand, 0.27);
    const primary = Color.mix(sand, ink, 0.3), onPrimary = Color.pick([primary]);
    let primaryHover = Color.mix(sand, ink, 0.55);
    if (Color.contrast(onPrimary, primaryHover) < 4.5) primaryHover = primary;
    const urgent = Color.mix(sand, '#ff5a1f', 0.45), urgentText = Color.readable(urgent, [panel]);   // a hotter shade of the sand
    let glass = Color.mix(panel, ink, 0.5);
    for (let t = 0.55; Color.contrast(glass, panel) < 3 && t <= 1; t += 0.05) glass = Color.mix(panel, ink, t);
    return { warnings, vars: {
      bg, 'bg-ink': Color.pick([bg], ink), panel, deep, 'deep-ink': Color.pick([deep], ink), ink, soft,
      btn, 'btn-hover': btnHover, 'btn-ink': Color.pick([btn, btnHover], ink), line: btn, 'chip-line': Color.mix(panel, sand, 0.55),
      primary, 'primary-hover': primaryHover, 'on-primary': onPrimary, flash: Color.lum(onPrimary) > 0.5 ? '#000000' : '#ffffff',
      accent: sand, 'on-accent': Color.pick([sand]), urgent, 'on-urgent': Color.pick([urgent]), 'urgent-text': urgentText,
      wash1: Color.mix(panel, sand, 0.4), wash2: Color.mix(panel, sand, 0.14), mark: ink,
      sand, 'sand-shade': Color.mix(sand, '#000000', 0.16), glass, 'glass-fill': Color.mix(panel, ink, 0.05),
    } };
  }

  /* ---------- Synthwave: built-in palettes (its look depends on them), each resolved to tokens ---------- */
  const SYNTH = {
    sunset: { bg: '#0d0221', panel: '#170533', sky1: '#0d0221', sky2: '#5b1464', floor: '#12032c', sun: ['#ffe066', '#ff8a3d', '#ff2e88'], grid: '#ff3cc7', horizon: '#ffc2f2', neon: '#ff4fd8', cyan: '#3ef2ff', hot: '#ff6a3d', ink: '#fdf2ff' },
    outrun: { bg: '#03020c', panel: '#0c0b24', sky1: '#03020c', sky2: '#2b0f5e', floor: '#07051a', sun: ['#ffd166', '#ff6b35', '#e0115f'], grid: '#00e5ff', horizon: '#aef9ff', neon: '#ff3d7f', cyan: '#05d9e8', hot: '#ff5a36', ink: '#f2fbff' },
    vapor:  { bg: '#150f30', panel: '#1f1845', sky1: '#1f1845', sky2: '#6a4c93', floor: '#1a1338', sun: ['#fff3b0', '#ffa6c9', '#b388ff'], grid: '#7afcff', horizon: '#e6fdff', neon: '#ff9ed8', cyan: '#8af3ff', hot: '#ff6fb5', ink: '#fbf6ff' },
  };
  function synthTokens(id) {
    const p = SYNTH[id] || SYNTH.sunset, P = Color.pick;
    const deep = Color.mix(p.panel, '#000000', 0.45), btn = Color.mix(p.panel, p.cyan, 0.1), btnHover = Color.mix(p.panel, p.cyan, 0.2);
    const ink = P([p.panel, deep, p.bg], p.ink), cyan = P([p.panel, deep, btn], p.cyan);
    return {
      bg: p.bg, 'bg-ink': P([p.bg], ink), panel: p.panel, deep, 'deep-ink': ink, ink, soft: cyan,
      btn, 'btn-hover': btnHover, 'btn-ink': P([btn, btnHover], ink), line: Color.mix(p.panel, p.cyan, 0.3), 'chip-line': Color.mix(p.panel, p.cyan, 0.6),
      primary: p.sun[1], 'primary-hover': p.sun[0], 'on-primary': P(p.sun), flash: '#ffffff',
      accent: p.neon, 'on-accent': P([p.neon]), urgent: p.hot, 'on-urgent': P([p.hot]), 'urgent-text': Color.readable(p.hot, [p.panel]),
      wash1: p.neon, wash2: Color.mix(p.panel, p.neon, 0.3), mark: p.cyan, 'on-cyan': P([p.cyan]),
      'syn-neon': P([deep, p.panel], p.neon), 'syn-cyan': cyan, 'syn-sky1': p.sky1, 'syn-sky2': p.sky2, 'syn-floor': p.floor,
      'syn-sun1': p.sun[0], 'syn-sun2': p.sun[1], 'syn-sun3': p.sun[2], 'syn-grid': p.grid, 'syn-horizon': p.horizon,
    };
  }

  /* ---------- Sunrise: seasonal cut-paper palettes, each resolved to tokens ---------- */
  const SUNRISE = {
    spring: { page: '#dff1f8', paper: '#fffaf0', kraft: '#f1e4c6', note: '#fff3a8', ink: '#2e2a33', accent: '#6fbf5a', urgent: '#ff8a4c', urgentText: '#c2410c',
              dawn: ['#9a8fd6', '#ffc3a0'], day: ['#6ec3f0', '#d9f2ff'], sun: ['#fff1a6', '#ffd24d', '#ffab2e'],
              hills: ['#b7dd8b', '#8cc867', '#5ea94a'], trees: ['#5a9e48', '#46903f', '#3a7d36'], trunk: '#8a5a3b', dots: ['#ffffff', '#ff9ec4', '#ffe066'], cloud: '#ffffff', kind: 'round' },
    autumn: { page: '#f6ead7', paper: '#fffaf0', kraft: '#f3e2c4', note: '#ffe2b8', ink: '#2e2a33', accent: '#e8893a', urgent: '#e2543a', urgentText: '#b3361e',
              dawn: ['#a58bc9', '#ffbe8f'], day: ['#8ccbe8', '#f4efdc'], sun: ['#fff1a6', '#ffd24d', '#ffab2e'],
              hills: ['#e8cf85', '#d9a24f', '#b9793a'], trees: ['#f2a33a', '#e5672e', '#c9442b'], trunk: '#6e4a33', dots: ['#c9442b', '#f2a33a', '#8b5a2b'], cloud: '#fffaf0', kind: 'round' },
    winter: { page: '#e6f1f9', paper: '#fbfdff', kraft: '#e3edf6', note: '#e6f3ff', ink: '#26303a', accent: '#5aa7d8', urgent: '#4c9ad6', urgentText: '#1d5f95',
              dawn: ['#7f86c9', '#f6c1c8'], day: ['#9fd3f2', '#eef8ff'], sun: ['#fff8d6', '#ffe28a', '#ffc56b'],
              hills: ['#f5f9fd', '#e4eef8', '#d0deec'], trees: ['#3f8a70', '#2f6f5e', '#285e50'], trunk: '#6e4a33', dots: ['#ffffff'], cloud: '#ffffff', kind: 'pine', snow: true },
  };
  function sunriseTokens(id) {
    const p = SUNRISE[id] || SUNRISE.spring, P = Color.pick;
    const ink = P([p.paper, p.kraft, p.note, p.page], p.ink), btnHover = Color.mix(p.kraft, p.accent, 0.3);
    return {
      bg: p.page, 'bg-ink': P([p.page], ink), panel: p.paper, deep: p.kraft, 'deep-ink': P([p.kraft], ink), ink,
      soft: Color.soften(ink, p.paper, [p.paper, p.kraft], 0.35), btn: p.kraft, 'btn-hover': btnHover, 'btn-ink': P([p.kraft, btnHover], ink),
      line: Color.mix(p.kraft, '#000000', 0.12), 'chip-line': Color.mix(p.kraft, '#000000', 0.3),
      primary: p.sun[1], 'primary-hover': p.sun[0], 'on-primary': P([p.sun[1], p.sun[0]], ink), flash: '#ffffff',
      accent: p.accent, 'on-accent': P([p.accent], ink), urgent: p.urgent, 'on-urgent': P([p.urgent], ink),
      'urgent-text': Color.readable(p.urgentText, [p.paper]),
      wash1: p.sun[1], wash2: Color.mix(p.paper, p.sun[1], 0.35), mark: ink,
      'sr-pal': id, 'sr-note': p.note, 'sr-shadow': Color.mix(p.kraft, '#000000', 0.2),
    };
  }

  /* ---------- Wedge: a user wedge color + background; everything else derived ---------- */
  const WEDGE = { wedge: '#e5484d', bg: '#eef1f4' };
  const WEDGE_PRESETS = [                                                 // school colors: main color = the wedge, second = the background
    { id: 'classic', group: 'Favorites', label: 'Classic', c: WEDGE },
    { id: 'ocean',   group: 'Favorites', label: 'Ocean',   c: { wedge: '#2f7fd8', bg: '#eaf2fb' } },
    { id: 'plum',    group: 'Favorites', label: 'Plum',    c: { wedge: '#8e44ad', bg: '#f3eef7' } },
    { id: 'night',   group: 'Favorites', label: 'Night',   c: { wedge: '#ff6b57', bg: '#15181d' } },
    { id: 'redwhite',   group: 'Common school colors', label: 'Red & White',   c: { wedge: '#c8102e', bg: '#f4f5f7' } },
    { id: 'bluewhite',  group: 'Common school colors', label: 'Blue & White',  c: { wedge: '#1d4ed8', bg: '#eef3fb' } },
    { id: 'bluegold',   group: 'Common school colors', label: 'Blue & Gold',   c: { wedge: '#1c3f94', bg: '#fbeec2' } },
    { id: 'redblack',   group: 'Common school colors', label: 'Red & Black',   c: { wedge: '#ff3b4d', bg: '#1a1a1a' } },
    { id: 'blackgold',  group: 'Common school colors', label: 'Black & Gold',  c: { wedge: '#1f1f1f', bg: '#f6d65b' } },
    { id: 'greenwhite', group: 'Common school colors', label: 'Green & White', c: { wedge: '#157a3f', bg: '#eef5f0' } },
    { id: 'greengold',  group: 'Common school colors', label: 'Green & Gold',  c: { wedge: '#15703f', bg: '#fcf1c8' } },
    { id: 'maroongold', group: 'Common school colors', label: 'Maroon & Gold', c: { wedge: '#7a1f35', bg: '#fbefd0' } },
    { id: 'maroongray', group: 'Common school colors', label: 'Maroon & Gray', c: { wedge: '#7a1f35', bg: '#e6e7e9' } },
    { id: 'purplegold', group: 'Common school colors', label: 'Purple & Gold', c: { wedge: '#5b2c91', bg: '#fdf1cf' } },
    { id: 'navyorange', group: 'Common school colors', label: 'Navy & Orange', c: { wedge: '#f26a1b', bg: '#13294b' } },
    { id: 'redgray',    group: 'Common school colors', label: 'Red & Gray',    c: { wedge: '#c8102e', bg: '#d9dadd' } },
  ];
  function wedgeTokens(c) {
    const warnings = [], bg = c.bg;
    const darkBg = Color.contrast('#ffffff', bg) >= Color.contrast('#091d20', bg);
    const panel = darkBg ? Color.mix(bg, '#ffffff', 0.05) : Color.mix(bg, '#ffffff', 0.65);
    const face = darkBg ? Color.mix(bg, '#ffffff', 0.1) : '#ffffff';
    const deep = darkBg ? Color.mix(bg, '#000000', 0.35) : Color.mix(bg, '#000000', 0.05);
    const ink = Color.pick([panel, bg, face, deep], darkBg ? '#f4f6f8' : '#1d2127');
    let wedge = c.wedge;
    if (Color.contrast(wedge, face) < 3) {                              // the wedge must stand out from the dial (3:1 for graphics)
      for (let t = 0.05; t <= 1.001; t += 0.05) { wedge = Color.mix(c.wedge, ink, t); if (Color.contrast(wedge, face) >= 3) break; }
      warnings.push(`The wedge was too close to the dial color, so it’s drawn ${darkBg ? 'lighter' : 'darker'} to stay visible.`);
    }
    const btn = darkBg ? Color.mix(panel, '#ffffff', 0.1) : Color.mix(bg, '#000000', 0.06), btnHover = darkBg ? Color.mix(panel, '#ffffff', 0.18) : Color.mix(bg, '#000000', 0.12);
    const onPrimary = Color.pick([wedge]);
    let primaryHover = Color.mix(wedge, darkBg ? '#ffffff' : '#000000', 0.12);
    if (Color.contrast(onPrimary, primaryHover) < 4.5) primaryHover = wedge;
    return { warnings, vars: {
      bg, 'bg-ink': Color.pick([bg], ink), panel, deep, 'deep-ink': Color.pick([deep], ink), ink, soft: Color.soften(ink, panel, [panel, deep], 0.35),
      btn, 'btn-hover': btnHover, 'btn-ink': Color.pick([btn, btnHover], ink), line: Color.mix(panel, ink, 0.15), 'chip-line': Color.mix(panel, ink, 0.35),
      primary: wedge, 'primary-hover': primaryHover, 'on-primary': onPrimary, flash: Color.lum(onPrimary) > 0.5 ? '#000000' : '#ffffff',
      accent: wedge, 'on-accent': Color.pick([wedge]), urgent: wedge, 'on-urgent': Color.pick([wedge]),
      'urgent-text': Color.readable(Color.contrast(wedge, ink) < 1.3 ? c.bg : wedge, [panel]),   // final digits take the wedge color (or the 2nd color if the wedge is ink-dark)
      wash1: wedge, wash2: Color.mix(panel, wedge, 0.2), mark: ink,
      'wd-face': face, 'wd-wedge': wedge, 'wd-edge': Color.mix(wedge, '#000000', 0.35),
    } };
  }

  /* ---------- Game Show: studio palettes (its look depends on them), each resolved to tokens ---------- */
  const SHOW = {
    primetime: { page: '#140a1c', panel: '#7a0f22', board: '#110d16', trim: '#f5c542', bulbOn: '#ffd66b', bulbOff: '#3a2a1c', marker: '#ffffff', hot: '#ff5a5a', ink: '#fff6e0', card: '#1d3a8f' },
    daytime:   { page: '#16343b', panel: '#0e6f7d', board: '#0b2227', trim: '#ff9f1c', bulbOn: '#ffe08a', bulbOff: '#233a33', marker: '#ffffff', hot: '#ff5f3d', ink: '#fffaf0', card: '#7b2d8e' },
    champion:  { page: '#060b1f', panel: '#1b3fa6', board: '#080c1d', trim: '#d9dde6', bulbOn: '#fff3c4', bulbOff: '#262b3d', marker: '#ffcc33', hot: '#ff6b6b', ink: '#ffffff', card: '#8a1024' },
  };
  function showTokens(id) {
    const p = SHOW[id] || SHOW.primetime, P = Color.pick;
    const deep = Color.mix(p.panel, '#000000', 0.45), btn = Color.mix(p.panel, '#000000', 0.28), btnHover = Color.mix(p.panel, '#000000', 0.12);
    const ink = P([p.panel, deep, btn, p.board, p.card], p.ink);
    return {
      bg: p.page, 'bg-ink': P([p.page], ink), panel: p.panel, deep, 'deep-ink': ink, ink, soft: Color.soften(ink, p.trim, [p.panel, deep], 0.6),
      btn, 'btn-hover': btnHover, 'btn-ink': P([btn, btnHover], ink), line: Color.mix(p.panel, p.trim, 0.45), 'chip-line': p.trim,
      primary: p.trim, 'primary-hover': Color.mix(p.trim, '#ffffff', 0.35), 'on-primary': P([p.trim, Color.mix(p.trim, '#ffffff', 0.35)]), flash: '#ffffff',
      accent: p.trim, 'on-accent': P([p.trim]), urgent: p.hot, 'on-urgent': P([p.hot]), 'urgent-text': Color.readable(p.hot, [p.board]),
      wash1: p.bulbOn, wash2: Color.mix(p.panel, p.trim, 0.3), mark: p.marker,
      'gs-trim': p.trim, 'gs-board': p.board, 'gs-on': p.bulbOn, 'gs-off': p.bulbOff, 'gs-marker': p.marker, 'gs-hot': p.hot, 'gs-card': p.card,
      'gs-card-ink': P([p.card], ink), 'gs-panel-hi': Color.mix(p.panel, '#ffffff', 0.12),
    };
  }

  /* ---------- Grow: flower palettes on notebook paper, each resolved to tokens ---------- */
  const FLOWERS = {
    sunflower: { petals: '#ffc933', petalEdge: '#e0a100', center: '#7a4a1e', kind: 'sunflower', mark: '#f2a900', page: '#e6efd8', hl: '#fff17a' },
    tulip:     { petals: '#ff5a6e', petalEdge: '#d93a52', center: '#ffd166', kind: 'tulip',     mark: '#e8475f', page: '#f3e6ea', hl: '#ffc2cc' },
    daisy:     { petals: '#ffffff', petalEdge: '#b9c2cc', center: '#ffc93c', kind: 'daisy',     mark: '#4f9fd8', page: '#e3edf6', hl: '#bfe3ff' },
    rose:      { petals: '#e8517a', petalEdge: '#b8325a', center: '#c93a64', kind: 'rose',      mark: '#d6457a', page: '#f4e4ea', hl: '#ffc6d9' },
  };
  const GROW_BASE = { paper: '#fffdf6', rule: '#cfe0f2', margin: '#f2a3a3', ink: '#2f3437', stem: '#4f9a3a', leaf: '#62b04a', leafDark: '#3f7f2e', pot: '#d0764a', potDark: '#a4552f', soil: '#5a3b24' };
  function growTokens(id) {
    const f = FLOWERS[id] || FLOWERS.sunflower, b = GROW_BASE, P = Color.pick;
    const ink = P([b.paper, f.page, '#ffffff'], b.ink), card = '#ffffff';
    const primary = Color.mix(f.hl, f.mark, 0.35);
    return {
      bg: f.page, 'bg-ink': P([f.page], ink), panel: b.paper, deep: '#f6f1e3', 'deep-ink': P(['#f6f1e3'], ink), ink,
      soft: Color.soften(ink, b.paper, [b.paper, '#f6f1e3'], 0.3), btn: '#ffffff', 'btn-hover': f.hl, 'btn-ink': P(['#ffffff', f.hl], ink),
      line: Color.mix(b.paper, ink, 0.18), 'chip-line': Color.mix(b.paper, ink, 0.55),
      primary, 'primary-hover': f.hl, 'on-primary': P([primary, f.hl], ink), flash: '#ffffff',
      accent: f.hl, 'on-accent': P([f.hl], ink), urgent: f.mark, 'on-urgent': P([f.mark], ink), 'urgent-text': Color.readable(f.mark, [b.paper]),
      wash1: f.hl, wash2: Color.mix(b.paper, f.hl, 0.4), mark: ink,
      'gr-pal': id, 'gr-hl': f.hl, 'gr-card': card, 'gr-rule': b.rule, 'gr-margin': b.margin,
    };
  }

  /* ---------- Sci-Fi: holographic display palettes, each resolved to tokens ---------- */
  const HOLO = {
    cyan:  { page: '#02060d', panel: '#061221', hi: '#3fd6ff', ice: '#b8f1ff', dim: '#123248', alert: '#ffb23f', text: '#e6f8ff', grid: '#0d2a40' },
    amber: { page: '#070401', panel: '#140c03', hi: '#ffb13b', ice: '#ffe0a8', dim: '#3a2608', alert: '#ff5a3c', text: '#fff1dc', grid: '#2a1b06' },
    mint:  { page: '#010806', panel: '#04150f', hi: '#43f5b0', ice: '#c4ffe6', dim: '#0f3a2a', alert: '#ffb23f', text: '#e8fff5', grid: '#0b2c20' },
  };
  function holoTokens(id) {
    const p = HOLO[id] || HOLO.cyan, P = Color.pick;
    const deep = Color.mix(p.panel, '#000000', 0.4), btn = Color.mix(p.panel, p.hi, 0.08), btnHover = Color.mix(p.panel, p.hi, 0.16);
    const ink = P([p.panel, deep, p.page], p.text), soft = P([p.panel, deep, btn], p.ice), hi = P([p.panel, deep], p.hi);
    return {
      bg: p.page, 'bg-ink': P([p.page], ink), panel: p.panel, deep, 'deep-ink': ink, ink, soft,
      btn, 'btn-hover': btnHover, 'btn-ink': P([btn, btnHover], ink), line: Color.mix(p.panel, p.hi, 0.25), 'chip-line': Color.mix(p.panel, p.hi, 0.5),
      primary: p.hi, 'primary-hover': p.ice, 'on-primary': P([p.hi, p.ice]), flash: '#ffffff',
      accent: p.hi, 'on-accent': P([p.hi]), urgent: p.alert, 'on-urgent': P([p.alert]), 'urgent-text': Color.readable(p.alert, [p.panel]),
      wash1: p.hi, wash2: Color.mix(p.panel, p.hi, 0.2), mark: p.ice,
      'sf-hi': hi, 'sf-ice': p.ice, 'sf-dim': p.dim, 'sf-alert': Color.readable(p.alert, [p.panel]), 'sf-grid': p.grid, 'sf-text': soft,
    };
  }

  /* ---------- Cozy Rain: lo-fi night-window palettes (cool night outside, one warm lamp inside), resolved to tokens ---------- */
  const RAIN = {
    midnight: { page: '#0d1020', panel: '#151a2e', sky1: '#10152c', sky2: '#28345e', wall: '#1a1a2b', frame: '#2b211d', sill: '#4a372c', shade: '#2f5a55',
                lamp: '#ffd592', glow: '#ff9f5e', moon: '#f6efd9', cat: '#16110f', stripes: 0, eye: '#e6d36e', bokeh1: '#ffb46b', bokeh2: '#86a8ff', text: '#fbf0de', accent: '#ffc56e', alert: '#ff8a65' },
    lavender: { page: '#120e20', panel: '#1b1530', sky1: '#171031', sky2: '#3d2d66', wall: '#211a31', frame: '#2d1f27', sill: '#4d3438', shade: '#6a3a55',
                lamp: '#ffd49a', glow: '#ff9a7c', moon: '#f8efff', cat: '#4b4553', stripes: 0.5, eye: '#f0d27a', bokeh1: '#ffa98a', bokeh2: '#b39cff', text: '#fdf0f6', accent: '#ffb892', alert: '#ff7f8f' },
    moss:     { page: '#0a1414', panel: '#11201f', sky1: '#0c1a20', sky2: '#1f3c46', wall: '#152120', frame: '#2a2119', sill: '#46392a', shade: '#3c5a3a',
                lamp: '#ffd98e', glow: '#ffa55a', moon: '#eef6e8', cat: '#74401f', stripes: 0.55, eye: '#e4d86a', bokeh1: '#ffc070', bokeh2: '#7fd0c8', text: '#f3f0e2', accent: '#f6c76a', alert: '#ff8f5e' },
  };
  function rainTokens(id) {
    const p = RAIN[id] || RAIN.midnight, P = Color.pick;
    const deep = Color.mix(p.panel, '#000000', 0.35), btn = Color.mix(p.panel, p.lamp, 0.07), btnHover = Color.mix(p.panel, p.lamp, 0.14);
    const ink = P([p.panel, deep, p.page], p.text), soft = Color.soften(p.text, p.panel, [p.panel, deep, btn], 0.3);
    return {
      bg: p.page, 'bg-ink': P([p.page], ink), panel: p.panel, deep, 'deep-ink': ink, ink, soft,
      btn, 'btn-hover': btnHover, 'btn-ink': P([btn, btnHover], ink), line: Color.mix(p.panel, p.text, 0.14), 'chip-line': Color.mix(p.panel, p.text, 0.32),
      primary: p.accent, 'primary-hover': p.lamp, 'on-primary': P([p.accent, p.lamp], p.page), flash: p.lamp,
      accent: p.accent, 'on-accent': P([p.accent], p.page), urgent: p.alert, 'on-urgent': P([p.alert], p.page), 'urgent-text': Color.readable(p.alert, [p.panel]),
      wash1: p.lamp, wash2: Color.mix(p.panel, p.lamp, 0.2), mark: p.lamp,
      'rn-sky1': p.sky1, 'rn-sky2': p.sky2, 'rn-wall': p.wall, 'rn-frame': p.frame, 'rn-sill': p.sill, 'rn-shade': p.shade, 'rn-lamp': p.lamp, 'rn-glow': p.glow,
      'rn-moon': p.moon, 'rn-cat': p.cat, 'rn-stripes': String(p.stripes), 'rn-eye': p.eye, 'rn-bokeh1': p.bokeh1, 'rn-bokeh2': p.bokeh2, 'rn-digit': P([p.sky1, p.sky2, p.panel], p.text),
      'rn-accent': Color.readable(p.accent, [p.panel, deep]),
    };
  }

  /* =========================================================
     RENDERER: Basic. The time frame drains left→right (top and bottom halves together);
     in the final 10 s the right edge clears in 5 steps, one every 2 s, in time with the ticks.
     ========================================================= */
  function FrameRenderer() {
    const wrap = document.querySelector('.clock-wrap');
    const tfTop = $('tfTop'), tfBot = $('tfBot'), tfTrackTop = $('tfTrackTop'), tfTrackBot = $('tfTrackBot'), tfMarks = $('tfMarks'), miniArc = $('miniArc');
    let frameSize = '', frameEdge = 0, frameMarkKey = '';
    return {
      invalidate() { frameSize = ''; frameMarkKey = ''; },
      draw(v) {
        const W = wrap.clientWidth, H = wrap.clientHeight;
        if (!W || !H) return;
        const size = W + 'x' + H;
        if (size !== frameSize) {
          frameSize = size;
          const s = 4, r = Math.min(18, H / 2 - s - 1), mid = H / 2;
          const top = `M ${s} ${mid} L ${s} ${s + r} A ${r} ${r} 0 0 1 ${s + r} ${s} L ${W - s - r} ${s} A ${r} ${r} 0 0 1 ${W - s} ${s + r} L ${W - s} ${mid}`;
          const bot = `M ${s} ${mid} L ${s} ${H - s - r} A ${r} ${r} 0 0 0 ${s + r} ${H - s} L ${W - s - r} ${H - s} A ${r} ${r} 0 0 0 ${W - s} ${H - s - r} L ${W - s} ${mid}`;
          [tfTrackTop, tfTop].forEach(p => p.setAttribute('d', top));
          [tfTrackBot, tfBot].forEach(p => p.setAttribute('d', bot));
          const side = mid - s - r, arc = Math.PI * r / 2, len = 2 * side + 2 * arc + (W - 2 * s - 2 * r);
          frameEdge = (arc + side) / len;                                         // the right edge (with its corner) = what's left for the last 10 s
        }
        const drained = v.share(frameEdge);
        const off = (-drained * 100).toFixed(2), vis = drained >= 0.999 ? '0' : '1';   // hide the round cap once fully drained
        tfTop.setAttribute('stroke-dashoffset', off); tfBot.setAttribute('stroke-dashoffset', off);
        tfTop.style.opacity = vis; tfBot.style.opacity = vis;
        // rotation: a small marker on the top and bottom edges where each upcoming turn switch will land
        const sw = v.switchShares();
        const mkey = frameSize + '|' + sw.join(',');
        if (mkey !== frameMarkKey) {
          frameMarkKey = mkey;
          tfMarks.innerHTML = '';
          const lt = tfTop.getTotalLength(), lb = tfBot.getTotalLength();
          for (const d of sw) {
            for (const [path, len] of [[tfTop, lt], [tfBot, lb]]) {
              const pt = path.getPointAtLength(d * len), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
              c.setAttribute('class', 'tf-mark'); c.setAttribute('cx', pt.x.toFixed(1)); c.setAttribute('cy', pt.y.toFixed(1)); c.setAttribute('r', '6.5');
              tfMarks.appendChild(c);
            }
          }
        }
      },
      drawMini(v) {   // minimized Float: the ring empties as time runs
        miniArc.setAttribute('stroke-dashoffset', (100 * (1 - Math.max(0, Math.min(1, v.f)))).toFixed(2));
      },
    };
  }

  /* =========================================================
     RENDERER: 8-bit. The screen's border is pixel blocks that disappear column by column, left to right
     (top and bottom rows together). Colors run from green at the left edge, block by block, to orange across the right half.
     ========================================================= */
  function BlocksRenderer() {
    const ring = $('pixelRing'), miniBlocks = $('miniBlocks'), wrap = document.querySelector('.clock-wrap'), mini = $('miniTimer');
    const ringState = { key: '' }, miniState = { key: '' };
    const hexRgb = h => { const n = parseInt(h.replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    function drawBlocks(c, wrap, st, v) {
      const rem = v.rem, total = v.total, blinkOff = v.blink, FINAL_MS = v.FINAL_MS;
      const W = wrap.clientWidth, Hh = wrap.clientHeight;
      if (!W || !Hh) return;
      const P = 12, B = 10, m = 2;
      const cols = Math.floor((W - 2 * m + (P - B)) / P), rows = Math.floor((Hh - 2 * m + (P - B)) / P);
      const STEPS = 5, half = Math.ceil(rows / 2);            // final 10 s: the right column clears in 5 steps, one every 2 s
      const share = v.share(1 / cols), x = share * cols;      // columns' worth of border already gone
      let gone = Math.min(cols - 1, Math.floor(x + 1e-9)), endGone = 0;
      if (total > FINAL_MS && rem <= FINAL_MS) { const k = v.finalSteps(rem); endGone = k >= STEPS ? half : Math.round(k * half / STEPS); }
      else if (total <= FINAL_MS) gone = Math.min(cols, Math.floor(x + 1e-9));
      if (rem <= 0) { gone = cols; endGone = half; }
      // rotation markers: the two columns straddling each upcoming switch point (k/n of the width) turn white
      const markX = v.switchShares().map(s => s * cols);
      const marks = new Set(markX.flatMap(xb => [Math.floor(xb - 0.5), Math.ceil(xb - 0.5)]).filter(cc => cc >= gone && cc < cols - 1));
      const key = [W, Hh, gone, endGone, blinkOff, markX.join(','), document.documentElement.dataset.pal || ''].join('|');
      if (key === st.key) return;
      st.key = key;
      const dpr = v.win.devicePixelRatio || 1;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
      const ox = (W - (cols * P - (P - B))) / 2, oy = (Hh - (rows * P - (P - B))) / 2;
      const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--g0').trim();
      const green = hexRgb(cs.getPropertyValue('--a2').trim()), orange = hexRgb(cs.getPropertyValue('--a1').trim());
      const a11y = hexRgb(cs.getPropertyValue('--a5').trim() || '#a84c2a');
      const deep = orange.map((q, k) => q + (a11y[k] - q) * 0.8);              // deep orange, most of the way to A11y Orange
      const a11yG = hexRgb(cs.getPropertyValue('--a6').trim() || '#6a7f17');
      const deepG = green.map((q, k) => q + (a11yG[k] - q) * 0.8);             // deep green, most of the way to A11y Green
      const mix = (a, b, t) => `rgb(${a.map((q, k) => Math.round(q + (b[k] - q) * t)).join(',')})`;
      const colorFor = col => {      // a touch of deep green at the far left → mostly bright green → orange by the middle → mostly bright orange → a touch of deep orange at the far right
        const u = cols > 1 ? col / (cols - 1) : 0;
        if (u <= 0.1) return mix(deepG, green, u / 0.1);
        if (u <= 0.42) return mix(green, green, 0);
        if (u <= 0.5) return mix(green, orange, (u - 0.42) / 0.08);
        if (u <= 0.88) return mix(orange, orange, 0);
        return mix(orange, deep, Math.min(1, (u - 0.88) / 0.12));
      };
      const block = (col, x, y, row) => {
        const cleared = col < gone || (col === cols - 1 && row !== undefined && (row < endGone || row > rows - 1 - endGone));
        if (cleared) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 3, y + 3, B - 6, B - 6); return; }   // empty slot
        const isMark = marks.has(col) && (row === 0 || row === rows - 1);
        g.fillStyle = blinkOff ? ink : isMark ? '#ffffff' : colorFor(col);
        g.fillRect(x, y, B, B);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + B - 2, y + 2, 2, B - 2); g.fillRect(x + 2, y + B - 2, B - 2, 2);   // pixel bevel
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, B - 2, 2); g.fillRect(x, y, 2, B - 2);
      };
      for (let i = 0; i < cols; i++) { block(i, ox + i * P, oy, 0); block(i, ox + i * P, oy + (rows - 1) * P, rows - 1); }   // top + bottom rows
      for (let j = 1; j < rows - 1; j++) { block(0, ox, oy + j * P, j); block(cols - 1, ox + (cols - 1) * P, oy + j * P, j); }   // left + right edges
      // white "pins" pointing into the screen at each switch point, so the marker reads from across the room
      if (!blinkOff) for (const xb of markX) {
        const px = Math.round(ox + xb * P - (P - B) / 2 - 2), pinLen = Math.max(6, Math.min(14, Hh * 0.12));
        g.fillStyle = ink; g.fillRect(px - 1, oy + B - 1, 6, pinLen + 2); g.fillRect(px - 1, oy + (rows - 1) * P - pinLen - 1, 6, pinLen + 2);
        g.fillStyle = '#ffffff'; g.fillRect(px, oy + B, 4, pinLen); g.fillRect(px, oy + (rows - 1) * P - pinLen, 4, pinLen);
      }
    }
    return {
      invalidate() { ringState.key = ''; miniState.key = ''; },
      draw(v) { drawBlocks(ring, wrap, ringState, v); },
      drawMini(v) { drawBlocks(miniBlocks, mini, miniState, v); },
    };
  }

  /* =========================================================
     RENDERER: Sand Timer. Every grain is simulated: drainShare decides how many have passed the neck, and
     gravity decides where they go (a crater opens on top, a cone builds and slides below).
     Any moment can also be built directly (build), so ±1, reset, a sleeping tab and reduced motion stay exact.
     The sim steps on the timer's own clock, so pausing freezes grains mid-air. Final 10 s: the glass turns
     urgent. At zero: a half turn, and the sand thumps down (a crossfade with reduced motion).
     Minimized Float keeps the plain drawing (paint): grains don't read at that size.
     ========================================================= */
  /** match a canvas's backing store to its CSS size (null while it's hidden) */
  function fitCanvas(cv, win) {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = (win.devicePixelRatio || 1) * (cv.currentCSSZoom || 1);   // currentCSSZoom: the page size grip
    if (!W || !H) return null;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    return { W, H, dpr };
  }
  function SandRenderer() {
    const main = $('sandGlass'), mini = $('miniSand');
    const EDGE = 0.15, U_FULL = 0.13, NR = 0.05;   // share kept for the last 10 s · air gap above full sand · neck ratio
    // bulb half-width, u = 0 at the cap → 1 at the neck: a round bulb that flows into a smooth neck
    const U0 = 0.26, shape = u => NR + (1 - NR) * (u <= U0 ? Math.sqrt(1 - Math.pow((U0 - u) / 0.6, 2)) : Math.pow(0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (u - U0) / (1 - U0))), 0.72));
    // levels move linearly with the shared timeline, so k/n of the time is exactly k/n of the sand's height
    // (2 turns always marks the halfway level, and markers read from across a room)
    const topLevel = s => U_FULL + s * (1 - U_FULL);                     // u of the top sand surface
    const pileLevel = s => s * (1 - U_FULL);                             // v (from the bottom cap) of the pile surface
    let col = null, miniKey = '', flip = null, flipped = false;

    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue(n).trim();
      return { sand: t('--sand'), shade: t('--sand-shade'), glass: t('--glass'), fill: t('--glass-fill'), mark: t('--mark'), edge: t('--deep'), urgent: t('--urgent') };
    }
    function geo(W, H, pad) {
      const h = H - 2 * pad, w = Math.min(W - 2 * pad, h * 0.6), cx = W / 2, top = (H - h) / 2;
      const cap = Math.max(3, h * 0.045), bh = (h - 2 * cap - 2) / 2, yT = top + cap + 1;
      return { w, h, cx, top, cap, bh, R: w / 2 * 0.84, yT, yN: yT + bh, yB: yT + 2 * bh, bottom: top + h, lw: Math.max(1.4, w * 0.022) };
    }
    const rAt = (G, u) => G.R * shape(u);
    function outline(c, G) {
      const S = 40; c.beginPath();
      for (let i = 0; i <= S; i++) { const u = i / S; c.lineTo(G.cx - rAt(G, u), G.yT + u * G.bh); }
      for (let i = S; i >= 0; i--) { const u = i / S; c.lineTo(G.cx - rAt(G, u), G.yB - u * G.bh); }
      for (let i = 0; i <= S; i++) { const u = i / S; c.lineTo(G.cx + rAt(G, u), G.yB - u * G.bh); }
      for (let i = S; i >= 0; i--) { const u = i / S; c.lineTo(G.cx + rAt(G, u), G.yT + u * G.bh); }
      c.closePath();
    }
    /** the plain picture for the minimized Float: flat sand, a small mound, a thin stream */
    function paint(c, G, st) {
      const K = col, X0 = G.cx - G.R - 2, X1 = G.cx + G.R + 2;
      outline(c, G); c.fillStyle = K.fill; c.fill();
      c.save(); outline(c, G); c.clip();
      c.fillStyle = K.sand;
      if (st.top < 1) { const y = G.yT + st.top * G.bh; c.beginPath(); c.moveTo(X0, y); c.quadraticCurveTo(G.cx, y + 2 * st.dip, X1, y); c.lineTo(X1, G.yN + 1); c.lineTo(X0, G.yN + 1); c.closePath(); c.fill(); }
      let pileTop = G.yB;
      if (st.pile > 0) {
        const y = G.yB - st.pile * G.bh, m = Math.min(st.pile * 0.5, 0.1); pileTop = y - m;
        c.beginPath(); c.moveTo(X0, G.yB + G.cap); c.lineTo(X0, y); c.quadraticCurveTo(G.cx, y - 2 * m, X1, y); c.lineTo(X1, G.yB + G.cap); c.closePath(); c.fill();
      }
      if (st.stream && pileTop - G.yN > 1) { const sw = Math.max(0.7, G.w * 0.009); c.globalAlpha = 0.45; c.fillRect(G.cx - sw / 2, G.yN, sw, pileTop - G.yN); c.globalAlpha = 1; }
      c.restore();
      c.lineJoin = 'round'; outline(c, G); c.strokeStyle = st.urgent ? K.urgent : K.glass; c.lineWidth = G.lw; c.stroke();
      c.fillStyle = st.urgent ? K.urgent : K.glass;
      for (const y of [G.top, G.bottom - G.cap]) { c.beginPath(); c.roundRect ? c.roundRect(G.cx - G.w / 2, y, G.w, G.cap, Math.min(G.cap / 2, 6)) : c.rect(G.cx - G.w / 2, y, G.w, G.cap); c.fill(); }
    }

    /* ---------- the grains: a grid of cells, one grain each. 0 = air; otherwise 1–127 = brightness, +128 = a rounder grain that slips more easily ---------- */
    const SLOPE = 0.5, rand = Math.random;                               // how steeply settled sand lies
    let G = null, size = '', q, GW, GH, BH, CX, wall, g, topO, botO, tone0, N, levels, awake, dirty, img, D, grains, gctx, back = null, front = null, layerKey = '';
    let fall = [], left = -1, lastT = null, easing = false, spawn = 0, stale = true;
    const LIGHT = Float32Array.from({ length: 257 }, (_, i) => { const x = (i - 128) / 128; return 0.44 + 0.52 * (Math.sqrt(1 - x * x) * 0.8 - x * 0.42); });   // round, lit from the upper left
    function setup(sz) {
      const pad = Math.max(4, sz.H * 0.045), dpr = sz.dpr;
      G = geo(sz.W, sz.H, pad); G.lw = Math.max(1.4, G.w * 0.016); G.yT = G.top + G.cap; G.bh = (G.h - 2 * G.cap) / 2; G.yN = G.yT + G.bh; G.yB = G.yN + G.bh;
      q = Math.max(1, Math.round(dpr * 1.1), Math.ceil(2 * G.bh * dpr / 420)) / dpr;   // a grain is a whole number of device pixels; at most ~420 rows, so a huge glass stays cheap
      BH = Math.max(8, Math.floor(G.bh / q)); GH = BH * 2; GW = Math.ceil(G.R / q) * 2 + 3; CX = GW >> 1;
      wall = new Uint8Array(GW * GH).fill(1); g = new Uint8Array(GW * GH); awake = new Uint8Array(GH + 4); dirty = new Uint8Array(GH + 12);
      const top = [], bot = [], rows = new Array(BH).fill(0);
      for (let y = 0; y < BH; y++) {
        const u = (y + 0.5) / BH, r = rAt(G, u) / q - G.lw / q * 0.5;
        for (let x = 1; x < GW - 1; x++) {
          const d = Math.abs(x - CX); if (d > r && d > 0) continue;
          wall[y * GW + x] = 0; wall[(GH - 1 - y) * GW + x] = 0;
          if (u >= U_FULL) { top.push([y + SLOPE * d + rand() * 1.4, y * GW + x]); rows[y]++; }
          bot.push([y + SLOPE * d + rand() * 1.4, (GH - 1 - y) * GW + x]);
        }
      }
      top.sort((a, b) => a[0] - b[0]); bot.sort((a, b) => a[0] - b[0]);
      topO = Int32Array.from(top, e => e[1]); botO = Int32Array.from(bot, e => e[1]); N = topO.length;   // the order cells empty up top, and fill below
      tone0 = new Uint8Array(N);
      for (let i = 0; i < N; i++) {                                       // faint layers, so you can watch the sand shift
        const y = (topO[i] / GW) | 0, band = Math.sin(y / BH * 34 + Math.sin(y * 0.31) * 0.5);
        tone0[i] = Math.max(1, Math.min(126, 62 + band * 15 + (rand() - 0.5) * 58 | 0)) | (rand() < 0.8 ? 128 : 0);
      }
      levels = new Int32Array(BH + 1); for (let y = BH - 1; y >= 0; y--) levels[y] = levels[y + 1] + rows[y];
      grains = document.createElement('canvas'); grains.width = GW; grains.height = GH; gctx = grains.getContext('2d'); img = gctx.createImageData(GW, GH); D = img.data;
      left = -1; fall = []; layerKey = '';
    }
    /** grains still up top at share s: the ones below that level, so equal time stays equal height */
    const wanted = s => { const f = topLevel(s) * BH, y = Math.min(BH - 1, f | 0), k = f - y; return s >= 1 ? 0 : Math.min(N, Math.round(levels[y] * (1 - k) + levels[y + 1] * k)); };
    function build(n) {                                                  // the settled picture with n grains still up top
      g.fill(0); fall = []; const gone = N - n;
      for (let i = gone; i < N; i++) g[topO[i]] = tone0[i];
      for (let i = 0; i < gone; i++) g[botO[i]] = tone0[i];
      left = n; awake.fill(1); dirty.fill(1); stale = true;
    }
    const free = i => !wall[i] && !g[i];
    const touch = y => { dirty[y] = 1; if (y > 0) awake[y - 1] = 1; awake[y] = 1; };
    function settle(y0, y1, slosh) {                                     // one step of gravity; rows where nothing can move are asleep
      for (let y = y1; y >= y0; y--) {
        if (!awake[y] && !slosh) continue;
        awake[y] = 0; let more = false; const l2r = rand() < 0.5, o = y * GW;
        for (let k = 1; k < GW - 1; k++) {
          const i = o + (l2r ? k : GW - 1 - k), v = g[i]; if (!v) continue;
          const d = i + GW; let to = -1;
          if (free(d)) to = d;
          else {
            const a = rand() < 0.5 ? 1 : -1;
            if (free(i + a) && free(d + a)) to = d + a; else if (free(i - a) && free(d - a)) to = d - a;
            else if (v > 127) {
              const b = free(i + a) && free(i + 2 * a) && free(d + 2 * a) ? 2 * a : free(i - a) && free(i - 2 * a) && free(d - 2 * a) ? -2 * a : 0;
              if (b) { if (rand() < 0.35) to = d + b; else more = true; }
            }
            if (to < 0 && slosh && rand() < 0.5) for (const s of [a, -a]) {   // after the turn the surface sloshes level
              let n = 1; while (n < 26 && free(i + s * n) && !free(d + s * n)) n++;
              if (n < 26 && free(i + s * n)) { to = d + s * n; break; }
            }
          }
          if (to >= 0) { g[to] = v; g[i] = 0; touch(y); touch(y + 1); if (y > 1) awake[y - 2] = 1; }
        }
        if (more) awake[y] = 1;
      }
    }
    function release() {                                                 // take the grain at the neck, or the nearest one above it
      for (let y = BH - 1; y >= 0; y--) for (let d = 0; d < CX; d++) for (const x of [CX - d, CX + d]) { const i = y * GW + x; if (g[i]) { const v = g[i]; g[i] = 0; touch(y); return v; } }
      return 64;
    }
    const drop = (v, real) => fall.push({ x: CX + (rand() + rand() - 1) * 1.7, y: BH - 1 - rand() * 2, vx: (rand() - 0.5) * 7, vy: BH * (0.25 + rand() * 0.12), v, real, hop: false });
    function land(x, y, v) {
      x = Math.max(1, Math.min(GW - 2, Math.round(x))); y = Math.min(GH - 1, y | 0);
      while (y > BH && !free(y * GW + x)) y--;
      let i = y * GW + x; if (!free(i)) i = botO.find(k => !g[k]);
      if (i != null) { g[i] = v; touch((i / GW) | 0); }
    }
    function step(dt, perSec) {
      for (let k = Math.max(1, Math.min(4, Math.round(dt * 120))); k > 0; k--) { settle(0, BH - 2); settle(BH, GH - 2); }
      spawn += Math.max(0, 130 - perSec) * dt;                            // long timers: extra passing grains keep the stream alive (they vanish on landing)
      while (spawn > 1) { spawn--; if (left > 0) drop(20 + rand() * 100 | 0, false); }
      const keep = [];
      for (const p of fall) {
        p.vy += BH * 6.2 * dt; const ny = p.y + p.vy * dt, nx = Math.max(1, Math.min(GW - 2, p.x + p.vx * dt)); let y = p.y, hit = false;
        while (y < ny) { y = Math.min(ny, y + 1); if (y >= GH || (y >= BH && !free((y | 0) * GW + Math.round(nx)))) { hit = true; y = Math.min(GH - 1, y | 0); break; } }
        if (!hit) { p.x = nx; p.y = ny; if (!p.hop || (ny >= BH && !wall[(ny | 0) * GW + Math.round(nx)])) keep.push(p); continue; }
        if (!p.hop && rand() < 0.3) keep.push({ x: nx, y: y - 2, vx: (rand() - 0.5) * BH * 0.62, vy: -BH * (0.25 + rand() * 0.55), v: p.v, real: false, hop: true });
        if (p.real) land(nx, y, p.v);
      }
      fall = keep;
    }

    const surf = new Int16Array(4096);
    const speck = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };   // steady per-cell noise
    /** shade the grid into pixels; only rows that changed are redrawn */
    function shadeGrains() {
      const [r, gg, b] = Color.rgb(col.sand);
      for (const [a, z] of [[0, BH], [BH, GH]]) {
        let lo = z;
        for (let x = 0; x < GW; x++) { surf[x] = z; for (let y = a; y < z; y++) if (g[y * GW + x] && g[Math.min(z - 1, y + 2) * GW + x]) { surf[x] = y; if (y < lo) lo = y; break; } }
        let L0 = CX, R0 = CX, lift = 0;
        if (!a && !flip && !flipped) {                                    // the crater: widen from the middle until the sand is level
          const deep = x => x > 0 && x < GW - 1 && surf[x] < z - 1 && surf[x] > lo + 2;
          while (deep(L0)) L0--; while (deep(R0)) R0++;
          if (R0 - L0 > 8) { lift = (R0 - L0) / 20; for (let y = Math.max(0, lo - lift - 2 | 0); y <= Math.min(z - 1, surf[CX] + 5); y++) dirty[y] = 1; }
        }
        for (let y = a, near = 0; y < z; y++) {
          near = dirty[y] ? 6 : near - 1; if (near <= 0) continue;        // the surface light reaches 5 rows down
          const o = y * GW; let L = -1, R = -1;
          D.fill(0, o * 4, (o + GW) * 4);
          for (let x = 1; x < GW - 1; x++) if (g[o + x]) { if (L < 0) L = x; R = x; }
          if (L >= 0) {
            const m = (L + R) / 2, hw = Math.max(1, (R - L) / 2 + 0.5);
            for (let x = L; x <= R; x++) {
              const v = g[o + x]; if (!v) continue;
              const t = v & 127, dep = y - surf[x], j = (o + x) * 4, sp = t > 88 && (x * 31 + y * 17) % 53 === 0 ? 60 : 0;   // a few grains glint
              const k = Math.max(0.3, LIGHT[(x - m) / hw * 128 + 128 | 0] + (t - 62) / 210 + (dep >= 0 && dep < 5 ? (5 - dep) * 0.035 : 0));
              D[j] = r * k + sp; D[j + 1] = gg * k + sp; D[j + 2] = b * k + sp; D[j + 3] = 255;
            }
          }
          if (lift && y < surf[CX]) for (let x = L0 + 1; x < R0; x++) {     // the far side of the crater, seen through the hollow
            const i = o + x; if (y >= surf[x] || g[i] || wall[i] || surf[x] < lo + 3) continue;
            const nx = (x - CX) * 2 / (R0 - L0), y0 = lo + 3 - lift * (1 - nx * nx); if (y < (y0 | 0)) continue;
            const k = 0.42 + 0.3 * (y - y0) / (surf[x] - y0 + 1) + 0.1 * nx + (speck(i) - 0.5) * 0.16, j = i * 4;
            D[j] = r * k; D[j + 1] = gg * k; D[j + 2] = b * k; D[j + 3] = 255;
          }
        }
      }
      dirty.fill(0);
      for (const p of fall) {                                             // grains in the air, streaked by their speed
        const len = p.hop ? 1 : Math.max(1, Math.min(5, p.vy / BH * 1.1 | 0)), x = Math.round(p.x), k = 0.75 + (p.v & 127) / 260;
        for (let n = 0; n < len; n++) { const y = (p.y | 0) - n; if (y < 0 || y >= GH) continue; const j = (y * GW + x) * 4; D[j] = r * k; D[j + 1] = gg * k; D[j + 2] = b * k; D[j + 3] = 255 - n * 38; dirty[y] = 1; }
      }
      gctx.putImageData(img, 0, 0);
    }
    /** the glass itself never moves, so it's drawn once: what sits behind the sand, and what sits in front */
    function glassLayers(sz, urgent) {
      const k = [main.width, main.height, urgent].join('|');
      if (k === layerKey) return;
      layerKey = k; const K = col, edge = urgent ? K.urgent : K.glass, dark = Color.lum(K.edge) < 0.2;
      const fresh = () => { const cv = document.createElement('canvas'); cv.width = main.width; cv.height = main.height; const c = cv.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); return c; };
      let c = fresh(); back = c.canvas; outline(c, G); c.fillStyle = K.fill; c.fill();
      c = fresh(); front = c.canvas;
      c.save(); outline(c, G); c.clip();                                  // thickness: darker toward both edges, then an inner rim
      outline(c, G); c.strokeStyle = dark ? 'rgba(0,0,0,.20)' : 'rgba(60,40,20,.10)'; c.lineWidth = G.w * 0.085; c.stroke();
      outline(c, G); c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = G.w * 0.038; c.stroke();
      c.lineCap = 'round';
      for (const [a, w, dir, u0, u1, k2, low] of [[0.34, 0.021, -1, 0.14, 0.5, 0.8, 0], [0.34, 0.021, -1, 0.2, 0.52, 0.8, 1], [0.5, 0.012, -1, 0.56, 0.64, 0.78, 0], [0.5, 0.012, -1, 0.1, 0.15, 0.8, 1], [0.17, 0.011, 1, 0.22, 0.6, 0.87, 0], [0.17, 0.011, 1, 0.12, 0.6, 0.87, 1]]) {
        c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = Math.max(0.7, G.w * w); c.beginPath();
        for (let u = u0; u <= u1 + 0.001; u += 0.02) c.lineTo(G.cx + dir * rAt(G, u) * k2, low ? G.yB - u * G.bh : G.yT + u * G.bh);
        c.stroke();
      }
      c.restore();
      outline(c, G); c.strokeStyle = edge; c.lineWidth = G.lw; c.lineJoin = 'round'; c.stroke();
      const x = G.cx - G.w / 2, shine = c.createLinearGradient(x, 0, x + G.w, 0);
      shine.addColorStop(0, 'rgba(0,0,0,.28)'); shine.addColorStop(0.24, 'rgba(255,255,255,.34)'); shine.addColorStop(0.5, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,0,.36)');
      for (const up of [1, 0]) {                                          // turned caps: a small collar, then the plate
        const y = up ? G.top : G.bottom - G.cap, ch = G.cap * 0.42;
        for (const [w, h, yy, rr] of [[G.R * 1.96, ch, up ? y + G.cap - ch * 0.35 : y - ch * 0.65, ch * 0.4], [G.w, G.cap * 0.86, up ? y : y + G.cap * 0.14, G.cap * 0.3]]) {
          c.beginPath(); c.roundRect ? c.roundRect(G.cx - w / 2, yy, w, h, rr) : c.rect(G.cx - w / 2, yy, w, h);
          c.fillStyle = edge; c.fill(); c.fillStyle = shine; c.fill();
          c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(G.cx - w / 2 + rr, yy + 0.5, w - 2 * rr, 1);
        }
      }
    }
    function show(sz, st) {
      glassLayers(sz, st.urgent); shadeGrains();
      const c = main.getContext('2d'), K = col, [r, gg, b] = Color.rgb(K.sand), dpr = sz.dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
      c.save(); c.translate(G.cx, G.bottom + 1); c.scale(1, 0.09);        // the light the sand throws on the table
      const sh = c.createRadialGradient(0, 0, 0, 0, 0, G.w * 0.8); sh.addColorStop(0, `rgba(${r},${gg},${b},.34)`); sh.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      c.fillStyle = sh; c.fillRect(-G.w, -G.w, 2 * G.w, 2 * G.w); c.restore();
      c.save(); c.globalAlpha = st.alpha;
      if (st.rot) { const cy = (G.top + G.bottom) / 2, k = 1 - 0.14 * Math.abs(Math.sin(st.rot)); c.translate(G.cx, cy); c.rotate(st.rot); c.scale(k, k); c.translate(-G.cx, -cy); }   // shrink a touch mid-turn so the caps never clip
      c.drawImage(back, 0, 0, sz.W, sz.H);
      const snap = x => Math.round(x * dpr) / dpr, gx = snap(G.cx - GW * q / 2), gy = snap(G.yT);
      c.imageSmoothingEnabled = !!st.rot; c.drawImage(grains, gx, gy, GW * q, G.bh * 2);
      if (st.line) { c.fillStyle = K.sand; c.fillRect(G.cx - q, G.yN, 2 * q, Math.max(0, (surf[CX] - BH) * q)); }   // reduced motion: a still thread of sand
      c.imageSmoothingEnabled = true; c.drawImage(front, 0, 0, sz.W, sz.H);
      for (const s of st.marks) {                                         // rotation: a line at the sand level where each upcoming switch lands, poking out past the glass
        const u = topLevel(s), y = G.yT + u * G.bh, half = rAt(G, u) + Math.max(5, G.w * 0.07), lw = Math.max(2, G.w * 0.022);
        c.lineCap = 'round';
        c.strokeStyle = K.edge; c.lineWidth = lw + 3; c.beginPath(); c.moveTo(G.cx - half, y); c.lineTo(G.cx + half, y); c.stroke();
        c.strokeStyle = K.mark; c.lineWidth = lw; c.beginPath(); c.moveTo(G.cx - half, y); c.lineTo(G.cx + half, y); c.stroke();
      }
      c.restore();
    }
    let key = '';
    return {
      invalidate() { col = null; key = ''; miniKey = ''; layerKey = ''; dirty?.fill(1); stale = true; },
      onAdjust() {},                                                      // ±1 needs no hint: draw() sees the amount change and eases to it
      onFinish() { flip = { start: performance.now() + 450, half: false }; flipped = false; },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const sk = [sz.W, sz.H, sz.dpr].join('|');
        if (sk !== size) { size = sk; setup(sz); }
        if (!v.finished && (flip || flipped)) { flip = null; flipped = false; left = -1; }
        const now = performance.now(), need = wanted(v.share(EDGE)), st = { urgent: v.fin, marks: v.switchShares(), rot: 0, alpha: 1, line: false };
        const dt = lastT == null ? 0 : (v.elapsed - lastT) / 1000; lastT = v.elapsed;
        if (v.finished) {
          st.marks = [];
          if (flipped) { if (left !== N) build(N); }
          else if (!flip) { if (left !== 0) build(0); }
          else if (reduceMotion) {                                        // crossfade to a full glass, no motion
            const p = Math.max(0, Math.min(1, (now - flip.start) / 700)); st.alpha = Math.abs(1 - 2 * p);
            if (left !== (p < 0.5 ? 0 : N)) build(p < 0.5 ? 0 : N);
            if (p >= 1) { flip = null; flipped = true; }
            stale = true;
          } else {
            const p = Math.max(0, Math.min(1, (now - flip.start) / 1000)), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            if (left > 0) { if (left > N * 0.03) build(0); else while (left > 0) { drop(release(), true); left--; } }
            if (!flip.half) {
              if (p > 0) for (const f of fall) if (f.real) land(f.x, GH - 1, f.v);   // nothing hangs in the air as it turns
              if (p > 0) fall = []; else step(0.016, 130);
              if (e >= 0.5) { flip.half = true; g.reverse(); }
            }
            if (flip.half) for (let k = 0; k < 4; k++) settle(0, BH - 2, true);
            st.rot = Math.PI * (flip.half ? e - 1 : e); dirty.fill(1); stale = true;
            if (now - flip.start > 2600) { flip = null; flipped = true; left = N; }
          }
        } else if (left < 0) build(need);
        else if (easing || reduceMotion || need > left || left - need > N * 0.03 || dt > 0.25) {   // ±1, typed time or a sleeping tab: ease to the right amount
          if (reduceMotion || dt > 0.25 || Math.abs(need - left) < 12) { if (need !== left) build(need); easing = false; }
          else { easing = true; build(Math.round(left + (need - left) * 0.22) + Math.sign(need - left)); }
        } else if (dt > 0) {
          const rate = (left - need) / dt;
          while (left > need) { drop(release(), true); left--; }
          step(Math.min(0.05, dt), rate); stale = true;
        }
        st.line = reduceMotion && v.running && left > 0;
        const k = [sk, st.urgent, st.marks.join(','), st.line].join('|');
        if (!stale && k === key) return;                                  // paused: nothing to redraw
        key = k; stale = false;
        show(sz, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const full = flipped || (flip && flip.half), s = full ? 0 : v.share(EDGE), live = v.started && v.rem > 0 && !v.finished;
        const st = { top: s >= 0.9999 ? 1 : topLevel(s), pile: full ? 0 : pileLevel(s), urgent: v.fin, stream: live && v.running };
        st.dip = live && s > 0.002 ? Math.min(0.05, (1 - st.top) * 0.35) : 0;
        const k = [sz.W, sz.H, sz.dpr, st.top.toFixed(4), st.pile.toFixed(4), st.stream, st.urgent].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        paint(c, geo(sz.W, sz.H, 2), st);
      },
    };
  }

  /* =========================================================
     RENDERER: Synthwave. A striped sun sinks toward a neon grid horizon as time runs out
     (drainShare → the sun's height). The grid streams toward you and the stars twinkle on the
     timer's own clock, so both hold still when paused. Final 10 s: the grid and horizon go hot
     and pulse on every tick. Rotation: a dashed cyan line in the sky where the sun's top edge
     will be at each switch. At zero: a horizon afterglow. Reset: the sun rises back up.
     ========================================================= */
  function SynthRenderer() {
    const main = $('synthScene'), mini = $('miniSynth'), clock = $('clock');
    const EDGE = 0.12;                                                   // share of the sun's path kept for the last 10 s
    const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const STARS = Array.from({ length: 48 }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2), r: 0.6 + rnd(i, 3) * 0.9, tw: rnd(i, 4) * 6.28 }));
    const RIDGE = Array.from({ length: 15 }, (_, i) => 0.2 + rnd(i, 7) * 0.8);
    let col = null, key = '', miniKey = '', tween = null, kick = false, lastShare = null, flare = 0;
    const rgba = (hex, a) => { const [r, g, b] = Color.rgb(hex); return `rgba(${r},${g},${b},${a})`; };
    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue(n).trim();
      return { sky1: t('--syn-sky1'), sky2: t('--syn-sky2'), floor: t('--syn-floor'), sun1: t('--syn-sun1'), sun2: t('--syn-sun2'), sun3: t('--syn-sun3'),
               grid: t('--syn-grid'), horizon: t('--syn-horizon'), cyan: t('--syn-cyan'), hot: t('--urgent'), bg: t('--bg'), ink: t('--ink'), ridge: t('--deep') };
    }
    /** st: { s, marks, urgent, scroll, pulse, twinkle, flare, scrim, simple } */
    function scene(c, W, H, st) {
      const K = col, simple = st.simple, hot = st.urgent;
      const hz = Math.round(H * (simple ? 0.62 : 0.56));
      const R = Math.min(W * (simple ? 0.27 : 0.17), hz * 0.42), pad = Math.max(3, H * 0.04);
      const topY = pad + R, setY = hz + R + 2, sunY = s => topY + (setY - topY) * s, sy = sunY(st.s);
      const dusk = Math.pow(st.s, 1.3);                                  // the sky slowly darkens toward night as the sun goes down
      const sky1 = Color.mix(K.sky1, '#000000', 0.6 * dusk), sky2 = Color.mix(K.sky2, K.sky1, 0.85 * dusk);
      let g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, sky1); g.addColorStop(1, sky2);
      c.fillStyle = g; c.fillRect(0, 0, W, hz + 1);
      if (!simple) {                                                     // stars fade toward the horizon, and come out as it gets dark
        c.fillStyle = K.ink;
        for (const p of STARS) {
          c.globalAlpha = Math.min(1, (1 - p.y) * (0.45 + 0.9 * dusk) * (st.twinkle == null ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(st.twinkle + p.tw))));
          c.fillRect(p.x * W, p.y * hz * 0.72, p.r, p.r);
        }
        c.globalAlpha = 1;
      }
      g = c.createRadialGradient(W / 2, hz, 0, W / 2, hz, W * 0.62);      // warm haze at the horizon
      g.addColorStop(0, rgba(hot ? K.hot : K.sun3, 0.38 * (1 - 0.65 * dusk))); g.addColorStop(1, rgba(K.sun3, 0));
      c.fillStyle = g; c.fillRect(0, 0, W, hz);
      // the sun: glow, gradient body, and the classic stripes across its lower half; it sets below the horizon
      c.save(); c.beginPath(); c.rect(0, 0, W, hz); c.clip();
      g = c.createRadialGradient(W / 2, sy, R * 0.8, W / 2, sy, R * 1.9);
      g.addColorStop(0, rgba(K.sun2, 0.45)); g.addColorStop(1, rgba(K.sun2, 0));
      c.fillStyle = g; c.fillRect(W / 2 - R * 2, sy - R * 2, R * 4, R * 4);
      c.beginPath(); c.arc(W / 2, sy, R, 0, Math.PI * 2); c.clip();
      g = c.createLinearGradient(0, sy - R, 0, sy + R);
      g.addColorStop(0, K.sun1); g.addColorStop(0.5, K.sun2); g.addColorStop(1, hot ? K.hot : K.sun3);
      c.fillStyle = g; c.beginPath(); c.rect(W / 2 - R, sy - R, 2 * R, 2 * R);
      const roll = st.t ? (st.t * 0.09) % 1 : 0;                          // the stripes slide down the sun, opening as they go
      for (let k = 0; k < 6; k++) { const q = (k - 1 + roll) / 5; if (q > 0) c.rect(W / 2 - R, sy + R * (0.06 + q * 0.94), 2 * R, R * 0.155 * q); }
      c.fill('evenodd');
      c.restore();
      if (!simple) {                                                     // a low ridge the sun sinks behind
        c.beginPath(); c.moveTo(0, hz);
        RIDGE.forEach((h, i) => c.lineTo(W * i / (RIDGE.length - 1), hz - h * hz * 0.12 * (i % 2 ? 0.6 : 1)));
        c.lineTo(W, hz); c.closePath(); c.fillStyle = K.ridge; c.fill();
        c.strokeStyle = rgba(hot ? K.hot : K.grid, 0.55); c.lineWidth = 1; c.stroke();
      }
      g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, Color.mix(K.floor, '#000000', 0.5 * dusk)); g.addColorStop(1, Color.mix(K.bg, '#000000', 0.4 * dusk));
      c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
      if (!simple) {                                                     // the sun's reflection, broken up like light on wet road; it fades as the sun sets
        const up = Math.max(0, Math.min(1, (hz - (sy - R)) / (2 * R))), D = H - hz, n = 26;
        c.save(); c.beginPath(); c.rect(0, hz, W, D); c.clip(); c.globalCompositeOperation = 'lighter';
        const gg = c.createRadialGradient(W / 2, hz, 0, W / 2, hz, W * 0.42); gg.addColorStop(0, rgba(K.sun3, 0.5 * up)); gg.addColorStop(1, rgba(K.sun3, 0)); c.fillStyle = gg; c.save(); c.translate(0, hz); c.scale(1, 0.75); c.translate(0, -hz); c.fillRect(0, hz, W, W); c.restore();
        for (let k = 0; k < n; k++) {
          const f = (k + 0.5) / n, y = hz + D * f * f * 0.98, th = Math.max(1, D * 0.036 * (0.35 + f)), wob = Math.sin((st.t || 0) * 1.7 + k * 1.9) * 0.16 + Math.sin((st.t || 0) * 0.9 + k * 3.1) * 0.1, w = R * (0.95 + wob) * (1 - 0.35 * f) * Math.min(1, up * 1.6 + 0.05);
          c.fillStyle = rgba(Color.mix(K.sun2, K.sun3, f), 0.62 * up * Math.pow(1 - f, 1.4) * (0.75 + 0.25 * Math.sin((st.t || 0) * 2.3 + k * 2.7))); c.beginPath(); c.roundRect ? c.roundRect(W / 2 - w + R * wob * 0.5, y, 2 * w, th, th / 2) : c.rect(W / 2 - w, y, 2 * w, th); c.fill();
        }
        c.restore();
        if (st.star > 0 && st.star < 1) {                                  // a shooting star as each minute passes
          const p = st.star, e = 1 - (1 - p) * (1 - p), x0 = W * (st.starN % 2 ? 0.94 : 0.06), dir = st.starN % 2 ? -1 : 1, x = x0 + dir * W * 0.66 * e, y = H * 0.05 + H * 0.2 * e, len = W * 0.22 * Math.sin(p * Math.PI);
          c.save(); const tg = c.createLinearGradient(x, y, x - dir * len, y - len * 0.3 * H / W * 1.6); tg.addColorStop(0, rgba('#ffffff', 1 - p * p)); tg.addColorStop(0.25, rgba(K.cyan, 0.75 * (1 - p))); tg.addColorStop(1, rgba(K.cyan, 0));
          c.strokeStyle = tg; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - dir * len, y - len * 0.3 * H / W * 1.6); c.stroke();
          const sg = c.createRadialGradient(x, y, 0, x, y, 13); sg.addColorStop(0, rgba('#ffffff', 1 - p * p)); sg.addColorStop(0.3, rgba(K.cyan, 0.6 * (1 - p))); sg.addColorStop(1, rgba(K.cyan, 0)); c.fillStyle = sg; c.fillRect(x - 13, y - 13, 26, 26); c.restore();
        }
      }
      // grid: converging verticals + horizontals that stream toward you
      const gc = hot ? K.hot : K.grid, glow = simple ? 0 : 5 + 8 * st.pulse;
      c.save(); c.lineWidth = simple ? 1 : Math.max(1, W / 420) * (1 + 0.5 * st.pulse);
      g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, rgba(gc, 0.15)); g.addColorStop(0.35, rgba(gc, 0.85)); g.addColorStop(1, rgba(gc, 0.55));
      c.strokeStyle = g; c.beginPath();
      const nV = simple ? 5 : 10;
      for (let k = -nV; k <= nV; k++) { c.moveTo(W / 2 + k * W * 0.05, hz); c.lineTo(W / 2 + k * W * (simple ? 0.3 : 0.2), H); }
      const f = st.scroll - Math.floor(st.scroll);
      for (let j = 1; j < 16; j++) { const y = hz + (H - hz) * 0.55 / (j - f + 0.001 + 0.45); if (y > hz + 1 && y < H) { c.moveTo(0, y); c.lineTo(W, y); } }
      if (glow) { const lw = c.lineWidth; for (const [m, a] of [[7, 0.09], [3.5, 0.16]]) { c.lineWidth = lw * m; c.globalAlpha = a; c.stroke(); } c.lineWidth = lw; c.globalAlpha = 1; }   // the glow: two wide, faint strokes (much faster than a blur)
      c.stroke(); c.restore();
      c.save(); c.shadowColor = hot ? K.hot : K.horizon; c.shadowBlur = simple ? 4 : 12;   // horizon line
      c.strokeStyle = hot ? K.hot : K.horizon; c.lineWidth = simple ? 1 : 1.6; c.beginPath(); c.moveTo(0, hz); c.lineTo(W, hz); c.stroke(); c.restore();
      if (st.flare > 0) {                                                // zero: the sky flashes where the sun went down
        g = c.createRadialGradient(W / 2, hz, 0, W / 2, hz, W * 0.75);
        g.addColorStop(0, rgba(K.sun1, 0.75 * st.flare)); g.addColorStop(0.4, rgba(K.sun3, 0.4 * st.flare)); g.addColorStop(1, rgba(K.sun3, 0));
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      }
      for (const s of st.marks || []) {                                  // rotation: where the sun's top edge will be at each switch
        const y = Math.round(sunY(s) - R) + 0.5;
        if (y > hz - 3) continue;
        c.save(); c.globalAlpha = 0.5; c.lineCap = 'round';                 // subtle: thin, see-through, softly lit
        c.setLineDash([5, 6]); c.shadowColor = K.cyan; c.shadowBlur = 3; c.strokeStyle = K.cyan; c.lineWidth = 1.25;
        c.beginPath(); c.moveTo(W * 0.08, y); c.lineTo(W * 0.92, y); c.stroke();
        c.setLineDash([]); c.fillStyle = K.cyan;
        for (const x of [W * 0.08, W * 0.92]) { c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x + 3, y); c.lineTo(x, y + 3); c.lineTo(x - 3, y); c.closePath(); c.fill(); }
        c.restore();
      }
      if (st.scrim) {                                                    // a dark pad under the digits (over the grid and any marker line)
        const { x, y, w, h } = st.scrim;
        c.save(); c.shadowColor = rgba(K.bg, 0.9); c.shadowBlur = h * 0.35; c.fillStyle = rgba(K.bg, 0.8);
        c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, h * 0.25) : c.rect(x, y, w, h); c.fill(); c.restore();
      }
    }
    function shareFor(v, now) {
      let s = v.share(EDGE);
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }            // ±1: glide like the Basic bar
      else if (!reduceMotion && !v.running && !v.finished && !tween && Math.abs(s - lastShare) > 0.04) tween = { offset: lastShare - s, start: now, dur: 1100 };   // reset: the sun rises again
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    return {
      invalidate() { col = null; key = ''; miniKey = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { flare = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const now = performance.now(), s = shareFor(v, now);
        if (!v.finished) flare = 0;
        const fl = flare ? Math.max(0, 1 - (now - flare) / (reduceMotion ? 1200 : 1800)) : 0;
        const fin = v.fin, steps = v.elapsed + (v.started ? Math.max(0, v.FINAL_MS - v.rem) : 0);   // the grid runs twice as fast in the final 10 s
        const st = { s, marks: v.switchShares(), urgent: fin, simple: false, flare: fl,
          ...(reduceMotion ? {} : (() => { const e = (60000 - v.rem % 60000) / 1000, n = Math.ceil(v.rem / 60000); return { t: v.elapsed / 1000, starN: n, star: v.started && !v.finished && v.rem > 0 && v.rem + e * 1000 < v.total - 500 ? e / 1.5 : 0 }; })()),
          scroll: reduceMotion ? 0 : steps / 1000 * 0.85,
          pulse: 0,                                                          // no per-tick flashing: the hot color is the signal
          twinkle: reduceMotion ? null : v.elapsed / 650 };
        const wr = main.getBoundingClientRect(), cr = clock.getBoundingClientRect(), cs = getComputedStyle(clock), fs = parseFloat(cs.fontSize) || 40;
        const c = main.getContext('2d');
        c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const z = main.currentCSSZoom || 1;                                 // screen measurements include the page size grip; the drawing doesn't
        const tw = c.measureText(clock.value).width + fs * 0.5, th = Math.min(cr.height / z, fs * 1.05);
        st.scrim = { x: (cr.left - wr.left) / z + (cr.width / z - tw) / 2, y: (cr.top - wr.top) / z + (cr.height / z - th) / 2, w: tw, h: th };
        const k = [sz.W, sz.H, sz.dpr, s.toFixed(4), st.marks.join(','), fin, st.scroll.toFixed(3), st.pulse.toFixed(2), fl.toFixed(2),
          st.twinkle == null ? '' : Math.round(st.twinkle * 8), Math.round(st.scrim.x), Math.round(st.scrim.w), Math.round(st.scrim.y)].join('|');
        if (k === key) return;
        key = k;
        c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        kick = false;
        const st = { s: v.share(EDGE), marks: [], urgent: v.fin, simple: true, flare: 0, scroll: 0, pulse: 0, twinkle: null, scrim: null };
        const k = [sz.W, sz.H, sz.dpr, st.s.toFixed(3), st.urgent].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
    };
  }

  /* =========================================================
     RENDERER: Sunrise. A cut-paper sun rises over rolling hills and trees as time passes
     (drainShare → the sun's height) while the sky brightens from dawn to day. Clouds drift
     (and snow falls in winter) on the timer's own clock, so they hold still when paused.
     The digits sit on a paper card. Final 10 s: paper rays pulse on every tick and the card
     edge turns orange. At zero: the rays burst out and paper birds fly by. Reset: it sinks back.
     ========================================================= */
  function SunriseRenderer() {
    const main = $('sunriseScene'), mini = $('miniSunrise'), clock = $('clock');
    const EDGE = 0.12;
    const rnd = (i, k) => { const x = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return x - Math.floor(x); };
    const HILLS = [{ base: 0.6, amp: 0.045, f: 1.3, ph: 0.4 }, { base: 0.71, amp: 0.04, f: 1.9, ph: 2.1 }, { base: 0.84, amp: 0.035, f: 1.1, ph: 4.2 }];
    const TREES = [
      Array.from({ length: 7 }, (_, i) => ({ x: (i + 0.25 + rnd(i, 1) * 0.5) / 7, s: 0.55 + rnd(i, 2) * 0.3 })),
      Array.from({ length: 4 }, (_, i) => ({ x: (i + 0.2 + rnd(i, 3) * 0.6) / 4, s: 0.8 + rnd(i, 4) * 0.3 })),
      [{ x: 0.07, s: 1.2 }, { x: 0.93, s: 1.05 }],
    ];
    const DOTS = Array.from({ length: 30 }, (_, i) => ({ x: rnd(i, 5), y: rnd(i, 6) }));
    const CLOUDS = [{ y: 0.2, x: 0.08, sp: 0.006, k: 1 }, { y: 0.36, x: 0.55, sp: 0.0045, k: 0.8 }, { y: 0.1, x: 0.82, sp: 0.005, k: 0.62 }];
    const FLAKES = Array.from({ length: 42 }, (_, i) => ({ x: rnd(i, 8), y: rnd(i, 9), sp: 0.025 + rnd(i, 10) * 0.035, r: 0.8 + rnd(i, 11) * 1.3 }));
    const STARS = Array.from({ length: 14 }, (_, i) => ({ x: rnd(i, 12), y: rnd(i, 13) * 0.45 }));
    let pal = null, key = '', miniKey = '', tween = null, kick = false, lastShare = null, finishAt = 0, grain = null, grainDpr = 0;
    const rgba = (hex, a) => { const [r, g, b] = Color.rgb(hex); return `rgba(${r},${g},${b},${a})`; };
    const paperShadow = (c, blur = 7, dy = 2) => { c.shadowColor = 'rgba(70,45,20,.24)'; c.shadowBlur = blur; c.shadowOffsetY = dy; };
    const noShadow = c => { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; };
    function palette() { return SUNRISE[getComputedStyle(document.documentElement).getPropertyValue('--sr-pal').trim()] || SUNRISE.spring; }
    function paperTexture(c, dpr) {                                      // soft paper fibres over the whole scene, one device pixel per speck
      if (grain && grainDpr === dpr) return grain;
      const t = document.createElement('canvas'), n = 96; t.width = t.height = n;
      const g = t.getContext('2d');
      for (let i = 0; i < 700; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(80,60,30,.10)'; g.fillRect(Math.floor(Math.random() * n), Math.floor(Math.random() * n), 1, 1); }
      grain = c.createPattern(t, 'repeat'); if (grain.setTransform) grain.setTransform(new DOMMatrix().scale(1 / dpr)); grainDpr = dpr;
      return grain;
    }
    let land = null, landKey = '';
    const BLADES = Array.from({ length: 150 }, (_, i) => ({ x: rnd(i, 21), y: rnd(i, 22), h: 0.6 + rnd(i, 23) * 0.7 }));
    const BLOOMS = Array.from({ length: 26 }, (_, i) => ({ x: (i + rnd(i, 24)) / 26, y: rnd(i, 25), k: 0.75 + rnd(i, 26) * 0.5, at: rnd(i, 27) * 0.55 }));
    const TALL = Array.from({ length: 230 }, (_, i) => ({ x: rnd(i, 31), y: Math.pow(rnd(i, 32), 0.8), h: 0.65 + rnd(i, 33) * 0.6, k: rnd(i, 34), lean: rnd(i, 35) - 0.5 })).sort((a, b) => a.y - b.y);
    /** autumn: tall grass gone gold and rust, with seed heads that nod in the breeze */
    function autumnField(c, W, H, st, at, K) {
      const tones = ['#8f5426', '#a9652a', '#c98a3c', '#dba850', '#efcf86', '#b0522b'];
      c.lineCap = 'round';
      for (const b of TALL) {
        const x = b.x * W, y = at(x, 0.05 + b.y * 1.05), h = H * 0.105 * b.h * (0.6 + 0.65 * b.y), bend = (wind(st.drift * 0.8, b.x) * 0.2 + b.lean * 0.35) * h, tone = tones[Math.min(5, b.k * 6 | 0)];
        c.strokeStyle = tone; c.lineWidth = Math.max(1, H * 0.0052 * (0.7 + 0.5 * b.y)); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + bend * 0.15, y - h * 0.6, x + bend, y - h); c.stroke();
        if (b.k > 0.4) {                                                // a soft seed head that nods with the stem
          const a = Math.atan2(-h * 0.4, bend * 0.85), L = h * 0.27; c.save(); c.translate(x + bend, y - h); c.rotate(a); c.fillStyle = Color.mix(tone, '#ffe9b8', 0.4); c.beginPath(); c.ellipse(-L * 0.2, 0, L * 0.62, Math.max(1.1, L * 0.16), 0, 0, 6.2832); c.fill(); c.restore();
        }
      }
    }
    /** a soft breeze that crosses the field from left to right */
    const wind = (t, x) => Math.sin(t * 1.1 - x * 7) * 0.6 + Math.sin(t * 2.3 - x * 15) * 0.25;
    /** st: { s, marks, urgent, rays, drift, birds, scrim, simple, dpr } */
    function scene(c, W, H, st) {
      const K = pal, simple = st.simple;
      const hillY = (L, x) => H * (L.base + L.amp * Math.sin(2 * Math.PI * L.f * x / W + L.ph));
      const hz = H * HILLS[0].base, R = Math.min(W * (simple ? 0.17 : 0.11), H * (simple ? 0.2 : 0.16)), pad = Math.max(4, H * 0.05);
      const sx = W * 0.5, y0 = hillY(HILLS[0], sx) + R * 0.72, y1 = pad + R * 1.15;   // starts just peeking over the far hill
      const sunY = s => y0 + (y1 - y0) * s, sy = sunY(st.s);
      const day = st.s * st.s * (3 - 2 * st.s);                         // dawn → day
      let g = c.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, Color.mix(K.dawn[0], K.day[0], day)); g.addColorStop(1, Color.mix(K.dawn[1], K.day[1], day));
      c.fillStyle = g; c.fillRect(0, 0, W, H * 0.7);                     // down past the far hill's dips, so no gap shows at the sides
      if (!simple && day < 0.6) {                                        // the last dawn stars fade out
        c.fillStyle = '#ffffff';
        for (const p of STARS) { c.globalAlpha = 0.7 * (1 - day / 0.6); c.fillRect(p.x * W, p.y * hz, 1.6, 1.6); }
        c.globalAlpha = 1;
      }
      g = c.createRadialGradient(sx, sy, R * 0.5, sx, sy, R * 3.2);    // warm glow around the sun
      g.addColorStop(0, rgba(K.sun[0], 0.55)); g.addColorStop(1, rgba(K.sun[0], 0));
      c.fillStyle = g; c.fillRect(0, 0, W, hz + 2);
      // rays (final 10 s + the finish): alternating paper triangles behind the sun
      if (st.rays > 0) {
        c.save(); paperShadow(c, 4, 1.5);
        const n = 14, r0 = R * 1.18, r1 = R * (1.2 + 0.55 * st.rays);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.12, w = Math.PI / n * 0.62;
          c.fillStyle = i % 2 ? K.sun[1] : K.sun[2];
          c.beginPath(); c.moveTo(sx + Math.cos(a - w) * r0, sy + Math.sin(a - w) * r0); c.lineTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
          c.lineTo(sx + Math.cos(a + w) * r0, sy + Math.sin(a + w) * r0); c.closePath(); c.fill();
        }
        c.restore();
      }
      // the paper sun: stacked circles, each casting a small shadow
      c.save(); paperShadow(c, simple ? 3 : 6, simple ? 1 : 2);
      const disc = (r, col, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill(); };
      disc(R * 1.28, K.sun[0], 0.4); disc(R * 1.08, Color.mix(K.sun[0], K.sun[1], 0.55)); disc(R, K.sun[1]); disc(R * 0.76, Color.mix(K.sun[1], K.sun[2], 0.35));   // close tones
      c.restore();
      if (!simple) {                                                     // drifting paper clouds
        c.save(); paperShadow(c, 5, 2); c.fillStyle = K.cloud;
        for (const cl of CLOUDS) {
          const u = W * 0.045 * cl.k, span = W + u * 6, x = ((cl.x * span + st.drift * cl.sp * W) % span) - u * 3, y = hz * cl.y + u;
          c.beginPath();
          for (const [dx, dy, r] of [[-1.3, 0.1, 0.75], [-0.4, -0.45, 1], [0.6, -0.25, 0.85], [1.4, 0.15, 0.6]]) { c.moveTo(x + dx * u + r * u, y + dy * u); c.arc(x + dx * u, y + dy * u, r * u, 0, Math.PI * 2); }
          c.fill();
          c.beginPath(); c.roundRect ? c.roundRect(x - 2 * u, y, 4 * u, u * 0.7, u * 0.35) : c.rect(x - 2 * u, y, 4 * u, u * 0.7); c.fill();
        }
        c.restore();
      }
      // hills, back to front; each paper layer casts a shadow onto the one behind it, trees stand on their hill
      const layers = simple ? [0, 2] : [0, 1, 2], hills = c => { for (const k of layers) {
        const L = HILLS[k];
        c.save(); paperShadow(c, simple ? 3 : 8, simple ? -1 : -2);
        c.fillStyle = K.hills[k]; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, hillY(L, x));
        c.lineTo(W, H); c.closePath(); c.fill(); c.restore();
        const trees = simple ? (k === 2 ? [{ x: 0.12, s: 1 }, { x: 0.88, s: 0.9 }] : []) : TREES[k];
        if (!simple) {                                                    // tree shadows point away from the sun and shorten as it climbs
          c.save(); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, hillY(L, x)); c.lineTo(W, H); c.closePath(); c.clip();
          for (const t of trees) {
            const x = t.x * W, base = hillY(L, x) + 2, u = H * 0.075 * t.s * (0.55 + k * 0.35), dir = (x - sx) / (W * 0.5), len = u * (3.7 - 2.9 * day), tx = x + dir * len * 1.5, ty = base + len * (0.55 + 0.45 * (1 - Math.abs(dir)));
            const dx = tx - x, dy = ty - base, dl = Math.hypot(dx, dy) || 1, wd = u * 0.09;   // a thin trunk, then the crown, laid down on the hill
            c.fillStyle = rgba(Color.mix(K.trees[2], '#1b2a4a', 0.35), 0.2); c.save(); c.translate(x, base); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.rect(0, -wd, dl * 0.4, wd * 2); c.ellipse(dl * 0.62, 0, dl * 0.4, u * 0.56, 0, 0, 6.2832); c.fill(); c.restore();
          }
          c.restore();
        }
        for (const t of trees) {
          const x = t.x * W, base = hillY(L, x) + 2, u = H * 0.075 * t.s * (0.55 + k * 0.35) * (simple ? 1.3 : 1);
          c.save(); paperShadow(c, 4, 1.5);
          if (K.kind === 'pine') {
            c.fillStyle = K.trunk; c.fillRect(x - u * 0.09, base - u * 0.35, u * 0.18, u * 0.4);
            c.fillStyle = K.trees[k];
            for (let j = 0; j < 3; j++) {
              const w = u * (0.62 - j * 0.14), yb = base - u * (0.3 + j * 0.42);
              c.beginPath(); c.moveTo(x - w, yb); c.lineTo(x, yb - u * 0.62); c.lineTo(x + w, yb); c.closePath(); c.fill();
            }
            if (K.snow) { noShadow(c); c.fillStyle = '#ffffff'; const yt = base - u * 1.14 - u * 0.62; c.beginPath(); c.moveTo(x - u * 0.13, yt + u * 0.2); c.lineTo(x, yt); c.lineTo(x + u * 0.13, yt + u * 0.2); c.closePath(); c.fill(); }
          } else {
            c.fillStyle = K.trunk; c.fillRect(x - u * 0.09, base - u * 0.62, u * 0.18, u * 0.66);
            c.fillStyle = K.trees[k];
            for (const [dx, dy, r] of [[0, -0.95, 0.5], [-0.32, -0.7, 0.38], [0.34, -0.66, 0.36]]) { c.beginPath(); c.arc(x + dx * u, base + dy * u, r * u, 0, Math.PI * 2); c.fill(); }
          }
          c.restore();
        }
      }
      };
      if (simple) hills(c);
      else {                                                             // the land is redrawn only as the shadows move, so the rest can run smoothly
        const lk = [W, H, st.dpr, K.hills[0], Math.round(st.s * 220)].join('|');
        if (lk !== landKey) { landKey = lk; land = land || document.createElement('canvas'); land.width = Math.ceil(W * st.dpr); land.height = Math.ceil(H * st.dpr); const o = land.getContext('2d'); o.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); hills(o); }
        c.drawImage(land, 0, 0, W, H);
        c.save(); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, Math.min(...HILLS.map(L => hillY(L, x)))); c.lineTo(W, H); c.closePath(); c.clip();
        for (const cl of CLOUDS) {                                         // each cloud pulls its shadow over the hills
          const u = W * 0.045 * cl.k, span = W + u * 6, x = ((cl.x * span + st.drift * cl.sp * W) % span) - u * 3, y = H * (0.68 + 0.5 * cl.y);
          c.save(); c.translate(x, y); c.scale(1, 0.3); const sg = c.createRadialGradient(0, 0, u * 0.6, 0, 0, u * 3.1); sg.addColorStop(0, rgba(K.trees[2], 0.25 * (0.35 + 0.65 * day))); sg.addColorStop(1, rgba(K.trees[2], 0));
          c.fillStyle = sg; c.beginPath(); c.arc(0, 0, u * 3.1, 0, 6.2832); c.fill(); c.restore();
        }
        c.restore();
      }
      if (!simple) {                                                     // the front field: grass and flowers lean with the breeze; flowers open with the light
        const fr = HILLS[2], at = (x, f) => { const top = hillY(fr, x) + 3; return top + (H - top) * f; };
        if (K.snow) DOTS.forEach((d, i) => { const x = d.x * W, tw = 0.5 + 0.5 * Math.sin(st.drift * 1.7 + i * 2.1); c.globalAlpha = 0.5 + 0.5 * tw; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, at(x, d.y * 0.92), Math.max(1.2, W * 0.004) * (0.8 + 0.5 * tw), 0, 6.2832); c.fill(); c.globalAlpha = 1; });
        else if (K === SUNRISE.autumn) autumnField(c, W, H, st, at, K);
        else {
          c.lineCap = 'round'; c.lineWidth = Math.max(1, H * 0.006);
          for (const [tone, odd] of [[Color.mix(K.hills[2], K.trees[2], 0.75), 0], [Color.mix(K.hills[2], '#ffffff', 0.25), 1]]) {
            c.strokeStyle = tone; c.beginPath();
            BLADES.forEach((b, i) => { if (i % 2 !== odd) return; const x = b.x * W, y = at(x, b.y * 0.9), h = H * 0.036 * b.h * (0.7 + 0.6 * b.y), lean = wind(st.drift, b.x) * h * 0.55; c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.6, x + lean, y - h); });
            c.stroke();
          }
          BLOOMS.forEach((b, i) => {
            const x = b.x * W, y = at(x, 0.12 + b.y * 0.8), r = H * 0.017 * b.k * (0.75 + 0.5 * b.y), h = r * 3.1, open = Math.max(0.5, Math.min(1, (st.s - b.at) * 4)), lean = wind(st.drift, b.x) * h * 0.35, hx = x + lean, hy = y - h;
            c.strokeStyle = K.trees[2]; c.lineWidth = Math.max(1, r * 0.3); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, y - h * 0.5, hx, hy); c.stroke();
            c.fillStyle = K.dots[i % K.dots.length]; c.beginPath();
            for (let p = 0; p < 5; p++) { const a = p * 1.2566 + b.x * 6 + lean * 0.04, d = r * 0.8 * open, rr = r * (0.42 + 0.3 * open); c.moveTo(hx + Math.cos(a) * d + rr, hy + Math.sin(a) * d); c.arc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, rr, 0, 6.2832); }
            c.fill(); c.fillStyle = i % K.dots.length === 2 ? '#e08a2e' : K.sun[1]; c.beginPath(); c.arc(hx, hy, r * 0.48, 0, 6.2832); c.fill();
          });
        }
        if (K.snow) {                                                    // winter: gentle snowfall
          c.fillStyle = '#ffffff';
          for (const f of FLAKES) {
            const y = ((f.y + st.drift * f.sp) % 1) * H, x = f.x * W + Math.sin(st.drift * 0.6 + f.x * 20) * 4;
            c.globalAlpha = 0.85; c.beginPath(); c.arc(x, y, f.r, 0, Math.PI * 2); c.fill();
          }
          c.globalAlpha = 1;
        }
        c.fillStyle = paperTexture(c, st.dpr); c.fillRect(0, 0, W, H);
      }
      for (const s of st.marks || []) {                                  // rotation: a faint dashed line where the sun's top edge will reach at each switch
        const y = Math.round(sunY(s) - R) + 0.5;
        if (y < 3 || y > hz) continue;
        c.save(); c.globalAlpha = 0.4; c.setLineDash([5, 6]); c.strokeStyle = K.ink; c.lineWidth = 1.25;
        c.beginPath(); c.moveTo(W * 0.08, y); c.lineTo(W * 0.92, y); c.stroke();
        c.setLineDash([]); c.fillStyle = K.ink;
        for (const x of [W * 0.08, W * 0.92]) { c.beginPath(); c.arc(x, y, 2.5, 0, Math.PI * 2); c.fill(); }
        c.restore();
      }
      if (st.birds > 0 && st.birds < 1) {                                // the finish: paper birds fly across
        c.save(); c.strokeStyle = K.ink; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
        for (let i = 0; i < 3; i++) {
          const p = st.birds * 1.25 - i * 0.12, x = -W * 0.1 + p * W * 1.2, y = hz * (0.3 + i * 0.12) + Math.sin(p * 10 + i) * 4, w = W * 0.025, flap = Math.sin(p * 55 + i * 2) * 0.5;
          c.beginPath(); c.moveTo(x - w, y - w * flap); c.quadraticCurveTo(x - w * 0.4, y - w * 0.3, x, y); c.quadraticCurveTo(x + w * 0.4, y - w * 0.3, x + w, y - w * flap); c.stroke();
        }
        c.restore();
      }
      if (st.scrim) {                                                    // the paper card the digits sit on (with a strip of tape)
        const { x, y, w, h } = st.scrim;
        c.save(); paperShadow(c, 10, 3); c.fillStyle = K.paper;
        c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 12) : c.rect(x, y, w, h); c.fill();
        noShadow(c);
        if (st.urgent) { c.strokeStyle = K.urgent; c.lineWidth = 3; c.stroke(); }
        c.translate(x + w / 2, y + 2); c.rotate(-0.05); c.fillStyle = rgba(K.accent, 0.55); c.fillRect(-w * 0.12, -7, w * 0.24, 14);
        c.restore();
      }
    }
    function shareFor(v, now) {
      let s = v.share(EDGE);
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }
      else if (!reduceMotion && !v.running && !v.finished && !tween && Math.abs(s - lastShare) > 0.04) tween = { offset: lastShare - s, start: now, dur: 1100 };   // reset: the sun sinks back down
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    return {
      invalidate() { pal = null; landKey = ''; key = ''; miniKey = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { finishAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!pal) pal = palette();
        const now = performance.now(), s = shareFor(v, now);
        if (!v.finished) finishAt = 0;
        const since = finishAt ? now - finishAt : 0;
        let rays = 0;
        if (v.fin) rays = reduceMotion ? 0.6 : 0.45 + 0.4 * Math.pow(1 - (v.rem % 1000) / 1000, 2);   // pulse on every tick
        if (v.finished) rays = reduceMotion || !finishAt ? 1 : Math.min(1, since / 350) * (1 + 0.25 * Math.max(0, 1 - since / 900));
        const st = { s, marks: v.switchShares(), urgent: v.fin, rays, simple: false, dpr: sz.dpr,
          drift: reduceMotion ? 0 : v.elapsed / 1000, birds: finishAt && !reduceMotion ? since / 3200 : 0 };
        const wr = main.getBoundingClientRect(), cr = clock.getBoundingClientRect(), cs = getComputedStyle(clock), fs = parseFloat(cs.fontSize) || 40;
        const c = main.getContext('2d');
        c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const z = main.currentCSSZoom || 1;                                 // screen measurements include the page size grip; the drawing doesn't
        const tw = c.measureText(clock.value).width + fs * 0.7, th = Math.min(cr.height / z, fs * 1.12);
        st.scrim = { x: (cr.left - wr.left) / z + (cr.width / z - tw) / 2, y: (cr.top - wr.top) / z + (cr.height / z - th) / 2, w: tw, h: th };
        const k = [sz.W, sz.H, sz.dpr, s.toFixed(4), st.marks.join(','), st.urgent, rays.toFixed(2), Math.round(st.drift * 20), st.birds.toFixed(3),
          Math.round(st.scrim.x), Math.round(st.scrim.w), Math.round(st.scrim.y)].join('|');
        if (k === key) return;
        key = k;
        c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!pal) pal = palette();
        kick = false;
        const st = { s: v.share(EDGE), marks: [], urgent: v.fin, rays: v.fin || v.finished ? 0.8 : 0, simple: true, dpr: sz.dpr, drift: 0, birds: 0, scrim: null };
        const k = [sz.W, sz.H, sz.dpr, st.s.toFixed(3), st.rays].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
    };
  }

  /* =========================================================
     RENDERER: Wedge. A big pie slice, measured counterclockwise from 12 o'clock like the classroom
     "Time Timer", shrinks to nothing as time runs (drainShare, with the final-10-s share sized to
     10 s so the slice tracks the clock evenly). The rim is numbered in minutes left (or, with
     rotation on, split into numbered turns). Final 10 s: the rim turns amber. ±1 glides.
     ========================================================= */
  function WedgeRenderer() {
    const main = $('wedgeDial'), mini = $('miniWedge');
    let col = null, key = '', miniKey = '', tween = null, kick = false, lastShare = null, finishAt = 0;
    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue(n).trim();
      return { face: t('--wd-face'), wedge: t('--wd-wedge'), edge: t('--wd-edge'), ink: t('--ink'), line: t('--chip-line'), urgent: t('--urgent'), font: t('--font') };
    }
    /** rim labels: minutes left at even steps (seconds under 2 min), 0 at the top */
    function labels(totalMs) {
      const secs = totalMs / 1000;
      if (secs <= 120) { const step = [5, 10, 15, 20, 30].find(x => secs / x <= 12) || 30; return Array.from({ length: Math.floor(secs / step) + 1 }, (_, i) => ({ at: i * step / secs, text: i ? i * step + 's' : '0' })); }
      const mins = secs / 60, step = [1, 2, 5, 10, 15, 20, 30, 60].find(x => mins / x <= 12) || 60;
      return Array.from({ length: Math.floor(mins / step) + 1 }, (_, i) => ({ at: i * step / mins, text: String(i * step) }));
    }
    const ang = f => -Math.PI / 2 - f * Math.PI * 2;                     // f of a full turn, counterclockwise from 12
    /** st: { s, labels, turns, marks, urgent, flash, simple } */
    function dial(c, W, H, st) {
      const K = col, R = Math.min(W, H) / 2 - (st.simple ? 2 : 4), cx = W / 2, cy = H / 2;
      const Rw = st.simple ? R * 0.84 : R * 0.7, left = Math.max(0, 1 - st.s);
      c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = st.simple ? 3 : 10; c.shadowOffsetY = st.simple ? 1 : 3;
      c.fillStyle = K.face; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.restore();
      c.lineWidth = st.urgent ? Math.max(3, R * 0.045) : Math.max(1, R * 0.012);
      c.strokeStyle = st.urgent ? K.urgent : K.line; c.beginPath(); c.arc(cx, cy, R - c.lineWidth / 2, 0, Math.PI * 2); c.stroke();
      if (!st.simple) {                                                  // 60 ticks like a clock face; longer ones on the labels
        c.strokeStyle = K.ink; c.lineCap = 'round';
        for (let i = 0; i < 60; i++) { const a = ang(i / 60), r1 = R * 0.95, r0 = R * (i % 5 ? 0.91 : 0.88); c.lineWidth = i % 5 ? 1 : 2; c.globalAlpha = i % 5 ? 0.35 : 0.6; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke(); }
        c.globalAlpha = 1;
        const fs = Math.max(10, R * 0.085);
        c.font = `600 ${fs}px ${K.font}`; c.fillStyle = K.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const l of st.labels) { const a = ang(l.at), r = R * 0.79; if (l.at > 0.999 && st.labels.length > 1) continue; c.fillText(l.text, cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      }
      if (left > 0.0005) {                                               // the wedge
        c.fillStyle = K.wedge; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, Rw, ang(0), ang(left), true); c.closePath(); c.fill();
        if (!st.simple) { c.strokeStyle = K.edge; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ang(left)) * Rw, cy + Math.sin(ang(left)) * Rw); c.stroke(); }
      }
      if (st.turns > 1 && !st.simple) {                                  // rotation: turn dividers across the dial + numbered turns on the rim
        for (let k = 1; k < st.turns; k++) {
          const f = 1 - k / st.turns, a = ang(f), ahead = st.marks.some(m => Math.abs(m - k / st.turns) < 1e-6);
          c.strokeStyle = ahead ? K.face : K.line; c.lineWidth = ahead ? 3 : 1.5; c.globalAlpha = ahead ? 0.9 : 0.6;
          c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); c.stroke();
        }
        c.globalAlpha = 1;
      }
      if (st.flash > 0) { c.fillStyle = `rgba(255,255,255,${0.55 * st.flash})`; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = K.edge; c.beginPath(); c.arc(cx, cy, R * (st.simple ? 0.1 : 0.075), 0, Math.PI * 2); c.fill();   // the center knob
      c.fillStyle = K.face; c.beginPath(); c.arc(cx, cy, R * (st.simple ? 0.04 : 0.03), 0, Math.PI * 2); c.fill();
    }
    function shareFor(v, now) {
      let s = v.share(Math.min(0.5, v.FINAL_MS / Math.max(1, v.total)));   // the last 10 s get exactly their share of the dial
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    return {
      invalidate() { col = null; key = ''; miniKey = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { finishAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const now = performance.now(), s = shareFor(v, now);
        if (!v.finished) finishAt = 0;
        const flash = finishAt && !reduceMotion ? Math.max(0, 1 - (now - finishAt) / 900) : 0;
        const turns = v.turns || 1;
        const st = { s, labels: turns > 1 ? [] : labels(v.total), turns, marks: v.switchShares(), urgent: v.fin, flash, simple: false };
        if (turns > 1) st.labels = Array.from({ length: turns }, (_, k) => ({ at: 1 - (k + 0.5) / turns, text: String(k + 1) }));
        const k = [sz.W, sz.H, sz.dpr, s.toFixed(4), v.total, turns, st.marks.join(','), st.urgent, flash.toFixed(2)].join('|');
        if (k === key) return;
        key = k;
        const c = main.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        dial(c, sz.W, sz.H, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        kick = false;
        const st = { s: v.share(Math.min(0.5, v.FINAL_MS / Math.max(1, v.total))), labels: [], turns: 1, marks: [], urgent: v.fin, flash: 0, simple: true };
        const k = [sz.W, sz.H, sz.dpr, st.s.toFixed(3), st.urgent].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        dial(c, sz.W, sz.H, st);
      },
    };
  }

  /* =========================================================
     RENDERER: Game Show. A marquee of light bulbs frames the scoreboard. Bulbs go dark column by
     column, left to right (top and bottom rows together), from the shared drainShare timeline; lit
     bulbs chase on the timer's own clock (still when paused). Final 10 s: the right column goes out
     in 5 steps and every lit bulb turns hot and flashes on each tick. Rotation: marker bulbs light
     white at each switch. At zero: the whole marquee lights up and chases.
     ========================================================= */
  function MarqueeRenderer() {
    const main = $('marquee'), mini = $('miniMarquee');
    let col = null, key = '', miniKey = '', finishAt = 0, hot = false;
    const sprites = {}, wentOut = new Map(), HEAT = ['#ffc94d', '#ffb13a', '#ff962c', '#ff7a22', '#f45c1b', '#d84316', '#a93012', '#74220f'];
    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue(n).trim();
      return { on: t('--gs-on'), off: t('--gs-off'), marker: t('--gs-marker'), hot: t('--gs-hot'), trim: t('--gs-trim') };
    }
    /** one glowing bulb, pre-rendered per color + size so a full marquee stays cheap every frame */
    function bulb(color, r, dpr) {
      const k = color + r + dpr;
      if (sprites[k]) return sprites[k];
      const size = Math.ceil(r * 5 * dpr), c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'), m = size / 2, rr = r * dpr;
      let gr = g.createRadialGradient(m, m, rr * 0.4, m, m, rr * 2.4);
      gr.addColorStop(0, color + 'aa'); gr.addColorStop(1, color + '00');
      g.fillStyle = gr; g.fillRect(0, 0, size, size);                   // glow
      gr = g.createRadialGradient(m - rr * 0.3, m - rr * 0.3, rr * 0.1, m, m, rr);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, color); gr.addColorStop(1, color);
      g.fillStyle = gr; g.beginPath(); g.arc(m, m, rr, 0, Math.PI * 2); g.fill();
      return (sprites[k] = c);
    }
    function marquee(c, W, H, dpr, st) {
      const z = Math.max(0.55, Math.min(1, Math.min(W, H) / 150));           // smaller bulbs on a short board (Float with a prompt)
      const K = col, P = (st.simple ? 13 : 20) * z, r = (st.simple ? 3.4 : 4.6) * z, m = r + 3 * z + 1;
      const cols = Math.max(4, Math.round((W - 2 * m) / P) + 1), rows = Math.max(3, Math.round((H - 2 * m) / P) + 1);
      const dx = (W - 2 * m) / (cols - 1), dy = (H - 2 * m) / (rows - 1);
      const share = st.share(1 / cols), x = share * cols;
      let gone = Math.min(cols - 1, Math.floor(x + 1e-9)), endGone = 0;
      const half = Math.ceil(rows / 2);
      if (st.finalStep != null) endGone = st.finalStep >= 5 ? half : Math.round(st.finalStep * half / 5);
      if (st.done) { gone = cols; endGone = half; }
      if (st.party) { gone = 0; endGone = 0; }
      const markCols = new Set(st.marks.map(s => Math.min(cols - 2, Math.round(s * cols))));
      let idx = 0;
      const place = (col, row, x0, y0) => {
        const i = idx++;
        const lit = !(col < gone || (col === cols - 1 && (row < endGone || row > rows - 1 - endGone)));
        if (lit) wentOut.delete(i); else if (!wentOut.has(i)) wentOut.set(i, st.now - (st.first ? 99 : 0));
        if (!lit) {
          c.fillStyle = K.off; c.beginPath(); c.arc(x0, y0, r * 0.85, 0, Math.PI * 2); c.fill();
          if (st.simple) return;
          c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(x0 - r * 0.28, y0 - r * 0.3, r * 0.24, 0, Math.PI * 2); c.fill();   // cold glass still catches the light
          const age = (st.now - wentOut.get(i)) / 2.6;                    // gold → orange → red → dark, like a real filament
          if (age < 1 && age >= 0 && !reduceMotion) { const sp = bulb(HEAT[Math.min(7, age * 8 | 0)], r, dpr), s = sp.width / dpr; st.cooling = true; c.globalAlpha = Math.pow(1 - age, 0.8); c.drawImage(sp, x0 - s / 2, y0 - s / 2, s, s); c.globalAlpha = 1; }
          return;
        }
        let color = st.urgent ? K.hot : K.on, a = 1;
        if (markCols.has(col) && (row === 0 || row === rows - 1) && !st.party) color = K.marker;
        if (st.chase != null) a = (i + st.chase) % 3 === 0 ? 1 : 0.62;     // marquee chase
        if (st.flash != null) a *= st.flash;
        if (col === gone && st.chase != null && x - gone > 0.72 && !st.party && Math.sin(st.now * 31) + Math.sin(st.now * 47) > 0.5) a *= 0.45;   // about to go: it flickers
        const sp = bulb(color, r, dpr), s = sp.width / dpr;
        c.globalAlpha = a; c.drawImage(sp, x0 - s / 2, y0 - s / 2, s, s); c.globalAlpha = 1;
      };
      for (let i = 0; i < cols; i++) place(i, 0, m + i * dx, m);                       // top, left → right
      for (let j = 1; j < rows; j++) place(cols - 1, j, W - m, m + j * dy);              // right, down
      for (let i = cols - 2; i >= 0; i--) place(i, rows - 1, m + i * dx, H - m);          // bottom, right → left
      for (let j = rows - 2; j >= 1; j--) place(0, j, m, m + j * dy);                     // left, up
      if (st.ribbons != null) {                                          // the win: paper ribbons turn and fall behind the digits
        c.save(); c.beginPath(); c.rect(m + r * 2, m + r * 2, W - 2 * m - r * 4, H - 2 * m - r * 4); c.clip();
        for (let i = 0; i < 150; i++) {
          const q = k => { const n = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return n - Math.floor(n); }, t = st.ribbons - q(1) * 2.8; if (t < 0) continue;
          const y = -10 + t * H * (0.3 + 0.35 * q(2)), px = q(3) * W + Math.sin(t * (1.5 + q(4) * 2) + i) * 12, turn = Math.cos(t * (4 + 5 * q(5)) + i);
          c.save(); c.translate(px, y); c.rotate(q(6) * 6 + t * (q(7) - 0.5) * 3); c.scale(1, turn); c.fillStyle = [K.on, K.trim, '#ffffff', K.hot][i % 4]; c.globalAlpha = 0.6 + 0.4 * Math.abs(turn); c.fillRect(-6 * z, -2.6 * z, 12 * z, 5.2 * z); c.restore();
        }
        c.restore();
      }
    }
    function state(v, simple, now) {
      const fin = v.fin, st = { share: v.share, marks: simple ? [] : v.switchShares(), urgent: fin, simple, done: v.rem <= 0, finalStep: null, chase: null, flash: null, party: false };
      if (v.total > v.FINAL_MS && v.rem <= v.FINAL_MS && v.rem > 0) st.finalStep = v.finalSteps(v.rem);
      if (!reduceMotion && !simple && v.running) st.chase = Math.floor(v.elapsed / 160);
      if (fin && !reduceMotion) st.flash = 0.45 + 0.55 * Math.pow(1 - (v.rem % 1000) / 1000, 2);   // flash on every tick
      if (v.finished && finishAt && !reduceMotion && now - finishAt < 2600) { st.party = true; st.done = false; st.chase = Math.floor((now - finishAt) / 70); }
      else if (v.finished) { st.party = true; st.done = false; st.chase = null; }                  // after the show: all lights on
      return st;
    }
    return {
      invalidate() { col = null; key = ''; miniKey = ''; },
      onFinish() { finishAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        if (!v.finished) finishAt = 0;
        const now = performance.now(), st = state(v, false, now);
        st.now = v.elapsed / 1000; st.first = key === ''; if (v.finished && finishAt && !reduceMotion && now - finishAt < 6500) st.ribbons = (now - finishAt) / 1000;
        const k = [sz.W, sz.H, sz.dpr, st.share(0.05).toFixed(4), st.marks.join(','), st.urgent, st.finalStep, st.chase, st.flash == null ? '' : st.flash.toFixed(2), st.party, st.done, st.ribbons, hot ? st.now.toFixed(2) : ''].join('|');
        if (k === key) return;
        key = k;
        const c = main.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        marquee(c, sz.W, sz.H, sz.dpr, st); hot = !!st.cooling;
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const st = state(v, true, performance.now());
        const k = [sz.W, sz.H, sz.dpr, st.share(0.1).toFixed(3), st.urgent, st.finalStep, st.party].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        marquee(c, sz.W, sz.H, sz.dpr, st);
      },
    };
  }

  /* =========================================================
     RENDERER: Grow. A colored-pencil plant in a terracotta pot grows from a seed as time passes
     (drainShare → stem height, so k/n of the time = k/n of the height). Leaves unfurl on the way
     up; the stem eases to a stop near the top while a closed bud forms and swells (all smooth, all from
     the same even timeline), with sparkle marks fading in for the final 10 s. At zero it blooms: the petals
     unfurl ring by ring in a wave around the flower, the center fills in, and a butterfly visits.
     Small pin flags mark each turn switch height. It sways on the timer's own clock
     (still when paused). Reset: it shrinks back to a seed.
     ========================================================= */
  function GrowRenderer() {
    const main = $('growScene'), mini = $('miniGrow');
    let key = '', miniKey = '', tween = null, kick = false, lastShare = null, finishAt = 0, pal = null;
    const J = [[0.6, -0.4], [-0.5, 0.5]];                               // fixed pencil "double stroke" offsets (no flicker)
    function palette() { return FLOWERS[getComputedStyle(document.documentElement).getPropertyValue('--gr-pal').trim()] || FLOWERS.sunflower; }
    let hatchPat = null, hatchCtx = null;
    function hatch(c) {                                                  // diagonal colored-pencil strokes, built once per canvas
      if (hatchPat && hatchCtx === c) return hatchPat;
      const t = document.createElement('canvas'); t.width = t.height = 10;
      const g = t.getContext('2d'); g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-2, 12); g.lineTo(12, -2); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(8, 12); g.lineTo(12, 8); g.stroke();
      hatchCtx = c; return (hatchPat = c.createPattern(t, 'repeat'));
    }
    /** fill a path, lay pencil hatching over it, then outline it twice slightly offset */
    function pencil(c, path, fill, edge, lw, hatched = true) {
      c.save(); path(); c.fillStyle = fill; c.fill();
      if (hatched) { c.fillStyle = hatch(c); c.fill(); }
      c.restore();
      c.save(); c.strokeStyle = edge; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round';
      for (const [ox, oy] of J) { c.save(); c.translate(ox, oy); path(); c.globalAlpha = 0.75; c.stroke(); c.restore(); }
      c.restore();
    }
    const ease = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 2);
    const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };   // eases in and out: no sudden starts or stops
    const easeBack = t => { t = Math.max(0, Math.min(1, t)); const c1 = 1.25, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
    /** stem height for growth g: linear, then a gentle slow-down that stops at the top at g = 0.9 (the bud's time) */
    const heightAt = g => { const x = Math.min(1, Math.max(0, g) / 0.9); return (x < 0.8 ? x : 0.8 + (x - 0.8) - (x - 0.8) * (x - 0.8) / 0.4) / 0.9; };
    /** st: { g (0..1 growth), bud (0..1 final-10-s swell), bloom (0..1), sway, marks, turns, sparkle, fly, simple } */
    function scene(c, W, H, st) {
      const F = pal, B = GROW_BASE, simple = st.simple;
      const u = simple ? Math.min(W / 50, H / 85) : Math.min(W / 70, H / 100);   // one layout unit (fits wide home canvases and narrow Float columns)
      const cx = W / 2, base = H - u * 4;
      const potH = u * 26, potTop = base - potH, potW = u * 36, rimH = u * 7;
      const soilY = potTop + rimH * 0.6, maxH = u * (simple ? 12 : 17), stemMax = soilY - maxH;   // the stem tops out just below the canvas top (room for the bloom)
      const topY = soilY - stemMax * heightAt(st.g), sway = st.sway * u * 1.6 * st.g, h = heightAt(st.g);   // a gentle sway
      const lw = Math.max(1.4, u * 0.9);
      // rotation: a small pin flag + a faint dashed line at the height the plant reaches at each switch
      if (!simple && st.turns > 1) for (let k = 1; k < st.turns; k++) {
        const y = soilY - stemMax * heightAt(k / st.turns), ahead = st.marks.some(m => Math.abs(m - k / st.turns) < 1e-6), fx = cx - potW * 0.85;
        c.save(); c.globalAlpha = ahead ? 1 : 0.35;
        c.setLineDash([u * 1.4, u * 1.8]); c.strokeStyle = F.mark; c.lineWidth = Math.max(1, lw * 0.7); c.globalAlpha *= 0.6;
        c.beginPath(); c.moveTo(fx, y); c.lineTo(cx + potW * 0.85, y); c.stroke(); c.setLineDash([]); c.globalAlpha = ahead ? 1 : 0.35;
        c.strokeStyle = B.ink; c.lineWidth = Math.max(1, lw * 0.7); c.beginPath(); c.moveTo(fx, y); c.lineTo(fx, y - u * 7); c.stroke();
        pencil(c, () => { c.beginPath(); c.moveTo(fx, y - u * 7); c.lineTo(fx - u * 6, y - u * 5.2); c.lineTo(fx, y - u * 3.4); c.closePath(); }, F.mark, B.ink, lw * 0.7, false);
        c.restore();
      }
      // stem: a gentle S-curve that leans with the sway
      if (st.g > 0.02) {
        c.save(); c.strokeStyle = B.stem; c.lineCap = 'round'; c.lineWidth = Math.max(2.5, u * (2 + 1.6 * st.g));
        for (const [ox] of J) { c.beginPath(); c.moveTo(cx + ox, soilY); c.bezierCurveTo(cx - u * 4 + ox, soilY - (soilY - topY) * 0.35, cx + u * 4 + sway * 0.5 + ox, soilY - (soilY - topY) * 0.7, cx + sway + ox, topY); c.stroke(); }
        c.restore();
      }
      // leaves unfurl as the stem passes their height
      const stemAt = p => { const a = 1 - p, d = soilY - topY, B0 = a * a * a, B1 = 3 * a * a * p, B2 = 3 * a * p * p, B3 = p * p * p; return [cx * B0 + (cx - u * 4) * B1 + (cx + u * 4 + sway * 0.5) * B2 + (cx + sway) * B3, soilY * B0 + (soilY - d * 0.35) * B1 + (soilY - d * 0.7) * B2 + topY * B3]; };
      const leafAt = (frac, side, size) => {                             // a leaf starts rolled up against the stem, then opens and comes down
        const grow = smooth((h - frac) / 0.22);
        if (grow <= 0) return;
        const y = soilY - stemMax * frac * 0.95, want = (soilY - y) / Math.max(1, soilY - topY); let lo = 0, hi = 1;
        for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if ((soilY - stemAt(m)[1]) / Math.max(1, soilY - topY) < want) lo = m; else hi = m; }
        const [x] = stemAt(lo), L = u * size * (0.4 + 0.6 * grow), open = smooth((grow - 0.15) / 0.85), wid = 0.16 + 0.84 * open, turn = -side * (1.18 * (1 - open)) + side * 0.07 * Math.sin((st.time || 0) * 1.3 + frac * 9) * open, curl = 1 - open;
        c.save(); c.translate(x, y); c.rotate(turn);
        const blade = () => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(side * L * 0.25, -L * 0.42 * wid, side * L * 0.7, -L * 0.5 * wid, side * L * (1 - 0.12 * curl), -L * (0.08 + 0.2 * curl)); c.bezierCurveTo(side * L * 0.75, L * 0.16 * wid, side * L * 0.35, L * 0.24 * wid, 0, 0); c.closePath(); };
        pencil(c, blade, Color.mix(B.leaf, '#d8f0a0', 0.45 * curl), B.leafDark, lw);
        c.strokeStyle = B.leafDark; c.lineWidth = Math.max(1, lw * 0.6); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(side * L * 0.45, -L * 0.14 * wid, side * L * 0.86, -L * 0.1); c.stroke();
        if (!simple && open > 0.4) { c.globalAlpha = (open - 0.4) * 0.9; c.lineWidth = Math.max(0.7, lw * 0.4); c.beginPath(); for (const f of [0.3, 0.48, 0.66]) { c.moveTo(side * L * f, -L * 0.115); c.lineTo(side * L * (f + 0.12), -L * 0.26 * wid); c.moveTo(side * L * f, -L * 0.105); c.lineTo(side * L * (f + 0.13), L * 0.03 * wid); } c.stroke(); }
        c.restore();
      };
      if (!simple || st.g > 0.3) { leafAt(0.2, -1, 15); leafAt(0.38, 1, 16); leafAt(0.56, -1, 13); leafAt(0.72, 1, 11); }
      // the head: a bud forms near the top, swells (petal tips peeking) in the final 10 s, then opens into the bloom
      const hx = cx, hy = topY;
      c.save(); c.translate(sway, 0);                                    // the head sways as one piece (texture included)
      // the bud forms and swells from how far the timer has gone (smooth starts and stops), then opens at zero
      let size = 0.75 * smooth((st.g - 0.7) / 0.2) + 0.25 * smooth((st.g - 0.9) / 0.1), open = 0;
      if (st.bloom > 0) { open = st.bloom; size = 1; }
      if (size > 0.01) flower(c, hx, hy, u, open, size, lw);
      if (st.sparkle > 0) {                                              // final 10 s: small, light sparkle marks near the bud
        c.save(); c.strokeStyle = F.mark; c.lineWidth = Math.max(1, lw * 0.6); c.lineCap = 'round'; c.globalAlpha = st.sparkle * 0.8;
        for (let k = 0; k < 4; k++) {
          const a = -Math.PI / 2 + (k - 1.5) * 0.62, R0 = u * (6 + 4.5 * size), R1 = R0 + u * 1.8;
          c.beginPath(); c.moveTo(hx + Math.cos(a) * R0, hy + Math.sin(a) * R0); c.lineTo(hx + Math.cos(a) * R1, hy + Math.sin(a) * R1); c.stroke();
        }
        c.restore();
      }
      c.restore();                                                       // (end of the swaying head)
      // pot (drawn last so the stem sits inside it)
      pencil(c, () => { c.beginPath(); c.moveTo(cx - potW * 0.42, potTop + rimH); c.lineTo(cx + potW * 0.42, potTop + rimH); c.lineTo(cx + potW * 0.32, base); c.lineTo(cx - potW * 0.32, base); c.closePath(); }, B.pot, B.potDark, lw);
      pencil(c, () => { c.beginPath(); c.rect(cx - potW * 0.5, potTop, potW, rimH); }, B.pot, B.potDark, lw);
      c.fillStyle = B.soil; c.beginPath(); c.ellipse(cx, potTop + rimH * 0.15, potW * 0.44, rimH * 0.28, 0, 0, Math.PI * 2); c.fill();
      if (st.g < 0.06) pencil(c, () => { c.beginPath(); c.ellipse(cx, potTop - u * 0.6, u * 2.4, u * 1.6, -0.4, 0, Math.PI * 2); }, '#b98a4e', B.ink, lw * 0.8, false);   // the seed, resting on the soil
      if (!simple) {                                                     // the stem comes up through the soil, so things can pass behind it
        const [sx, sy] = [cx, potTop + rimH * 0.2], top = potTop - rimH * 0.35, sw = Math.max(2.5, u * (2 + 1.6 * st.g)), bug = st.time != null ? ladybugAt(st.time, st.g) : null;
        const stemFoot = () => { if (st.g <= 0.02) return; const [tx] = stemAt(Math.min(1, Math.max(0, (soilY - top) / Math.max(1, soilY - topY)) * 0.95)); c.save(); c.strokeStyle = B.stem; c.lineCap = 'butt'; c.lineWidth = sw; c.beginPath(); c.moveTo(tx, Math.max(top, topY)); c.lineTo(sx - (sx - tx) * 0.3, sy); c.stroke(); c.fillStyle = Color.mix(B.soil, '#000000', 0.18); c.beginPath(); c.ellipse(sx, sy + u * 0.25, sw * 0.95, u * 0.62, 0, 0, TAU); c.fill(); c.restore(); };
        const drawBug = () => { const { a, walk, feel, rim } = bug, back = Math.cos(a), k = 1 - 0.32 * (0.5 + 0.5 * back), e = rim ? smooth((1 - back) * 0.95) : 0, mix = (p, q) => p + (q - p) * e; ladybug(c, cx + Math.sin(a) * potW * mix(0.3, 0.465), potTop + rimH * (mix(0.19, 0.16) - mix(0.17, 0.36) * back), u * 2.5 * k, Math.cos(a) * bug.way, walk, feel, u, lw); };
        if (bug && Math.cos(bug.a) > 0) { drawBug(); stemFoot(); } else { stemFoot(); if (bug) drawBug(); }
      }
      if (st.fly > 0) butterfly(c, W, H, u, st.fly, lw, hx + sway, hy);
    }
    /** The head. Before zero: a closed bud (sunflower + daisy: a plump petal-colored teardrop with seams;
        tulip + rose: the flower itself, closed tight). At zero it blooms in a staggered unfurl: the bud gives
        a small squash as it parts, the back ring of petals fans out first and the front ring follows in a wave
        around the circle, each petal growing from a sliver to a full veined teardrop with a soft overshoot.
        Then the center fills in (a sunflower's seeds spiral out), a soft glow ring spreads, a little pollen
        drifts off, and the head settles. Tulips open their cup; roses open ring by ring around a swirl. */
    const TAU = Math.PI * 2, clamp01 = t => Math.max(0, Math.min(1, t));
    function petalPath(c, bx, by, a, len, wid) {                          // a teardrop petal from its base, pointing along angle a
      const ca = Math.cos(a), sa = Math.sin(a), px = -sa * wid, py = ca * wid, tx = bx + ca * len, ty = by + sa * len;
      c.beginPath(); c.moveTo(bx, by);
      c.bezierCurveTo(bx + ca * len * 0.3 + px * 1.15, by + sa * len * 0.3 + py * 1.15, tx - ca * len * 0.28 + px * 0.95, ty - sa * len * 0.28 + py * 0.95, tx, ty);
      c.bezierCurveTo(tx - ca * len * 0.28 - px * 0.95, ty - sa * len * 0.28 - py * 0.95, bx + ca * len * 0.3 - px * 1.15, by + sa * len * 0.3 - py * 1.15, bx, by);
      c.closePath();
    }
    /** Sunflower + daisy, built in 3D so they open the way real ones do. Petals sit in a ring around the center. In the bud they stand up
        and curl in over the top; at zero they fold OUTWARD, each at its own place in the ring, while the head slowly tips to face you. */
    function radialBloom(c, x, y, u, e, lw) {
      const F = pal, sun = F.kind === 'sunflower', n = sun ? 14 : 13, R = u * (sun ? 8.5 : 7.8), rc = u * (sun ? 3.5 : 2.5), deep = Color.mix(F.petals, F.petalEdge, sun ? 0.32 : 0.16);
      const turn = smooth((e - 0.1) / 0.75), tilt = (0.16 + 1.3 * turn), ct = Math.cos(tilt), sn = Math.sin(tilt), cy = y + u * 2.6 * (1 - turn), grow = smooth((e - 0.05) / 0.65), rcN = rc * (0.5 + 0.5 * grow);
      const at = (a, b, h) => [x + a, cy - h * ct + b * sn, h * sn + b * ct];   // a: right, b: toward you in the bud / down when it faces you, h: along the flower's axis
      const make = (th, o, len, wid, r0, e0, e1, f0, f1) => {              // a petal: walk out from the ring; its slope goes from standing (and curling in) to lying flat
        const N = 9, L = [], Rr = [], mid = [], ca = Math.cos(th), sa = Math.sin(th); let r = r0, h = 0, z = 0;
        for (let i = 0; i <= N; i++) {
          const s = i / N, el = (e0 + (e1 - e0) * s) * (1 - o) + (f0 + (f1 - f0) * s) * o, w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(s, 0.85))), 0.8) * (i === N ? 0 : 1);
          const p = (k) => at(ca * r - sa * w * k, sa * r + ca * w * k, h); L.push(p(-1)); Rr.push(p(1)); const m = at(ca * r, sa * r, h); mid.push(m); z += m[2];
          r += Math.cos(el) * len / N; h += Math.sin(el) * len / N;
        }
        return { L, R: Rr, mid, z: z / (N + 1), front: sa, o };
      };
      const trace = p => { const pts = [...p.L, ...p.R.slice(0, -1).reverse()]; c.beginPath(); c.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); for (let i = 1; i <= pts.length; i++) { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; if (i === 9) { c.lineTo(a[0], a[1]); c.lineTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } else c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } c.closePath(); };
      const petals = [];
      for (const ring of [0, 1]) for (let j = 0; j < n; j++) {             // ring 0 is the outer (lower) one: it lets go first; a little unevenness keeps it from looking mechanical
        const odd = Math.sin(j * 12.9898 + ring * 78.233) * 43758.5453, jit = odd - Math.floor(odd), th = (j + (ring ? 0.5 : 0)) / n * TAU + 0.12, o = smooth((e - 0.03 - ring * 0.13 - jit * 0.12) / 0.66);
        const p = make(th, o, (R - rc * 0.7) * (ring ? 0.95 : 1.06) * (0.9 + 0.1 * o) * (0.97 + 0.06 * jit), R * (sun ? 0.155 : 0.118) * (1 + 0.25 * (1 - o)), rcN * (1 - 0.18 * smooth((o - 0.8) / 0.2)), 1.18, 2.35, 0.3, -0.12);
        p.fill = Color.mix(ring ? F.petals : deep, F.petalEdge, (p.front > 0 ? 0.12 : 0.3) * (1 - o)); p.ring = ring; petals.push(p);
      }
      const so = smooth(e / 0.55), green = []; for (let j = 0; j < 9; j++) { const p = make(j / 9 * TAU + 0.35, so, u * 3.6, u * 0.95, rcN * 0.75, 1.0, 1.95, -0.25, -0.9); p.fill = Color.mix(GROW_BASE.leaf, GROW_BASE.leafDark, p.front > 0 ? 0 : 0.35); p.green = true; green.push(p); }
      const draw = p => {
        pencil(c, () => trace(p), p.fill, p.green ? GROW_BASE.leafDark : Color.mix(F.petalEdge, F.petals, (sun ? 0.1 : 0.42) * (1 - p.o)), lw * (p.green ? 0.62 : 0.4 + 0.22 * p.o), !p.green && p.ring === 1 && sun);
        if (p.green) return;
        c.save(); c.strokeStyle = F.petalEdge; c.globalAlpha = 0.12 + 0.26 * p.o; c.lineWidth = Math.max(0.7, lw * 0.4); c.lineCap = 'round'; c.beginPath(); p.mid.slice(1, 7).forEach((m, i) => (i ? c.lineTo(m[0], m[1]) : c.moveTo(m[0], m[1]))); c.stroke(); c.restore();
      };
      const cup = () => { c.save(); c.globalAlpha = 1; pencil(c, () => { c.beginPath(); c.ellipse(x, cy + u * 0.35 * ct, rcN * 0.95, Math.max(rcN * 0.95 * sn, u * 1.15 * ct), 0, 0, TAU); }, GROW_BASE.leaf, GROW_BASE.leafDark, lw * 0.6, false); c.restore(); };   // the green base under the petals
      const disc = () => {
        const dome = u * 0.7, d0 = at(0, 0, dome * 0.4), ry = rcN * Math.max(0.2, sn);
        pencil(c, () => { c.beginPath(); c.ellipse(x, d0[1], rcN, ry, 0, 0, TAU); }, F.center, Color.mix(F.center, '#000000', 0.35), lw * 0.9);
        const total = sun ? 70 : 34, seeds = Math.floor(total * smooth((e - 0.4) / 0.5));   // seeds spiral out from the middle
        for (let j = 0; j < seeds; j++) { const a = j * 2.39996, d = rcN * 0.86 * Math.sqrt((j + 0.5) / total); c.fillStyle = sun ? (j < total * 0.3 ? 'rgba(255,205,110,.5)' : 'rgba(0,0,0,.32)') : rgbaHex(Color.mix(F.center, '#c26a00', 0.55), 0.75); c.beginPath(); c.arc(x + Math.cos(a) * d, d0[1] + Math.sin(a) * d * sn, Math.max(0.6, u * (sun ? 0.3 : 0.24)), 0, TAU); c.fill(); }
      };
      const byDepth = (p, q) => p.z - q.z, inFront = p => p.front > 0 && p.o < 0.8;   // still standing between us and the center
      const back = petals.filter(p => !inFront(p)), front = petals.filter(inFront);
      if (tilt > 0.75) { green.sort(byDepth).forEach(draw); cup(); } else { green.filter(p => p.front <= 0).sort(byDepth).forEach(draw); }
      back.sort((p, q) => (p.o > 0.55 && q.o > 0.55 ? p.ring - q.ring : 0) || byDepth(p, q)).forEach(draw); disc(); front.sort((p, q) => q.ring - p.ring || byDepth(p, q)).forEach(draw);
      if (tilt <= 0.75) { cup(); green.filter(p => p.front > 0).sort(byDepth).forEach(draw); }
    }
    function tulipBloom(c, x, y, u, e, lw) {                              // the cup loosens: outer petals lean out and curl at the tip, the front one last
      const F = pal, r = u * 5.8, base = y + r * 0.95, dark = Color.mix(F.petals, F.petalEdge, 0.45), mid = Color.mix(F.petals, F.petalEdge, 0.16);
      const petal = (side, rot, w, h, curl, fill, hatched) => {
        const ca = Math.cos(rot), sa = Math.sin(rot), P = (px, py) => [x + px * ca - py * sa, base + px * sa + py * ca], tip = side * curl * w;
        pencil(c, () => { c.beginPath(); c.moveTo(...P(0, 0)); c.bezierCurveTo(...P(w * 1.1, -h * 0.05), ...P(w * 1.12 + tip * 0.2, -h * 0.7), ...P(w * 0.05 + tip, -h * (1 - 0.06 * curl))); c.bezierCurveTo(...P(-w * 1.12 + tip * 0.2, -h * 0.7), ...P(-w * 1.1, -h * 0.05), ...P(0, 0)); c.closePath(); }, fill, F.petalEdge, lw * 0.85, hatched);
        c.save(); c.strokeStyle = F.petalEdge; c.globalAlpha = 0.35; c.lineWidth = Math.max(0.8, lw * 0.45); c.lineCap = 'round'; for (const k of [-0.32, 0, 0.32]) { c.beginPath(); c.moveTo(...P(k * w * 0.5, -h * 0.2)); c.quadraticCurveTo(...P(k * w * 1.4, -h * 0.5), ...P(k * w * 0.8 + tip * 0.4, -h * 0.78)); c.stroke(); } c.restore();
      };
      const o = (delay, len) => smooth((e - delay) / len), a = o(0, 0.55), b = o(0.14, 0.6), f = o(0.3, 0.65), over = 0.04 * Math.sin(o(0.55, 0.45) * Math.PI);
      petal(0, 0, r * 0.62, r * (1.72 - 0.3 * a), 0, dark, false);
      for (const s of [-1, 1]) petal(s, s * (0.1 + 0.5 * a + over), r * 0.5, r * (1.95 - 0.08 * a), 0.75 * a, dark, false);
      if (b > 0.15) {                                                    // a warm glow in the throat, once there's room to see in
        c.save(); c.globalAlpha = smooth((b - 0.15) / 0.5); c.fillStyle = F.center; c.beginPath(); c.ellipse(x, base - r * 1.22, r * 0.46 * b, r * 0.26, 0, 0, TAU); c.fill();
        c.restore();
      }
      for (const s of [-1, 1]) petal(s, s * (0.05 + 0.34 * b + over), r * 0.52, r * (1.78 - 0.08 * b), 0.55 * b, mid, true);
      petal(0, 0, r * (0.58 + 0.07 * f), r * (1.72 - 0.2 * f), 0, F.petals, true);
      c.save(); c.globalAlpha = 0.45; c.fillStyle = F.hl; c.beginPath(); c.ellipse(x - r * 0.2, base - r * (1.05 - 0.2 * f), r * 0.075, r * (0.45 - 0.12 * f), 0.1, 0, TAU); c.fill(); c.restore();
    }
    function roseBloom(c, x, y, u, e, lw) {                               // petals unwrap in a spiral: each one slides out from behind the next, then its lip rolls back
      const F = pal, R = u * 9.6, cy = y - R * 0.05, N = 17;
      for (let j = N - 1; j >= 0; j--) {                                  // j = 0 is the innermost petal; the outer ones open first
        const f = j / (N - 1), o = smooth((e - (1 - f) * 0.36) / 0.6), a = j * 2.39996 + 0.5 - 0.7 * (1 - o), dOpen = R * (0.1 + 0.52 * Math.pow(f, 0.85)), d = dOpen * (0.36 + 0.64 * o), r = R * (0.24 + 0.24 * f) * (0.74 + 0.26 * o);
        const px = x + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.96, fill = Color.mix(Color.mix(F.petals, F.petalEdge, 0.42 * f), F.hl, 0.1 + 0.22 * (1 - f));
        c.save(); c.translate(px, py); c.rotate(a);
        pencil(c, () => { c.beginPath(); c.moveTo(-r * 0.75, -r * 0.6); c.bezierCurveTo(-r * 0.1, -r * 1.25, r * 0.95, -r * 1.0, r * 0.92, -r * 0.12); c.bezierCurveTo(r * 1.02, r * 0.95, -r * 0.1, r * 1.25, -r * 0.75, r * 0.6); c.closePath(); }, fill, F.petalEdge, lw * 0.7, false);
        if (o > 0.2) { c.globalAlpha = 0.75 * smooth((o - 0.2) / 0.8); c.fillStyle = Color.mix(F.petals, F.hl, 0.55); c.beginPath(); c.moveTo(r * 0.34, -r * 0.84); c.bezierCurveTo(r * 0.98, -r * 0.74, r * 0.98, r * 0.66, r * 0.34, r * 0.86); c.bezierCurveTo(r * 0.76, r * 0.5, r * 0.76, -r * 0.5, r * 0.34, -r * 0.84); c.fill(); }   // the rolled lip catches the light
        c.restore();
      }
      const rin = R * (0.24 - 0.03 * e);
      pencil(c, () => { c.beginPath(); c.arc(x, cy, rin, 0, TAU); }, Color.mix(F.petals, F.center, 0.3), F.petalEdge, lw * 0.7);
      c.strokeStyle = F.petalEdge; c.lineWidth = Math.max(1, lw * 0.6); c.lineCap = 'round'; c.beginPath();
      for (let k = 0; k <= 1.001; k += 0.04) { const a = k * TAU * 1.7 - 0.9 * smooth(e), rr = rin * (0.1 + 0.8 * k); (k ? c.lineTo : c.moveTo).call(c, x + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      c.stroke();
    }
    function rgbaHex(hex, a) { const [r, g, b] = Color.rgb(hex); return `rgba(${r},${g},${b},${a})`; }
    function flower(c, x, y, u, open, size, lw) {
      const F = pal, e = clamp01(open);
      u *= 1.45 * size;                                                  // blooms read big from across the room
      if (e > 0.1 && e < 1) {                                            // a soft glow and a spreading ring behind the bloom
        const g = smooth((e - 0.1) / 0.75), R = u * (7 + 13 * g);
        const gr = c.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, rgbaHex(F.hl, 0.4 * Math.sin(g * Math.PI))); gr.addColorStop(1, rgbaHex(F.hl, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
      }
      const squash = e > 0 ? Math.sin(clamp01(e / 0.16) * Math.PI) * 0.05 : 0;          // the bud gives as it parts…
      const settle = e > 0.72 ? Math.sin(smooth((e - 0.72) / 0.28) * Math.PI) * 0.03 : 0;   // …and the open flower settles
      c.save(); c.translate(x, y); c.scale(1 + squash * 0.7 + settle, 1 - squash + settle); c.translate(-x, -y);
      if (F.kind === 'tulip') tulipBloom(c, x, y, u, e, lw);
      else if (F.kind === 'rose') roseBloom(c, x, y, u, e, lw);
      else radialBloom(c, x, y, u, e, lw);
      c.restore();
    }
    /** about once a minute: out from behind the stem, around on the soil (or, every other visit, out along the rim of the pot, where it stays a while), and gone again. a = 0 is right behind the stem */
    function ladybugAt(t, g) {
      const per = 60, n = Math.floor(t / per), q = k => { const z = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return z - Math.floor(z); }, rim = n % 2 === 1, begin = n * per + 4 + 30 * q(1), age = t - begin, LEN = rim ? 26 : 18;
      if (age <= 0 || age >= LEN || g * begin / t < 0.08) return null;   // no visit until there is a stem to come out from
      const stop = Math.PI * (rim ? 0.74 + 0.12 * q(2) : 0.62 + 0.5 * q(2)), t1 = rim ? 8.5 : 7, t2 = rim ? 16 : 10.5, way = q(5) > 0.5 ? -1 : 1, still = age > t1 && age < t2;
      const p = age < t1 ? stop * smooth(age / t1 * 0.5 + 0.5) * 2 - stop : still ? stop : stop + (TAU - stop) * (2 * smooth((age - t2) / (LEN - t2) * 0.5));
      return { a: way * p, way, rim, walk: still ? 0 : t * 10, feel: still ? Math.sin(t * 4.5) : 0 };
    }
    /** seen from the side, standing on y: a domed shell with shading, a dark head, short legs. dir -1…1: which way it faces; near 0 it is turning toward or away from us */
    function ladybug(c, x, y, r, dir, walk, feel, u, lw) {
      const B = GROW_BASE, sg = dir < 0 ? -1 : 1, sx = 0.62 + 0.38 * Math.min(1, Math.abs(dir) * 1.25);
      c.save(); c.translate(x, y); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, r * 0.06, r * 1.1 * sx, r * 0.2, 0, 0, TAU); c.fill();
      c.scale(sg * sx, 1); c.translate(0, walk ? -Math.abs(Math.sin(walk)) * r * 0.04 : 0); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = B.ink; c.lineWidth = Math.max(0.8, r * 0.15);
      c.beginPath(); for (const [i, lx] of [[0, -0.55], [1, 0], [2, 0.5]]) { const s = walk ? Math.sin(walk + i * 2.1) * 0.2 : 0; c.moveTo(lx * r, -r * 0.3); c.lineTo((lx + s) * r, 0); } c.stroke();
      const hx = r * 0.98, hy = -r * 0.42; c.lineWidth = Math.max(0.7, r * 0.1); c.beginPath(); for (const d of [0, 0.22]) { c.moveTo(hx + r * 0.12, hy - r * 0.2); c.quadraticCurveTo(hx + r * (0.3 + d * 0.5), hy - r * 0.62, hx + r * (0.52 + d + feel * 0.1), hy - r * (0.66 - d + feel * 0.12)); } c.stroke();
      c.fillStyle = B.ink; c.beginPath(); c.ellipse(hx, hy, r * 0.36, r * 0.33, 0.15, 0, TAU); c.fill(); c.fillStyle = '#fffdf6'; c.beginPath(); c.arc(hx + r * 0.12, hy - r * 0.08, r * 0.1, 0, TAU); c.fill();
      const shell = () => { c.beginPath(); c.moveTo(r * 0.98, -r * 0.2); c.bezierCurveTo(r * 0.98, -r * 0.95, r * 0.45, -r * 1.34, -r * 0.06, -r * 1.34); c.bezierCurveTo(-r * 0.72, -r * 1.34, -r * 1.12, -r * 0.8, -r * 1.14, -r * 0.2); c.quadraticCurveTo(0, -r * 0.06, r * 0.98, -r * 0.2); c.closePath(); };
      const g = c.createRadialGradient(-r * 0.05 * sg, -r * 1.05, r * 0.1, 0, -r * 0.6, r * 1.35); g.addColorStop(0, '#ff7a55'); g.addColorStop(0.45, '#e2452f'); g.addColorStop(1, '#93241b');
      shell(); c.fillStyle = g; c.fill(); c.save(); shell(); c.clip(); c.fillStyle = B.ink;
      for (const [dx, dy, a, b] of [[-0.62, -0.62, 0.2, 0.24], [0.02, -0.5, 0.21, 0.24], [0.56, -0.68, 0.16, 0.22], [-0.24, -1.05, 0.2, 0.13], [0.32, -1.12, 0.16, 0.1]]) { c.beginPath(); c.ellipse(dx * r, dy * r, a * r, b * r, 0, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(r * 0.12 * sg - r * 0.12, -r * 1.12, r * 0.24, r * 0.09, -0.1, 0, TAU); c.fill(); c.restore();
      shell(); c.strokeStyle = B.ink; c.lineWidth = Math.max(0.8, r * 0.13); c.stroke(); c.restore();
    }
    function butterfly(c, W, H, u, p, lw, fx, fy) {
      // flies in, flutters, and settles on the petals; from p = 1 it sits still with its wings half open
      const F = pal, t = ease(Math.min(1, p * 1.6)), calm = 1 - smooth((p - 0.55) / 0.45);
      const x = W * 0.95 + (fx + u * 6 - W * 0.95) * t, y = H * 0.1 + (fy - u * 7 - H * 0.1) * t + Math.sin(p * 18) * u * 1.5 * calm;
      const flap = 0.75 + (0.45 * Math.abs(Math.sin(p * 40)) - 0.2) * calm, s = u * 3.2;
      for (const side of [-1, 1]) {
        pencil(c, () => { c.beginPath(); c.ellipse(x + side * s * 0.8 * flap, y - s * 0.3, s * 0.9 * flap, s * 0.7, side * 0.4, 0, Math.PI * 2); }, F.mark, GROW_BASE.ink, lw * 0.7, false);
        pencil(c, () => { c.beginPath(); c.ellipse(x + side * s * 0.6 * flap, y + s * 0.5, s * 0.6 * flap, s * 0.45, -side * 0.4, 0, Math.PI * 2); }, F.hl, GROW_BASE.ink, lw * 0.7, false);
      }
      c.fillStyle = GROW_BASE.ink; c.beginPath(); c.ellipse(x, y, s * 0.18, s * 0.8, 0, 0, Math.PI * 2); c.fill();
    }
    const edgeFor = v => Math.min(0.5, v.FINAL_MS / Math.max(1, v.total));   // the final 10 s get exactly their share: growth stays even
    function shareFor(v, now) {
      let s = v.share(edgeFor(v));
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }
      else if (!reduceMotion && !v.running && !v.finished && !tween && Math.abs(s - lastShare) > 0.04) tween = { offset: lastShare - s, start: now, dur: 900 };   // reset: shrink back to a seed
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    function state(v, g, simple, now) {
      const fin = v.fin, st = { g, bloom: 0, sway: 0, marks: simple ? [] : v.switchShares(), turns: simple ? 1 : v.turns || 1, sparkle: 0, fly: 0, simple };
      if (fin && !simple) st.sparkle = 0.85 * smooth((v.FINAL_MS - v.rem) / 2500);   // sparkle marks fade in over the first 2.5 s
      if (!reduceMotion && !simple) { st.time = v.elapsed / 1000; st.walking = v.running; st.sway = Math.sin(st.time * 1.1) * 0.9 + Math.sin(st.time * 2.7) * 0.3 + 1.1 * Math.max(0, Math.sin(st.time * 0.37)) ** 6; }   // a breeze, with a stronger puff now and then
      if (v.finished) {
        const since = finishAt ? now - finishAt : 9999;
        st.bloom = reduceMotion ? 1 : Math.min(1, since / 3800); st.g = 1;
        if (!simple && finishAt) st.fly = reduceMotion ? 1 : Math.min(1, since / 4500);   // it lands, then stays
      }
      return st;
    }
    return {
      invalidate() { pal = null; key = ''; miniKey = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { finishAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!pal) pal = palette();
        if (!v.finished) finishAt = 0;
        const now = performance.now(), st = state(v, shareFor(v, now), false, now);
        const k = [sz.W, sz.H, sz.dpr, st.g.toFixed(4), st.bloom.toFixed(3), st.sway.toFixed(3), (st.time || 0).toFixed(2), st.marks.join(','), st.turns, st.sparkle.toFixed(2), st.fly.toFixed(3)].join('|');
        if (k === key) return;
        key = k;
        const c = main.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!pal) pal = palette();
        kick = false;
        const st = state(v, v.share(edgeFor(v)), true, performance.now());
        const k = [sz.W, sz.H, sz.dpr, st.g.toFixed(3), st.bloom.toFixed(2)].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st);
      },
    };
  }

  /* =========================================================
     RENDERER: Sci-Fi. A holographic HUD: a 60-segment ring gauge drains clockwise-to-top around the
     digits (the final 10 s get exactly their share, so it tracks the clock evenly and glides), with
     a slow counter-rotating tick ring and dashed ring, a faint radar sweep, and small readouts
     ("TIME REMAINING", percent left). Motion rides the timer's own clock (still when paused).
     Final 10 s: the display shifts to amber alert. Rotation: bright notches where each turn ends.
     At zero: a holographic shockwave ring. Reduced motion: no rotation, sweep or shockwave.
     ========================================================= */
  function HoloRenderer() {
    const main = $('holoRing'), mini = $('miniHolo');
    let col = null, key = '', miniKey = '', tween = null, kick = false, lastShare = null, finishAt = 0;
    const rgba = (hex, a) => { const [r, g, b] = Color.rgb(hex); return `rgba(${r},${g},${b},${a})`; };
    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue(n).trim();
      return { hi: t('--sf-hi'), ice: t('--sf-ice'), dim: t('--sf-dim'), alert: t('--sf-alert'), text: t('--sf-text'), mono: t('--sf-mono') || 'monospace' };
    }
    const ang = f => -Math.PI / 2 + f * Math.PI * 2;                     // f of a turn, clockwise from 12
    /** st: { s, marks, urgent, phase, shock, simple } */
    function hud(c, W, H, st) {
      const wide = !st.simple && W / H > 2.2;                            // a short, wide display (Float with a prompt, a wide Full screen side): the ring sits left, the digits right
      if (!st.simple) { const wrap = c.canvas.parentElement; if (wrap && wrap.classList.contains('ring-left') !== wide) { wrap.classList.toggle('ring-left', wide); requestAnimationFrame(() => UI_fitClock()); } }   // the digits follow the ring
      const K = col, R = Math.min(W, H) / 2 - (st.simple ? 3 : wide ? 4 : 8), cx = wide ? R + 10 : W / 2, cy = H / 2;
      const main = st.urgent ? K.alert : K.hi, left = Math.max(0, 1 - st.s);
      c.lineCap = 'butt';
      // outer tick ring (slowly rotating)
      if (!st.simple) {
        c.save(); c.translate(cx, cy); c.rotate(st.phase * 0.05);
        c.strokeStyle = rgba(K.ice, 0.35); c.lineWidth = 1;
        for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, r0 = R * (k % 10 ? 0.965 : 0.93); c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); c.stroke(); }
        c.restore();
        c.strokeStyle = rgba(K.hi, 0.25); c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, R * 0.9, 0, Math.PI * 2); c.stroke();
      }
      // the segmented gauge
      const N = st.simple ? 40 : 60, rg = R * (st.simple ? 0.82 : 0.8), th = R * (st.simple ? 0.16 : 0.09), gap = 0.012 * Math.PI * 2 * (60 / N) * 0.35;
      c.lineWidth = th;                                                  // three strokes: dim track, lit segments (glowing), the partly lit one
      const seg = k => [ang(k / N) + gap, ang((k + 1) / N) - gap], full = Math.floor(left * N + 1e-9), part = left * N - full;
      c.strokeStyle = rgba(K.dim, 0.9); c.beginPath(); for (let k = 0; k < N; k++) { const [a0, a1] = seg(k); c.moveTo(cx + Math.cos(a0) * rg, cy + Math.sin(a0) * rg); c.arc(cx, cy, rg, a0, a1); } c.stroke();
      c.save(); c.shadowColor = main; c.shadowBlur = st.simple ? 4 : 10; c.strokeStyle = main;
      if (full > 0) { c.beginPath(); for (let k = 0; k < full; k++) { const [a0, a1] = seg(k); c.moveTo(cx + Math.cos(a0) * rg, cy + Math.sin(a0) * rg); c.arc(cx, cy, rg, a0, a1); } c.stroke(); }
      if (part > 0.001 && full < N) { const [a0, a1] = seg(full); c.globalAlpha = 0.35 + 0.65 * part; c.beginPath(); c.arc(cx, cy, rg, a0, a0 + (a1 - a0) * part); c.stroke(); }
      c.restore();
      if (left > 0.001 && left < 0.999) {                                 // the leading edge: a bright hairline
        const a = ang(left);
        c.save(); c.strokeStyle = K.ice; c.lineWidth = 2; c.shadowColor = main; c.shadowBlur = 8;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * (rg - th * 0.9), cy + Math.sin(a) * (rg - th * 0.9)); c.lineTo(cx + Math.cos(a) * (rg + th * 0.9), cy + Math.sin(a) * (rg + th * 0.9)); c.stroke(); c.restore();
      }
      if (!st.simple && st.sec != null) {                                // particles: a steady stream sheds off the leading edge, and each used segment breaks up
        const hash = (i, k) => { const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); }, e = st.sec, LIFE = 3.2, rate = 24, used = 1 / st.tot;
        c.save(); c.globalCompositeOperation = 'lighter';
        const bit = (id, a0, age, push, glow = 1, big = 1) => {
          if (age <= 0 || age >= LIFE) return; const p = age / LIFE, o = 1 - (1 - p) * (1 - p), a = a0 + (hash(id, 3) - 0.35) * 0.3 * o, d = rg + (hash(id, 1) - 0.5) * th + (hash(id, 2) - 0.25) * R * 0.24 * push * o, s = Math.max(0.35, R * 0.005 * big * (0.6 + 0.8 * hash(id, 4)));
          c.fillStyle = rgba(hash(id, 5) > 0.7 ? K.ice : main, Math.min(1, 1.25 * glow * (1 - p * p)) * (0.5 + 0.5 * hash(id, 6)) * Math.min(1, age * 4)); c.beginPath(); c.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, 0, 6.2832); c.fill();
        };
        if (!st.done) {
          for (let n = Math.max(0, Math.ceil((e - LIFE) * rate)); n <= e * rate; n++) { const age = e - n / rate; bit(n % 9973, ang(Math.min(1, left + age * used)), age, 0.55); }
          for (let k = Math.max(0, Math.ceil(left * N - 1e-6)); k < N; k++) { const age = (k - left * N) / N * st.tot; if (age > LIFE) break; if (age > e) continue; for (let j = 0; j < 14; j++) bit(k * 40 + j, ang((k + hash(k * 40 + j, 8)) / N), age, 1); }
        } else if (st.shock > 0 && st.shock < 2.7) for (let j = 0; j < 400; j++) bit(j, ang(j / 400), st.shock * 1.4 - hash(j, 9) * 0.4, 1.6, 1.3, 1.1);   // zero: the whole ring lets go
        c.restore();
      }
      if (!st.simple) {
        // inner dashed ring, counter-rotating
        c.save(); c.translate(cx, cy); c.rotate(-st.phase * 0.08);
        c.setLineDash([R * 0.05, R * 0.035]); c.strokeStyle = rgba(main, 0.45); c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, 0, R * 0.68, 0, Math.PI * 2); c.stroke(); c.restore();
        // radar sweep
        if (st.phase != null && st.sweep) {
          c.save(); c.translate(cx, cy); c.rotate(st.phase * 0.6);
          const g = c.createConicGradient ? c.createConicGradient(0, 0, 0) : null;
          if (g) { g.addColorStop(0, rgba(main, 0.16)); g.addColorStop(0.12, rgba(main, 0)); g.addColorStop(1, rgba(main, 0)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.66, 0, Math.PI * 2); c.fill(); }
          c.restore();
        }
        // turn notches at each upcoming switch
        for (const m of st.marks) {
          const a = ang(1 - m), r0 = rg + th * 0.75, r1 = rg + th * 1.9;
          c.save(); c.strokeStyle = K.ice; c.fillStyle = K.ice; c.lineWidth = 2.5; c.shadowColor = K.ice; c.shadowBlur = 6;
          c.beginPath(); c.moveTo(cx + Math.cos(a) * (rg - th * 0.9), cy + Math.sin(a) * (rg - th * 0.9)); c.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.stroke();
          c.beginPath(); c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.lineTo(cx + Math.cos(a + 0.05) * r0, cy + Math.sin(a + 0.05) * r0); c.lineTo(cx + Math.cos(a - 0.05) * r0, cy + Math.sin(a - 0.05) * r0); c.closePath(); c.fill();
          c.restore();
        }
        // readouts (not in the compact side-by-side layout)
        const fs = Math.max(9, R * 0.075);
        if (!wide) {
        c.font = `500 ${fs}px ${K.mono}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = K.text;
        c.fillText(st.urgent ? 'FINAL SECONDS' : st.done ? 'COMPLETE' : 'TIME REMAINING', cx, cy - R * 0.43);
        c.fillStyle = st.urgent ? K.alert : K.text;
        c.fillText(`${Math.round(left * 100)}%`, cx, cy + R * 0.43);
        }
      }
      if (st.shock > 0 && st.shock < 1) {                                  // zero: a holographic shockwave
        const e = 1 - Math.pow(1 - st.shock, 2);
        c.save(); c.strokeStyle = rgba(K.ice, 0.8 * (1 - st.shock)); c.lineWidth = 3 * (1 - st.shock) + 1; c.shadowColor = K.hi; c.shadowBlur = 14;
        c.beginPath(); c.arc(cx, cy, rg * (1 + 0.35 * e), 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(cx, cy, rg * (0.6 + 0.2 * e), 0, Math.PI * 2); c.stroke(); c.restore();
      }
    }
    function shareFor(v, now) {
      let s = v.share(Math.min(0.5, v.FINAL_MS / Math.max(1, v.total)));
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }
      else if (!reduceMotion && !v.running && !v.finished && !tween && Math.abs(s - lastShare) > 0.04) tween = { offset: lastShare - s, start: now, dur: 900 };   // reset: the gauge refills
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    return {
      invalidate() { col = null; key = ''; miniKey = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { finishAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        if (!v.finished) finishAt = 0;
        const now = performance.now(), s = shareFor(v, now);
        const st = { s, marks: v.switchShares(), urgent: v.fin, done: v.finished, simple: false,
          sec: reduceMotion ? null : v.elapsed / 1000, tot: v.total / 1000, phase: reduceMotion ? 0 : v.elapsed / 1000, sweep: !reduceMotion && v.running,
          shock: finishAt && !reduceMotion ? (now - finishAt) / 1400 : 0 };
        const k = [sz.W, sz.H, sz.dpr, s.toFixed(4), st.marks.join(','), st.urgent, st.done, st.phase.toFixed(2), st.sweep, Math.min(3, st.shock).toFixed(3)].join('|');
        if (k === key) return;
        key = k;
        const c = main.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        hud(c, sz.W, sz.H, st);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        kick = false;
        const st = { s: v.share(Math.min(0.5, v.FINAL_MS / Math.max(1, v.total))), marks: [], urgent: v.fin, done: v.finished, simple: true, phase: 0, sweep: false, shock: 0 };
        const k = [sz.W, sz.H, sz.dpr, st.s.toFixed(3), st.urgent].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        hud(c, sz.W, sz.H, st);
      },
    };
  }

  /* ---------- the themes ---------- */
  /* =========================================================
     RENDERER: Cozy Rain. A lo-fi study window at night: rain streaks past blurred city lights,
     droplets bead and slide down the glass, a desk lamp pools warm light on the sill, and a cat
     sleeps beside a mug of tea. Progress is the moon crossing the window on an even arc (the final
     10 s keep their exact share); a faint dotted path shows the way it has left to go, with a small
     star at each Rotation switch. Near the end the cat slowly lifts its head and looks up out of the
     window at the moon. At zero: the lamp clicks off and the cat sits rim-lit by moonlight. Rain, steam and breathing run on the
     timer's own clock, so the scene holds still when paused. Reduced motion: no rain, steam or
     breathing movement; the cat still changes pose, slowly.
     ========================================================= */
  function RainRenderer() {
    const main = $('rainScene'), mini = $('miniRain'), clock = $('clock');
    const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const lerp = (a, b, t) => a + (b - a) * t;
    const edgeFor = v => Math.min(0.5, v.FINAL_MS / Math.max(1, v.total));   // the final 10 s get exactly their share: the moon moves evenly
    const rgba = (hex, a) => { const [r, g, b] = Color.rgb(hex); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };
    let col = null, key = '', miniKey = '', tween = null, kick = false, lastShare = null, offAt = 0;
    const glasses = {}; let grain = null, cut = null;
    function colors() {
      const cs = getComputedStyle(document.documentElement), t = n => cs.getPropertyValue('--rn-' + n).trim(), o = {};
      for (const k of ['sky1', 'sky2', 'wall', 'frame', 'sill', 'shade', 'lamp', 'glow', 'moon', 'cat', 'bokeh1', 'bokeh2']) o[k] = t(k);
      o.phase = PHASE[t('phase')] ?? 1; o.stripes = parseFloat(t('stripes')) || 0;
      o.night = Color.mix(o.sky1, '#000000', 0.45); o.eye = t('eye') || '#e6c65e';
      return o;
    }
    function layout(W, H) {                                              // a window with wall around it, a sill, and a deep desk in front
      const u = Math.min(H, W * 0.8) / 100, ww = Math.min(W * 0.72, H * 1.8), winL = (W - ww) / 2;
      const L = { u, o: u * 1.38, W, H, winL, winR: winL + ww, winT: H * 0.06, winB: H * 0.66, deskY: H * 0.8, dL: W * 0.045, dR: W * 0.955 };
      L.fw = Math.max(3, u * 2.2); L.ledge = L.winB + u * 2.2; L.gw = ww; L.gh = L.winB - L.winT; L.fe = Math.max(2, u * 2.2);   // fe: the desk top's front edge
      L.sillY = L.ledge + (L.deskY - L.ledge) * 0.55;                    // where things stand on the desk
      return L;
    }
    function moonAt(L, s) {                                              // an even arc: low on the left, high in the middle, low on the right
      const q = 2 * s - 1;
      if (L.mini) { const R = L.H * 0.19, x0 = R * 2, x1 = L.W - R * 2, hi = R * 1.9, lo = L.H - R * 1.9; return { x: lerp(x0, x1, s), y: hi + (lo - hi) * q * q, R }; }
      const R = Math.max(4.5, L.u * 7), x0 = L.winL + L.fw + R * 1.4, x1 = L.winR - L.fw - R * 1.4;
      const hi = L.winT + L.fw + R * 1.3, lo = L.winT + L.gh * 0.44;
      return { x: lerp(x0, x1, s), y: hi + (lo - hi) * q * q, R };
    }
    /* the lit part of the moon: its right half plus (gibbous) or minus (crescent) an elliptical terminator */
    const PHASE = { crescent: -0.55, half: 0, gibbous: 0.55, full: 1 };
    function moonPath(c, x, y, R, ph) {
      c.beginPath();
      if (ph >= 1) { c.arc(x, y, R, 0, 6.2832); return; }
      c.arc(x, y, R, -Math.PI / 2, Math.PI / 2);
      if (ph > 0) c.ellipse(x, y, R * ph, R, 0, Math.PI / 2, Math.PI * 1.5);
      else if (ph < 0) c.ellipse(x, y, -R * ph, R, 0, Math.PI / 2, -Math.PI / 2, true);
      c.closePath();
    }
    function drawMoon(c, M, K, craters) {
      const lit = K.phase >= 1 ? 1 : 0.62 + 0.3 * K.phase;                // a thinner moon casts a softer halo
      let g = c.createRadialGradient(M.x, M.y, M.R * 0.9, M.x, M.y, M.R * 3.4); g.addColorStop(0, rgba(K.moon, 0.26 * lit)); g.addColorStop(1, rgba(K.moon, 0));
      c.fillStyle = g; c.beginPath(); c.arc(M.x, M.y, M.R * 3.4, 0, 6.2832); c.fill();
      if (K.phase < 1) { c.fillStyle = rgba(K.moon, 0.09); c.beginPath(); c.arc(M.x, M.y, M.R, 0, 6.2832); c.fill(); }   // earthshine: the dark side, just visible
      g = c.createRadialGradient(M.x - M.R * 0.35, M.y - M.R * 0.35, M.R * 0.1, M.x, M.y, M.R);
      g.addColorStop(0, Color.mix(K.moon, '#ffffff', 0.4)); g.addColorStop(1, Color.mix(K.moon, K.sky2, 0.22));
      c.fillStyle = g; moonPath(c, M.x, M.y, M.R, K.phase); c.fill();
      if (craters) {
        c.save(); moonPath(c, M.x, M.y, M.R, K.phase); c.clip(); c.fillStyle = rgba(K.sky2, 0.13);
        for (const [dx, dy, r] of [[-0.3, -0.15, 0.28], [0.25, 0.2, 0.2], [0.05, -0.45, 0.13], [0.38, -0.2, 0.1], [0.45, 0.35, 0.09]]) { c.beginPath(); c.arc(M.x + dx * M.R, M.y + dy * M.R, r * M.R, 0, 6.2832); c.fill(); }
        c.restore();
      }
    }
    function drawMiniMoon(c, W, H, st) {                                  // minimized Float: just the moon crossing, no window
      const K = col, L = { mini: true, W, H }, M = moonAt(L, st.s);
      c.fillStyle = rgba(K.moon, 0.3);
      for (let s = st.s + 0.08; s < 1; s += 0.055) { const p = moonAt(L, s); c.beginPath(); c.arc(p.x, p.y, Math.max(0.8, H * 0.02), 0, 6.2832); c.fill(); }
      drawMoon(c, M, K, false);
    }
    /* droplets beaded on the glass: drawn once per size and palette, then reused every frame */
    function glassLayer(L, dpr, simple) {
      const k = [L.W, L.H, dpr, col.sky1, col.moon].join('|'), slot = glasses[simple] || (glasses[simple] = { cv: document.createElement('canvas'), k: '' });
      if (slot.k === k) return slot.cv;
      slot.k = k; const glass = slot.cv;
      glass.width = Math.ceil(L.gw * dpr); glass.height = Math.ceil(L.gh * dpr);
      const c = glass.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, L.gw, L.gh);
      const n = Math.min(simple ? 60 : 520, Math.round(L.gw * L.gh / (simple ? 260 : 300)));
      for (let i = 0; i < n; i++) {
        const x = rnd(i, 21) * L.gw, yr = rnd(i, 22), y = (1 - Math.pow(yr, 1.35)) * L.gh;    // a little denser toward the sill
        const r = L.u * (0.16 + 0.62 * Math.pow(rnd(i, 23), 3.2));
        if (r < 0.55) { c.fillStyle = rgba(col.moon, 0.16); c.fillRect(x, y, 0.8, 0.8); continue; }
        c.fillStyle = rgba(col.night, 0.32); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();          // the drop darkens what's behind it
        c.strokeStyle = rgba(col.moon, 0.3); c.lineWidth = r * 0.45;                                      // light refracts into its lower rim
        c.beginPath(); c.arc(x, y + r * 0.1, r * 0.72, 0.25, Math.PI - 0.25); c.stroke();
        c.fillStyle = rgba('#ffffff', 0.55); c.beginPath(); c.arc(x - r * 0.35, y - r * 0.38, r * 0.26, 0, 6.2832); c.fill();
      }
      return glass;
    }
    function grainTile() {                                               // static film grain, made once
      if (grain) return grain;
      const g = document.createElement('canvas'); g.width = g.height = 96;
      const c = g.getContext('2d'), img = c.createImageData(96, 96);
      for (let i = 0; i < img.data.length; i += 4) { const v = rnd(i, 31) > 0.5 ? 255 : 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = Math.round(rnd(i, 32) * 70); }
      c.putImageData(img, 0, 0);
      return (grain = g);
    }

    /* ---------- the cat: one smooth silhouette, a closed spline through 24 matching outline points
       (nose → ears → back → haunch → feet → paws → chest → chin), so any two poses blend cleanly.
       Four key poses: asleep → head up → stretch → sitting, watching the moon. It faces right, toward the window. ---------- */
    const C = true;
    const CURL = { pts: [[11.8, -3.2], [12.6, -6.8], [12.0, -8.9], [13.2, -11.4, C], [10.3, -10.3], [9.6, -10.5], [9.5, -12.8, C], [7.6, -11.0], [6.0, -10.0], [3.6, -9.8], [-0.5, -11.6], [-6, -10.8],
      [-9.9, -8], [-11.6, -4], [-10.8, -0.4], [-6, 0], [0, 0], [6, 0], [11.6, -0.2], [11.4, -1.5], [11.0, -2.0], [11.1, -2.4], [11.3, -2.7], [11.5, -2.95]],
      tail: [-11, -1.6, -1, 0.4, 11.4, -1.2, 1.5] };
    /* Looking up: a small, rigid lift of the sleeping head (it tips a little nose-up about the neck and rises a touch),
       with the neck following. The head keeps its shape, so the move stays calm and natural. */
    const HEADPTS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 22, 23]);
    function lookPose(w) {
      const ang = -0.5 * w, dx = 0.3 * w, dy = -2.1 * w, px = 6.8, py = -7.8, ca = Math.cos(ang), sa = Math.sin(ang);
      return { tail: CURL.tail, pts: CURL.pts.map((p, i) => {
        if (HEADPTS.has(i)) { const x = p[0] - px, y = p[1] - py; return [px + x * ca - y * sa + dx, py + x * sa + y * ca + dy, p[2]]; }
        if (i === 9) return [p[0] + dx * 0.5, p[1] + dy * 0.5, p[2]];
        if (i === 20 || i === 21) return [p[0] + dx * 0.4, p[1] + dy * (i === 21 ? 0.3 : 0.1), p[2]];
        return p;
      }) };
    }
    /* the stretch: it stays lying down. The front paw slides out, the shoulders sink, the rump lifts a little and the head tips up */
    const STRETCH = (() => { const A = lookPose(1), P = A.pts.map(p => [...p]); for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 21, 22, 23]) { P[i][0] += 1.5; P[i][1] += 1.0; }
      P[9] = [3.9, -9.2]; P[10] = [-0.9, -10.5]; P[11] = [-6.1, -11.5]; P[12] = [-10.3, -8.7]; P[17] = [7, 0]; P[18] = [17.2, -0.15]; P[19] = [17.3, -1.35]; P[20] = [12.9, -1.95]; P[21] = [12.0, -3.0]; return { pts: P, tail: [-11, -1.8, -1.5, 0.3, 10.2, -1.4, 1.5] }; })();
    /** the pose for this moment: asleep and breathing; in the last few seconds it quietly raises its head to look outside */
    function catPose(v, now, t) {
      if (v.finished) {                                                   // the lamp clicks off, the cat gets up for a long stretch, then settles to watch the moon
        const s = offAt && !reduceMotion ? (now - offAt) / 1000 : 99, w = s < 99 ? smooth((s - 1) / 1.9) * (1 - smooth((s - 4.2) / 2.2)) : 0;
        if (w <= 0) return lookPose(1);
        const A = lookPose(1), q = Math.round(w * 60) / 60, reach = 0;
        return { tail: A.tail.map((n, i) => lerp(n, STRETCH.tail[i], q)), pts: A.pts.map((p, i) => [lerp(p[0], STRETCH.pts[i][0] + (i > 16 && i < 21 ? reach : 0), q), lerp(p[1], STRETCH.pts[i][1], q), p[2]]) };
      }
      const rem = v.started ? v.rem : Infinity, w = smooth((6000 - rem) / 3200);
      let pose = lookPose(w);
      if (!reduceMotion && w < 1) {                                       // slow breathing while asleep: the back rises and falls
        const b = 1 + 0.02 * Math.round(Math.sin(t * 1.9) * 12) / 12 * (1 - w), ear = pulse(t, 17, 5, 0.35) + pulse(t, 17, 4.5, 0.3), tip = pulse(t, 23, 12, 1.6) * (1 - w);   // now and then an ear flicks, or the tip of the tail lifts
        const q = x => Math.round(x * 12) / 12, T = pose.tail; pose = { tail: [T[0], T[1], T[2], T[3], T[4] - 0.8 * q(tip), T[5] - 2.6 * q(tip), T[6]], pts: pose.pts.map((pt, i) => (i >= 9 && i <= 13 ? [pt[0], pt[1] * b, pt[2]] : i === 6 ? [pt[0] - 0.9 * q(ear), pt[1] + 0.5 * q(ear), pt[2]] : pt)) };
      }
      return pose;
    }
    function catShape(c, P, x, y, k, dx = 0, dy = 0) {                   // fills the silhouette (body spline + tapering tail) in the current fillStyle
      const X = a => x + a * k + dx, Y = a => y + a * k + dy, pts = P.pts, n = pts.length;
      c.beginPath(); c.moveTo(X(pts[0][0]), Y(pts[0][1]));
      for (let i = 0; i < n; i++) {                                       // Catmull-Rom → Bézier; ear tips stay sharp
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        const t1 = p1[2] ? 0 : 1 / 6, t2 = p2[2] ? 0 : 1 / 6;
        c.bezierCurveTo(X(p1[0] + (p2[0] - p0[0]) * t1), Y(p1[1] + (p2[1] - p0[1]) * t1), X(p2[0] - (p3[0] - p1[0]) * t2), Y(p2[1] - (p3[1] - p1[1]) * t2), X(p2[0]), Y(p2[1]));
      }
      c.closePath(); c.fill();
      const [t0x, t0y, tcx, tcy, t1x, t1y, tw] = P.tail;
      for (let i = 0; i <= 28; i++) {
        const s = i / 28, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s;
        c.beginPath(); c.arc(X(a * t0x + b * tcx + d * t1x), Y(a * t0y + b * tcy + d * t1y), tw * k * (1 - 0.4 * s), 0, 6.2832); c.fill();
      }
    }
    /** fur: a soft texture of short strokes on every cat, plus tabby bands (gray + ginger), all kept inside the silhouette */
    let mask = null;
    function drawFur(c, L, P, x, y, k, dpr, lamp) {
      const K = col, X = a => x + a * k, Y = a => y + a * k;
      for (const cv of ['cut', 'mask']) {
        let e = cv === 'cut' ? cut : mask;
        if (!e) { e = document.createElement('canvas'); if (cv === 'cut') cut = e; else mask = e; }
        if (e.width !== c.canvas.width || e.height !== c.canvas.height) { e.width = c.canvas.width; e.height = c.canvas.height; }
      }
      const m = mask.getContext('2d'); m.setTransform(dpr, 0, 0, dpr, 0, 0); m.clearRect(0, 0, L.W, L.H); m.fillStyle = '#000'; catShape(m, P, x, y, k);
      const o = cut.getContext('2d'); o.setTransform(dpr, 0, 0, dpr, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, L.W, L.H);
      o.lineCap = 'round'; o.lineWidth = Math.max(0.6, k * 0.16);
      for (let i = 0; i < 150; i++) {                                     // fur texture: short strokes combed toward the tail
        const fx = -12 + 26 * rnd(i, 101), fy = -14 + 14 * rnd(i, 102), a = Math.PI + 0.5 + 0.5 * rnd(i, 103);
        o.strokeStyle = i % 3 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.09)';
        o.beginPath(); o.moveTo(X(fx), Y(fy)); o.lineTo(X(fx + Math.cos(a) * 1.2), Y(fy + Math.sin(a) * 1.2)); o.stroke();
      }
      if (K.stripes > 0) {
        o.filter = `blur(${Math.max(0.7, k * 0.26 * dpr).toFixed(2)}px)`;      // soft-edged, like real fur markings (filter lengths are in device px)
        o.strokeStyle = rgba(Color.mix(K.cat, '#000000', 0.6), Math.min(1, K.stripes * 1.5)); o.lineWidth = k * 1.15;
        for (const sx of [-9.4, -7, -4.6, -2.2, 0.2, 2.6]) { o.beginPath(); o.moveTo(X(sx), Y(-13.5)); o.quadraticCurveTo(X(sx - 1.5), Y(-8.5), X(sx + 0.5), Y(-4)); o.stroke(); }   // bands over the back
        const [t0x, t0y, tcx, tcy, t1x, t1y] = P.tail; o.lineWidth = k * 0.75;
        for (const s of [0.4, 0.58, 0.74, 0.88]) {                        // rings on the tail
          const a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s, px = a * t0x + b * tcx + d * t1x, py = a * t0y + b * tcy + d * t1y;
          o.beginPath(); o.moveTo(X(px - 0.4), Y(py - 1.7)); o.lineTo(X(px + 0.4), Y(py + 1.7)); o.stroke();
        }
        const f = P.pts[1], n = P.pts[8]; o.lineWidth = k * 0.55;           // little stripes across the forehead
        for (const t of [0.3, 0.55, 0.8]) { const hx = f[0] + (n[0] - f[0]) * t, hy = f[1] + (n[1] - f[1]) * t; o.beginPath(); o.moveTo(X(hx - 0.3), Y(hy - 1)); o.lineTo(X(hx + 0.3), Y(hy + 1.4)); o.stroke(); }
        o.filter = 'none';
      }
      o.globalCompositeOperation = 'destination-in'; o.setTransform(1, 0, 0, 1, 0, 0); o.drawImage(mask, 0, 0); o.globalCompositeOperation = 'source-over';
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(cut, 0, 0); c.restore();
      // a very thin outline around the tail, so it reads as a tail lying against the body (not one mass)
      const [t0x, t0y, tcx, tcy, t1x, t1y, tw] = P.tail, lw = Math.max(0.7, k * 0.13);
      const circles = (ctx, from, shrink) => { for (let i = from; i <= 28; i++) {
        const s = i / 28, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s;
        ctx.beginPath(); ctx.arc(X(a * t0x + b * tcx + d * t1x), Y(a * t0y + b * tcy + d * t1y), Math.max(0.1, tw * k * (1 - 0.4 * s) - shrink), 0, 6.2832); ctx.fill(); } };
      m.clearRect(0, 0, L.W, L.H); m.fillStyle = rgba(Color.mix(K.cat, K.moon, 0.4), 0.6); circles(m, 7, 0);
      m.globalCompositeOperation = 'destination-out'; m.fillStyle = '#000'; circles(m, 0, lw); m.globalCompositeOperation = 'source-over';
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(mask, 0, 0); c.restore();
      if (lamp < 1) {                                                     // lamp off: the whole cat falls into the same moonlit dark as the room
        m.clearRect(0, 0, L.W, L.H); m.fillStyle = K.night; catShape(m, P, x, y, k);   // opaque, so overlapping parts don't stack
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.5 * (1 - lamp); c.drawImage(mask, 0, 0); c.restore();
      }
    }
    const catAt = L => { if (L.cat) return L.cat; const k = L.u * 1.3; return { k, x: Math.max(L.W * 0.16, L.dL + k * 12.6), y: L.sillY }; };
    function drawCat(c, L, st, dpr) {
      const K = col, P = st.cat, { k, x, y } = catAt(L);
      let g = c.createRadialGradient(x, y, 0, x, y, k * 13); g.addColorStop(0, rgba('#000000', 0.38)); g.addColorStop(1, rgba('#000000', 0));   // soft contact shadow
      c.save(); c.translate(0, y); c.scale(1, 0.16); c.fillStyle = g; c.beginPath(); c.arc(x, 0, k * 13, 0, 6.2832); c.fill(); c.restore();
      g = c.createLinearGradient(0, y - k * 12, 0, y);
      g.addColorStop(0, Color.mix(K.cat, K.moon, 0.14)); g.addColorStop(1, Color.mix(K.cat, '#000000', 0.4));
      c.fillStyle = g; catShape(c, P, x, y, k);
      drawFur(c, L, P, x, y, k, dpr, st.lamp);
      if (!cut) cut = document.createElement('canvas');                  // rim light: moonlight from the window behind, lamplight from the right
      if (cut.width !== c.canvas.width || cut.height !== c.canvas.height) { cut.width = c.canvas.width; cut.height = c.canvas.height; }
      const o = cut.getContext('2d');
      for (const [hex, a, dx, dy] of [[K.moon, 0.55, 0.25 * k, 0.6 * k], [K.lamp, 0.5 * st.lamp, -0.55 * k, 0.12 * k]]) {
        if (a < 0.02) continue;
        o.setTransform(dpr, 0, 0, dpr, 0, 0); o.clearRect(0, 0, L.W, L.H);
        o.globalCompositeOperation = 'source-over'; o.fillStyle = hex; catShape(o, P, x, y, k);
        o.globalCompositeOperation = 'destination-out'; o.fillStyle = '#000'; catShape(o, P, x, y, k, dx, dy);
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.drawImage(cut, 0, 0); c.restore();
      }
    }

    /* ---------- the lamp, books and mug on the left of the sill ---------- */
    function lampGeom(L) {                                                // an arm lamp on the right of the desk, its shade angled down to the left
      const u = L.o, bx = Math.min(L.W * 0.86, L.dR - u * 6), by = L.sillY, dir = [-0.5, 0.866], per = [0.866, 0.5];
      const piv = [bx - u * 7.5, by - u * 22], at = d => [piv[0] + dir[0] * d * u, piv[1] + dir[1] * d * u];
      const mouth = at(7), land = [piv[0] + dir[0] * (by - piv[1]) / dir[1], by];
      return { u, bx, by, dir, per, piv, at, mouth, land, elbow: [bx + u * 3, by - u * 14.5] };
    }
    function drawLampLight(c, L, st) {                                    // everything the lamp lights: wall wash, cone, pool on the sill
      const K = col, G = lampGeom(L), u = L.o, on = st.lamp;
      if (on <= 0.01) return;
      let g = c.createRadialGradient(G.mouth[0], G.mouth[1], 0, G.mouth[0], G.mouth[1], u * 75);
      g.addColorStop(0, rgba(K.glow, 0.34 * on)); g.addColorStop(0.35, rgba(K.glow, 0.12 * on)); g.addColorStop(1, rgba(K.glow, 0));
      c.fillStyle = g; c.fillRect(0, 0, L.W, L.H);
    }
    function drawLampCone(c, L, st) {
      const K = col, G = lampGeom(L), u = L.o, on = st.lamp;
      if (on <= 0.01) return;
      // a soft beam (an elongated glow along the lamp's axis, no hard edges), then a warm pool where it lands
      const dx = G.land[0] - G.mouth[0], dy = G.land[1] - G.mouth[1], len = Math.hypot(dx, dy);
      c.save(); c.globalCompositeOperation = 'screen';
      c.translate(G.mouth[0] + dx * 0.55, G.mouth[1] + dy * 0.55); c.rotate(Math.atan2(dy, dx)); c.scale(1, 0.45);
      let g = c.createRadialGradient(0, 0, 0, 0, 0, len * 0.62); g.addColorStop(0, rgba(K.lamp, 0.22 * on)); g.addColorStop(0.55, rgba(K.lamp, 0.09 * on)); g.addColorStop(1, rgba(K.lamp, 0));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, len * 0.62, 0, 6.2832); c.fill();
      c.restore();
      c.save(); c.globalCompositeOperation = 'screen'; c.translate(G.land[0], G.land[1]); c.scale(1, 0.22);
      g = c.createRadialGradient(0, 0, 0, 0, 0, u * 15); g.addColorStop(0, rgba(K.lamp, 0.55 * on)); g.addColorStop(0.5, rgba(K.lamp, 0.2 * on)); g.addColorStop(1, rgba(K.lamp, 0));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, u * 15, 0, 6.2832); c.fill();
      c.restore();
    }
    function drawDesk(c, L, st, t) {
      const K = col, G = lampGeom(L), u = L.o, by = L.sillY, on = st.lamp;
      const lit = (hex, a) => Color.mix(Color.mix(hex, K.wall, 0.25), K.lamp, a * on);
      // books, lying flat under the pool of light
      const bx0 = G.land[0] - u * 6.4;
      const shadow = (cx, w) => { const g = c.createRadialGradient(cx, by, 0, cx, by, w); g.addColorStop(0, rgba('#000000', 0.35)); g.addColorStop(1, rgba('#000000', 0));
        c.save(); c.translate(0, by); c.scale(1, 0.18); c.fillStyle = g; c.beginPath(); c.arc(cx, 0, w, 0, 6.2832); c.fill(); c.restore(); };
      shadow(bx0 + u * 6.4, u * 9); shadow(bx0 - u * 4.1, u * 3.4); shadow(G.bx, u * 5.5);
      const books = [[bx0, 12.8, 2.2, '#7a3b3b'], [bx0 + u * 0.9, 11.2, 1.9, '#335468'], [bx0 + u * 0.4, 12, 1.7, '#b58a4a']];
      let yb = by;
      for (const [x, w, h, hue] of books) {
        yb -= h * u;
        c.fillStyle = lit(hue, 0.18); c.beginPath(); c.roundRect ? c.roundRect(x, yb, w * u, h * u, u * 0.35) : c.rect(x, yb, w * u, h * u); c.fill();
        c.fillStyle = rgba(Color.mix('#efe3cc', K.lamp, 0.3 * on), 0.85); c.fillRect(x + w * u - u * 0.9, yb + h * u * 0.22, u * 0.6, h * u * 0.56);   // page edges
        c.fillStyle = rgba('#000000', 0.18); c.fillRect(x, yb + h * u - u * 0.35, w * u, u * 0.35);
      }
      // a mug of tea with a thread of steam
      const mw = u * 3.8, mh = u * 4.5, mx = bx0 - u * 6;                // the mug sits just left of the books
      c.fillStyle = lit('#d9c7ae', 0.22); c.beginPath(); c.roundRect ? c.roundRect(mx, by - mh, mw, mh, [u * 0.5, u * 0.5, u * 1.2, u * 1.2]) : c.rect(mx, by - mh, mw, mh); c.fill();
      c.strokeStyle = c.fillStyle; c.lineWidth = u * 0.75; c.beginPath(); c.arc(mx + mw, by - mh * 0.55, u * 1.15, -1.3, 1.3); c.stroke();
      c.fillStyle = rgba('#000000', 0.2); c.fillRect(mx + mw * 0.55, by - mh, mw * 0.45, mh);
      if (!st.simple) {
        c.save(); c.lineCap = 'round'; c.lineWidth = u * 0.55;
        for (let j = 0; j < 2; j++) {
          const ph = t * 0.9 + j * 2.1, x0 = mx + mw * (0.35 + j * 0.3), y0 = by - mh - u * 0.8, len = u * 9;
          const g = c.createLinearGradient(0, y0, 0, y0 - len); g.addColorStop(0, rgba('#ffffff', 0.22)); g.addColorStop(1, rgba('#ffffff', 0));
          c.strokeStyle = g; c.beginPath(); c.moveTo(x0, y0);
          for (let s = 1; s <= 8; s++) c.lineTo(x0 + Math.sin(ph + s * 0.7) * u * 1.1 * (s / 8), y0 - len * s / 8);
          c.stroke();
        }
        c.restore();
      }
      // the lamp: weighted base, two arms, a cone shade pointing down at the books
      const metal = Color.mix(K.frame, '#000000', 0.25);
      c.lineCap = 'round'; c.strokeStyle = metal; c.lineWidth = u * 1.25;
      c.beginPath(); c.moveTo(G.bx, by - u * 2); c.lineTo(G.elbow[0], G.elbow[1]); c.lineTo(G.piv[0], G.piv[1]); c.stroke();
      c.fillStyle = metal;
      c.beginPath(); c.ellipse(G.bx, by - u * 0.9, u * 4.4, u * 1.3, 0, 0, 6.2832); c.fill();
      c.beginPath(); c.arc(G.elbow[0], G.elbow[1], u * 0.95, 0, 6.2832); c.fill();
      c.fillStyle = rgba(K.lamp, 0.35 * on + 0.05); c.fillRect(G.bx - u * 3.6, by - u * 2, u * 7.2, u * 0.4);   // a glint on the base
      const back = G.at(-0.6), s1 = [back[0] + G.per[0] * 1.5 * u, back[1] + G.per[1] * 1.5 * u], s2 = [back[0] - G.per[0] * 1.5 * u, back[1] - G.per[1] * 1.5 * u];
      const m1 = [G.mouth[0] + G.per[0] * 4.2 * u, G.mouth[1] + G.per[1] * 4.2 * u], m2 = [G.mouth[0] - G.per[0] * 4.2 * u, G.mouth[1] - G.per[1] * 4.2 * u];
      const sg = c.createLinearGradient(s1[0], s1[1], s2[0], s2[1]);
      sg.addColorStop(0, Color.mix(K.shade, '#ffffff', 0.18)); sg.addColorStop(1, Color.mix(K.shade, '#000000', 0.35));
      c.fillStyle = sg; c.beginPath(); c.moveTo(s1[0], s1[1]); c.lineTo(m1[0], m1[1]); c.lineTo(m2[0], m2[1]); c.lineTo(s2[0], s2[1]); c.closePath(); c.fill();
      c.beginPath(); c.arc(back[0], back[1], u * 1.5, 0, 6.2832); c.fill();
      // the bulb at the mouth: bright when on, a fading orange filament just after it clicks off
      const fil = st.filament, bright = Math.max(on, fil * 0.5);
      if (bright > 0.01) {
        const bc = on > 0 ? K.lamp : '#ff8a3c';
        const bulb = G.at(5.6), g = c.createRadialGradient(bulb[0], bulb[1], 0, bulb[0], bulb[1], u * 3.6);
        g.addColorStop(0, rgba('#fff6e2', 0.9 * bright)); g.addColorStop(0.35, rgba(bc, 0.55 * bright)); g.addColorStop(1, rgba(bc, 0));
        c.fillStyle = g; c.beginPath(); c.arc(bulb[0], bulb[1], u * 3.6, 0, 6.2832); c.fill();
      }
      c.strokeStyle = rgba(K.lamp, 0.6 * on + 0.1); c.lineWidth = Math.max(1, u * 0.35);   // the lit rim of the shade
      c.beginPath(); c.moveTo(m1[0], m1[1]); c.lineTo(m2[0], m2[1]); c.stroke();
      if (on > 0.01) {                                                    // the glowing opening of the shade, seen at an angle
        c.save(); c.translate(G.mouth[0], G.mouth[1]); c.rotate(Math.atan2(G.per[1], G.per[0]));
        const og = c.createRadialGradient(0, 0, 0, 0, 0, u * 4.2); og.addColorStop(0, rgba('#fff4dc', 0.95 * on)); og.addColorStop(1, rgba(K.lamp, 0.75 * on));
        c.fillStyle = og; c.beginPath(); c.ellipse(0, 0, u * 4.1, u * 1.05, 0, 0, 6.2832); c.fill(); c.restore();
      }
    }

    /* a pothos trailing down from the top-left corner of the window, swaying a touch */
    function drawVine(c, L, st, t) {
      const u = L.o, K = { ...col, wall: Color.mix(col.wall, col.night, 0.5 * (1 - st.lamp)) }, x0 = L.winL + u * 3, y0 = L.winT - L.fw * 0.5, len = L.gh * 0.36;
      const leaf = Color.mix('#4f8a4a', K.wall, 0.35), leafLit = Color.mix(leaf, K.lamp, 0.25 * st.lamp), stem = Color.mix('#3d6b3a', K.wall, 0.4);
      for (const [dx, lenK, ph] of [[0, 1, 0], [u * 3.2, 0.72, 1.7], [-u * 1.2, 0.5, 3.1]]) {
        const sway = Math.sin(t * 0.5 + ph) * u * 0.6, n = Math.round(7 * lenK) + 2, pts = [];
        for (let i = 0; i <= n; i++) { const f = i / n; pts.push([x0 + dx + Math.sin(f * 2.4 + ph) * u * 1.4 + sway * f * f, y0 + len * lenK * f]); }
        c.strokeStyle = stem; c.lineWidth = Math.max(0.8, u * 0.3); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
        pts.forEach(([x, y], i) => {
          if (!i) return;
          const side = i % 2 ? 1 : -1, r = u * (1.5 - 0.5 * i / n), a = side * 0.9 + 1.57;
          c.save(); c.translate(x, y); c.rotate(a - 1.57 + side * 0.35);
          c.fillStyle = side > 0 ? leafLit : leaf; c.beginPath(); c.moveTo(0, 0);
          c.bezierCurveTo(r * 1.1 * side, -r * 0.2, r * 1.3 * side, r * 1.1, 0, r * 1.7); c.bezierCurveTo(-r * 0.4 * side, r * 1.0, -r * 0.3 * side, r * 0.3, 0, 0); c.fill();
          c.restore();
        });
      }
    }
    /* ---------- the whole scene, in layers: outside (behind the glass) → drops on the glass → room → cat → digits' hush. Only what moves is redrawn ---------- */
    /** st: { s, lamp, filament, marks, t, cat, scrim, simple } */
    const layer = () => { const cv = document.createElement('canvas'); return { cv, c: cv.getContext('2d'), k: '' }; };
    const outside = layer(), cats = new Map(), room = layer(), veil = layer();
    const fit = (l, w, h, d) => { const W = Math.max(1, Math.ceil(w * d)), H = Math.max(1, Math.ceil(h * d)); if (l.cv.width !== W || l.cv.height !== H) { l.cv.width = W; l.cv.height = H; } l.c.setTransform(d, 0, 0, d, 0, 0); l.c.clearRect(0, 0, w, h); return l.c; };
    let CITY = null, cityKey = '';
    function city(L) {                                                   // two rows of buildings; each window knows when it goes dark
      const k = [L.gw | 0, L.gh | 0].join(); if (k === cityKey) return CITY; cityKey = k; CITY = [];
      for (const [row, lo, hi, w0] of [[0, 0.16, 0.2, 6], [1, 0.06, 0.17, 7]]) for (let x = -L.u * 2, i = 0; x < L.gw; i++) {
        const id = i + row * 100, w = L.u * (w0 + 7 * rnd(id, 51)), h = L.gh * (lo + hi * rnd(id, 52)), win = [], cw = L.u * 1.7, ch = L.u * 2.3;
        for (let a = 0; (a + 1) * cw < w - L.u * 0.6; a++) for (let b = 0; (b + 1) * ch < h - L.u; b++) if (rnd(id * 37 + a * 7 + b, 53) > 0.52) win.push([x + L.u * 0.8 + a * cw, L.gh - h + L.u * 1.2 + b * ch, rnd(id * 41 + a * 11 + b, 54), rnd(id * 43 + a + b * 5, 55)]);
        CITY.push({ row, x, w, h, win, top: rnd(id, 56) }); x += w + L.u * (row ? 0.4 : 1.6);
      }
      return CITY;
    }
    function drawOutside(L, st, d) {                                      // the night beyond the glass, in window coordinates
      const c = fit(outside, L.gw, L.gh, d), K = col, u = L.u, gw = L.gw, gh = L.gh, t = st.t;
      let g = c.createLinearGradient(0, 0, 0, gh); g.addColorStop(0, K.sky1); g.addColorStop(1, K.sky2); c.fillStyle = g; c.fillRect(0, 0, gw, gh);
      c.save(); c.translate(-L.winL, -L.winT);
      const M = moonAt(L, st.s), stepS = Math.max(0.012, u * 2.6 / Math.max(1, gw));
      c.fillStyle = rgba(K.moon, 0.2);                                    // the way still to go: a faint dotted arc, with a star at each switch
      for (let s = st.s + stepS * 1.8; s < 1; s += stepS) { const p = moonAt(L, s); c.beginPath(); c.arc(p.x, p.y, Math.max(0.7, u * 0.28), 0, 6.2832); c.fill(); }
      c.fillStyle = rgba(K.moon, 0.75);
      for (const m of st.marks) { if (m <= st.s) continue; const p = moonAt(L, m), r = Math.max(2.5, u * 1.2); c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r; c.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr); } c.closePath(); c.fill(); }
      drawMoon(c, M, K, true); c.restore();
      const mx = M.x - L.winL, my = M.y - L.winT;
      for (let i = 0; i < 6; i++) {                                        // clouds, edged with moonlight as they pass it
        const span = gw * 1.8, x = -gw * 0.4 + ((rnd(i, 41) * span + t * u * (0.5 + 0.3 * rnd(i, 43))) % span), y = gh * (0.08 + 0.09 * i), rw = u * (15 + 14 * rnd(i, 42)), near = Math.max(0, 1 - Math.hypot(x - mx, (y - my) * 2) / (u * 34));
        for (let j = 0; j < 4; j++) {
          const jx = x + (rnd(i * 5 + j, 44) - 0.5) * rw * 1.7, jy = y + (rnd(i * 5 + j, 45) - 0.5) * u * 4.5, r = rw * (0.5 + 0.4 * rnd(i * 5 + j, 46));
          c.save(); c.translate(jx, jy); c.scale(1, 0.3); g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, rgba(Color.mix(K.sky2, K.moon, 0.16 + 0.34 * near), 0.26)); g.addColorStop(1, rgba(K.sky2, 0));
          c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fill(); c.restore();
        }
      }
      for (const b of city(L)) {                                          // the city goes to sleep, window by window, as time passes
        const base = b.row ? Color.mix(K.sky1, '#000000', 0.42) : Color.mix(K.sky1, K.sky2, 0.55); g = c.createLinearGradient(0, gh - b.h, 0, gh); g.addColorStop(0, base); g.addColorStop(1, Color.mix(base, K.sky2, 0.45));
        c.fillStyle = g; c.fillRect(b.x, gh - b.h, b.w, b.h);
        if (b.top > 0.72) { const ax = b.x + b.w * 0.6, ay = gh - b.h - u * 5; c.fillRect(ax, ay, Math.max(0.8, u * 0.3), u * 5); if (Math.sin(t * 1.6 + b.x) > 0) { c.fillStyle = rgba('#ff6a5a', 0.9); c.beginPath(); c.arc(ax + u * 0.15, ay, u * 0.5, 0, 6.2832); c.fill(); } }
        else if (b.top > 0.55) c.fillRect(b.x + b.w * 0.2, gh - b.h - u * 1.6, b.w * 0.4, u * 1.7);
        for (const [x, y, off, hue] of b.win) { const a = Math.max(0, Math.min(1, (1 - off * 0.94 - st.s) * 25)); if (a <= 0) continue; c.fillStyle = rgba(hue > 0.8 ? K.bokeh2 : K.bokeh1, a * (b.row ? 0.85 : 0.45)); c.fillRect(x, y, Math.max(0.8, u * 0.85), Math.max(0.9, u * 1.15)); }
      }
      for (let i = 0; i < 7; i++) {                                        // out-of-focus street lights
        const x = gw * (0.05 + 0.9 * rnd(i, 61)), y = gh * (0.84 + 0.12 * rnd(i, 62)), r = u * (2 + 2.8 * rnd(i, 63)), a = 0.2 + 0.07 * Math.sin(t * 0.6 + i * 1.7), hue = rnd(i, 64) > 0.35 ? K.bokeh1 : K.bokeh2;
        g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(hue, a)); g.addColorStop(0.75, rgba(hue, a * 0.8)); g.addColorStop(1, rgba(hue, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
      }
    }
    function drawRoom(L, st, dpr) {                                       // everything indoors that holds still, with a hole where the glass is
      const c = fit(room, L.W, L.H, dpr), K = col, { u, W, H } = L, gx = L.winL, gy = L.winT, gw = L.gw, gh = L.gh, fw = L.fw; let g;
      c.fillStyle = K.wall; c.beginPath(); c.rect(0, 0, W, H); c.rect(gx, gy, gw, gh); c.fill('evenodd');
      if (st.lamp > 0.01) { const G = lampGeom(L), rx = G.mouth[0] - u * 3, ry = G.mouth[1] - u * 4; c.save(); c.beginPath(); c.rect(gx, gy, gw, gh); c.clip(); g = c.createRadialGradient(rx, ry, 0, rx, ry, u * 9); g.addColorStop(0, rgba(K.lamp, 0.16 * st.lamp)); g.addColorStop(1, rgba(K.lamp, 0)); c.fillStyle = g; c.fillRect(gx, gy, gw, gh); c.restore(); }
      g = c.createLinearGradient(gx, gy, gx + gw * 0.6, gy + gh); g.addColorStop(0, rgba('#ffffff', 0.05)); g.addColorStop(0.5, rgba('#ffffff', 0)); g.addColorStop(1, rgba('#ffffff', 0.02)); c.fillStyle = g; c.fillRect(gx, gy, gw, gh);
      g = c.createLinearGradient(0, gy, 0, gy + u * 5); g.addColorStop(0, rgba('#000000', 0.35)); g.addColorStop(1, rgba('#000000', 0)); c.fillStyle = g; c.fillRect(gx, gy, gw, u * 5);
      // the window frame and the sill
      c.fillStyle = K.frame;
      c.fillRect(gx - fw, gy - fw, gw + fw * 2, fw); c.fillRect(gx - fw, gy, fw, gh); c.fillRect(gx + gw, gy, fw, gh);
      c.fillStyle = rgba('#ffffff', 0.06); c.fillRect(gx - fw, gy - fw, gw + fw * 2, Math.max(1, fw * 0.25));
      c.fillStyle = rgba('#000000', 0.3); c.fillRect(gx, gy, Math.max(1, fw * 0.3), gh); c.fillRect(gx + gw - Math.max(1, fw * 0.3), gy, Math.max(1, fw * 0.3), gh);
      // curtains either side of the window (the right one catches the lamplight), on a thin rod
      const cwid = Math.min((gx - fw) * 0.9, gw * 0.14);
      if (cwid > u * 3) {
        for (const d of [-1, 1]) {
          const x0 = d < 0 ? gx - fw - cwid * 0.6 : gx + gw + fw - cwid * 0.4, y0 = gy - fw - u * 2.2, y1 = L.ledge;
          const base = Color.mix(K.wall, d > 0 ? K.lamp : K.moon, d > 0 ? 0.1 + 0.1 * st.lamp : 0.08);
          const cg = c.createLinearGradient(x0, 0, x0 + cwid, 0);
          for (let i = 0; i <= 8; i++) { const f = i / 8; cg.addColorStop(f, Color.mix(base, '#000000', 0.1 + 0.3 * (0.5 + 0.5 * Math.cos(f * Math.PI * 5 + (d > 0 ? 0.6 : 0))))); }
          c.fillStyle = cg; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + cwid, y0);
          c.bezierCurveTo(x0 + cwid * 1.02, y0 + (y1 - y0) * 0.5, x0 + cwid * (d < 0 ? 0.86 : 1.04), y1 - u * 4, x0 + cwid * (d < 0 ? 0.9 : 1.02), y1);
          c.lineTo(x0 + cwid * (d < 0 ? -0.02 : 0.1), y1); c.bezierCurveTo(x0 - cwid * 0.04, y1 - u * 6, x0 + cwid * 0.02, y0 + (y1 - y0) * 0.4, x0, y0); c.closePath(); c.fill();
        }
        c.fillStyle = Color.mix(K.frame, '#000000', 0.2); c.fillRect(gx - fw - cwid * 0.75, gy - fw - u * 3, gw + (fw + cwid * 0.75) * 2, Math.max(1.5, u * 0.8));
      }
      const sy = L.sillY, lx = lampGeom(L).land[0];
      c.fillStyle = Color.mix(K.sill, '#ffffff', 0.06); c.fillRect(gx - fw * 1.6, L.winB, gw + fw * 3.2, L.ledge - L.winB);   // the window sill
      c.fillStyle = rgba('#000000', 0.25); c.fillRect(gx - fw * 1.6, L.ledge - Math.max(1, u * 0.35), gw + fw * 3.2, Math.max(1, u * 0.35));
      {
        const dL = L.dL, dR = L.dR, back = u * 3, top = L.ledge, front = L.deskY, fe = L.fe, wood = K.sill;
        g = c.createLinearGradient(0, front, 0, H); g.addColorStop(0, rgba('#000000', 0.45)); g.addColorStop(1, rgba('#000000', 0.2));   // the shadow under the desk
        c.fillStyle = g; c.fillRect(dL, front + fe, dR - dL, H - front - fe);
        c.fillStyle = Color.mix(wood, '#000000', 0.62);                     // legs
        for (const lxp of [dL + u * 1.5, dR - u * 4.3]) c.fillRect(lxp, front + fe, u * 2.8, H - front - fe);
        const topPath = () => { c.beginPath(); c.moveTo(dL + back, top); c.lineTo(dR - back, top); c.lineTo(dR, front); c.lineTo(dL, front); c.closePath(); };
        g = c.createLinearGradient(0, top, 0, front); g.addColorStop(0, Color.mix(wood, '#000000', 0.48)); g.addColorStop(1, Color.mix(wood, '#000000', 0.3));
        c.fillStyle = g; topPath(); c.fill();
        c.save(); topPath(); c.clip();                                     // wood grain: long wavy lines, a few lighter streaks, a knot
        c.lineWidth = Math.max(0.7, u * 0.28);
        for (let i = 0; i < 9; i++) {
          const y = top + (front - top) * (0.08 + 0.1 * i + 0.03 * rnd(i, 91)), amp = u * (0.5 + 0.6 * rnd(i, 92));
          c.strokeStyle = i % 3 === 1 ? rgba('#ffffff', 0.07) : rgba('#000000', 0.24);
          c.beginPath(); c.moveTo(dL, y); c.bezierCurveTo(W * (0.25 + 0.1 * rnd(i, 93)), y - amp, W * (0.6 + 0.1 * rnd(i, 94)), y + amp, dR, y - amp * 0.4); c.stroke();
        }
        const kx = W * 0.42, ky = top + (front - top) * 0.62;
        c.strokeStyle = rgba('#000000', 0.22);
        for (let r = 1; r <= 3; r++) { c.beginPath(); c.ellipse(kx, ky, u * 1.3 * r, u * 0.45 * r, 0, 0, 6.2832); c.stroke(); }
        if (st.lamp > 0.01) {
          g = c.createRadialGradient(lx, sy, 0, lx, sy, W * 0.42); g.addColorStop(0, rgba(K.lamp, 0.3 * st.lamp)); g.addColorStop(1, rgba(K.lamp, 0));
          c.fillStyle = g; c.fillRect(dL, top, dR - dL, front - top);
        }
        c.restore();
        c.fillStyle = Color.mix(wood, '#000000', 0.5); c.fillRect(dL, front, dR - dL, fe);                  // the thin front edge…
        c.fillStyle = rgba(K.lamp, 0.14 * st.lamp + 0.05); c.fillRect(dL, front, dR - dL, Math.max(1, u * 0.35));   // …catching a line of light
      }
      drawLampLight(c, L, st);
      drawDesk(c, L, { ...st, simple: true }, 0);
      drawLampCone(c, L, st);
      if (st.lamp < 1) {                                                  // with the lamp off, the room falls into moonlit dark (the glass stays lit)
        c.fillStyle = rgba(K.night, 0.5 * (1 - st.lamp)); c.beginPath(); c.rect(0, 0, W, H); c.rect(gx, gy, gw, gh); c.fill('evenodd');
        c.fillStyle = rgba(K.night, 0.18 * (1 - st.lamp)); c.fillRect(gx, gy, gw, gh);
      }
    }
    function drawVeil(L, st, dpr) {                                       // the hush behind the digits, a vignette and film grain
      const c = fit(veil, L.W, L.H, dpr), K = col, { W, H } = L; let g;
      if (st.scrim) { const { x, y, w, h } = st.scrim; c.save(); c.translate(x + w / 2, y + h / 2); c.scale(1, h / w); g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.62); g.addColorStop(0, rgba(K.night, 0.56)); g.addColorStop(0.6, rgba(K.night, 0.34)); g.addColorStop(1, rgba(K.night, 0)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * 0.62, 0, 6.2832); c.fill(); c.restore(); }
      g = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.max(W, H) * 0.78); g.addColorStop(0, rgba('#000000', 0)); g.addColorStop(1, rgba('#000000', 0.42)); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.07; c.fillStyle = c.createPattern(grainTile(), 'repeat'); c.fillRect(0, 0, W * dpr, H * dpr); c.restore();
    }
    /** a small face, placed from the head's own outline so it follows every pose: whiskers, and an eye that only shows once it opens at the end */
    function drawFace(c, P, x, y, k, st) {
      const n = P.pts[0], e = P.pts[7], f = P.pts[1], at = (a, b, d) => [x + (n[0] * a + e[0] * b + f[0] * d) * k, y + (n[1] * a + e[1] * b + f[1] * d) * k], wake = st.wake, K = col;
      const [ex, ey] = at(0.42, 0.3, 0.28), [wx, wy] = at(0.8, 0.2, 0), pale = Color.mix(K.cat, K.moon, 0.62), r = k * 0.62;
      c.lineCap = 'round'; c.strokeStyle = rgba(pale, 0.6); c.lineWidth = Math.max(0.5, k * 0.09);
      for (const [a, l] of [[0.12, 3.1], [0.36, 2.8], [-0.12, 2.9]]) { c.beginPath(); c.moveTo(wx + k * 0.2, wy + a * k); c.quadraticCurveTo(wx + l * 0.55 * k, wy + (a - 0.12) * k, wx + l * k, wy + (a * 2.6 + 0.25) * k); c.stroke(); }
      if (wake > 0.02) { const o = wake; c.fillStyle = K.eye; c.beginPath(); c.ellipse(ex, ey, r * 0.9, r * 0.8 * o, 0, 0, 6.2832); c.fill(); c.fillStyle = '#0c0a08'; c.beginPath(); c.ellipse(ex + r * 0.2, ey, r * 0.38, r * 0.74 * o, 0, 0, 6.2832); c.fill(); c.fillStyle = rgba('#ffffff', 0.9); c.beginPath(); c.arc(ex + r * 0.38, ey - r * 0.3 * o, r * 0.16, 0, 6.2832); c.fill(); }
    }
    const once = (l, k, f) => { if (l.k !== k) { l.k = k; f(); } };
    const pulse = (t, per, at, len) => { const p = ((t + at) % per) / len; return p < 1 ? Math.sin(p * Math.PI) ** 2 : 0; };
    function scene(c, W, H, st, dpr) {
      if (st.simple) { drawMiniMoon(c, W, H, st); return; }
      const K = col, L = layout(W, H), u = L.u, gx = L.winL, gy = L.winT, gw = L.gw, gh = L.gh, t = reduceMotion ? 0 : st.t, od = Math.min(dpr, 1.5), base = [W, H, dpr, K.sky1, K.cat, K.phase].join('|');
      once(outside, [base, st.s.toFixed(3), st.marks.join(), Math.floor(t * 12)].join('|'), () => drawOutside(L, { ...st, t }, od));
      c.save(); c.beginPath(); c.rect(gx, gy, gw, gh); c.clip();
      c.drawImage(outside.cv, gx, gy, gw, gh);
      const wetness = 1 - (st.dry || 0);                                  // the rain lets up after zero
      // rain falling outside: two depths, slightly wind-blown
      const fall = reduceMotion ? 0 : t;
      c.lineCap = 'round';
      for (const [n, len, speed, a, lw, seed] of [[70, 4, 1.7, 0.1, 0.7, 71], [28, 9, 2.4, 0.16, 1, 72]]) {
        c.strokeStyle = rgba(Color.mix(K.moon, K.sky2, 0.45), a * wetness); c.lineWidth = Math.max(0.6, lw * u * 0.3); c.beginPath();
        for (let i = 0; i < n; i++) {
          const l = u * len * (0.7 + 0.6 * rnd(i, seed + 3)), y = gy - l + ((rnd(i, seed) * (gh + l) + fall * gh * speed * (0.8 + 0.4 * rnd(i, seed + 1))) % (gh + l));
          const x = gx + rnd(i, seed + 2) * gw + (y - gy) * 0.1;
          c.moveTo(x, y); c.lineTo(x + l * 0.12, y + l);
        }
        c.stroke();
      }
      // condensation fogging the bottom of the pane
      let g = c.createLinearGradient(0, gy + gh * 0.78, 0, gy + gh); g.addColorStop(0, rgba(K.moon, 0)); g.addColorStop(1, rgba(K.moon, 0.08));
      c.fillStyle = g; c.fillRect(gx, gy + gh * 0.78, gw, gh * 0.22);
      // the glass: beaded droplets, and a few that slide down leaving a trail
      c.drawImage(glassLayer(L, dpr, false), gx, gy, gw, gh);
      {
        for (let i = 0; i < 7; i++) {
          const sp = gh * (0.05 + 0.07 * rnd(i, 81)), tt = fall + 0.45 * Math.sin(fall * 1.3 + i * 2.3) / 1.3;
          const y = gy - u * 4 + ((rnd(i, 82) * gh * 1.3 + tt * sp) % (gh * 1.3)), x = gx + gw * (0.04 + 0.92 * rnd(i, 83)) + Math.sin(y * 0.05 + i) * u * 0.5;
          const r = u * (0.55 + 0.35 * rnd(i, 84)), trail = u * (8 + 10 * rnd(i, 85));
          g = c.createLinearGradient(0, y - trail, 0, y); g.addColorStop(0, rgba(K.moon, 0)); g.addColorStop(1, rgba(K.moon, 0.2));
          c.strokeStyle = g; c.lineWidth = r * 0.55; c.beginPath(); c.moveTo(x - Math.sin((y - trail) * 0.05 + i) * u * 0.2, y - trail); c.lineTo(x, y - r); c.stroke();
          c.fillStyle = rgba(K.night, 0.35); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
          c.strokeStyle = rgba(K.moon, 0.38); c.lineWidth = r * 0.4; c.beginPath(); c.arc(x, y + r * 0.1, r * 0.7, 0.3, Math.PI - 0.3); c.stroke();
          c.fillStyle = rgba('#ffffff', 0.6); c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, 6.2832); c.fill();
        }
      }
      c.restore();
      once(room, [base, st.lamp].join('|'), () => drawRoom(L, st, dpr));
      c.drawImage(room.cv, 0, 0, W, H);
      const M = moonAt(L, st.s), sy = L.sillY;                            // moonlight through the glass, onto the desk
      c.save(); c.translate(0, sy); c.scale(1, 0.15); g = c.createRadialGradient(M.x, 0, 0, M.x, 0, u * 18); g.addColorStop(0, rgba(K.moon, 0.1)); g.addColorStop(1, rgba(K.moon, 0)); c.fillStyle = g; c.beginPath(); c.arc(M.x, 0, u * 18, 0, 6.2832); c.fill(); c.restore();
      drawVine(c, L, st, t);
      const G = lampGeom(L), o = L.o, mugX = G.land[0] - o * 10.5, mugY = sy - o * 4.8;   // steam that curls and thins; the tea cools as time passes
      for (let i = 0; i < 14; i++) { const p = (t * 0.13 + i / 14) % 1, x = mugX + Math.sin(p * 5 + t * 0.5 + (i % 2) * 2.4) * o * 1.9 * p, y = mugY - p * o * 13, r = o * (0.5 + 2.1 * p), a = Math.sin(p * Math.PI) * 0.15 * (1 - 0.7 * st.s); g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba('#fff3e2', a)); g.addColorStop(1, rgba('#fff3e2', 0)); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      if (st.lamp > 0.01) for (let i = 0; i < 16; i++) {                   // dust floating through the lamplight
        const p = rnd(i, 111), w = (rnd(i, 112) - 0.5) * 2 * (0.6 + p), x = G.mouth[0] + (G.land[0] - G.mouth[0]) * p + w * o * 3.6 + Math.sin(t * 0.3 + i) * o, y = G.mouth[1] + (G.land[1] - G.mouth[1] - o * 4) * p + Math.cos(t * 0.23 + i * 2) * o * 0.9;
        c.fillStyle = rgba(K.lamp, 0.5 * st.lamp * (0.35 + 0.65 * Math.sin(t * 0.7 + i * 1.9) ** 2)); c.beginPath(); c.arc(x, y, Math.max(0.5, o * 0.16), 0, 6.2832); c.fill();
      }
      if (st.filament > 0.01) { const b = G.at(5.6); g = c.createRadialGradient(b[0], b[1], 0, b[0], b[1], o * 3.6); g.addColorStop(0, rgba('#ffd9a8', 0.5 * st.filament)); g.addColorStop(1, rgba('#ff8a3c', 0)); c.fillStyle = g; c.beginPath(); c.arc(b[0], b[1], o * 3.6, 0, 6.2832); c.fill(); }
      const A = catAt(L), k = A.k, bw = k * 40, bh = k * 27, P = st.cat;    // the cat, redrawn only when it moves
      const ck = [base, st.lamp, P.pts[0].join(), P.pts[6].join(), P.pts[10][1].toFixed(2), P.tail[5].toFixed(2), Math.round(st.wake * 12)].join('|');
      let cat = cats.get(ck);                                             // each breath is the same few pictures, so keep them
      if (!cat) { if (cats.size > 48) cats.clear(); cat = layer(); cats.set(ck, cat); const cc = fit(cat, bw, bh, dpr); drawCat(cc, { ...L, W: bw, H: bh, cat: { k, x: k * 20, y: k * 24 } }, st, dpr); drawFace(cc, P, k * 20, k * 24, k, st); }
      c.drawImage(cat.cv, A.x - k * 20, A.y - k * 24, bw, bh);
      once(veil, [base, st.scrim && [st.scrim.x | 0, st.scrim.y | 0, st.scrim.w | 0].join()].join('|'), () => drawVeil(L, st, dpr));
      c.drawImage(veil.cv, 0, 0, W, H);
    }
    function shareFor(v, now) {
      let s = v.share(edgeFor(v));
      if (lastShare == null) lastShare = s;
      if (kick) { tween = { offset: lastShare - s, start: now, dur: 450 }; kick = false; }
      else if (!reduceMotion && !v.running && !v.finished && !tween && Math.abs(s - lastShare) > 0.04) tween = { offset: lastShare - s, start: now, dur: 1100 };   // reset: the moon glides back
      if (tween) { const p = Math.min(1, (now - tween.start) / tween.dur), e = 1 - Math.pow(1 - p, 3); s = Math.max(0, Math.min(1, s + tween.offset * (1 - e))); if (p >= 1) tween = null; }
      return (lastShare = s);
    }
    function lampFor(v, now) {                                            // on until zero; then a click off and a fading filament
      if (!v.finished) { offAt = 0; return [1, 0]; }
      const since = offAt ? now - offAt : 9999;
      return [since < 70 ? 1 : 0, since < 70 ? 0 : Math.max(0, 1 - (since - 70) / 800)];
    }
    return {
      invalidate() { col = null; key = ''; miniKey = ''; for (const g in glasses) glasses[g].k = ''; cats.clear(); for (const l of [outside, room, veil]) l.k = ''; },
      onAdjust() { if (!reduceMotion) kick = true; },
      onFinish() { offAt = performance.now(); },
      draw(v) {
        const sz = fitCanvas(main, v.win);
        if (!sz) return;
        if (!col) col = colors();
        const now = performance.now(), s = shareFor(v, now), [lamp, filament] = lampFor(v, now), since = offAt && v.finished && !reduceMotion ? (now - offAt) / 1000 : v.finished ? 99 : 0, dry = smooth((since - 1.5) / 7), t = v.elapsed / 1000 + (since < 9 ? since - since * since / 18 : since < 99 ? 4.5 : 0);
        const cat = catPose(v, now, t);
        const st = { s, lamp, filament, marks: v.switchShares(), t, cat, dry, wake: v.finished ? smooth((since - 5.2) / 1.1) : 0, simple: false, scrim: null };
        const wr = main.getBoundingClientRect(), cr = clock.getBoundingClientRect(), cs = getComputedStyle(clock), fs = parseFloat(cs.fontSize) || 40;
        const c = main.getContext('2d');
        c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const tw = c.measureText(clock.value).width + fs * 0.9, th = Math.min(cr.height, fs * 1.1);
        st.scrim = { x: cr.left - wr.left + (cr.width - tw) / 2, y: cr.top - wr.top + (cr.height - th) / 2, w: tw, h: th };
        const k = [sz.W, sz.H, sz.dpr, s.toFixed(4), st.marks.join(','), lamp, filament.toFixed(2), reduceMotion ? 0 : t.toFixed(3),
          cat.pts[0].join(), cat.pts[10][1].toFixed(2), cat.tail[4].toFixed(2), v.fin ? v.rem : '', Math.round(st.scrim.x), Math.round(st.scrim.w), Math.round(st.scrim.y)].join('|');
        if (k === key) return;
        key = k;
        c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st, sz.dpr);
      },
      drawMini(v) {
        const sz = fitCanvas(mini, v.win);
        if (!sz) return;
        if (!col) col = colors();
        kick = false;
        const [lamp] = lampFor(v, performance.now());
        const st = { s: v.share(edgeFor(v)), lamp, filament: 0, marks: [], t: 0, cat: null, simple: true, scrim: null };
        const k = [sz.W, sz.H, sz.dpr, st.s.toFixed(3), lamp].join('|');
        if (k === miniKey) return;
        miniKey = k;
        const c = mini.getContext('2d'); c.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0); c.clearRect(0, 0, sz.W, sz.H);
        scene(c, sz.W, sz.H, st, sz.dpr);
      },
    };
  }

  const list = [
    { id: 'basic', label: 'Basic',
      colors: { defaults: BASIC, tokens: basicTokens, presets: BASIC_PRESETS, swatch: c => [c.panel, c.accent], fields: [
        { key: 'bg', label: 'Background' }, { key: 'panel', label: 'Panel' }, { key: 'digits', label: 'Digits' },
        { key: 'accent', label: 'Progress / accent' }, { key: 'urgent', label: 'Urgency' }] },
      palettes: null, font: true,
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',
      banners: { oneMin: '1 min mark', turn: n => `Turn ${n}` },
      confetti: { shape: 'ribbon', colors: t => [t('--primary'), t('--chip-line'), t('--accent'), t('--urgent'), t('--ink')] },
      renderer: FrameRenderer() },
    { id: '8bit', label: '8-bit', steppedFinal: true,
      colors: null, font: false,
      palettes: [{ id: 'ocean', label: 'Ocean', swatch: ['#1d4f63', '#bdeee8', '#5fd0c6'] }, { id: 'teal', label: 'Teal', swatch: ['#115e6e', '#C7DEE0', '#b5cd34'] }, { id: 'bright', label: 'Bright', swatch: ['#fbf8f1', '#e0262f', '#2b7fff'] },
                 { id: 'warm', label: 'Warm', swatch: ['#e4b782', '#2f8d98', '#c8553d'] }],
      music: { set: 'chip', first: 'arcade' }, tempo: 'follow', cues: 'chip',
      banners: { oneMin: 'Under 1 min', turn: n => `Turn ${n}!` },
      confetti: { shape: 'pixel', colors: t => [t('--a1'), t('--a2'), t('--a1'), t('--a2'), t('--a4')] },
      renderer: BlocksRenderer() },
    { id: 'sand', label: 'Sand Timer',
      colors: { defaults: SAND, tokens: sandTokens, presets: SAND_PRESETS, swatch: c => [c.sand, c.bg], fields: [{ key: 'sand', label: 'Sand' }, { key: 'bg', label: 'Background' }] },
      palettes: null, font: true,
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',
      banners: { oneMin: '1 min mark', turn: n => `Turn ${n}` },
      confetti: { shape: 'grain', colors: t => [t('--sand'), t('--primary'), t('--sand'), t('--urgent'), t('--ink')] },
      renderer: SandRenderer() },
    { id: 'synth', label: 'Synthwave',
      colors: null, font: false,
      palettes: Object.entries({ sunset: 'Sunset', outrun: 'Outrun', vapor: 'Vapor' }).map(([id, label]) => ({ id, label, swatch: [SYNTH[id].sky2, SYNTH[id].sun[1], SYNTH[id].grid] })),
      paletteTokens: synthTokens,
      music: { set: 'synth', first: 'nightdrive' }, tempo: 'follow', cues: 'chip',   // a sibling to 8-bit: its "level up" + fanfare cues suit the synths
      banners: { oneMin: '1 min mark', turn: n => `Turn ${n}` },
      confetti: { shape: 'spark', colors: t => [t('--syn-neon'), t('--syn-cyan'), t('--syn-sun1'), t('--syn-sun2'), '#ffffff'] },
      renderer: SynthRenderer() },
    { id: 'sunrise', label: 'Sunrise', steppedFinal: true,
      colors: null, font: false,
      palettes: Object.entries({ spring: 'Spring', autumn: 'Autumn', winter: 'Winter' }).map(([id, label]) => ({ id, label, swatch: [SUNRISE[id].day[0], SUNRISE[id].sun[1], SUNRISE[id].hills[2]] })),
      paletteTokens: sunriseTokens,
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',   // gentle: the calm songs and the soft bell cues
      banners: { oneMin: '1 minute left', turn: n => `Turn ${n}` },
      confetti: { shape: 'ribbon', colors: t => [t('--primary'), t('--accent'), t('--urgent'), '#ff9ec4', '#8fd3ff'] },
      renderer: SunriseRenderer() },
    { id: 'wedge', label: 'Wedge',
      colors: { defaults: WEDGE, tokens: wedgeTokens, presets: WEDGE_PRESETS, swatch: c => [c.wedge, c.bg], fields: [{ key: 'wedge', label: 'Wedge' }, { key: 'bg', label: 'Background' }] },
      palettes: null, font: true,
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',
      banners: { oneMin: '1 min left', turn: n => `Turn ${n}` },
      confetti: { shape: 'ribbon', colors: t => [t('--wd-wedge'), t('--urgent'), t('--ink'), t('--wd-face'), t('--wd-wedge')] },
      renderer: WedgeRenderer() },
    { id: 'gameshow', label: 'Game Show', steppedFinal: true,
      colors: null, font: false,
      palettes: Object.entries({ primetime: 'Prime Time', daytime: 'Daytime', champion: 'Champion' }).map(([id, label]) => ({ id, label, swatch: [SHOW[id].panel, SHOW[id].trim, SHOW[id].bulbOn] })),
      paletteTokens: showTokens,
      music: { set: 'show', first: 'spotlight' }, tempo: 'follow', cues: 'show',   // studio-band songs that build near the end; bells + a brass "ta-da"
      banners: { oneMin: '1 minute to go!', turn: n => `Turn ${n}!` },
      confetti: { shape: 'none', colors: () => [] },                                 // no burst: the renderer drops ribbons behind the digits instead
      renderer: MarqueeRenderer() },
    { id: 'grow', label: 'Grow',
      colors: null, font: false,
      palettes: Object.entries({ sunflower: 'Sunflower', tulip: 'Tulip', daisy: 'Daisy', rose: 'Rose' }).map(([id, label]) => ({ id, label, swatch: [FLOWERS[id].petals, FLOWERS[id].center, GROW_BASE.leaf] })),
      paletteTokens: growTokens,
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',   // gentle: the calm songs and the soft bell cues
      banners: { oneMin: 'Almost there! 1 minute', turn: n => `Turn ${n}` },
      confetti: { shape: 'petal', colors: t => [t('--urgent'), t('--gr-hl'), t('--primary'), '#62b04a', t('--urgent')] },
      renderer: GrowRenderer() },
    { id: 'scifi', label: 'Sci-Fi',
      colors: null, font: false,
      palettes: Object.entries({ cyan: 'Cyan', amber: 'Amber', mint: 'Mint' }).map(([id, label]) => ({ id, label, swatch: [HOLO[id].panel, HOLO[id].hi, HOLO[id].ice] })),
      paletteTokens: holoTokens,
      music: { set: 'ambient', first: 'deepspace' }, tempo: 'steady', cues: 'hud',   // deep ambient drones that never speed up; soft interface tones
      banners: { oneMin: '1 min remaining', turn: n => `Turn ${n}` },
      confetti: { shape: 'none', colors: () => [] },                                 // no burst: the ring itself breaks into dust
      renderer: HoloRenderer() },
    { id: 'rain', label: 'Cozy Rain',
      colors: null, font: false,
      palettes: Object.entries({ midnight: 'Midnight', lavender: 'Lavender', moss: 'Moss' }).map(([id, label]) => ({ id, label, swatch: [RAIN[id].sky2, RAIN[id].lamp, RAIN[id].shade] })),
      paletteTokens: rainTokens,
      option: { label: 'Moon', cssVar: 'rn-phase', default: 'full',
                items: [{ id: 'crescent', label: 'Crescent' }, { id: 'half', label: 'Half' }, { id: 'gibbous', label: 'Gibbous' }, { id: 'full', label: 'Full' }] },
      music: { set: 'calm', first: 'lofi' }, tempo: 'steady', cues: 'default',     // reuses the lo-fi set
      banners: { oneMin: '1 min left', turn: n => `Turn ${n}` },
      confetti: { shape: 'none', colors: () => [] },                                 // no confetti: the lamp clicking off is the moment
      renderer: RainRenderer() },
  ];
  const byId = Object.fromEntries(list.map(t => [t.id, t]));
  const setOf = trackDef => trackDef.set || (trackDef.retroOnly ? 'chip' : 'calm');
  // steady themes must only offer tracks that never change tempo
  list.filter(t => t.tempo === 'steady').forEach(t => console.assert(Tracks.list.filter(d => setOf(d) === t.music.set).every(d => !d.tempoFollow), `${t.id}: tempo`));

  /* ---------- settings: defaults, cleaning, and the resolved look ---------- */
  function defaults() {
    return { v: 2, theme: 'basic', font: 'figtree',
             pals: Object.fromEntries(list.filter(t => t.palettes).map(t => [t.id, t.palettes[0].id])),
             colors: Object.fromEntries(list.filter(t => t.colors).map(t => [t.id, { ...t.colors.defaults }])),
             opts: Object.fromEntries(list.filter(t => t.option).map(t => [t.id, t.option.default])) };
  }
  function clean(raw) {
    const s = defaults();
    if (!raw || typeof raw !== 'object') return s;
    if (byId[raw.theme]) s.theme = raw.theme;
    if (FONTS.some(f => f.id === raw.font)) s.font = raw.font;
    const pals = { '8bit': raw.pal, ...(raw.pals || {}) };                // v1 kept the 8-bit palette in `pal`
    for (const t of list) if (t.palettes && t.palettes.some(p => p.id === pals[t.id])) s.pals[t.id] = pals[t.id];
    for (const t of list) if (t.option && raw.opts && t.option.items.some(it => it.id === raw.opts[t.id])) s.opts[t.id] = raw.opts[t.id];
    for (const t of list) if (t.colors && raw.colors && raw.colors[t.id]) {
      for (const f of t.colors.fields) { const n = Color.norm(raw.colors[t.id][f.key]); if (n) s.colors[t.id][f.key] = n; }
    }
    return s;
  }
  function look(t, s) {
    const pal = t.palettes ? s.pals[t.id] || t.palettes[0].id : null;
    const out = t.colors ? t.colors.tokens(s.colors[t.id]) : { vars: t.paletteTokens ? t.paletteTokens(pal) : {}, warnings: [] };
    if (t.option) out.vars[t.option.cssVar] = (s.opts && s.opts[t.id]) || t.option.default;   // e.g. --rn-phase for the renderer
    out.font = (FONTS.find(f => f.id === s.font) || FONTS[0]).stack;
    out.pal = pal && pal !== t.palettes[0].id ? pal : null;              // html[data-pal] (the 8-bit CSS palettes)
    return out;
  }
  return { list: () => list, get: id => byId[id] || byId.basic, setOf, FONTS, Color, defaults, clean, look, reduceMotion };
})();

