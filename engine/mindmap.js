/* Mappa mentale animata (albero orizzontale, radice a sinistra, rami curvi) + telecamera con zoom e panoramiche.
 * Caricare con  include: ['mindmap.js']  in defineVideo.
 *
 *   C.mindmap(ctx, S, {
 *     tree: { label, ref?, id?, color?, at?, open?, children: [...] },
 *     at: 0,                 // comparsa della radice (secondi locali o '@frase')
 *     x: 160, y: 540,        // bordo sinistro e centro verticale della radice (coordinate "mondo")
 *     expand: true,          // true = i rami si allargano quando si aprono i figli (come una mappa che si espande)
 *     camera: [{ at, fit: 'all' | 'root' | id | [ids], d: 1.4, zoom?, maxZoom?, pad?, fitAt? }],
 *     focus:  [{ at, id }],  // evidenzia il nodo (e il suo ramo), attenua il resto; id: null toglie il focus
 *     view: { x, y, w, h },  // zona dello schermo in cui inquadrare la mappa (es. lasciare libero l'avatar)
 *     grid: true,            // griglia di punti nel "mondo": rende visibili le panoramiche
 *   })
 * Nodo: `open` = quando si aprono i figli (false = mai); senza `open` i figli si aprono da soli `openDelay` s dopo il padre.
 * Figlio con `at` proprio: compare a quel tempo. `ref` = riga piccola sotto l'etichetta (es. 'art. 7').
 * Suoni: C.mindmapSfx(opzioni, inizioScena) -> [{t, type}] calcolati dagli stessi tempi (pop sui nodi, whoosh sulla telecamera).
 */
(function () {
  'use strict';
  const J = window.JSV; const C = J.C; const { clamp, lerp, ease } = J;
  const PAL_DARK = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c', '#2dd4bf', '#818cf8'];
  const PAL_LIGHT = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#db2777', '#ea580c', '#0d9488', '#4f46e5'];
  const isDark = (hex) => { if (!hex || hex[0] !== '#') return false; const n = parseInt(hex.slice(1), 16); return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128; };
  const slug = (s) => J.norm(String(s).replace(/\*\*|==/g, '')).slice(0, 40);

  // ---------- tempi (puri: servono anche per gli effetti sonori) ----------
  /** Indicizza l'albero: id, profondità, colore di ramo, tempo di comparsa (`rt`) e di "slot" nella disposizione (`st`). */
  function index(o, T, th) {
    const pal = o.palette || (isDark(th ? th.bg : '#000000') ? PAL_DARK : PAL_LIGHT);
    const nodes = []; const byId = {};
    const openDelay = o.openDelay != null ? o.openDelay : 0.6; const stagger = o.stagger != null ? o.stagger : 0.14;
    function walk(n, parent, depth, ci) {
      const id = n.id || (parent ? parent.id + '/' : '') + slug(n.label);
      if (byId[id]) throw new Error('mindmap: id duplicato "' + id + '" (dai un id esplicito al nodo)');
      const color = n.color || (depth === 0 ? th.accent : depth === 1 ? pal[ci % pal.length] : parent.color);
      let rt, st;
      if (!parent) { rt = st = T(n.at != null ? n.at : o.at || 0); }
      else if (n.at != null) { rt = st = Math.max(T(n.at), parent.rt + 0.2); }
      else { st = parent.openT; rt = st + ci * stagger; }
      const N = { id, n, parent, depth, color, rt, st, kids: [] };
      N.openT = n.open === false ? Infinity : n.open != null ? Math.max(T(n.open), rt + 0.2) : rt + openDelay;
      nodes.push(N); byId[id] = N; if (parent) parent.kids.push(N);
      (n.children || []).forEach((c, i) => walk(c, N, depth + 1, i));
      N.openT = N.kids.length ? Math.min(...N.kids.map((k) => k.st)) : Infinity; // il chevron gira quando compare il primo figlio
      return N;
    }
    walk(o.tree, null, 0, 0);
    return { nodes, byId, root: nodes[0] };
  }

  C.mindmapSfx = function (o, sceneStart) {
    const s0 = typeof sceneStart === 'number' ? sceneStart : J.resolveTime(sceneStart || 0);
    const T = (x) => (typeof x === 'number' ? s0 + x : J.resolveTime(x));
    const I = index(o, T, { bg: '#000000', accent: '#000' });
    const ev = [];
    for (const N of I.nodes) if (isFinite(N.rt)) ev.push({ t: N.rt + 0.07, type: N.depth <= 1 ? 'pop' : 'tick', g: N.depth === 0 ? 1.1 : N.depth === 1 ? 1 : 0.8 });
    for (const k of o.camera || []) if (k.whoosh !== false && T(k.at) > s0 + 0.05) ev.push({ t: T(k.at), type: 'whoosh', g: 0.7 });
    // niente raffiche: tra due suoni dello stesso tipo almeno 0,09 s
    ev.sort((a, b) => a.t - b.t); const out = []; const last = {};
    for (const e of ev) { if (last[e.type] != null && e.t - last[e.type] < 0.09) continue; last[e.type] = e.t; out.push(e); }
    return out;
  };

  // ---------- misure e disposizione ----------
  function measure(ctx, S, I, o) {
    const th = S.theme;
    for (const N of I.nodes) {
      const d = N.depth; const size = N.n.size || (d === 0 ? o.rootSize || 46 : d === 1 ? o.size1 || 34 : o.size2 || 28);
      const weight = d === 0 ? 800 : d === 1 ? 700 : 600; const maxW = N.n.w || (d === 0 ? 440 : d === 1 ? 400 : 430);
      const px = Math.round(size * 0.7), py = Math.round(size * 0.5);
      const L = C.layout(ctx, S, { text: N.n.label, size, weight, w: maxW - px * 2, lh: 1.2, family: d === 0 ? 'fontTitle' : 'font' });
      let refW = 0; const rs = Math.round(size * 0.62);
      if (N.n.ref) { ctx.save(); ctx.font = C.font(th, rs, 600, 'fontMono'); refW = ctx.measureText(N.n.ref).width; ctx.restore(); }
      N.L = L; N.size = size; N.px = px; N.py = py; N.rs = rs;
      N.w = Math.max(L.width, refW) + px * 2; N.h = L.h + py * 2 + (N.n.ref ? rs * 1.35 : 0);
      N.chev = N.kids.length ? Math.round(size * 0.42) : 0; // raggio del pulsante di espansione
    }
    const colGap = o.colGap || 120; const colW = [];
    for (const N of I.nodes) colW[N.depth] = Math.max(colW[N.depth] || 0, N.w + (N.chev ? N.chev * 2 + 10 : 0));
    I.colX = [o.x != null ? o.x : 160];
    for (let d = 1; d < colW.length; d++) I.colX[d] = I.colX[d - 1] + colW[d - 1] + colGap;
  }

  /** Disposizione dei nodi visibili all'istante `t` (slot già assegnati): {id: {x (sinistra), y (centro)}} */
  function layout(I, o, t, S) {
    const gap = o.rowGap || 22; const P = {};
    const vis = (N) => (o.expand === false ? isFinite(N.st) : N.st <= t + 1e-6);
    const hSub = (N) => { const ks = N.kids.filter(vis); if (!ks.length) return N.h; const s = ks.reduce((a, k) => a + hSub(k), 0) + gap * (ks.length - 1) * (N.depth === 0 ? 1.6 : 1); return Math.max(N.h, s); };
    const place = (N, cy) => {
      P[N.id] = { x: I.colX[N.depth], y: cy };
      const ks = N.kids.filter(vis); if (!ks.length) return; const g = gap * (N.depth === 0 ? 1.6 : 1);
      const tot = ks.reduce((a, k) => a + hSub(k), 0) + g * (ks.length - 1); let y = cy - tot / 2;
      for (const k of ks) { const h = hSub(k); place(k, y + h / 2); y += h + g; }
    };
    place(I.root, o.y != null ? o.y : S.H / 2);
    return P;
  }

  /** Posizioni continue nel tempo: somma dei passaggi fra disposizioni successive (nessun salto anche se due aperture si sovrappongono). */
  function positionsAt(I, o, t, S) {
    if (!I.events) {
      I.events = [...new Set(I.nodes.map((N) => N.st).filter(isFinite))].sort((a, b) => a - b);
      I.layouts = I.events.map((e) => layout(I, o, e, S));
    }
    const TR = o.layoutDur != null ? o.layoutDur : 0.8; const E = I.events, LY = I.layouts;
    if (o.expand === false) return LY[LY.length - 1];
    const P = {};
    for (const N of I.nodes) {
      if (!(N.st <= t)) continue;
      let k0 = E.findIndex((e) => Math.abs(e - N.st) < 1e-6); let x = 0, y = 0;
      for (let k = k0; k < E.length && E[k] <= t; k++) {
        const cur = LY[k][N.id];
        let prev;
        if (k === k0) { // nasce dal pulsante del padre
          if (!N.parent) prev = cur; else { const pp = LY[k][N.parent.id]; prev = { x: pp.x + N.parent.w + N.parent.chev, y: pp.y }; }
          x = prev.x; y = prev.y;
        } else prev = LY[k - 1][N.id];
        const p = ease.inOutCubic(clamp((t - E[k]) / TR));
        x += (cur.x - prev.x) * p; y += (cur.y - prev.y) * p;
      }
      P[N.id] = { x, y };
    }
    return P;
  }

  // ---------- telecamera ----------
  /** keys: [{t (assoluto locale), cx, cy, z, d, e}] — restituisce {cx, cy, z} continuo nel tempo (zoom interpolato in scala log). */
  function camAt(keys, t) {
    if (!keys.length) return null;
    let cx = keys[0].cx, cy = keys[0].cy, lz = Math.log(keys[0].z);
    for (let k = 1; k < keys.length; k++) {
      const K = keys[k], Pk = keys[k - 1]; if (t < K.t) break;
      const p = ease[K.e || 'inOutCubic'](clamp((t - K.t) / (K.d || 1.4)));
      cx += (K.cx - Pk.cx) * p; cy += (K.cy - Pk.cy) * p; lz += (Math.log(K.z) - Math.log(Pk.z)) * p;
    }
    return { cx, cy, z: Math.exp(lz) };
  }
  /** Telecamera generica: C.camera(ctx, S, {keys:[{at, x, y, zoom, d}], view, breathe}, () => { ...disegno nel mondo... }) */
  C.camera = function (ctx, S, o, draw) {
    const keys = (o.keys || []).map((k) => ({ t: S.T(k.at || 0), cx: k.x, cy: k.y, z: k.zoom || 1, d: k.d, e: k.e }));
    const cam = camAt(keys, S.lt) || { cx: S.W / 2, cy: S.H / 2, z: 1 };
    return withCam(ctx, S, cam, o, draw);
  };
  function withCam(ctx, S, cam, o, draw) {
    const v = o.view || { x: 0, y: 0, w: S.W, h: S.H };
    const br = o.breathe != null ? o.breathe : 0.006; // respiro lento: la scena non è mai del tutto ferma
    const z = cam.z * (1 + br * Math.sin(S.t * 0.42)); const dx = br * 900 * Math.sin(S.t * 0.27), dy = br * 500 * Math.cos(S.t * 0.31);
    ctx.save(); ctx.translate(v.x + v.w / 2 + dx, v.y + v.h / 2 + dy); ctx.scale(z, z); ctx.translate(-cam.cx, -cam.cy);
    const r = draw(Object.assign({}, cam, { z, view: v, x0: cam.cx - (v.x + v.w / 2 + dx) / z, y0: cam.cy - (v.y + v.h / 2 + dy) / z, x1: cam.cx + (S.W - v.x - v.w / 2 - dx) / z, y1: cam.cy + (S.H - v.y - v.h / 2 - dy) / z }));
    ctx.restore(); return r;
  }

  // ---------- disegno ----------
  const CACHE = new WeakMap();
  C.mindmap = function (ctx, S, o) {
    const th = S.theme; const dark = isDark(th.bg);
    let I = CACHE.get(o.tree);
    if (!I || I.sceneStart !== S.scene.start) {
      I = index(o, (x) => S.T(x), th); I.sceneStart = S.scene.start; measure(ctx, S, I, o); CACHE.set(o.tree, I);
      // telecamera: inquadrature calcolate sulla disposizione a fine movimento
      const v = o.view || { x: 90, y: 70, w: S.W - 180, h: S.H - 200 };
      I.view = v;
      I.camKeys = (o.camera || []).map((k) => {
        const t = S.T(k.at || 0), d = k.d || 1.4; const fitAt = k.fitAt != null ? S.T(k.fitAt) : t + d + 0.8;
        const P = positionsAt(I, o, fitAt + (o.layoutDur || 0.8), S);
        let sel;
        if (k.x != null) return { t, d, e: k.e, cx: k.x, cy: k.y, z: k.zoom || 1 };
        if (!k.fit || k.fit === 'all') sel = I.nodes;
        else if (k.fit === 'root') sel = [I.root];
        else if (Array.isArray(k.fit)) sel = k.fit.map((id) => I.byId[id]);
        else { const N = I.byId[k.fit]; if (!N) throw new Error('mindmap camera: id sconosciuto "' + k.fit + '". Id disponibili: ' + Object.keys(I.byId).join(', ')); sel = [N]; const add = (M) => M.kids.forEach((c) => { sel.push(c); if (k.deep) add(c); }); add(N); }
        sel = sel.filter((N) => N && P[N.id] && N.rt <= fitAt + 0.01);
        if (!sel.length) throw new Error('mindmap camera @' + t.toFixed(2) + 's: nessun nodo visibile da inquadrare (' + JSON.stringify(k.fit) + ')');
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const N of sel) { const p = P[N.id]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + N.w + (N.chev ? N.chev * 2 + 6 : 0)); y0 = Math.min(y0, p.y - N.h / 2); y1 = Math.max(y1, p.y + N.h / 2); }
        const pad = k.pad != null ? k.pad : 60;
        const z = k.zoom || clamp(Math.min(v.w / (x1 - x0 + pad * 2), v.h / (y1 - y0 + pad * 2)), o.minZoom || 0.3, k.maxZoom || o.maxZoom || 1.7);
        return { t, d, e: k.e, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z };
      });
      I.focus = (o.focus || []).map((f) => ({ t: S.T(f.at), id: f.id })).sort((a, b) => a.t - b.t);
    }
    const t = S.lt; const P = positionsAt(I, o, t, S);
    const cam = camAt(I.camKeys, t) || { cx: S.W / 2, cy: S.H / 2, z: 1 };

    // focus: peso 0..1 per nodo (1 = sul ramo evidenziato), con dissolvenza fra un focus e l'altro
    const onPath = (N, id) => { if (!id) return true; const F = I.byId[id]; if (!F) throw new Error('mindmap focus: id sconosciuto "' + id + '"'); for (let M = N; M; M = M.parent) if (M === F) return true; for (let M = F; M; M = M.parent) if (M === N) return true; return false; };
    const focusW = (N) => { let w = 1; let prev = null; for (const f of I.focus) { if (t < f.t) break; const p = ease.inOutCubic(clamp((t - f.t) / 0.45)); const a = prev ? (onPath(N, prev) ? 1 : 0.28) : 1; const b = f.id ? (onPath(N, f.id) ? 1 : 0.28) : 1; w = lerp(a, b, p); prev = f.id; } return w; };
    const focused = (() => { let id = null, ft = 0; for (const f of I.focus) if (t >= f.t) { id = f.id; ft = f.t; } return id ? { N: I.byId[id], t: ft } : null; })();

    return withCam(ctx, S, cam, Object.assign({}, o, { view: I.view }), (V) => {
      if (o.grid !== false) { // griglia di punti nel mondo
        const sp = 46; ctx.save(); ctx.fillStyle = dark ? 'rgba(148,163,184,0.10)' : 'rgba(0,0,0,0.07)'; const r = 1.6 / Math.max(0.6, V.z) * 1.2;
        for (let gy = Math.floor(V.y0 / sp) * sp; gy < V.y1; gy += sp) for (let gx = Math.floor(V.x0 / sp) * sp; gx < V.x1; gx += sp) { ctx.beginPath(); ctx.arc(gx, gy, r, 0, 6.2832); ctx.fill(); }
        ctx.restore();
      }
      // rami (curve morbide dal pulsante del padre al bordo sinistro del figlio)
      for (const N of I.nodes) {
        if (!N.parent || !P[N.id]) continue; const a = clamp((t - N.rt + 0.1) / 0.35); if (a <= 0) continue;
        const pp = P[N.parent.id], p = P[N.id]; const x1 = pp.x + N.parent.w + N.parent.chev * 2 + 6, y1 = pp.y, x2 = p.x, y2 = p.y;
        const mx = Math.max(x1 + 20, (x1 + x2) / 2);
        ctx.save(); ctx.globalAlpha *= a * focusW(N); ctx.strokeStyle = N.color; ctx.lineWidth = N.depth === 1 ? 4 : 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2); ctx.stroke(); ctx.restore();
      }
      // nodi
      for (const N of I.nodes) {
        const p = P[N.id]; if (!p) continue; const k = (t - N.rt) / 0.5; if (k <= 0) continue;
        const sc = clamp(ease.outBack(clamp(k)), 0, 1.15) * (0.55 + 0.45 * clamp(k * 2)); const a = clamp(k * 2.2) * focusW(N);
        const isF = focused && focused.N === N; const fp = isF ? ease.outCubic(clamp((t - focused.t) / 0.4)) : 0;
        const x = p.x, y = p.y - N.h / 2, w = N.w, h = N.h; const R = Math.min(h / 2, N.depth === 0 ? 26 : 18);
        const pulse = isF ? 1 + 0.035 * fp * Math.sin(clamp((t - focused.t) / 0.5) * Math.PI) : 1;
        C.alpha(ctx, a, () => C.pop(ctx, x + w / 2, p.y, sc * pulse, () => {
          ctx.save();
          if (fp > 0) { ctx.shadowColor = N.color; ctx.shadowBlur = 38 * fp; }
          else if (dark) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; }
          if (N.depth === 0) { const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, th.accent2 || N.color); g.addColorStop(1, th.indigo || th.accent); ctx.fillStyle = g; }
          else ctx.fillStyle = dark ? C.mix(th.bg2 && th.bg2[0] === '#' ? th.bg2 : '#1e293b', N.color, N.depth === 1 ? 0.2 : 0.09) : C.mix('#ffffff', N.color, N.depth === 1 ? 0.16 : 0.07);
          C.rrect(ctx, x, y, w, h, R); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          if (N.depth > 0) { ctx.strokeStyle = C.hexA(N.color, N.depth === 1 ? 0.9 : 0.5); ctx.lineWidth = N.depth === 1 ? 2.5 : 1.8; if (fp > 0) { ctx.strokeStyle = N.color; ctx.lineWidth = 2.5 + 2.5 * fp; } C.rrect(ctx, x, y, w, h, R); ctx.stroke(); }
          ctx.restore();
          const ink = N.depth === 0 ? '#ffffff' : dark ? th.ink : th.ink;
          C.text(ctx, S, { L: N.L, text: N.n.label, x: x + N.px, y: y + N.py - N.size * 0.08, w: w - N.px * 2, align: 'left', mode: 'none', color: ink, strongColor: N.depth === 0 ? '#ffffff' : N.color });
          if (N.n.ref) { ctx.save(); ctx.font = C.font(th, N.rs, 600, 'fontMono'); ctx.fillStyle = N.depth === 0 ? 'rgba(255,255,255,0.85)' : C.hexA(N.color, 0.95); ctx.textBaseline = 'alphabetic'; ctx.fillText(N.n.ref, x + N.px, y + N.py + N.L.h + N.rs * 1.05); ctx.restore(); }
          // pulsante di espansione: ">" chiuso, "<" aperto (ruota quando compaiono i figli)
          if (N.chev) {
            const cr = N.chev, cx = x + w + cr + 6, cy = p.y; const op = ease.inOutCubic(clamp((t - N.openT + 0.15) / 0.35));
            ctx.save(); ctx.fillStyle = dark ? '#0f172a' : '#ffffff'; ctx.strokeStyle = N.depth === 0 ? (th.accent2 || N.color) : N.color; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 6.2832); ctx.fill(); ctx.stroke();
            ctx.translate(cx, cy); ctx.rotate(Math.PI * op); const s = cr * 0.38; ctx.beginPath(); ctx.moveTo(-s * 0.5, -s); ctx.lineTo(s * 0.6, 0); ctx.lineTo(-s * 0.5, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
          }
        }));
      }
      return { P, I, cam: V };
    });
  };
})();
