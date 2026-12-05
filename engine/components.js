/* JS-Video components — tutti disegnano in coordinate logiche (es. 1920x1080) e sono funzioni pure di S.lt.
 * Firma comune: C.nome(ctx, S, opts). I tempi `at` sono secondi LOCALI alla scena oppure '@frase' (cue sull'audio).
 * Testo ricco: **parola** = grassetto colore accento, ==parola== = evidenziatore animato, \n = a capo.
 */
(function () {
  'use strict';
  const J = window.JSV; const { clamp, lerp, ease, rng } = J;
  const C = (J.C = {});

  // ---------- utilità ----------
  const fam = (th, f) => th[f || 'font'] || f;
  const font = (th, size, weight = 500, f = 'font', italic = false) => (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + fam(th, f);
  C.font = font;
  function alpha(ctx, a, fn) { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= clamp(a); fn(); ctx.restore(); }
  C.alpha = alpha;
  function popAt(ctx, cx, cy, s, fn) { ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); fn(); ctx.restore(); }
  C.pop = popAt;
  function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  C.rrect = rr;
  function hexA(hex, a) { if (!hex || hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function mix(h1, h2, p) { if (h1[0] !== '#' || h2[0] !== '#') return h1; const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16); const c = (s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, p)); return 'rgb(' + c(16) + ',' + c(8) + ',' + c(0) + ')'; }
  C.hexA = hexA; C.mix = mix;
  /** colore del testo leggibile sopra `fill` (inchiostro del tema o bianco) */
  function onColor(fill, th) {
    if (!fill || fill[0] !== '#') return '#fff';
    const n = parseInt(fill.slice(1), 16); const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    if (l <= 0.55) return '#fff';
    const ink = th && th.ink && th.ink[0] === '#' ? th.ink : '#111'; const li = parseInt(ink.slice(1), 16);
    const inkL = (0.299 * ((li >> 16) & 255) + 0.587 * ((li >> 8) & 255) + 0.114 * (li & 255)) / 255;
    return inkL < 0.4 ? ink : (th && th.darkInk) || '#0f172a';
  }
  C.onColor = onColor;

  // linee "a mano" per temi rough (deterministiche, opzionale boil)
  function roughLine(ctx, x1, y1, x2, y2, r, amp) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let pass = 0; pass < 2; pass++) {
      const o1 = (r() - 0.5) * amp, o2 = (r() - 0.5) * amp, m = (r() - 0.5) * amp * 1.5;
      ctx.beginPath(); ctx.moveTo(x1 + nx * o1, y1 + ny * o1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + nx * m, (y1 + y2) / 2 + ny * m, x2 + nx * o2, y2 + ny * o2); ctx.stroke();
    }
  }
  function roughRect(ctx, x, y, w, h, seed, amp = 3) { const r = rng(seed); roughLine(ctx, x, y, x + w, y, r, amp); roughLine(ctx, x + w, y, x + w, y + h, r, amp); roughLine(ctx, x + w, y + h, x, y + h, r, amp); roughLine(ctx, x, y + h, x, y, r, amp); }
  C.roughLine = roughLine; C.roughRect = roughRect;

  // ---------- pannello stilizzato secondo il tema ----------
  C.panel = function (ctx, S, o) {
    if (o.rotate) { const { x, y, w, h } = o; ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate((o.rotate * Math.PI) / 180); ctx.translate(-(x + w / 2), -(y + h / 2)); C.panel(ctx, S, Object.assign({}, o, { rotate: 0 })); ctx.restore(); return; }
    const th = S.theme; const { x, y, w, h } = o; const R = o.radius != null ? o.radius : th.radius;
    const fill = o.fill || th.card; const stroke = o.stroke === undefined ? (th.rough || th.border ? th.ink : null) : o.stroke;
    const seed = J.hash('' + Math.round(x) + ',' + Math.round(y)) + (th.rough ? S.boil(6) : 0);
    ctx.save();
    switch (o.shadow || th.shadow) {
      case 'soft': ctx.shadowColor = 'rgba(20,30,50,0.14)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 10; break;
      case 'glow': ctx.shadowColor = hexA(o.glow || th.accent, 0.28); ctx.shadowBlur = 30; break;
      case 'paper': ctx.fillStyle = th.bg2; rr(ctx, x + 9, y + 11, w, h, R); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.10)'; rr(ctx, x + 12, y + 14, w, h, R); ctx.fill(); break;
      case 'misreg': ctx.fillStyle = hexA(o.misregColor || th.accent2, 0.85); rr(ctx, x + 8, y + 8, w, h, R); ctx.fill(); break;
      case 'deep': ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 10; break;
      case 'hard': { const so = o.shadowOffset != null ? o.shadowOffset : th.shadowOffset || 6; ctx.fillStyle = o.shadowColor || th.ink; rr(ctx, x + so, y + so, w, h, R); ctx.fill(); break; }
      case 'hatch': { ctx.save(); rr(ctx, x + 10, y + 10, w, h, R); ctx.clip(); ctx.strokeStyle = hexA(th.ink, 0.45); ctx.lineWidth = 1.5; for (let i = x - h; i < x + w + 10; i += 7) { ctx.beginPath(); ctx.moveTo(i, y + 10); ctx.lineTo(i + h, y + h + 10); ctx.stroke(); } ctx.restore(); break; }
    }
    ctx.fillStyle = fill; rr(ctx, x, y, w, h, R); ctx.fill();
    ctx.restore();
    if (stroke) {
      ctx.save(); ctx.strokeStyle = stroke; ctx.lineWidth = o.lineWidth || th.border || (th.rough ? 2.4 : 2);
      if (th.rough) roughRect(ctx, x, y, w, h, seed); else { rr(ctx, x, y, w, h, R); ctx.stroke(); }
      ctx.restore();
    }
  };

  // ---------- testo ricco ----------
  function parseRich(text) {
    const out = []; let strong = false, mark = false;
    for (const p of String(text).split(/(\*\*|==)/)) {
      if (p === '**') { strong = !strong; continue; }
      if (p === '==') { mark = !mark; continue; }
      for (const s of p.split(/(\s+)/)) {
        if (!s) continue;
        if (/^\s+$/.test(s)) { out.push(s.includes('\n') ? { nl: true } : { sp: true }); continue; }
        out.push({ t: s, strong, mark });
      }
    }
    return out;
  }
  /** Calcola l'impaginazione. Restituisce {lines:[{groups:[{pieces:[{t,strong,mark,x,w}],x,w}],w}], lineH, h, width} */
  C.layout = function (ctx, S, o) {
    const th = S.theme; const size = o.size || 48; const weight = o.weight || 500; const f = o.family || 'font';
    const fN = font(th, size, weight, f, o.italic), fB = font(th, size, Math.max(700, weight), f, o.italic);
    const maxW = o.w || S.W * 0.8; const lineH = size * (o.lh || 1.3);
    ctx.save(); ctx.font = fN; const spW = ctx.measureText(' ').width;
    const toks = parseRich(o.text); const groups = []; let g = null;
    for (const tk of toks) {
      if (tk.sp || tk.nl) { g = null; if (tk.nl) groups.push({ nl: true }); continue; }
      if (!g) { g = { pieces: [], w: 0 }; groups.push(g); }
      ctx.font = tk.strong ? fB : fN; const w = ctx.measureText(tk.t).width;
      g.pieces.push(Object.assign({}, tk, { x: g.w, w })); g.w += w;
    }
    ctx.restore();
    const lines = []; let line = { groups: [], w: 0 };
    for (const gr of groups) {
      if (gr.nl) { lines.push(line); line = { groups: [], w: 0 }; continue; }
      const add = (line.groups.length ? spW : 0) + gr.w;
      if (line.groups.length && line.w + add > maxW) { lines.push(line); line = { groups: [], w: 0 }; }
      gr.x = line.w + (line.groups.length ? spW : 0); line.w = gr.x + gr.w; line.groups.push(gr);
    }
    lines.push(line);
    const width = Math.max(...lines.map((l) => l.w));
    return { lines, lineH, h: lines.length * lineH, width, size, fN, fB, spW, maxW };
  };
  /** Disegna testo ricco. mode: 'words' (parola per parola), 'fade', 'type', 'none'. y = bordo superiore. */
  C.text = function (ctx, S, o) {
    const th = S.theme; const L = o.L || C.layout(ctx, S, o);
    const at = S.T(o.at || 0); const mode = o.mode || 'words'; const align = o.align || 'left';
    const color = o.color || th.ink; const strongColor = o.strongColor || th.accent;
    const nG = L.lines.reduce((a, l) => a + l.groups.length, 0);
    const dur = o.dur != null ? o.dur : Math.min(1.6, 0.06 * nG + 0.25); const step = nG > 1 ? dur / nG : 0;
    const nC = String(o.text).length; let gi = 0, ci = 0;
    ctx.save(); ctx.textBaseline = 'alphabetic';
    const blockA = mode === 'fade' ? ease.outCubic(clamp((S.lt - at) / 0.5)) : 1;
    L.lines.forEach((ln, li) => {
      const boxW = o.w || L.maxW;
      const ox = o.x + (align === 'center' ? (boxW - ln.w) / 2 : align === 'right' ? boxW - ln.w : 0);
      const baseY = o.y + li * L.lineH + L.size * 0.95;
      for (const g of ln.groups) {
        let a = 1, dy = 0;
        if (mode === 'words') { const p = clamp((S.lt - (at + gi * step)) / 0.3); a = ease.outCubic(p); dy = (1 - a) * L.size * 0.25; }
        else if (mode === 'fade') { a = blockA; dy = (1 - blockA) * 12; }
        gi++;
        for (const pc of g.pieces) {
          let txt = pc.t;
          if (mode === 'type') { const shown = Math.floor(clamp((S.lt - at) / Math.max(0.01, dur)) * nC) - ci; ci += pc.t.length + 1; if (shown <= 0) continue; txt = pc.t.slice(0, shown); }
          if (a <= 0) continue;
          const px = ox + g.x + pc.x;
          if (pc.mark) {
            const mp = mode === 'words' ? ease.inOutCubic(clamp((S.lt - (at + (gi - 1) * step) - 0.2) / 0.45)) : mode === 'none' ? 1 : ease.inOutCubic(clamp((S.lt - at - dur) / 0.5));
            if (mp > 0) {
              ctx.save(); ctx.globalAlpha *= a;
              if (th.markStyle === 'block') { // blocco pieno ruotato con ombra (stile brutalista)
                const bx = px - 8, by = baseY - L.size * 0.86, bw = (pc.w + 16) * mp, bh = L.size * 1.1;
                ctx.translate(bx + bw / 2, by + bh / 2); ctx.rotate(-0.017); ctx.translate(-(bx + bw / 2), -(by + bh / 2));
                ctx.fillStyle = th.ink; ctx.fillRect(bx + 3, by + 3, bw, bh); ctx.fillStyle = o.markColor || th.markFill || th.accent; ctx.fillRect(bx, by, bw, bh);
              } else { ctx.fillStyle = o.markColor || th.marker; ctx.fillRect(px - 4, baseY - L.size * 0.78, (pc.w + 8) * mp, L.size * 0.98); }
              ctx.restore();
            }
          }
          const markOn = pc.mark && th.markStyle === 'block';
          ctx.save(); ctx.globalAlpha *= a; ctx.font = pc.strong ? L.fB : L.fN; ctx.fillStyle = markOn ? (o.markInk || th.markInk || '#fff') : pc.strong ? strongColor : color;
          if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = 12; }
          ctx.fillText(txt, px, baseY + dy); ctx.restore();
        }
      }
    });
    ctx.restore();
    return { h: L.h, w: L.width, lines: L.lines.length, end: at + dur };
  };

  // ---------- elementi base ----------
  C.badge = function (ctx, S, o) {
    const th = S.theme; const size = o.size || 28; const a = S.pr(o.at || 0, 0.4, 'outBack');
    if (a <= 0) return { w: 0, h: 0 };
    ctx.save(); ctx.font = font(th, size, 700, o.family || (th.kickerFont && o.mono !== false ? th.kickerFont : 'font')); if (th.kickerFont) ctx.letterSpacing = '1px'; const tw = ctx.measureText(o.text).width;
    const padX = size * 0.6, h = size * 1.7, w = tw + padX * 2; const x = o.align === 'center' ? o.x - w / 2 : o.align === 'right' ? o.x - w : o.x, y = o.y;
    popAt(ctx, x + w / 2, y + h / 2, clamp(a, 0, 1.2), () => {
      const rad = o.radius != null ? o.radius : th.radius === 0 ? 0 : h / 2;
      if (o.rotate) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate((o.rotate * Math.PI) / 180); ctx.translate(-(x + w / 2), -(y + h / 2)); }
      if (th.border && o.border !== false) { ctx.fillStyle = th.ink; rr(ctx, x + 3, y + 3, w, h, rad); ctx.fill(); }
      ctx.fillStyle = o.fill || th.badgeFill || th.accent; rr(ctx, x, y, w, h, rad); ctx.fill();
      if (th.border && o.border !== false) { ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = o.color || onColor(o.fill || th.badgeFill || th.accent, th); ctx.textBaseline = 'middle'; ctx.fillText(o.text, x + padX, y + h / 2 + 1);
    });
    ctx.restore(); return { w, h };
  };

  C.arrow = function (ctx, S, o) {
    const th = S.theme; const p = o.p != null ? o.p : S.pr(o.at || 0, o.d || 0.6, 'inOutCubic'); if (p <= 0) return;
    const { x1, y1, x2, y2 } = o; const cv = o.curve || 0;
    const mx = (x1 + x2) / 2 - (y2 - y1) * cv, my = (y1 + y2) / 2 + (x2 - x1) * cv;
    const q = (t) => ({ x: (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2, y: (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2 });
    ctx.save(); ctx.strokeStyle = o.color || th.ink; ctx.fillStyle = o.color || th.ink; ctx.lineWidth = o.width || 4; ctx.lineCap = 'round';
    if (o.dash) ctx.setLineDash(o.dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); const N = 40; for (let i = 1; i <= N * p; i++) { const pt = q(i / N); ctx.lineTo(pt.x, pt.y); } const end = q(p); ctx.lineTo(end.x, end.y); ctx.stroke();
    if (o.head !== false && p > 0.15) {
      const pre = q(Math.max(0, p - 0.02)); const ang = Math.atan2(end.y - pre.y, end.x - pre.x); const hs = (o.headSize || 18) * clamp((p - 0.15) / 0.2);
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(end.x - hs * Math.cos(ang - 0.45), end.y - hs * Math.sin(ang - 0.45)); ctx.lineTo(end.x - hs * Math.cos(ang + 0.45), end.y - hs * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  C.marker = function (ctx, S, o) { // evidenziatore su un'area
    const p = S.pr(o.at || 0, o.d || 0.5, 'inOutCubic'); if (p <= 0) return;
    ctx.save(); ctx.fillStyle = o.color || S.theme.marker; ctx.fillRect(o.x, o.y, o.w * p, o.h); ctx.restore();
  };
  C.underline = function (ctx, S, o) {
    const p = S.pr(o.at || 0, o.d || 0.5, 'inOutCubic'); if (p <= 0) return;
    ctx.save(); ctx.strokeStyle = o.color || S.theme.accent; ctx.lineWidth = o.width || 6; ctx.lineCap = 'round';
    ctx.beginPath(); const r = rng(J.hash('u' + o.x)); ctx.moveTo(o.x, o.y); ctx.quadraticCurveTo(o.x + o.w * p * 0.5, o.y + (r() - 0.3) * 8, o.x + o.w * p, o.y + (r() - 0.5) * 6); ctx.stroke(); ctx.restore();
  };

  C.counter = function (ctx, S, o) {
    const th = S.theme; const p = S.pr(o.at || 0, o.d || 1.2, 'outCubic'); if (p <= 0 && !o.always) return;
    const v = lerp(o.from || 0, o.to, p); const txt = (o.prefix || '') + (o.format ? o.format(v) : Math.round(v).toLocaleString('it-IT')) + (o.suffix || '');
    ctx.save(); ctx.globalAlpha *= clamp(p * 3); ctx.font = font(th, o.size || 120, 800, o.family || 'fontTitle'); ctx.fillStyle = o.color || th.accent; ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, o.x, o.y); ctx.restore();
  };

  C.image = function (ctx, S, o) {
    const im = S.img[o.key]; if (!im) throw new Error('immagine non caricata: ' + o.key);
    const a = S.pr(o.at || 0, o.d || 0.6); if (a <= 0) return;
    let { x, y, w, h } = o; const ir = im.width / im.height;
    if (o.fit === 'cover') { const r = w / h; let sw = im.width, sh = im.height, sx = 0, sy = 0; if (ir > r) { sw = im.height * r; sx = (im.width - sw) / 2; } else { sh = im.width / r; sy = (im.height - sh) / 2; } alpha(ctx, a, () => ctx.drawImage(im, sx, sy, sw, sh, x, y + (1 - a) * 20, w, h)); }
    else { const r = w / h; let dw = w, dh = h; if (ir > r) dh = w / ir; else dw = h * ir; alpha(ctx, a, () => ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2 + (1 - a) * 20, dw, dh)); }
  };

  // ---------- icone vettoriali semplici ----------
  C.icon = function (ctx, S, o) {
    const th = S.theme; const a = o.p != null ? o.p : S.pr(o.at || 0, 0.45, 'outBack'); if (a <= 0) return;
    const s = o.size || 80, x = o.x, y = o.y; const col = o.color || th.ink;
    popAt(ctx, x, y, clamp(a, 0, 1.25), () => {
      ctx.save(); ctx.translate(x - s / 2, y - s / 2); ctx.scale(s / 100, s / 100);
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = o.lw || 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const P = (pts, close) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); if (close) ctx.closePath(); };
      switch (o.name) {
        case 'check': P([[18, 52], [42, 76], [84, 26]]); ctx.stroke(); break;
        case 'cross': P([[24, 24], [76, 76]]); ctx.stroke(); P([[76, 24], [24, 76]]); ctx.stroke(); break;
        case 'warning': P([[50, 10], [92, 86], [8, 86]], true); ctx.stroke(); P([[50, 38], [50, 60]]); ctx.stroke(); ctx.beginPath(); ctx.arc(50, 73, 4, 0, 6.28); ctx.fill(); break;
        case 'doc': P([[22, 8], [62, 8], [80, 26], [80, 92], [22, 92]], true); ctx.stroke(); P([[62, 8], [62, 26], [80, 26]]); ctx.stroke(); [44, 60, 76].forEach((yy) => { P([[34, yy], [68, yy]]); ctx.stroke(); }); break;
        case 'scale': P([[50, 12], [50, 88]]); ctx.stroke(); P([[30, 88], [70, 88]]); ctx.stroke(); P([[14, 26], [86, 26]]); ctx.stroke(); P([[14, 26], [4, 54], [24, 54]], true); ctx.stroke(); P([[86, 26], [76, 54], [96, 54]], true); ctx.stroke(); break;
        case 'building': P([[10, 34], [50, 10], [90, 34]], true); ctx.stroke(); P([[12, 90], [88, 90]]); ctx.stroke(); [22, 40, 58, 76].forEach((xx) => { P([[xx, 42], [xx, 82]]); ctx.stroke(); }); break;
        case 'person': ctx.beginPath(); ctx.arc(50, 30, 16, 0, 6.28); ctx.stroke(); ctx.beginPath(); ctx.arc(50, 92, 34, Math.PI, 0); ctx.stroke(); break;
        case 'clock': ctx.beginPath(); ctx.arc(50, 50, 40, 0, 6.28); ctx.stroke(); P([[50, 24], [50, 50], [68, 62]]); ctx.stroke(); break;
        case 'book': P([[50, 22], [50, 86]]); ctx.stroke(); P([[50, 22], [12, 14], [12, 78], [50, 86], [88, 78], [88, 14]], true); ctx.stroke(); break;
        case 'bulb': ctx.beginPath(); ctx.arc(50, 40, 26, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke(); P([[38, 64], [38, 76], [62, 76], [62, 64]]); ctx.stroke(); P([[42, 88], [58, 88]]); ctx.stroke(); break;
        case 'question': ctx.beginPath(); ctx.arc(50, 34, 20, Math.PI * 1.05, Math.PI * 2.4); ctx.stroke(); P([[50, 54], [50, 64]]); ctx.stroke(); ctx.beginPath(); ctx.arc(50, 80, 5, 0, 6.28); ctx.fill(); break;
        case 'gavel': P([[18, 86], [56, 48]]); ctx.stroke(); ctx.save(); ctx.translate(64, 38); ctx.rotate(-Math.PI / 4); ctx.strokeRect(-24, -12, 48, 24); ctx.restore(); P([[50, 92], [92, 92]]); ctx.stroke(); break;
        case 'calendar': ctx.strokeRect(12, 20, 76, 70); P([[12, 40], [88, 40]]); ctx.stroke(); P([[32, 10], [32, 28]]); ctx.stroke(); P([[68, 10], [68, 28]]); ctx.stroke(); break;
        default: ctx.beginPath(); ctx.arc(50, 50, 30, 0, 6.28); ctx.stroke();
      }
      ctx.restore();
    });
  };

  // ---------- blocchi didattici ----------
  C.title = function (ctx, S, o) {
    const th = S.theme; const at = S.T(o.at || 0); const W = o.w || S.W * (S.vertical ? 0.86 : 0.78);
    const x = o.x != null ? o.x : (S.W - W) / 2; const size = o.size || (S.vertical ? 92 : 104);
    const Lt = C.layout(ctx, S, { text: o.title, size, weight: 700, family: 'fontTitle', w: W, lh: 1.12 });
    const Ls = o.subtitle ? C.layout(ctx, S, { text: o.subtitle, size: size * 0.4, weight: 400, w: W }) : null;
    const total = (o.kicker ? size * 0.75 : 0) + Lt.h + 40 + (Ls ? Ls.h : 0);
    let y = o.y != null ? o.y : (S.H - total) / 2;
    if (o.kicker) { alpha(ctx, S.pr(at, 0.5), () => { ctx.save(); ctx.font = font(th, size * 0.3, 700, th.kickerFont || 'font'); ctx.fillStyle = th.kickerColor || th.accent; ctx.textAlign = 'center'; ctx.letterSpacing = '6px'; ctx.fillText(o.kicker.toUpperCase(), x + W / 2, y + size * 0.3); ctx.restore(); }); y += size * 0.75; }
    C.text(ctx, S, { L: Lt, text: o.title, x, y, w: W, align: 'center', at: at + 0.15, mode: 'words' });
    y += Lt.h + 14;
    const lp = S.pr(at + 0.5, 0.7, 'inOutCubic'); ctx.save(); ctx.strokeStyle = th.accent2; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + W / 2 - 90 * lp, y); ctx.lineTo(x + W / 2 + 90 * lp, y); ctx.stroke(); ctx.restore();
    y += 26;
    if (Ls) C.text(ctx, S, { L: Ls, text: o.subtitle, x, y, w: W, align: 'center', at: at + 0.8, mode: 'fade', color: th.muted });
  };

  C.chapter = function (ctx, S, o) { // separatore di capitolo
    const th = S.theme; const at = S.T(o.at || 0); const cx = S.W / 2, cy = S.H / 2 - (S.vertical ? 120 : 60);
    const a = S.pr(at, 0.55, 'outBack');
    popAt(ctx, cx, cy, clamp(a, 0, 1.3), () => { ctx.save(); ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(cx, cy, 90, 0, 6.28); ctx.fill(); if (th.border) { ctx.strokeStyle = th.ink; ctx.lineWidth = 3; ctx.stroke(); } ctx.fillStyle = onColor(th.accent, th); ctx.font = font(th, 92, 800, 'fontTitle'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(o.num), cx, cy + 4); ctx.restore(); });
    const W = S.W * 0.8; C.text(ctx, S, { text: o.title, x: (S.W - W) / 2, y: cy + 130, w: W, size: S.vertical ? 72 : 78, weight: 700, family: 'fontTitle', align: 'center', at: at + 0.35 });
    if (o.subtitle) C.text(ctx, S, { text: o.subtitle, x: (S.W - W) / 2, y: cy + 250, w: W, size: 38, align: 'center', color: th.muted, at: at + 0.8, mode: 'fade' });
  };

  /** Elenco puntato progressivo. items: string | {text, at}. marker: 'num'|'dot'|'check'|'cross' */
  C.bullets = function (ctx, S, o) {
    const th = S.theme; const size = o.size || 46; const at0 = S.T(o.at || 0); const step = o.step || 0.9; const gap = o.gap || size * 0.7;
    const mW = size * 1.5; let y = o.y;
    o.items.forEach((it, i) => {
      const item = typeof it === 'string' ? { text: it } : it; const at = item.at != null ? S.T(item.at) : at0 + i * step;
      const L = C.layout(ctx, S, { text: item.text, size, w: o.w - mW, weight: o.weight || 500 });
      const a = ease.outBack(clamp((S.lt - at) / 0.45)); const cy = y + size * 0.62;
      if (a > 0) {
        const mk = item.marker || o.marker || 'num';
        popAt(ctx, o.x + size * 0.5, cy, clamp(a, 0, 1.2), () => {
          ctx.save();
          if (mk === 'num') { ctx.fillStyle = item.color || th.accent; ctx.beginPath(); ctx.arc(o.x + size * 0.5, cy, size * 0.5, 0, 6.28); ctx.fill(); if (th.border) { ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.stroke(); } ctx.fillStyle = onColor(item.color || th.accent, th); ctx.font = font(th, size * 0.55, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), o.x + size * 0.5, cy + 1); }
          else if (mk === 'dot') { ctx.fillStyle = item.color || th.accent; ctx.beginPath(); ctx.arc(o.x + size * 0.5, cy, size * 0.18, 0, 6.28); ctx.fill(); }
          else { ctx.restore(); C.icon(ctx, S, { name: mk, x: o.x + size * 0.5, y: cy, size: size * 0.9, p: 1, color: item.color || (mk === 'cross' ? th.bad : th.ok) }); ctx.save(); }
          ctx.restore();
        });
      }
      C.text(ctx, S, { L, text: item.text, x: o.x + mW, y, w: o.w - mW, at: at + 0.1, mode: o.mode || 'words', color: item.dim && S.lt > S.T(item.dim) ? th.muted : undefined });
      y += L.h + gap;
    });
    return { h: y - o.y - gap };
  };

  /** Box citazione normativa: {ref:'Art. 97 Cost.', text, x, y, w, at, title?} */
  C.norm = function (ctx, S, o) {
    const th = S.theme; const at = S.T(o.at || 0); const size = o.size || (S.vertical ? 42 : 40); const pad = 44;
    const L = C.layout(ctx, S, { text: '«' + o.text + '»', size, w: o.w - pad * 2 - 14, weight: 400, family: 'fontTitle', italic: true, lh: 1.38 });
    const h = L.h + pad * 2 + 30 + (o.title ? size * 0.9 : 0); const p = S.pr(at, 0.6, 'outCubic'); if (p <= 0) return { h };
    const y = o.y + (1 - p) * 40;
    alpha(ctx, p, () => {
      C.panel(ctx, S, { x: o.x, y, w: o.w, h });
      ctx.save(); ctx.fillStyle = th.accent; rr(ctx, o.x, y, 14, h, th.radius ? 7 : 0); ctx.fill(); ctx.restore();
      C.badge(ctx, S, { text: o.ref, x: o.x + pad - 8, y: y - 26, at: at + 0.2, size: 30, fill: th.accent2 });
      let ty = y + pad + 14;
      if (o.title) { ctx.save(); ctx.font = font(th, size * 0.62, 700); ctx.fillStyle = th.muted; ctx.fillText(o.title.toUpperCase(), o.x + pad + 14, ty + size * 0.4); ctx.restore(); ty += size * 0.9; }
      C.text(ctx, S, { L, text: '«' + o.text + '»', x: o.x + pad + 14, y: ty, at: at + 0.45, mode: o.mode || 'words', dur: o.dur, color: th.cardInk });
    });
    return { h };
  };

  /** Callout / box evidenza (es. "Trappola d'esame") */
  C.callout = function (ctx, S, o) {
    const th = S.theme; const at = S.T(o.at || 0); const size = o.size || 40; const pad = 36; const icS = size * 1.6;
    const L = C.layout(ctx, S, { text: o.text, size, w: o.w - pad * 2 - icS - 24 });
    const h = Math.max(L.h, icS) + pad * 2 + (o.label ? size : 0); const p = S.pr(at, 0.5, 'outBack'); if (p <= 0) return { h };
    const col = o.color || (o.kind === 'warning' ? th.bad : o.kind === 'ok' ? th.ok : th.accent);
    popAt(ctx, o.x + o.w / 2, o.y + h / 2, clamp(lerp(0.85, 1, p), 0, 1.05), () => alpha(ctx, clamp(p), () => {
      C.panel(ctx, S, { x: o.x, y: o.y, w: o.w, h, fill: o.fill || hexA(col, 0.10), stroke: col, shadow: 'none', lineWidth: 3 });
      C.icon(ctx, S, { name: o.icon || (o.kind === 'warning' ? 'warning' : o.kind === 'ok' ? 'check' : 'bulb'), x: o.x + pad + icS / 2, y: o.y + pad + icS / 2 + (o.label ? size : 0), size: icS, color: col, at: at + 0.15 });
      let ty = o.y + pad;
      if (o.label) { ctx.save(); ctx.font = font(th, size * 0.7, 800); ctx.fillStyle = col; ctx.fillText(o.label.toUpperCase(), o.x + pad, ty + size * 0.6); ctx.restore(); ty += size; }
      C.text(ctx, S, { L, text: o.text, x: o.x + pad + icS + 24, y: ty, at: at + 0.3 });
    }));
    return { h };
  };

  // ---------- schemi ----------
  function nodeBox(ctx, S, n, size) {
    const th = S.theme; const maxW = n.w || (S.vertical ? 420 : 380);
    const L = C.layout(ctx, S, { text: n.label, size: n.size || size, weight: n.kind === 'root' ? 700 : 600, w: maxW - 40 });
    const w = n.w || Math.min(maxW, L.width + 56), h = L.h + 40; return { L, w, h, x: n.x - w / 2, y: n.y - h / 2 };
  }
  function edgePoint(b, tx, ty) { // punto sul bordo del box verso (tx,ty)
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = tx - cx, dy = ty - cy; if (!dx && !dy) return { x: cx, y: cy };
    const s = Math.min(Math.abs((b.w / 2 + 6) / (dx || 1e-9)), Math.abs((b.h / 2 + 6) / (dy || 1e-9))); return { x: cx + dx * s, y: cy + dy * s };
  }
  /** Mappa concettuale: nodes [{id,label,x,y,at,kind:'root'|'node'|'leaf'|'ok'|'bad', w}], edges [{from,to,at,label,curve,dash}] (x,y = centro) */
  C.map = function (ctx, S, o) {
    const th = S.theme; const size = o.size || (S.vertical ? 38 : 34); const at0 = S.T(o.at || 0);
    const B = {}; o.nodes.forEach((n, i) => { B[n.id] = Object.assign(nodeBox(ctx, S, n, size), { n, at: n.at != null ? S.T(n.at) : at0 + i * (o.step || 0.5) }); });
    for (const e of o.edges || []) {
      const a = B[e.from], b = B[e.to]; if (!a || !b) throw new Error('map: edge con id sconosciuto ' + e.from + '->' + e.to);
      const eat = e.at != null ? S.T(e.at) : Math.max(a.at, b.at - 0.3);
      const p1 = edgePoint(a, b.n.x, b.n.y), p2 = edgePoint(b, a.n.x, a.n.y);
      C.arrow(ctx, S, { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, at: eat, d: 0.5, color: e.color || th.muted, width: 3.5, curve: e.curve || 0, dash: e.dash, head: e.head });
      if (e.label) alpha(ctx, S.pr(eat + 0.4, 0.4), () => { ctx.save(); ctx.font = font(th, size * 0.72, 600, 'font', true); ctx.fillStyle = th.muted; ctx.textAlign = 'center'; const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2; ctx.fillStyle = th.bg; const tw = ctx.measureText(e.label).width; ctx.fillRect(mx - tw / 2 - 8, my - size * 0.55, tw + 16, size * 0.9); ctx.fillStyle = th.muted; ctx.fillText(e.label, mx, my + size * 0.2); ctx.restore(); });
    }
    for (const id in B) {
      const b = B[id], n = b.n; const a = ease.outBack(clamp((S.lt - b.at) / 0.45)); if (a <= 0) continue;
      const kind = n.kind || 'node'; const fill = n.fill || (kind === 'root' ? th.accent : kind === 'ok' ? hexA(th.ok, 0.15) : kind === 'bad' ? hexA(th.bad, 0.12) : kind === 'leaf' ? th.bg2 : th.card);
      const ink = kind === 'root' ? onColor(fill, th) : th.cardInk; const hl = n.highlight != null && S.lt >= S.T(n.highlight);
      popAt(ctx, n.x, n.y, clamp(a, 0, 1.2) * (hl ? 1 + 0.04 * Math.sin(clamp((S.lt - S.T(n.highlight)) / 0.4) * Math.PI) : 1), () => {
        C.panel(ctx, S, { x: b.x, y: b.y, w: b.w, h: b.h, fill, stroke: hl ? th.accent2 : kind === 'ok' ? th.ok : kind === 'bad' ? th.bad : undefined, lineWidth: hl ? 5 : 2 });
        C.text(ctx, S, { L: b.L, text: n.label, x: b.x + 20, y: b.y + 20, w: b.w - 40, align: 'center', mode: 'none', color: ink, strongColor: kind === 'root' ? th.accent2 : th.accent });
      });
    }
    return B;
  };

  /** Iter / processo a fasi: steps [{label, sub, at}], x,y,w (h auto), dir 'h'|'v', active: tempo/cue da cui evidenziare l'ultimo apparso */
  C.flow = function (ctx, S, o) {
    const th = S.theme; const dir = o.dir || (S.vertical ? 'v' : 'h'); const n = o.steps.length; const size = o.size || (S.vertical ? 44 : n > 4 ? 32 : 38);
    const gap = o.gap || (dir === 'h' ? 70 : 56); const at0 = S.T(o.at || 0);
    const bw = dir === 'h' ? (o.w - gap * (n - 1)) / n : o.w; const lay = o.steps.map((s) => C.layout(ctx, S, { text: s.label, size, weight: 700, w: bw - 40 }));
    const subL = o.steps.map((s) => (s.sub ? C.layout(ctx, S, { text: s.sub, size: Math.max(24, size * 0.75), w: bw - 40 }) : null));
    const bh = o.h || Math.max(...lay.map((l, i) => l.h + (subL[i] ? subL[i].h + 10 : 0))) + 90;
    const times = o.steps.map((s, i) => (s.at != null ? S.T(s.at) : at0 + i * (o.step || 0.8)));
    let lastShown = -1; times.forEach((t, i) => { if (S.lt >= t) lastShown = i; });
    o.steps.forEach((s, i) => {
      const x = dir === 'h' ? o.x + i * (bw + gap) : o.x, y = dir === 'h' ? o.y : o.y + i * (bh + gap);
      if (i > 0) { const px = dir === 'h' ? x - gap + 8 : x + bw / 2, py = dir === 'h' ? y + bh / 2 : y - gap + 8; C.arrow(ctx, S, { x1: px, y1: py, x2: dir === 'h' ? x - 10 : px, y2: dir === 'h' ? py : y - 10, at: times[i] - 0.35, d: 0.35, color: th.muted, width: 4, headSize: 16 }); }
      const a = ease.outBack(clamp((S.lt - times[i]) / 0.45)); if (a <= 0) return;
      const active = o.highlightLast !== false && i === lastShown; const done = o.highlightLast !== false && i < lastShown;
      popAt(ctx, x + bw / 2, y + bh / 2, clamp(a, 0, 1.2), () => {
        C.panel(ctx, S, { x, y, w: bw, h: bh, fill: active ? th.card : done ? th.bg2 : th.card, stroke: active ? th.accent : undefined, lineWidth: active ? 4 : 2 });
        C.badge(ctx, S, { text: s.num || String(i + 1), x: x + 18, y: y - 22, size: 26, at: -99, fill: active ? th.accent : th.muted });
        C.text(ctx, S, { L: lay[i], text: s.label, x: x + 20, y: y + 40, w: bw - 40, align: 'center', mode: 'none', color: th.cardInk });
        if (subL[i]) C.text(ctx, S, { L: subL[i], text: s.sub, x: x + 20, y: y + 50 + lay[i].h, w: bw - 40, align: 'center', mode: 'none', color: th.muted });
      });
    });
    return { h: dir === 'h' ? bh : n * bh + (n - 1) * gap, bw, bh };
  };

  /** Piramide (es. gerarchia delle fonti). levels dall'alto: [{label, sub, at}] ; x = centro, y = top, w = base, h = altezza totale */
  C.pyramid = function (ctx, S, o) {
    const th = S.theme; const n = o.levels.length; const lh = o.h / n; const at0 = S.T(o.at || 0); const size = o.size || (S.vertical ? 34 : 34);
    o.levels.forEach((lv, i) => {
      const at = lv.at != null ? S.T(lv.at) : at0 + i * (o.step || 0.6); const a = ease.outCubic(clamp((S.lt - at) / 0.5)); if (a <= 0) return;
      const y = o.y + i * lh, wTop = o.w * (0.3 + 0.7 * i / n), wBot = o.w * (0.3 + 0.7 * (i + 1) / n); const g = 6;
      const col = lv.color || mix(th.accent, th.accent2, n > 1 ? i / (n - 1) : 0);
      alpha(ctx, a, () => {
        ctx.save(); ctx.translate(0, (1 - a) * -30);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(o.x - wTop / 2, y + g); ctx.lineTo(o.x + wTop / 2, y + g); ctx.lineTo(o.x + wBot / 2, y + lh - g); ctx.lineTo(o.x - wBot / 2, y + lh - g); ctx.closePath(); ctx.fill();
        const hl = lv.highlight != null && S.lt >= S.T(lv.highlight); if (hl) { ctx.strokeStyle = th.ink; ctx.lineWidth = 5; ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const maxW = wTop * 0.86; let fs = size; ctx.font = font(th, fs, 700); // riduce il testo finché entra nel trapezio
        while (fs > 16 && ctx.measureText(lv.label).width > maxW) { fs -= 1; ctx.font = font(th, fs, 700); }
        ctx.fillText(lv.label, o.x, y + lh / 2 - (lv.sub ? fs * 0.38 : 0));
        if (lv.sub) { let ss = Math.max(fs * 0.7, 20); ctx.font = font(th, ss, 500); while (ss > 14 && ctx.measureText(lv.sub).width > maxW) { ss -= 1; ctx.font = font(th, ss, 500); } ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText(lv.sub, o.x, y + lh / 2 + fs * 0.55); }
        ctx.restore();
      });
    });
  };

  /** Linea del tempo: events [{date, label, at}] orizzontale (o verticale se S.vertical) */
  C.timeline = function (ctx, S, o) {
    const th = S.theme; const n = o.events.length; const at0 = S.T(o.at || 0); const size = o.size || 32; const vert = o.dir ? o.dir === 'v' : S.vertical;
    const times = o.events.map((e, i) => (e.at != null ? S.T(e.at) : at0 + 0.4 + i * (o.step || 0.8)));
    const lp = clamp((S.lt - at0) / Math.max(0.6, times[n - 1] - at0 + 0.3));
    ctx.save(); ctx.strokeStyle = th.muted; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath();
    if (vert) { ctx.moveTo(o.x, o.y); ctx.lineTo(o.x, o.y + o.h * lp); } else { ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w * lp, o.y); } ctx.stroke(); ctx.restore();
    o.events.forEach((e, i) => {
      const f = n === 1 ? 0.5 : i / (n - 1); const px = vert ? o.x : o.x + o.w * (0.04 + 0.92 * f), py = vert ? o.y + o.h * (0.04 + 0.92 * f) : o.y;
      const a = ease.outBack(clamp((S.lt - times[i]) / 0.45)); if (a <= 0) return;
      popAt(ctx, px, py, clamp(a, 0, 1.3), () => { ctx.save(); ctx.fillStyle = e.color || th.accent; ctx.beginPath(); ctx.arc(px, py, 16, 0, 6.28); ctx.fill(); ctx.fillStyle = th.bg; ctx.beginPath(); ctx.arc(px, py, 6, 0, 6.28); ctx.fill(); ctx.restore(); });
      alpha(ctx, clamp(a), () => {
        ctx.save(); ctx.font = font(th, size * 1.05, 800, 'fontTitle'); ctx.fillStyle = e.color || th.accent;
        if (vert) { ctx.textAlign = 'left'; ctx.fillText(e.date, px + 40, py - 4); ctx.restore(); C.text(ctx, S, { text: e.label, x: px + 40, y: py + 6, w: o.labelW || S.W - px - 120, size: size * 0.85, mode: 'none' }); }
        else { ctx.textAlign = 'center'; const up = o.alternate !== false && i % 2 === 1; ctx.fillText(e.date, px, up ? py + 70 : py - 36); ctx.restore(); const w = o.labelW || Math.min(360, o.w / n + 40); C.text(ctx, S, { text: e.label, x: px - w / 2, y: up ? py - 46 - size * 1.3 * 2 : py + 40, w, size: size * 0.8, align: 'center', mode: 'none' }); }
      });
    });
  };

  // ---------- quiz ----------
  /** {question, options:[...], correct: indice, at, step, countdown: secondi, countdownAt, revealAt, explanation, ref, label:'Domanda 1/10'} */
  C.quiz = function (ctx, S, o) {
    const th = S.theme; const V = S.vertical; const at = S.T(o.at || 0); const step = o.step || 0.35; const nOpt = o.options.length;
    const optsAt = at + 0.8; let cdLen = o.countdown != null ? o.countdown : 5;
    let cdAt = o.countdownAt != null ? S.T(o.countdownAt) : (o.optionsAt ? S.T(o.optionsAt[nOpt - 1]) + 1 : optsAt + nOpt * step + 0.3);
    const revealAt = o.revealAt != null ? S.T(o.revealAt) : cdAt + cdLen;
    if (o.revealAt != null && o.countdownAt == null && o.countdown == null) cdLen = Math.max(1, revealAt - cdAt); // countdown = la pausa nell'audio
    else if (o.revealAt != null && o.countdownAt == null) cdAt = revealAt - cdLen;
    const M = V ? 70 : 140; const W = S.W - M * 2; let y = o.y != null ? o.y : V ? 230 : 110;
    if (o.label) { C.badge(ctx, S, { text: o.label, x: M, y, at, size: V ? 34 : 28 }); y += V ? 100 : 80; }
    const qs = o.qSize || (V ? 56 : 54);
    const Lq = C.layout(ctx, S, { text: o.question, size: qs, weight: 700, family: 'fontTitle', w: W - (V ? 0 : 200), lh: 1.18 });
    C.text(ctx, S, { L: Lq, text: o.question, x: M, y, at: at + 0.1 });
    // countdown
    const cdX = S.W - M - (V ? 60 : 80), cdY = V ? y - 60 : y + 70, R = V ? 56 : 62; // verticale: in alto a destra, accanto all'etichetta
    if (cdLen > 0 && S.lt >= cdAt - 0.3 && S.lt < revealAt + 0.6) {
      const a = clamp((S.lt - cdAt + 0.3) / 0.3) * (1 - clamp((S.lt - revealAt) / 0.6)); const rem = clamp((revealAt - S.lt) / cdLen);
      alpha(ctx, a, () => { ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = th.bg2; ctx.beginPath(); ctx.arc(cdX, cdY, R, 0, 6.28); ctx.stroke(); ctx.strokeStyle = rem < 0.25 ? th.bad : th.accent; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cdX, cdY, R, -Math.PI / 2, -Math.PI / 2 + 6.283 * rem); ctx.stroke(); ctx.fillStyle = th.ink; ctx.font = font(th, R * 0.95, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(Math.max(0, Math.ceil(revealAt - S.lt))), cdX, cdY + 3); ctx.restore(); });
    }
    y += Lq.h + (V ? 50 : 60);
    // opzioni
    const cols = V ? 1 : nOpt === 4 ? 2 : 1; const gx = 36, gy = V ? 22 : 30; const ow = cols === 2 ? (W - gx) / 2 : W; const os = o.optSize || (V ? 44 : 38);
    const Ls = o.options.map((t) => C.layout(ctx, S, { text: t, size: os, w: ow - 150 }));
    const oh = Math.max(...Ls.map((l) => l.h)) + (V ? 44 : 56); const revealed = S.lt >= revealAt; const rp = ease.outCubic(clamp((S.lt - revealAt) / 0.5));
    o.options.forEach((t, i) => {
      const r = Math.floor(i / cols), c = i % cols; const x = M + c * (ow + gx), yy = y + r * (oh + gy);
      const oat = o.optionsAt ? S.T(o.optionsAt[i]) : optsAt + i * step; const a = ease.outBack(clamp((S.lt - oat) / 0.45)); if (a <= 0) return;
      const isC = i === o.correct; const dim = revealed && !isC ? lerp(1, 0.38, rp) : 1;
      alpha(ctx, dim, () => popAt(ctx, x + ow / 2, yy + oh / 2, clamp(a, 0, 1.15) * (isC && revealed ? 1 + 0.05 * Math.sin(rp * Math.PI) : 1), () => {
        C.panel(ctx, S, { x, y: yy, w: ow, h: oh, fill: isC && revealed ? mix(th.card[0] === '#' ? th.card : '#ffffff', th.ok, 0.22 * rp) : th.card, stroke: isC && revealed ? th.ok : undefined, lineWidth: isC && revealed ? 5 : 2 });
        ctx.save(); const lx = x + 50, ly = yy + oh / 2; const lf = isC && revealed ? th.ok : th.badgeFill || th.accent; ctx.fillStyle = lf; ctx.beginPath(); ctx.arc(lx, ly, 30, 0, 6.28); ctx.fill(); if (th.border) { ctx.strokeStyle = th.ink; ctx.lineWidth = 2; ctx.stroke(); } ctx.fillStyle = onColor(lf, th); ctx.font = font(th, 32, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ABCDEFG'[i], lx, ly + 1); ctx.restore();
        C.text(ctx, S, { L: Ls[i], text: t, x: x + 100, y: yy + (oh - Ls[i].h) / 2, mode: 'none', color: th.cardInk });
        if (isC && revealed) C.icon(ctx, S, { name: 'check', x: x + ow - 50, y: yy + oh / 2, size: 54, color: th.ok, p: ease.outBack(clamp((S.lt - revealAt - 0.1) / 0.4)) });
      }));
    });
    y += Math.ceil(nOpt / cols) * (oh + gy) + (V ? 30 : 20);
    if (o.explanation) {
      const ea = revealAt + 0.7; const res = C.callout(ctx, S, { x: M, y, w: W, text: o.explanation, at: ea, kind: 'ok', label: o.explanationLabel || 'Perché', icon: 'bulb', size: V ? 40 : 34 });
      if (o.ref) C.badge(ctx, S, { text: o.ref, x: M + W - 24, y: y - 22, at: ea + 0.3, size: V ? 30 : 26, fill: th.accent2, align: 'right' });
      y += res.h;
    }
    return { revealAt, end: y };
  };

  // ---------- overlay ----------
  let chunkCache = null;
  function dispWords(words) { // 'd' = testo da mostrare; d === '' => la parola estende la precedente (blocco sostituito)
    const out = [];
    for (const w of words) { const d = w.d != null ? w.d : w.w; if (d === '' && out.length) out[out.length - 1].e = w.e; else if (d !== '') out.push({ w: d, s: w.s, e: w.e }); }
    return out;
  }
  function buildChunks(words, maxChars, gapS) {
    const out = []; let cur = null;
    for (const w of words) {
      const prev = cur && cur.words[cur.words.length - 1];
      const brk = !cur || w.s - prev.e > gapS || /[.?!;:]$/.test(prev.w) || cur.len + w.w.length + 1 > maxChars;
      if (brk) { cur = { words: [], len: 0, s: w.s, e: w.e }; out.push(cur); }
      cur.words.push(w); cur.len += w.w.length + 1; cur.e = w.e;
    }
    return out;
  }
  /** Didascalie karaoke dalle parole di words.json */
  C.captions = function (ctx, S, o = {}) {
    if (!S.words) return; const th = S.theme; const V = S.vertical;
    const maxChars = o.maxChars || (V ? 26 : 44); const key = maxChars + '|' + (o.gap || 0.55);
    if (!chunkCache || chunkCache.key !== key) chunkCache = { key, chunks: buildChunks(dispWords(S.words.words), maxChars, o.gap || 0.55) };
    const t = S.t; const hold = 0.35; const ch = chunkCache.chunks.find((c) => t >= c.s - 0.05 && t < c.e + hold); if (!ch) return;
    const a = clamp((t - ch.s + 0.05) / 0.12) * clamp((ch.e + hold - t) / 0.12);
    const size = o.size || (V ? 54 : 44); const y = o.y != null ? o.y : V ? S.H * 0.805 : S.H - 120;
    ctx.save(); ctx.font = font(th, size, 700); ctx.textBaseline = 'middle';
    const sp = ctx.measureText(' ').width; const ws = ch.words.map((w) => ctx.measureText(w.w).width); const tw = ws.reduce((x, y) => x + y, 0) + sp * (ws.length - 1);
    const padX = 30, h = size * 1.6; const x0 = (S.W - tw) / 2;
    ctx.globalAlpha *= a;
    if (o.bg !== false) { ctx.fillStyle = o.bg || th.captionBg || 'rgba(15,20,30,0.78)'; rr(ctx, x0 - padX, y - h / 2, tw + padX * 2, h, th.radius === 0 ? 0 : h / 2.4); ctx.fill(); }
    let x = x0;
    ch.words.forEach((w, i) => {
      const active = t >= w.s && t < w.e + 0.08; const said = t >= w.s;
      ctx.fillStyle = active ? (o.activeColor || th.captionActive || '#FFD54A') : said ? (o.color || '#FFFFFF') : (o.upcomingColor || 'rgba(255,255,255,0.72)');
      ctx.fillText(w.w, x, y + 2); x += ws[i] + sp;
    });
    ctx.restore();
  };

  C.progress = function (ctx, S, o = {}) {
    const th = S.theme; const h = o.h || 8; const y = o.top ? 0 : S.H - h;
    ctx.save(); ctx.fillStyle = hexA(th.ink, 0.08); ctx.fillRect(0, y, S.W, h); ctx.fillStyle = o.color || th.accent; ctx.fillRect(0, y, S.W * clamp(S.t / S.video.duration), h);
    if (o.chapters) { ctx.fillStyle = th.bg; for (const c of o.chapters) { const x = S.W * (J.resolveTime(c) / S.video.duration); ctx.fillRect(x - 2, y, 4, h); } }
    ctx.restore();
  };

  C.lowerThird = function (ctx, S, o) {
    const th = S.theme; const at = S.T(o.at || 0); const end = o.until != null ? S.T(o.until) : at + (o.dur || 4);
    const p = ease.outCubic(clamp((S.lt - at) / 0.5)) * (1 - clamp((S.lt - end) / 0.4)); if (p <= 0) return;
    const size = o.size || 38; ctx.save(); ctx.font = font(th, size, 700); const w = Math.max(ctx.measureText(o.title).width, o.sub ? ctx.measureText(o.sub).width * 0.7 : 0) + 80; ctx.restore();
    const x = (o.x != null ? o.x : 80) - (1 - p) * (w + 100), y = o.y != null ? o.y : S.H - (S.vertical ? 520 : 260); const h = o.sub ? size * 2.6 : size * 1.8;
    alpha(ctx, clamp(p * 2), () => {
      C.panel(ctx, S, { x, y, w, h, radius: 10 }); ctx.save(); ctx.fillStyle = th.accent; ctx.fillRect(x, y, 10, h);
      ctx.fillStyle = th.cardInk; ctx.font = font(th, size, 700); ctx.fillText(o.title, x + 34, y + size * 1.2);
      if (o.sub) { ctx.fillStyle = th.muted; ctx.font = font(th, size * 0.7, 500); ctx.fillText(o.sub, x + 34, y + size * 2.1); } ctx.restore();
    });
  };

  /** Logo/brand testuale in un angolo */
  C.brand = function (ctx, S, o) {
    const th = S.theme; ctx.save(); ctx.font = font(th, o.size || 26, 800); ctx.fillStyle = o.color || hexA(th.ink, 0.55); ctx.textAlign = 'right';
    ctx.fillText(o.text, S.W - (o.margin || 50), (o.top !== false ? (o.margin || 50) + 20 : S.H - (o.margin || 50))); ctx.restore();
  };
})();
