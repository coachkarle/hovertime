/* Runs real copies of HoverTime (../index.html) inside the promo page, on a clock the promo controls.
   Each copy ("instance") gets its own settings, its own timer, and a virtual clock: performance.now,
   Date, requestAnimationFrame, setTimeout/setInterval and CSS animations all follow instance.t, so every
   frame is exact. Float is the app's own code: documentPictureInPicture.requestWindow is answered with an
   iframe on the promo stage, and the app moves its timer panel into it exactly as it does in Chrome. */
(() => {
  let SRC = null;
  async function source() {
    if (SRC) return SRC;
    let html = await (await fetch('../index.html')).text();
    // no visit counts from renders
    html = html.replace(/<script data-goatcounter[^>]*><\/script>/, '');
    SRC = html;
    return SRC;
  }

  const insts = [];
  window.__inst = insts;

  function patch(win, I) {
    const realDate = win.Date;
    const base = new realDate(2026, 0, 12, 9, 30, 0).getTime();          // a fixed morning, for anything that shows the clock
    win.performance.now = () => I.t;
    // sharper canvases, since the video zooms in on the Float window
    if (I.opts.dpr) Object.defineProperty(win, 'devicePixelRatio', { get: () => I.opts.dpr, configurable: true });
    class VDate extends realDate {
      constructor(...a) { if (a.length) super(...a); else super(base + I.t); }
      static now() { return base + I.t; }
    }
    win.Date = VDate;
    win.requestAnimationFrame = cb => { const id = ++I.seq; I.raf.push({ id, cb }); return id; };
    win.cancelAnimationFrame = id => { I.raf = I.raf.filter(r => r.id !== id); };
    const add = (cb, ms, rep, args) => {
      const id = ++I.seq; I.timers.set(id, { cb, at: I.t + Math.max(1, +ms || 0), every: rep ? Math.max(1, +ms || 0) : 0, args }); return id;
    };
    win.setTimeout = (cb, ms, ...args) => add(cb, ms, false, args);
    win.setInterval = (cb, ms, ...args) => add(cb, ms, true, args);
    win.clearTimeout = win.clearInterval = id => I.timers.delete(id);
    try { win.Worker = undefined; } catch (e) {}                            // the app falls back to setInterval
  }

  function makeStorage(init) {
    const m = new Map(Object.entries(init));
    return {
      getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
      clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; },
    };
  }

  /** opts: { settings, host: {parent, w, h}, pip: {parent} } */
  async function create(opts) {
    const html = await source();
    const I = { t: 0, seq: 0, raf: [], timers: new Map(), docs: [], pipFrame: null, opts };
    insts.push(I);
    const id = insts.length - 1;
    I.storage = makeStorage({ 'pt-toured': '1', 'pt-settings': JSON.stringify(opts.settings || {}), ...(opts.zoom ? { 'ht-zoom': String(opts.zoom) } : {}) });
    const host = document.createElement('iframe');
    host.className = 'app-host';
    host.style.cssText = `position:absolute;left:0;top:0;width:${opts.host?.w || 1440}px;height:${opts.host?.h || 900}px;border:0;background:transparent`;
    I.host = host;
    // the patch must run before the app's own scripts
    const shim = `<script>parent.__patchApp(window, ${id});<\/script>`;
    host.srcdoc = html.replace('<head>', '<head>' + shim);
    (opts.host?.parent || document.body).appendChild(host);
    await new Promise(r => host.addEventListener('load', r, { once: true }));
    I.win = host.contentWindow; I.doc = host.contentDocument; I.docs.push(I.doc);
    await I.doc.fonts.ready;
    I.ui = I.win.PocketTimer.UI;
    step(I, 0);
    return I;
  }

  window.__patchApp = (win, id) => {
    const I = insts[id];
    patch(win, I);
    Object.defineProperty(win, 'localStorage', { value: I.storage, configurable: true });
    Object.defineProperty(win, 'documentPictureInPicture', { configurable: true, value: {
      requestWindow: async ({ width, height }) => { try {
        const f = document.createElement('iframe');
        f.className = 'pip';
        f.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;border:0;display:block;background:#000`;
        (I.opts.pip?.parent || document.body).appendChild(f);
        const w = f.contentWindow;
        w.document.open(); w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>'); w.document.close();
        patch(w, I);
        I.pipFrame = f; I.pipWin = w; I.docs.push(w.document);
        return w;
      } catch (e) { console.log('requestWindow failed', e.stack); throw e; } },
    } });
  };

  /** advance an instance to local time ms (in small steps so timers and frames run in order) */
  function step(I, ms) {
    const target = Math.max(ms, I.t);
    while (true) {
      let next = null;
      for (const [k, v] of I.timers) if (v.at <= target && (!next || v.at < next[1].at)) next = [k, v];
      if (!next) break;
      const [k, v] = next;
      I.t = Math.max(I.t, v.at);
      if (v.every) v.at += v.every; else I.timers.delete(k);
      try { typeof v.cb === 'function' ? v.cb(...(v.args || [])) : 0; } catch (e) { console.log('timer err', e.message); }
    }
    I.t = target;
    const cbs = I.raf; I.raf = [];
    for (const r of cbs) { try { r.cb(I.t); } catch (e) { console.log('raf err', e.message); } }
    for (const d of I.docs) {
      for (const a of d.getAnimations()) {
        if (a.__st === undefined) a.__st = I.t;
        a.pause(); a.currentTime = I.t - a.__st;
      }
    }
  }

  /** fast-forward in frame-sized steps (renderers keep their own caches between frames) */
  function run(I, ms, fps = 30) {
    for (let t = I.t; t < ms; t += 1000 / fps) step(I, t);
    step(I, ms);
  }

  const key = (I, k) => I.doc.dispatchEvent(new I.win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

  async function float(I) {
    I.doc.getElementById('btnFloat').click();
    for (let i = 0; i < 20 && !I.pipWin; i++) await new Promise(r => setTimeout(r, 10));
    if (!I.pipWin) { step(I, I.t + 50); console.log('no pip; toast=', I.doc.getElementById('toast').textContent, 'dpip' in I.win, 'documentPictureInPicture' in I.win); }
    step(I, I.t + 1);
    await I.pipWin.document.fonts.ready;
    step(I, I.t + 200);   // the app refits the clock 150 ms after floating
  }

  window.App = { create, step, run, key, float, insts };
})();
