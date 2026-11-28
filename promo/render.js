// Usage: node promo/render.js <169|916> <out.mp4> [fps] [still times...]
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

  if (stills.length) {
    for (const t of stills) {
      await page.evaluate(t => setTime(t), t);
      await page.screenshot({ path: `${out}-${t}.png` });
    }
  } else {
    const total = await page.evaluate(() => window.TOTAL);
    const frames = Math.round(total * fps);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = 0; f < frames; f++) {
      await page.evaluate(t => setTime(t), f / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % 90 === 0) console.log(`${fmt}: frame ${f}/${frames}`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log('done', out);
  }
  await browser.close();
  srv.close();
})();
