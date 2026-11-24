/* JS-Video runtime — un video è una funzione del tempo: renderAt(t) -> un frame.
 * Regole: niente Date.now(), Math.random(), requestAnimationFrame nel disegno.
 * Tutto dipende da t (secondi). Stesso t => stesso frame.
 */
(function () {
  'use strict';
  const R = (window.JSV = {});

  // ---------- matematica & easing ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const prog = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / dur));
  const ease = {
    linear: (p) => p,
    inQuad: (p) => p * p,
    outQuad: (p) => 1 - (1 - p) * (1 - p),
    inOutQuad: (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
    outCubic: (p) => 1 - Math.pow(1 - p, 3),
    inOutCubic: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    outQuint: (p) => 1 - Math.pow(1 - p, 5),
    outBack: (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    outElastic: (p) => (p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  };
  // RNG deterministico (mulberry32)
  function rng(seed) {
    let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  Object.assign(R, { clamp, lerp, prog, ease, rng, hash });

  // ---------- temi ----------
  R.themes = {
    istituzionale: {
      bg: '#F5F2EA', bg2: '#E9E4D6', ink: '#1B2A41', muted: '#5B6577', accent: '#1F5FAD', accent2: '#B8892E',
      ok: '#2E8B57', bad: '#C0392B', card: '#FFFFFF', cardInk: '#1B2A41', marker: 'rgba(247,214,92,0.65)',
      font: '"Segoe UI", "Helvetica Neue", Arial, sans-serif', fontTitle: 'Georgia, "Times New Roman", serif',
      fontMono: 'Consolas, "Courier New", monospace', texture: 'paper', radius: 18, shadow: 'soft', rough: false,
    },
    lavagna: {
      bg: '#1F3A2E', bg2: '#183024', ink: '#F1EFE6', muted: '#B9C4BA', accent: '#F6D86B', accent2: '#8FD3F4',
      ok: '#9BE29B', bad: '#FF8A80', card: 'rgba(255,255,255,0.06)', cardInk: '#F1EFE6', marker: 'rgba(246,216,107,0.35)',
      font: '"Segoe Print", "Comic Sans MS", cursive', fontTitle: '"Segoe Print", "Comic Sans MS", cursive',
      fontMono: 'Consolas, monospace', texture: 'chalk', radius: 10, shadow: 'none', rough: true,
    },
    'cut-paper': {
      bg: '#F1E6D2', bg2: '#E6D6B8', ink: '#29335C', muted: '#6B6F80', accent: '#E4572E', accent2: '#3E92CC',
      ok: '#4C956C', bad: '#D7263D', card: '#FFFDF7', cardInk: '#29335C', marker: 'rgba(255,200,87,0.7)',
      font: '"Trebuchet MS", "Segoe UI", sans-serif', fontTitle: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontMono: 'Consolas, monospace', texture: 'fibers', radius: 6, shadow: 'paper', rough: false,
    },
    sketchbook: {
      bg: '#FBFAF5', bg2: '#EFEDE4', ink: '#2B2B2B', muted: '#707070', accent: '#2F6FDE', accent2: '#E85D75',
      ok: '#2E9E5B', bad: '#D64545', card: '#FFFFFF', cardInk: '#2B2B2B', marker: 'rgba(255,235,59,0.6)',
      font: '"Segoe Print", "Comic Sans MS", cursive', fontTitle: '"Segoe Print", "Comic Sans MS", cursive',
      fontMono: 'Consolas, monospace', texture: 'dots', radius: 8, shadow: 'none', rough: true,
    },
    risograph: {
      bg: '#FFF6E9', bg2: '#F7E7CF', ink: '#1D3557', muted: '#5E6B7D', accent: '#FF48B0', accent2: '#0078BF',
      ok: '#00A95C', bad: '#FF665E', card: '#FFFDF8', cardInk: '#1D3557', marker: 'rgba(255,232,0,0.7)',
      font: '"Arial Black", "Segoe UI Black", sans-serif', fontTitle: '"Arial Black", "Segoe UI Black", sans-serif',
      fontMono: 'Consolas, monospace', texture: 'grain', radius: 0, shadow: 'misreg', rough: false,
    },
    'cross-hatch': {
      bg: '#F4EFE3', bg2: '#E4DCC8', ink: '#22201C', muted: '#6A6355', accent: '#9C2C2C', accent2: '#2C4C7C',
      ok: '#3C6E47', bad: '#9C2C2C', card: '#FBF8F0', cardInk: '#22201C', marker: 'rgba(156,44,44,0.18)',
      font: 'Georgia, "Times New Roman", serif', fontTitle: 'Georgia, "Times New Roman", serif',
      fontMono: 'Consolas, monospace', texture: 'hatch', radius: 2, shadow: 'hatch', rough: true,
    },
    'dark-tech': {
      bg: '#0E1117', bg2: '#161B26', ink: '#E8ECF3', muted: '#8B95A7', accent: '#4CC9F0', accent2: '#F72585',
      ok: '#06D6A0', bad: '#EF476F', card: '#171D2A', cardInk: '#E8ECF3', marker: 'rgba(76,201,240,0.25)',
      font: '"Segoe UI", "Helvetica Neue", Arial, sans-serif', fontTitle: '"Segoe UI Semibold", "Segoe UI", sans-serif',
      fontMono: 'Consolas, monospace', texture: 'grid', radius: 14, shadow: 'glow', rough: false,
    },
  };

  // ---------- parole / sincronizzazione audio ----------
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
  R.norm = norm;
  R.words = null; // { duration, words:[{w,s,e}], segments:[{text,s,e}] }
  R.data = null; // data.json facoltativo del progetto (es. montaggio di clip esterne: tempi delle scene, brand)
  const cueCache = new Map();
  /** Tempo (s, globale) della frase pronunciata. opts: {n: occorrenza (1..), end: true => fine dell'ultima parola, offset} */
  R.cue = function (phrase, opts = {}) {
    const key = phrase + '|' + JSON.stringify(opts);
    if (cueCache.has(key)) return cueCache.get(key);
    if (!R.words) throw new Error('cue("' + phrase + '"): nessun words.json caricato');
    const toks = String(phrase).split(/\s+/).map(norm).filter(Boolean);
    const W = R.words.words; const n = opts.n || 1; let found = 0;
    for (let i = 0; i + toks.length <= W.length; i++) {
      let ok = true;
      for (let j = 0; j < toks.length; j++) if (W[i + j]._n !== toks[j]) { ok = false; break; }
      if (ok && ++found === n) {
        const v = (opts.end ? W[i + toks.length - 1].e : W[i].s) + (opts.offset || 0);
        cueCache.set(key, v); return v;
      }
    }
    throw new Error('cue("' + phrase + '") non trovata (occorrenza ' + n + '). Controlla words.json: le parole devono coincidere con la trascrizione.');
  };
  R.hasCue = (phrase, opts) => { try { R.cue(phrase, opts); return true; } catch (e) { return false; } };

  // ---------- definizione video ----------
  let VIDEO = null, canvas, ctx, SCALE = 1;
  R.images = {};
  R.defineVideo = function (v) { VIDEO = v; };

  function resolveTime(x) {
    if (typeof x === 'number') return x;
    if (typeof x === 'string') return x.startsWith('@') ? R.cue(x.slice(1), {}) : R.cue(x, {});
    if (x && typeof x === 'object' && x.cue) return R.cue(x.cue, x);
    throw new Error('tempo non valido: ' + JSON.stringify(x));
  }
  R.resolveTime = resolveTime;

  function normalizeVideo(v) {
    const out = Object.assign({ width: 1920, height: 1080, fps: 30, theme: 'istituzionale', transition: 0.35, overlays: [], seed: 7, transparent: false }, v);
    out.theme = typeof out.theme === 'string' ? Object.assign({}, R.themes[out.theme] || R.themes.istituzionale, v.themeOverrides || {}) : out.theme;
    if (out.duration === 'audio' || out.duration == null) {
      if (!R.words || !R.words.duration) throw new Error('duration:"audio" richiede words.json con duration');
      out.duration = R.words.duration + (v.tail != null ? v.tail : 0.6);
    }
    const sc = out.scenes.map((s, i) => Object.assign({ i }, s));
    sc.forEach((s) => { s.start = resolveTime(s.start); if (s.end != null) s.end = resolveTime(s.end); });
    sc.sort((a, b) => a.start - b.start);
    sc.forEach((s, i) => { if (s.end == null) s.end = i + 1 < sc.length ? sc[i + 1].start : out.duration; });
    out.scenes = sc;
    return out;
  }

  // ---------- texture di sfondo (pre-calcolate, deterministiche) ----------
  function buildTexture(th, W, H, seed) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const r = rng(seed);
    g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
    const vign = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    vign.addColorStop(0, 'rgba(0,0,0,0)'); vign.addColorStop(1, th.texture === 'grid' ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.07)');
    switch (th.texture) {
      case 'paper': case 'fibers': case 'grain': {
        const n = th.texture === 'grain' ? (W * H) / 60 : (W * H) / 220;
        for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.06)'; g.fillRect(r() * W, r() * H, 1.4, 1.4); }
        if (th.texture === 'fibers') { g.strokeStyle = 'rgba(120,90,50,0.06)'; g.lineWidth = 1; for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, l = 10 + r() * 40; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
        break;
      }
      case 'chalk': {
        for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.01 + r() * 0.025) + ')'; const x = r() * W, y = r() * H; g.beginPath(); g.ellipse(x, y, 80 + r() * 260, 20 + r() * 60, r() * 3, 0, 6.28); g.fill(); }
        for (let i = 0; i < (W * H) / 300; i++) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(r() * W, r() * H, 1, 1); }
        g.strokeStyle = 'rgba(90,60,30,0.9)'; g.lineWidth = 18; g.strokeRect(9, 9, W - 18, H - 18);
        break;
      }
      case 'indigo-glow': { // bagliore indigo dall'alto + leggero bagliore azzurro in basso
        const g1 = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, Math.max(W, H) * 0.7); g1.addColorStop(0, 'rgba(99,102,241,0.30)'); g1.addColorStop(1, 'rgba(99,102,241,0)');
        g.fillStyle = g1; g.fillRect(0, 0, W, H);
        const g2 = g.createRadialGradient(W * 0.9, H, 0, W * 0.9, H, W * 0.8); g2.addColorStop(0, 'rgba(56,189,248,0.12)'); g2.addColorStop(1, 'rgba(56,189,248,0)');
        g.fillStyle = g2; g.fillRect(0, 0, W, H); return c; }
      case 'dotgrid': { g.fillStyle = 'rgba(10,10,10,0.08)'; for (let y = 12; y < H; y += 24) for (let x = 12; x < W; x += 24) g.fillRect(x, y, 2, 2); return c; }
      case 'dots': { g.fillStyle = 'rgba(0,0,0,0.10)'; for (let y = 30; y < H; y += 36) for (let x = 30; x < W; x += 36) { g.beginPath(); g.arc(x, y, 1.6, 0, 6.28); g.fill(); } break; }
      case 'grid': { g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = 1; for (let x = 0; x < W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } break; }
      case 'hatch': { g.strokeStyle = 'rgba(0,0,0,0.035)'; g.lineWidth = 1; for (let i = -H; i < W; i += 9) { g.beginPath(); g.moveTo(i + r() * 2, 0); g.lineTo(i + H + r() * 2, H); g.stroke(); } break; }
    }
    g.fillStyle = vign; g.fillRect(0, 0, W, H);
    return c;
  }

  // ---------- render ----------
  let BG = null;
  R.renderAt = function (t) {
    const V = VIDEO, W = V.width, H = V.height, th = V.theme;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    // transparent: niente fondo, il video diventa un livello da sovrapporre a clip esterne (render.mjs --alpha)
    if (V.transparent) ctx.clearRect(0, 0, W, H);
    if (V.background) V.background(ctx, mkS(t, null)); else if (!V.transparent) ctx.drawImage(BG, 0, 0, W, H);
    for (const s of V.scenes) {
      const tr = s.transition != null ? s.transition : V.transition;
      const isLast = s === V.scenes[V.scenes.length - 1];
      if (t < s.start || (t >= s.end && !(isLast && t <= V.duration))) continue;
      const lt = t - s.start, dur = s.end - s.start;
      let a = 1;
      if (tr > 0) { if (s.i !== 0 && s.start > 0) a = Math.min(a, clamp(lt / tr)); if (!isLast) a = Math.min(a, clamp((s.end - t) / tr)); }
      ctx.save(); ctx.globalAlpha = a; R._sceneAlpha = a;
      s.draw(ctx, mkS(t, s));
      ctx.restore();
    }
    for (const o of V.overlays) { ctx.save(); o(ctx, mkS(t, null)); ctx.restore(); }
  };

  function mkS(t, s) {
    const V = VIDEO; const start = s ? s.start : 0; const lt = t - start; const dur = s ? s.end - s.start : V.duration;
    const S = {
      t, lt, dur, p: clamp(lt / dur), W: V.width, H: V.height, vertical: V.height > V.width, theme: V.theme, fps: V.fps,
      scene: s, words: R.words, video: V, ease, clamp, lerp, img: R.images,
      rng: rng((s ? s.i * 9973 : 1) + V.seed),
      /** converte un tempo (numero locale, oppure '@frase' / {cue} globale) in secondi locali alla scena */
      T(x) { return typeof x === 'number' ? x : resolveTime(x) - start; },
      /** progresso 0..1 da `at` per `d` secondi (tempi locali o cue) */
      pr(at, d = 0.6, e = 'outCubic') { return ease[e](prog(lt, S.T(at), d)); },
      boil(fps = 8) { return Math.floor(t * fps); },
    };
    S.C = R.C; return S;
  }

  // ---------- boot ----------
  function loadScript(src) { return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('impossibile caricare ' + src)); document.body.appendChild(el); }); }
  function loadImage(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('immagine mancante: ' + src)); im.src = src; }); }

  R.boot = async function () {
    try {
      try {
        const r = await fetch('words.json', { cache: 'no-store' });
        if (r.ok) { R.words = await r.json(); R.words.words.forEach((w) => (w._n = norm(w.w))); }
      } catch (e) { /* nessun audio */ }
      try {
        const r = await fetch('data.json', { cache: 'no-store' });
        if (r.ok) R.data = await r.json();
      } catch (e) { /* nessun dato */ }
      await loadScript('scenes.js?v=' + Math.random().toString(36).slice(2));
      if (!VIDEO) throw new Error('scenes.js deve chiamare JSV.defineVideo({...})');
      for (const inc of VIDEO.include || []) await loadScript(inc); // componenti di brand (es. brands/<brand>/<file>.js)
      VIDEO = normalizeVideo(VIDEO);
      const th = VIDEO.theme;
      for (const f of th.fontFaces || []) { const ff = new FontFace(f.family, 'url(' + f.src + ')', { weight: f.weight || 'normal', style: f.style || 'normal' }); document.fonts.add(ff); await ff.load(); }
      await Promise.all([th.font, th.fontTitle, th.fontMono].flatMap((f) => [document.fonts.load('400 40px ' + f), document.fonts.load('700 40px ' + f)]).map((p) => p.catch(() => null)));
      await document.fonts.ready;
      for (const [k, src] of Object.entries(VIDEO.images || {})) R.images[k] = await loadImage(src);
      canvas = document.getElementById('c'); ctx = canvas.getContext('2d');
      BG = buildTexture(th, VIDEO.width, VIDEO.height, VIDEO.seed);
      R.setScale(Number(new URLSearchParams(location.search).get('scale') || 1));
      window.__meta = {
        width: VIDEO.width, height: VIDEO.height, fps: VIDEO.fps, duration: VIDEO.duration, audio: VIDEO.audio || null, transparent: !!VIDEO.transparent,
        scenes: VIDEO.scenes.map((s) => ({ id: s.id || 'scene' + s.i, start: +s.start.toFixed(3), end: +s.end.toFixed(3), note: s.note || '' })),
        sfx: sfxEvents(VIDEO),
      };
      window.__ready = true;
      if (new URLSearchParams(location.search).has('play')) R.player();
    } catch (e) {
      window.__error = (e && e.stack) || String(e);
      console.error(window.__error);
      document.body.innerHTML = '<pre style="color:#f66;font:16px monospace;padding:20px;white-space:pre-wrap">' + window.__error + '</pre>';
    }
  };

  /* Effetti sonori dichiarati in defineVideo({ sfx }) per scripts/sfx.py (Real SFX, suoni registrati).
   * sfx = [{ t, type, g?, len?, n? }] oppure una funzione che restituisce la lista: la funzione viene chiamata
   * dopo gli include, quindi può usare gli eventi del brand (es. () => [...CC.SFX_INTRO, ...]). */
  function sfxEvents(v) {
    if (!v.sfx) return null;
    const list = typeof v.sfx === 'function' ? v.sfx() : v.sfx;
    if (!Array.isArray(list)) throw new Error('sfx deve essere una lista [{t, type, ...}] o una funzione che la restituisce');
    return list.map((e, i) => {
      if (e.t == null || !e.type) throw new Error('sfx[' + i + ']: servono t (secondi o "@frase") e type (whoosh, hit, thump, pop, click, tick, chime, success, drop, riser, key...)');
      const t = resolveTime(e.t) + (e.dt || 0);   // dt: scarto dopo la cue, es. { t: '@sommerso', dt: 0.1 }
      if (!isFinite(t) || t < 0 || t > v.duration) throw new Error('sfx[' + i + '] (' + e.type + '): t=' + t + ' fuori dal video (0-' + v.duration + ' s)');
      const o = { t: +t.toFixed(3), type: e.type };
      for (const k of ['g', 'len', 'n']) if (e[k] != null) o[k] = e[k];
      if (e.note) o.note = e.note;
      return o;
    }).sort((a, b) => a.t - b.t);
  }

  R.setScale = function (s) {
    SCALE = s; canvas.width = Math.round(VIDEO.width * s); canvas.height = Math.round(VIDEO.height * s);
    ctx.imageSmoothingQuality = 'high';
  };
  window.__renderAt = (t) => { R.renderAt(t); return true; };
  window.__setScale = (s) => R.setScale(s);

  // ---------- anteprima interattiva (solo browser normale, ?play) ----------
  R.player = function () {
    const V = VIDEO; document.body.style.background = '#111';
    canvas.style.cssText = 'max-width:100vw;max-height:calc(100vh - 40px);margin:0 auto;display:block';
    const bar = document.createElement('div');
    bar.style.cssText = 'color:#ddd;font:13px monospace;display:flex;gap:12px;align-items:center;padding:8px 12px';
    const range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: V.duration, step: 0.01, value: 0 });
    range.style.flex = '1'; const lab = document.createElement('span'); bar.append(lab, range); document.body.appendChild(bar);
    let audio = null; if (V.audio) { audio = new Audio(V.audio); }
    let playing = false, t0 = 0, base = 0; const now = () => performance.now() / 1000;
    const cur = () => (playing ? (audio ? audio.currentTime : base + now() - t0) : base);
    function seek(t) { base = t; t0 = now(); if (audio) audio.currentTime = t; }
    function toggle() { playing = !playing; if (playing) { t0 = now(); audio && audio.play(); } else { base = cur(); audio && audio.pause(); } }
    canvas.onclick = toggle; range.oninput = () => seek(+range.value);
    addEventListener('keydown', (e) => { if (e.code === 'Space') toggle(); if (e.code === 'ArrowRight') seek(cur() + 2); if (e.code === 'ArrowLeft') seek(Math.max(0, cur() - 2)); });
    (function loop() {
      let t = cur(); if (t >= V.duration) { t = V.duration; if (playing) toggle(); base = t; }
      R.renderAt(t); range.value = t;
      const sc = V.scenes.find((s) => t >= s.start && t < s.end);
      lab.textContent = t.toFixed(2) + 's / ' + V.duration.toFixed(1) + 's  ' + (sc ? '[' + (sc.id || sc.i) + ']' : '') + '  (click = play/pausa, frecce = ±2s)';
      requestAnimationFrame(loop);
    })();
  };
})();
