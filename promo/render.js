// Usage: node promo/render.js <169|916> <out.mp4> [fps] [still times...]   or   node promo/render.js sound <out.wav>
//   169 = 1920×1080, 916 = 1080×1920. With still times (seconds) it writes PNGs instead of a video.
// The page runs real copies of ../index.html, so it is served over a tiny local web server.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const fmt = process.argv[2] || '169';
  const out = process.argv[3] || 'out.mp4';
  const fps = +(process.argv[4] || 30);
  const stills = process.argv.slice(5).map(Number).sort((a, b) => a - b);   // the clock only runs forward
  const W = fmt === '916' ? 1080 : 1920, H = fmt === '916' ? 1920 : 1080;

  const srv = http.createServer((q, s) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(root)) { s.writeHead(403); s.end(); return; }
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); s.end(); return; }
      s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(d);
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto(`http://127.0.0.1:${port}/promo/promo.html?fmt=${fmt}`);
  await page.evaluate(() => window.ready);
  await page.waitForTimeout(800);   // let late web fonts settle

  if (fmt === 'sound') {                // just the sound: node promo/render.js sound out.wav
    fs.writeFileSync(out, Buffer.from(await page.evaluate(renderSound), 'base64'));
    console.log('done', out);
  } else if (stills.length) {
    for (const t of stills) {
      await page.evaluate(t => setTime(t), t);
      await page.screenshot({ path: `${out}-${t}.png` });
    }
  } else {
    const total = await page.evaluate(() => window.TOTAL);
    const frames = Math.round(total * fps);
    const silent = out.replace(/\.mp4$/, '') + '.silent.mp4';
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = 0; f < frames; f++) {
      await page.evaluate(t => setTime(t), f / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 90 === 0) console.log(`${fmt}: frame ${f}/${frames}`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    // the sound: the app's own cues, rendered offline, then laid under the video
    const wav = out.replace(/\.mp4$/, '') + '-sound.wav';
    fs.writeFileSync(wav, Buffer.from(await page.evaluate(renderSound), 'base64'));
    await new Promise(r => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', String(total), out], { stdio: 'inherit' }).on('close', r));
    fs.unlinkSync(silent);
    console.log('done', out, '+', wav);
  }
  await browser.close();
  srv.close();
})();

/* Runs in the page: plays window.SFX through the app's own audio engine into an OfflineAudioContext
   (final-countdown ticks, then the 8-bit finish), and returns a 16-bit stereo WAV as base64. */
async function renderSound() {
  const P = window.__inst[0].win.PocketTimer, rate = 48000, total = window.TOTAL, S = window.SFX;
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * total), rate);
  const L = P.SynthLib.create(ctx), chain = P.AudioEngine.createMasterChain(ctx);
  chain.volume.gain.value = 0.9;
  const tonic = P.Tracks.byId[S.track].tonic;
  for (const t of S.ticks) P.AudioEngine.cueClick(L, chain.cueIn, t);
  P.AudioEngine.cueFinaleChip(L, chain.cueIn, S.end, tonic);
  const buf = await ctx.startRendering();
  const n = buf.length, data = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, x) => [...x].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); data.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, 2, true); data.setUint32(24, rate, true); data.setUint32(28, rate * 4, true);
  data.setUint16(32, 4, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, n * 4, true);
  const ch = [buf.getChannelData(0), buf.getChannelData(1)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) data.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
  const bytes = new Uint8Array(data.buffer); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
