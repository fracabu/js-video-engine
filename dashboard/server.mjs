// video-gen monitor · server locale senza dipendenze.
// Avvio:  node dashboard/server.mjs   →  http://127.0.0.1:5180
// Legge: videos/<progetto>/ (fasi della pipeline js-video, out/progress.json del render)
//        ~/.claude/projects/<cartella-sessioni>/*.jsonl (token e attività di Claude Code)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VIDEOS = path.join(ROOT, 'videos');
const PORT = Number(process.env.PORT || 5180);
const CFG = (() => { try { return JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8')); } catch { return {}; } })();
// cartella delle sessioni di Claude Code per questo progetto (C:\progetti\js-video-engine → C--progetti-js-video-engine); altrimenti "sessionsDir" in config.json
const SESS_DIR = CFG.sessionsDir || path.join(os.homedir(), '.claude', 'projects', ROOT.replace(/[:\\/]/g, '-'));

const stat = (p) => { try { return fs.statSync(p); } catch { return null; } };
const readJSON = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

// ───────────── progetti video ─────────────
function project(slug) {
  const P = (...a) => path.join(VIDEOS, slug, ...a);
  const st = {
    brief: stat(P('brief.md')), script: stat(P('script.txt')), voice: stat(P('audio', 'voice.mp3')), words: stat(P('words.json')),
    scenes: stat(P('scenes.js')), board: stat(P('storyboard', '_board.png')), video: stat(P('out', 'video.mp4')), final: stat(P('out', 'final.mp4')),
  };
  const mt = (s) => (s ? s.mtimeMs : 0);
  const brief = st.brief ? fs.readFileSync(P('brief.md'), 'utf8') : '';
  const title = (brief.match(/^## Titolo[^\n]*\n+([^\n]+)/m) || [])[1] || null;
  const words = st.words ? readJSON(P('words.json')) : null;
  const duration = words ? words.duration || (words.words && words.words.length ? words.words[words.words.length - 1].e : 0) : null;
  const scriptWords = st.script ? fs.readFileSync(P('script.txt'), 'utf8').split(/\s+/).filter(Boolean).length : null;
  const index = readJSON(P('storyboard', '_index.json'));
  const boardFiles = st.board ? fs.readdirSync(P('storyboard')).filter((f) => /^\d\d_.*\.png$/.test(f)).sort() : [];
  const storyboard = boardFiles.map((f) => {
    const it = index && index.frames.find((x) => x.file === f);
    const t = it ? it.t : Number((f.match(/_(\d+)s(\d+)/) || []).slice(1).join('.'));
    return { file: f, t, scene: it ? it.scene : null };
  });
  let progress = readJSON(P('out', 'progress.json'));
  if (progress && progress.status === 'running' && Date.now() - Date.parse(progress.updatedAt) > 30000) progress.status = 'stalled';

  const steps = [
    { id: 'brief', label: 'brief', done: !!st.brief && /^\|\s*\d+\s*\|/m.test(brief) /* compilato = almeno una riga nella tabella delle scene */, info: title || (st.brief ? 'compilato' : '') },
    { id: 'script', label: 'copione', done: !!st.script || !!st.words, info: scriptWords ? scriptWords + ' parole · ~' + Math.round(scriptWords / 130) + ' min' : '' },
    { id: 'audio', label: 'audio', done: !!st.words && !!st.voice, info: duration ? fmtDur(duration) : '' },
    { id: 'storyboard', label: 'storyboard', done: !!st.board && mt(st.board) >= mt(st.scenes), stale: !!st.board && mt(st.board) < mt(st.scenes), info: boardFiles.length ? boardFiles.length + ' scene' : '' },
    { id: 'render', label: 'render', done: !!st.video && mt(st.video) >= mt(st.scenes) && (!progress || progress.status === 'done'), running: progress && ['running', 'concat'].includes(progress.status), info: '' },
    { id: 'deliver', label: 'consegna', done: !!st.final && mt(st.final) >= mt(st.video), info: st.final ? (st.final.size / 1048576).toFixed(0) + ' MB' : '' },
  ];
  if (progress) steps[4].info = progress.status + (progress.total ? ' · ' + Math.floor((progress.done / progress.total) * 100) + '%' : '');
  const current = steps[5].done ? -1 : steps.findIndex((s) => !s.done);
  const updated = Math.max(...Object.values(st).map(mt));
  return { slug, title, duration, steps, current, progress, storyboard, updated, hasVoice: !!st.voice };
}
const fmtDur = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
const listProjects = () => (stat(VIDEOS) ? fs.readdirSync(VIDEOS).filter((d) => stat(path.join(VIDEOS, d, 'scenes.js')) || stat(path.join(VIDEOS, d, 'brief.md'))).map(project).sort((a, b) => b.updated - a.updated) : []);

// ───────────── sessioni Claude Code (lettura incrementale dei .jsonl) ─────────────
const cache = new Map(); // file -> { offset, rest, msgs: Map(id -> usage rec), events: [] , first, last }
function scanFile(file) {
  const s = stat(file); if (!s) return null;
  let c = cache.get(file);
  if (!c || s.size < c.offset) c = { offset: 0, rest: '', msgs: new Map(), events: [], tools: new Map(), first: null, last: null, model: null, title: null };
  if (s.size > c.offset) {
    const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(s.size - c.offset); fs.readSync(fd, buf, 0, buf.length, c.offset); fs.closeSync(fd);
    c.offset = s.size; const lines = (c.rest + buf.toString('utf8')).split('\n'); c.rest = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue; let e; try { e = JSON.parse(line); } catch { continue; }
      const ts = e.timestamp ? Date.parse(e.timestamp) : null;
      if (ts) { c.first = c.first || ts; c.last = ts; }
      if (e.type === 'assistant' && e.message) {
        const m = e.message;
        if (m.usage && m.id) { c.msgs.set(m.id, { ts, model: m.model, u: m.usage }); c.model = m.model || c.model; }
        for (const b of m.content || []) {
          if (b.type === 'tool_use') { const ev = { ts, kind: 'tool', id: b.id, name: b.name, text: toolSummary(b), side: !!e.isSidechain, end: null, err: false }; c.events.push(ev); c.tools.set(b.id, ev); }
          else if (b.type === 'text' && b.text.trim()) c.events.push({ ts, kind: 'say', text: b.text.trim().slice(0, 220), side: !!e.isSidechain });
        }
        if (m.stop_reason === 'end_turn' && !e.isSidechain) c.events.push({ ts, kind: 'idle', text: 'turno concluso' });
      } else if (e.type === 'user' && e.message && !e.isSidechain) {
        const ct = e.message.content;
        const txt = typeof ct === 'string' ? ct : (Array.isArray(ct) ? ct.filter((b) => b.type === 'text').map((b) => b.text).join(' ') : '');
        if (txt && !/^<(local-command|command-|system-reminder)/.test(txt.trim())) { c.events.push({ ts, kind: 'user', text: txt.trim().slice(0, 220) }); c.title = c.title || txt.trim().slice(0, 80); }
        if (Array.isArray(ct)) for (const b of ct) if (b.type === 'tool_result') { const ev = c.tools.get(b.tool_use_id); if (ev) { ev.end = ts; ev.err = !!b.is_error; c.tools.delete(b.tool_use_id); } }
      }
      if (c.events.length > 400) c.events.splice(0, c.events.length - 300);
    }
  }
  cache.set(file, c); return c;
}
function toolSummary(b) {
  const i = b.input || {};
  const s = i.description || i.file_path || i.pattern || i.query || i.skill || i.url || i.prompt || (i.command ? String(i.command).split('\n')[0] : '') || '';
  return String(s).replace(/^C:\\Users\\[^\\]+\\/i, '~\\').slice(0, 160);
}
function walk(dir, out = []) { for (const e of (stat(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.jsonl')) out.push(p); } return out; }

function sessions() {
  const files = walk(SESS_DIR);
  const bySession = new Map();
  for (const f of files) {
    const c = scanFile(f); if (!c) continue;
    const rel = path.relative(SESS_DIR, f); const id = rel.split(path.sep)[0].replace(/\.jsonl$/, '');
    const isSub = rel.includes(path.sep);
    const s = bySession.get(id) || { id, files: 0, subagents: 0, first: null, last: null, model: null, title: null, tot: zero(), turns: 0, ctx: 0, events: [], byModel: {} };
    s.files++; if (isSub) s.subagents++;
    for (const r of c.msgs.values()) {
      add(s.tot, r.u); s.turns++;
      const k = r.model || '?'; s.byModel[k] = s.byModel[k] || zero(); add(s.byModel[k], r.u);
    }
    if (!isSub) {
      const lastMsg = [...c.msgs.values()].pop(); if (lastMsg) s.ctx = (lastMsg.u.input_tokens || 0) + (lastMsg.u.cache_read_input_tokens || 0) + (lastMsg.u.cache_creation_input_tokens || 0);
      s.title = c.title; s.model = c.model; s.events = c.events;
    }
    s.first = Math.min(...[s.first, c.first].filter(Boolean)) || null; s.last = Math.max(s.last || 0, c.last || 0) || null;
    bySession.set(id, s);
  }
  const list = [...bySession.values()].sort((a, b) => (b.last || 0) - (a.last || 0));
  for (const s of list) s.cost = cost(s.byModel);
  return list;
}
const zero = () => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0 });
const add = (t, u) => { t.input += u.input_tokens || 0; t.output += u.output_tokens || 0; t.cacheWrite += u.cache_creation_input_tokens || 0; t.cacheRead += u.cache_read_input_tokens || 0; };
// prezzi opzionali in dashboard/config.json: { "prices": { "<model>": { "input": $/MTok, "output": ..., "cacheWrite": ..., "cacheRead": ... } } }
function cost(byModel) {
  const P = CFG.prices || {}; let sum = 0, known = false;
  for (const [m, t] of Object.entries(byModel)) { const p = P[m]; if (!p) continue; known = true; sum += (t.input * p.input + t.output * p.output + t.cacheWrite * p.cacheWrite + t.cacheRead * p.cacheRead) / 1e6; }
  return known ? sum : null;
}

// ───────────── stima del render dai render già fatti ─────────────
function renderRate(projects) {
  const done = projects.map((p) => p.progress).filter((g) => g && g.status === 'done' && g.elapsed > 5 && g.width >= 1280);
  if (!done.length) return { rate: null, source: null };
  const last = done.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  return { rate: last.total / last.elapsed, source: last.out };
}

// ───────────── processi del sistema legati alla pipeline ─────────────
let procCache = { at: 0, list: [] }, procBusy = false; const cpuPrev = new Map();
const PS = "Get-CimInstance Win32_Process -Filter \"Name='node.exe' or Name='ffmpeg.exe' or Name='python.exe' or Name='chrome-headless-shell.exe' or Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,Name,CommandLine,@{n='Created';e={$_.CreationDate.ToString('o')}},WorkingSetSize,KernelModeTime,UserModeTime | ConvertTo-Json -Compress";
function refreshProcs() {
  if (procBusy || process.platform !== 'win32') return; procBusy = true;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { maxBuffer: 1 << 24, windowsHide: true }, (err, out) => {
    procBusy = false; if (err) return;
    let arr; try { arr = JSON.parse(out || '[]'); } catch { return; } if (!Array.isArray(arr)) arr = [arr];
    const now = Date.now(); const cores = os.cpus().length; const list = [];
    for (const p of arr) {
      const cmd = p.CommandLine || ''; const kind = classify(p.Name, cmd); if (!kind) continue;
      const cpuMs = ((p.KernelModeTime || 0) + (p.UserModeTime || 0)) / 1e4; const prev = cpuPrev.get(p.ProcessId);
      const cpu = prev ? Math.max(0, ((cpuMs - prev.cpuMs) / (now - prev.at)) * 100 / cores) : null; cpuPrev.set(p.ProcessId, { cpuMs, at: now });
      list.push({ pid: p.ProcessId, ppid: p.ParentProcessId, name: p.Name, kind: kind.k, label: kind.l, started: p.Created ? Date.parse(p.Created) : null, mem: p.WorkingSetSize || 0, cpu, cmd: shortCmd(cmd) });
    }
    procCache = { at: now, list };
  });
}
// riga di comando senza percorsi lunghi: "C:\...\node.exe" C:\...\render.mjs . --still → node.exe render.mjs . --still
const shortCmd = (cmd) => cmd.replace(/"([^"]*)"/g, (m, q) => q.split(/[\\/]/).pop()).split(/\s+/).map((t) => (/^[A-Z]:\\/i.test(t) ? t.split(/[\\/]/).pop() : t)).join(' ').slice(0, 200);
function classify(name, cmd) {
  const n = name.toLowerCase();
  if (n === 'node.exe') {
    if (/render\.mjs/.test(cmd)) return { k: 'render', l: /--still|--sheet/.test(cmd) ? 'render · fotogrammi' : /--serve/.test(cmd) ? 'anteprima (serve)' : 'render · video' };
    if (/dashboard[\\/]server\.mjs/.test(cmd)) return { k: 'self', l: 'monitor (questo server)' };
    if (/claude/i.test(cmd)) return { k: 'claude', l: 'Claude Code' };
    return null;
  }
  if (n === 'python.exe') {
    if (/tts_edge/.test(cmd)) return { k: 'tts', l: 'TTS · edge' };
    if (/transcribe/.test(cmd)) return { k: 'whisper', l: 'trascrizione · whisper' };
    if (/mux\.py/.test(cmd)) return { k: 'mux', l: 'mux · audio+video' };
    if (/contact_sheet|check_deps|new_project/.test(cmd)) return { k: 'py', l: 'script js-video' };
    return null;
  }
  if (n === 'ffmpeg.exe') return { k: 'ffmpeg', l: 'ffmpeg · encoder' };
  if (/ms-playwright|headless/i.test(cmd)) return /--type=/.test(cmd) ? null : { k: 'chromium', l: 'chromium headless' };
  return null;
}
setInterval(refreshProcs, 3000); refreshProcs();

function state() {
  const ss = sessions(); const cur = ss[0];
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const today = zero(); let todayCost = null;
  for (const s of ss) if ((s.last || 0) >= dayStart.getTime()) { add2(today, s.tot); if (s.cost != null) todayCost = (todayCost || 0) + s.cost; }
  const lastEv = cur && cur.events[cur.events.length - 1];
  const busy = !!(cur && lastEv && lastEv.kind !== 'idle' && Date.now() - (cur.last || 0) < 600000);
  const lastUser = cur && [...cur.events].reverse().find((e) => e.kind === 'user');
  const running = cur ? cur.events.filter((e) => e.kind === 'tool' && !e.end && Date.now() - e.ts < 3600000) : [];
  const projects = listProjects(); const rr = renderRate(projects);
  for (const p of projects) if (p.duration) { const frames = Math.round((p.duration + 1.2) * 30); p.estRender = rr.rate ? frames / rr.rate : null; p.frames = frames; }
  return {
    now: Date.now(), root: ROOT, sessionsDir: SESS_DIR, pricesConfigured: !!CFG.prices,
    projects, renderRate: rr, procs: procCache.list, procsAt: procCache.at,
    claude: cur ? { id: cur.id, title: cur.title, model: cur.model, busy, busySince: busy && lastUser ? lastUser.ts : null, last: cur.last, ctx: cur.ctx, running, events: cur.events.slice(-80) } : null,
    tokens: { today, todayCost, sessions: ss.slice(0, 12).map(({ events, byModel, ...s }) => s) },
  };
}
const add2 = (t, u) => { for (const k of Object.keys(t)) t[k] += u[k]; };

// ───────────── HTTP ─────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8' };
function sendFile(req, res, file) {
  const s = stat(file); if (!s || !s.isFile()) { res.writeHead(404); return res.end('404'); }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) { // necessario per lo scorrimento di audio/video
    const a = range[1] ? Number(range[1]) : 0, b = range[2] ? Number(range[2]) : s.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${s.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1 });
    return fs.createReadStream(file, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': s.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/') return sendFile(req, res, path.join(HERE, 'index.html'));
    if (u.pathname === '/api/state') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(state())); }
    const m = u.pathname.match(/^\/file\/([^/]+)\/(.+)$/);
    if (m) { // solo file dentro videos/<progetto>/
      const base = path.join(VIDEOS, decodeURIComponent(m[1])); const f = path.resolve(base, decodeURIComponent(m[2]));
      if (!f.startsWith(base + path.sep)) { res.writeHead(403); return res.end('403'); }
      return sendFile(req, res, f);
    }
    res.writeHead(404); res.end('404');
  } catch (e) { res.writeHead(500); res.end(String(e.stack || e)); }
}).listen(PORT, '127.0.0.1', () => console.log('video-gen monitor → http://127.0.0.1:' + PORT + '\nsessioni: ' + SESS_DIR));
