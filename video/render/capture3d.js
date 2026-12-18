const { chromium } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const FF = process.env.FFDIR;
const ffmpeg = path.join(FF, 'ffmpeg.exe');
const HERE = __dirname;
const OUT = path.join(HERE, 'out');
const FPS = 30;
fs.mkdirSync(OUT, { recursive: true });

function serve() {
  return new Promise(res => {
    const s = http.createServer((req, rq) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || (process.env.SCENE_FILE || 'scenes3d.html');
      const f = path.join(HERE, rel);
      if (!f.startsWith(HERE) || !fs.existsSync(f)) { rq.writeHead(404); return rq.end(); }
      const ext = path.extname(rel).toLowerCase();
      const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
                     '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.wasm':'application/wasm',
                     '.png':'image/png', '.webp':'image/webp', '.json':'application/json' };
      rq.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rq);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

(async () => {
  const srv = await serve();
  const port = srv.address().port;
  /* WebGL in headless chromium needs ANGLE plus the software rasteriser */
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-unsafe-swiftshader',
           '--ignore-gpu-blocklist', '--enable-gpu-rasterization']
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => console.log('[pageerror]', e.message));

  await page.goto(`http://127.0.0.1:${port}/${process.env.SCENE_FILE || 'scenes3d.html'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, { timeout: 90000 });

  const scenes = await page.evaluate(() => window.__scenes);
  // optional per-scene target runtimes; the animation is time-scaled to fit
  const DF = path.join(HERE, 'scene3d_durs.json');
  const TARGET = fs.existsSync(DF) ? JSON.parse(fs.readFileSync(DF, 'utf8')) : {};
  /* an optional comma-separated allow-list, so a partial set can be finished
     without re-rendering the scenes that are already correct */
  const only = process.argv[2] ? new Set(process.argv[2].split(',').map(x => x.trim())) : null;
  console.log('scenes:', scenes.map(s => `${s.name}(${s.dur}s)`).join(' '));

  /* Frames are piped straight into ffmpeg and never written to disk. Writing
     them out as PNGs ran to ~300 MB a scene and filled the drive twice
     mid-render; this way a whole set costs nothing but the finished clips. */
  for (const sc of scenes) {
    if (only && !only.has(sc.name)) continue;
    const runtime = TARGET[sc.name] || sc.dur;
    const scale = sc.dur / runtime;
    const total = Math.round(runtime * FPS);
    const mp4 = path.join(OUT, `scene_${sc.name}.mp4`);

    const enc = spawn(ffmpeg, ['-y', '-v', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-i', 'pipe:0',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', mp4],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => {
      enc.on('error', rej);
      enc.on('close', c => c === 0 ? res() : rej(new Error(`ffmpeg exited ${c} on ${sc.name}`)));
    });
    enc.stdin.on('error', () => {});   // ffmpeg may close first; `done` reports it

    for (let i = 0; i < total; i++) {
      await page.evaluate(([n, t, sc2]) => {
        window.__renderScene(n, t, sc2);
        return null;
      }, [sc.name, i / FPS, scale]);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!enc.stdin.write(buf)) await new Promise(r => enc.stdin.once('drain', r));
    }
    enc.stdin.end();
    await done;
    console.log(`  ${sc.name.padEnd(12)} ${runtime.toFixed(2)}s  scale x${scale.toFixed(2)}  ${total} frames`);
  }

  await browser.close();
  srv.close();
  console.log('done');
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
