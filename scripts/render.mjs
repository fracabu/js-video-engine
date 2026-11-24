#!/usr/bin/env node
/* Render di un progetto js-video.
 *
 *   node render.mjs <progetto> [opzioni]
 *
 *   --out <file>        MP4 di uscita (default <progetto>/out/video.mp4)
 *   --scale <s>         fattore di risoluzione (0.5 = anteprima veloce). Default 1
 *   --fps <n>           sovrascrive gli fps del video (es. 12 per anteprime)
 *   --range a:b         rende solo da a a b secondi
 *   --workers <n>       pagine Chromium in parallelo (default: min(4, core/2))
 *   --png               frame PNG lossless (più lento) invece di JPEG q95
 *   --alpha             livello trasparente da sovrapporre a clip esterne: richiede transparent:true in scenes.js,
 *                       frame PNG con alfa -> MOV (codec png). Default <progetto>/out/overlay.mov. Poi compose.py
 *   --still <lista>     solo fotogrammi PNG: "scenes" (1 per scena) -> <progetto>/storyboard/ ;
 *                       "1.5,4,10" (tempi precisi) -> <progetto>/out/stills/ . Entrambi creano anche _board.png
 *   --sheet <n|scenes>  contact sheet (mosaico con timestamp) di n fotogrammi equidistanti o 1 per scena,
 *                       reso direttamente dal browser (senza codificare il video) -> <progetto>/out/sheet.png
 *   --cols <n>          colonne del contact sheet (default 4, 6 per verticale)
 *   --meta              stampa durata, tempi delle scene ed eventi sfx (JSON) ed esce
 *   --sfx-sheet         sincronia degli effetti: per ogni accento di sfx i fotogrammi a -0,1 / 0 / +0,1 s
 *                       -> <progetto>/sfx/sync_N.png (usa --scale 0.3; lo chiama scripts/sfx.py)
 *   --serve             avvia l'anteprima interattiva con audio su http://localhost:<porta>/?play
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.resolve(__dirname, '..', 'engine');

// ---------- argomenti ----------
const argv = process.argv.slice(2);
if (!argv.length || argv[0].startsWith('--')) { console.error('uso: node render.mjs <cartella-progetto> [opzioni]'); process.exit(2); }
const PROJECT = path.resolve(argv[0]);
const opt = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i]; if (!a.startsWith('--')) continue;
  const k = a.slice(2); const nx = argv[i + 1];
  if (nx === undefined || nx.startsWith('--')) opt[k] = true; else { opt[k] = nx; i++; }
}
if (!fs.existsSync(path.join(PROJECT, 'scenes.js'))) { console.error('manca ' + path.join(PROJECT, 'scenes.js')); process.exit(2); }

// ---------- ffmpeg ----------
function findFfmpeg() {
  if (process.env.FFMPEG && fs.existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  try { const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim(); if (out) return out; } catch {}
  if (process.platform === 'win32') {
    const la = process.env.LOCALAPPDATA || '';
    const link = path.join(la, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'); if (fs.existsSync(link)) return link;
    const pk = path.join(la, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(pk)) for (const d of fs.readdirSync(pk).filter((d) => /ffmpeg/i.test(d))) {
      const stack = [path.join(pk, d)];
      while (stack.length) { const cur = stack.pop(); for (const e of fs.readdirSync(cur, { withFileTypes: true })) { const p = path.join(cur, e.name); if (e.isDirectory()) stack.push(p); else if (e.name.toLowerCase() === 'ffmpeg.exe') return p; } }
    }
  }
  throw new Error('ffmpeg non trovato: installalo (winget install Gyan.FFmpeg) o imposta la variabile FFMPEG');
}

// ---------- server statico: prima il progetto, poi il motore ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.css': 'text/css' };
function startServer(port = 0) {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    const rel = path.normalize(p).replace(/^([/\\])+/, '');
    for (const root of [PROJECT, ENGINE]) {
      const f = path.join(root, rel);
      if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) {
        const stat = fs.statSync(f); const type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
        const range = req.headers.range; // necessario per lo scrubbing dell'audio
        if (range) { const [s, e] = range.replace('bytes=', '').split('-'); const start = +s, end = e ? +e : stat.size - 1; res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-store' }); fs.createReadStream(f, { start, end }).pipe(res); }
        else { res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res); }
        return;
      }
    }
    res.writeHead(404); res.end('not found');
  });
  return new Promise((r, j) => {
    srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && port) { srv.listen(++port, '127.0.0.1'); } else j(e); }); // porta occupata: prova la successiva
    srv.listen(port, '127.0.0.1', () => r(srv));
  });
}

// Chromium di Playwright; se manca, ripiega su Edge/Chrome installati (JSV_BROWSER=msedge|chrome per forzare)
async function launchBrowser() {
  const args = ['--disable-gpu-vsync', '--font-render-hinting=none'];
  const order = process.env.JSV_BROWSER ? [process.env.JSV_BROWSER] : [undefined, 'msedge', 'chrome'];
  let last;
  for (const channel of order) {
    try { return await chromium.launch(channel ? { channel, args } : { args }); } catch (e) { last = e; }
  }
  throw new Error('Nessun browser disponibile (npx playwright install chromium, oppure installa Edge/Chrome): ' + last.message.split('\n')[0]);
}

async function openPage(browser, url, scale) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); }); // 404 di words.json/favicon sono normali
  await page.goto(url + '?scale=' + scale);
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 60000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error('Errore in scenes.js:\n' + err);
  page._errors = errors;
  return page;
}

async function grab(page, t, fmt) {
  return page.evaluate(({ t, fmt }) => {
    window.__renderAt(t);
    const c = document.getElementById('c');
    return fmt === 'png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.95);
  }, { t, fmt }).then((d) => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
}

const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); };

async function makeSheet(browser, frames, meta, file, cols) {
  // frames: [{t, buf, label}]
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const imgs = frames.map((f) => ({ src: 'data:image/png;base64,' + f.buf.toString('base64'), label: f.label }));
  const data = await page.evaluate(async ({ imgs, cols }) => {
    const ims = await Promise.all(imgs.map((x) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = x.src; })));
    const w = ims[0].width, h = ims[0].height, lab = 34, gap = 8; const rows = Math.ceil(ims.length / cols);
    const c = document.createElement('canvas'); c.width = cols * (w + gap) + gap; c.height = rows * (h + lab + gap) + gap;
    const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => { const x = gap + (i % cols) * (w + gap), y = gap + Math.floor(i / cols) * (h + lab + gap); g.drawImage(im, x, y + lab); g.fillStyle = '#fff'; g.font = 'bold 20px Consolas, monospace'; g.fillText(imgs[i].label, x + 4, y + 24); });
    return c.toDataURL('image/png');
  }, { imgs, cols });
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  await page.close();
}

async function encodeChunk(browser, url, scale, fps, frames, out, fmt, preset, onFrame) {
  const page = await openPage(browser, url, scale);
  const ff = findFfmpeg();
  const enc = opt.alpha
    ? ['-c:v', 'png', '-pix_fmt', 'rgba', '-r', String(fps)] // alfa conservato: h264/yuv420p lo perderebbe
    : ['-c:v', 'libx264', '-preset', preset, '-crf', '18', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-r', String(fps), '-movflags', '+faststart'];
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', fmt === 'png' ? 'png' : 'mjpeg', '-i', '-', ...enc, out];
  const proc = spawn(ff, args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => proc.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exit ' + c)))));
  for (const i of frames) {
    let buf;
    try { buf = await grab(page, i / fps, fmt); } catch (e) { proc.stdin.destroy(); throw new Error('frame ' + i + ' (t=' + (i / fps).toFixed(3) + 's): ' + e.message); }
    if (!proc.stdin.write(buf)) await new Promise((r) => proc.stdin.once('drain', r));
    onFrame();
  }
  proc.stdin.end(); await done; await page.close();
}

async function main() {
  const srv = await startServer(opt.serve ? Number(opt.port || 5173) : 0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/';
  if (opt.serve) { console.log('Anteprima: ' + url + '?play   (Ctrl+C per chiudere)'); return; }

  const browser = await launchBrowser();
  try {
    const scale = Number(opt.scale || 1);
    const probe = await openPage(browser, url, scale);
    const meta = await probe.evaluate(() => window.__meta);
    if (opt.meta) { console.log(JSON.stringify(meta, null, 2)); return; }

    // --- sincronia suono/immagine: per ogni accento di sfx (non le raffiche) fotogrammi a -0,1 / 0 / +0,1 s ---
    if (opt['sfx-sheet']) {
      const ev = meta.sfx || [];
      if (!ev.length) throw new Error('scenes.js non dichiara sfx: niente da controllare');
      const RAFFICA = new Set(['tick', 'tock', 'key', 'click']);
      const acc = ev.filter((e, i) => !RAFFICA.has(e.type) && !ev.some((o, j) => j !== i && o.type === e.type && Math.abs(o.t - e.t) < 0.25));
      const dir = opt.out ? path.resolve(opt.out) : path.join(PROJECT, 'sfx'); fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (/^sync_\d+\.png$/.test(f)) fs.unlinkSync(path.join(dir, f));
      const PER = 8; // eventi per immagine (2 per riga)
      for (let c = 0; c * PER < acc.length; c++) {
        const frames = [];
        for (const e of acc.slice(c * PER, (c + 1) * PER)) for (const d of [-0.1, 0, 0.1]) {
          const t = Math.max(0, Math.min(meta.duration - 0.001, e.t + d));
          const lab = d === 0 ? '> ' + fmtT(t) + ' ' + e.type + (e.note ? ' ' + e.note : '') : (d < 0 ? '-0.1' : '+0.1');
          frames.push({ t, buf: await grab(probe, t, 'png'), label: lab.slice(0, 34) });
        }
        const file = path.join(dir, 'sync_' + (c + 1) + '.png');
        await makeSheet(browser, frames, meta, file, 6);
        console.log(file);
      }
      console.log(`${acc.length} accenti su ${ev.length} eventi (raffiche di tick/tasti e pop ravvicinati esclusi)`);
      return;
    }

    // --- fotogrammi singoli / storyboard / contact sheet ---
    if (opt.still || opt.sheet) {
      let times, labels;
      const spec = String(opt.still || opt.sheet);
      if (spec === 'scenes') {
        times = meta.scenes.map((s) => +(s.start + Math.min(Math.max(0.5, (s.end - s.start) * 0.75), s.end - s.start - 0.15)).toFixed(3));
        labels = meta.scenes.map((s, i) => String(i + 1).padStart(2, '0') + ' ' + s.id);
      } else if (opt.sheet && /^\d+$/.test(spec)) {
        const n = Number(spec); times = Array.from({ length: n }, (_, i) => +((meta.duration * (i + 0.5)) / n).toFixed(3)); labels = times.map(() => '');
      } else { times = spec.split(',').map(Number); labels = times.map(() => ''); }
      const sceneAt = (t) => (meta.scenes.find((s) => t >= s.start && t < s.end) || meta.scenes[meta.scenes.length - 1]).id;
      const frames = [];
      for (let i = 0; i < times.length; i++) frames.push({ t: times[i], buf: await grab(probe, times[i], 'png'), label: fmtT(times[i]) + '  ' + (labels[i] || sceneAt(times[i])) });
      if (probe._errors.length) console.warn('AVVISI console:\n' + probe._errors.join('\n'));
      if (opt.still) {
        const dir = spec === 'scenes' ? path.join(PROJECT, 'storyboard') : path.join(PROJECT, 'out', 'stills'); fs.mkdirSync(dir, { recursive: true });
        for (const f of fs.readdirSync(dir)) if (/^\d\d_.*\.png$|^_board\.png$/.test(f)) fs.unlinkSync(path.join(dir, f));
        const index = [];
        frames.forEach((f, i) => { const name = String(i + 1).padStart(2, '0') + '_' + f.t.toFixed(2).replace('.', 's') + '.png'; fs.writeFileSync(path.join(dir, name), f.buf); console.log(path.join(dir, name) + '   ' + f.label); index.push({ file: name, t: f.t, scene: sceneAt(f.t), label: f.label }); });
        // indice per la dashboard (dashboard/server.mjs)
        fs.writeFileSync(path.join(dir, '_index.json'), JSON.stringify({ created: new Date().toISOString(), duration: meta.duration, frames: index }, null, 1));
        await makeSheet(browser, frames, meta, path.join(dir, '_board.png'), Number(opt.cols || (meta.height > meta.width ? 4 : 3)));
        console.log('Mosaico: ' + path.join(dir, '_board.png'));
      } else {
        const out = opt.out ? path.resolve(opt.out) : path.join(PROJECT, 'out', 'sheet.png'); fs.mkdirSync(path.dirname(out), { recursive: true });
        await makeSheet(browser, frames, meta, out, Number(opt.cols || (meta.height > meta.width ? 6 : 4)));
        console.log('Contact sheet: ' + out);
      }
      return;
    }
    await probe.close();
    if (opt.alpha && !meta.transparent) throw new Error('--alpha richiede transparent: true in JSV.defineVideo, altrimenti il fondo copre le clip');

    // --- video ---
    const fps = Number(opt.fps || meta.fps);
    let [a, b] = opt.range ? String(opt.range).split(':').map(Number) : [0, meta.duration];
    b = Math.min(b, meta.duration);
    const all = []; for (let i = Math.round(a * fps); i < Math.round(b * fps); i++) all.push(i);
    const nW = Math.max(1, Math.min(Number(opt.workers || Math.min(4, Math.max(1, Math.floor(os.cpus().length / 2)))), Math.ceil(all.length / 60)));
    const out = opt.out ? path.resolve(opt.out) : path.join(PROJECT, 'out', opt.alpha ? 'overlay.mov' : 'video.mp4'); fs.mkdirSync(path.dirname(out), { recursive: true });
    const fmt = opt.png || opt.alpha ? 'png' : 'jpeg'; const preset = scale < 1 || fps < 24 ? 'veryfast' : 'medium';
    console.log(`Render ${all.length} frame @${fps}fps, ${Math.round(meta.width * scale)}x${Math.round(meta.height * scale)}, ${nW} worker -> ${out}`);
    const t0 = Date.now(); let doneN = 0, lastPct = -1;
    // avanzamento leggibile dalla dashboard: <progetto>/out/progress.json (scritto al massimo una volta al secondo)
    const progFile = path.join(PROJECT, 'out', 'progress.json'); let lastProg = 0;
    const writeProg = (status, extra = {}) => {
      const el = (Date.now() - t0) / 1000;
      const p = { status, out, done: doneN, total: all.length, fps, workers: nW, width: Math.round(meta.width * scale), height: Math.round(meta.height * scale), startedAt: new Date(t0).toISOString(), updatedAt: new Date().toISOString(), elapsed: el, rate: doneN / Math.max(el, 0.001), eta: doneN ? (el / doneN) * (all.length - doneN) : null, ...extra };
      try { fs.writeFileSync(progFile + '.tmp', JSON.stringify(p)); fs.renameSync(progFile + '.tmp', progFile); } catch {}
    };
    writeProg('running');
    try {
    const tick = () => { if (Date.now() - lastProg > 1000) { lastProg = Date.now(); writeProg('running'); } doneN++; const pct = Math.floor((doneN / all.length) * 100); if (pct % 5 === 0 && pct !== lastPct) { lastPct = pct; const el = (Date.now() - t0) / 1000; console.log(`  ${pct}%  ${doneN}/${all.length}  ${(doneN / el).toFixed(1)} fps  ETA ${Math.round((el / doneN) * (all.length - doneN))}s`); } };
    if (nW === 1) await encodeChunk(browser, url, scale, fps, all, out, fmt, preset, tick);
    else {
      const tmp = path.join(path.dirname(out), '.parts'); fs.mkdirSync(tmp, { recursive: true });
      const size = Math.ceil(all.length / nW); const parts = [];
      for (let w = 0; w < nW; w++) { const fr = all.slice(w * size, (w + 1) * size); if (fr.length) parts.push({ fr, file: path.join(tmp, `part_${w}` + path.extname(out)) }); }
      await Promise.all(parts.map((p) => encodeChunk(browser, url, scale, fps, p.fr, p.file, fmt, preset, tick)));
      writeProg('concat');
      const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, parts.map((p) => `file '${p.file.replace(/\\/g, '/')}'`).join('\n'));
      execFileSync(findFfmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', ...(opt.alpha ? [] : ['-movflags', '+faststart']), out]);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    console.log(`Fatto in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${out}`);
    writeProg('done');
    } catch (e) { writeProg('error', { error: String(e && e.message || e) }); throw e; }
  } finally {
    await browser.close(); srv.close();
  }
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
