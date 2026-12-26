/* ==========================================================================
   draw2d.js — Vẽ bản vẽ đường hình 2D: ba hình chiếu trên cùng một tờ.
     • Hình chiếu đứng (profile)      : X = x, Y = z
     • Hình chiếu bằng (nửa chiều rộng): X = x, Y = -gap - y  (ĐT ở trên, y tăng xuống)
     • Hình chiếu cạnh (body plan)     : X = Xbp ± y, Y = z  (trái: đuôi, phải: mũi)
   Hình chiếu cạnh đặt cùng độ cao với hình chiếu đứng nên các đường nước
   dóng ngang được; nửa chiều rộng chuyển từ hình chiếu bằng sang hình chiếu
   cạnh bằng đường dóng 45° (đường phân giác).
   ========================================================================== */
'use strict';

class LinesSheet {
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts;
    this.model = null;
    this.state = { sel: null, point: null, opts: {} };
    this.view = { cx: 0, cy: 0, s: 10 };
    this.userMoved = false;
    this.hits = [];
    this.hover = null;
    this.W = 300; this.H = 150;
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas.parentElement);
    if (opts.interactive !== false) this.bindEvents();
  }

  /* ---------------- thiết lập ---------------- */
  setModel(m) {
    this.model = m;
    const gap = Math.max(0.9, 0.24 * m.B);
    const margin = Math.max(1.4, 0.075 * m.L);
    const Xbp = m.Loa + margin + m.Bd;
    const pad = Math.max(0.8, 0.035 * m.L);
    this.lay = {
      gap, Xbp, pad,
      bounds: {
        all: [-pad * 1.6, -gap - m.Bd - pad * 1.9, Xbp + m.Bd + pad * 1.6, m.zTop + pad * 1.6],
        profile: [-pad * 1.6, -pad * 0.6, m.Loa + pad, m.zTop + pad * 1.4],
        plan: [-pad * 1.6, -gap - m.Bd - pad * 1.8, m.Loa + pad, -gap + pad * 0.6],
        body: [Xbp - m.Bd - pad, -pad * 0.8, Xbp + m.Bd + pad * 1.6, m.zTop + pad * 1.4]
      }
    };
    if (!this.userMoved) this.fit(this.fitName || 'all', false);
    this.draw();
  }
  setState(st) { this.state = st; this.draw(); }

  resize() {
    const r = this.cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.W = Math.max(50, r.width); this.H = Math.max(50, r.height);
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px';
    this.dpr = dpr;
    if (this.model && !this.userMoved) this.fit(this.fitName || 'all', false);
    this.draw();
  }

  fit(name, redraw = true) {
    if (!this.lay) return;
    this.fitName = name;
    const b = this.lay.bounds[name] || this.lay.bounds.all;
    const padPx = 24;
    const s = Math.min((this.W - 2 * padPx) / (b[2] - b[0]), (this.H - 2 * padPx) / (b[3] - b[1]));
    this.view = { cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, s: Math.max(0.5, s) };
    this.userMoved = false;
    if (redraw) this.draw();
  }

  w2s(X, Y) { return [(X - this.view.cx) * this.view.s + this.W / 2, this.H / 2 - (Y - this.view.cy) * this.view.s]; }
  s2w(px, py) { return [(px - this.W / 2) / this.view.s + this.view.cx, this.view.cy - (py - this.H / 2) / this.view.s]; }

  /* các phép ánh xạ cho từng hình chiếu */
  P(x, z) { return this.w2s(x, z); }
  Hb(x, y) { return this.w2s(x, -this.lay.gap - y); }
  Bp(y, z, side) { return this.w2s(this.lay.Xbp + (side === 'aft' ? -y : y), z); }

  /* ---------------- sự kiện chuột / cảm ứng ---------------- */
  bindEvents() {
    const cv = this.cv;
    const pointers = new Map();
    let drag = null, pinch = null;
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pointers.size === 1) drag = { x: e.offsetX, y: e.offsetY, cx: this.view.cx, cy: this.view.cy, moved: false };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.view.s };
        drag = null;
      }
    });
    cv.addEventListener('pointermove', e => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.s * d / pinch.d) / this.view.s);
        return;
      }
      if (drag) {
        const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) {
          this.view.cx = drag.cx - dx / this.view.s;
          this.view.cy = drag.cy + dy / this.view.s;
          this.userMoved = true;
          this.draw();
        }
        return;
      }
      this.handleHover(e.offsetX, e.offsetY);
    });
    const up = e => {
      if (drag && !drag.moved && pointers.size === 1) this.handleClick(e.offsetX, e.offsetY);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => {
      if (this.hover) { this.hover = null; this.draw(); }
      this.opts.onHover && this.opts.onHover(null);
    });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    cv.addEventListener('dblclick', () => this.fit('all'));
  }

  zoomAt(px, py, f) {
    const [wx, wy] = this.s2w(px, py);
    const s = Math.min(4000, Math.max(0.5, this.view.s * f));
    this.view.s = s;
    this.view.cx = wx - (px - this.W / 2) / s;
    this.view.cy = wy + (py - this.H / 2) / s;
    this.userMoved = true;
    this.draw();
  }

  nearest(px, py) {
    let best = null, bd = 8;
    for (const h of this.hits) {
      const p = h.pts;
      for (let i = 0; i < p.length - 1; i++) {
        const d = segDist(px, py, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]);
        if (d < bd) { bd = d; best = h; }
      }
    }
    return best;
  }

  handleClick(px, py) {
    const h = this.nearest(px, py);
    if (this.opts.onSelect) this.opts.onSelect(h ? h.sel : null);
  }

  handleHover(px, py) {
    if (this.opts.noHover) { this.cv.style.cursor = 'grab'; return; }
    const h = this.nearest(px, py);
    const key = h ? h.sel.type + h.sel.idx : null;
    const prev = this.hover ? this.hover.type + this.hover.idx : null;
    this.cv.style.cursor = h ? 'pointer' : 'grab';
    if (key !== prev) { this.hover = h ? h.sel : null; this.draw(); }
    if (this.opts.onHover && this.model) {
      const [X, Y] = this.s2w(px, py);
      const m = this.model, lay = this.lay;
      const f = v => I18N.num(v, 3);
      let txt;
      if (X > m.Loa + (lay.Xbp - m.Bd - m.Loa) / 2) {
        const side = I18N.tr(X < lay.Xbp ? 'phía đuôi' : 'phía mũi');
        txt = `${I18N.tr('Hình chiếu cạnh')} (${side}) · y = ${f(Math.abs(X - lay.Xbp))} m · z = ${f(Y)} m`;
      } else if (Y < -lay.gap / 2) {
        txt = `${I18N.tr('Hình chiếu bằng')} · x = ${f(X)} m · y = ${f(-lay.gap - Y)} m`;
      } else {
        txt = `${I18N.tr('Hình chiếu đứng')} · x = ${f(X)} m · z = ${f(Y)} m`;
      }
      if (h && this.opts.describe) txt += ' · ' + this.opts.describe(h.sel);
      this.opts.onHover(txt);
    }
  }

  /* ---------------- vẽ ---------------- */
  colors() {
    const cs = getComputedStyle(document.documentElement);
    const g = n => cs.getPropertyValue(n).trim();
    return {
      paper: g('--paper'), ink: g('--ink'), muted: g('--muted'), frame: g('--rule'),
      st: g('--c-st'), wl: g('--c-wl'), bt: g('--c-bt'), sel: g('--c-sel'), guide: g('--c-guide'),
      hover: g('--c-hover'), mono: g('--font-mono') || 'monospace', sans: g('--font-sans') || 'sans-serif'
    };
  }

  draw() {
    if (!this.model || !this.lay) return;
    const ctx = this.ctx, m = this.model, lay = this.lay, C = this.colors();
    const st = this.state, o = st.opts || {};
    const mono = !!o.mono;           // chế độ kiểm tra: không lộ màu họ đường
    const col = t => mono ? C.muted : C[t];
    this.hits = [];
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    const s = this.view.s;
    const zTop = m.zTop, Bd = m.Bd, Loa = m.Loa, gap = lay.gap, Xbp = lay.Xbp;
    const sel = st.sel, hov = this.hover;
    const isSel = (t, i) => sel && sel.type === t && sel.idx === i;
    const isHov = (t, i) => hov && hov.type === t && hov.idx === i;

    const stroke = (pts, color, w, dash, alpha = 1) => {
      if (pts.length < 2) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color; ctx.lineWidth = w;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    };
    const hit = (pts, selObj) => this.hits.push({ pts, sel: selObj });
    const text = (t, x, y, opt = {}) => {
      ctx.save();
      ctx.fillStyle = opt.color || C.ink;
      ctx.font = `${opt.weight || 500} ${opt.size || 11}px ${opt.font || C.mono}`;
      ctx.textAlign = opt.align || 'center';
      ctx.textBaseline = opt.base || 'middle';
      if (opt.halo) {
        ctx.lineWidth = 3; ctx.strokeStyle = C.paper; ctx.strokeText(t, x, y);
      }
      ctx.fillText(t, x, y);
      ctx.restore();
    };
    const showLabels = o.labels !== false;
    const fam = { st: o.showSt !== false, wl: o.showWl !== false, bt: o.showBt !== false };

    /* ---- 1. Vết mặt phẳng (lưới) ---- */
    const traceA = 0.32, tw = 0.9;
    if (o.grid !== false) {
      m.stations.forEach((S, i) => {
        if (!fam.st) return;
        const a = S.half ? traceA * 0.7 : traceA;
        const p1 = [this.P(S.x, 0), this.P(S.x, zTop)];
        const p2 = [this.Hb(S.x, 0), this.Hb(S.x, Bd)];
        stroke(p1, col('st'), tw, S.half ? [3, 3] : null, a);
        stroke(p2, col('st'), tw, S.half ? [3, 3] : null, a);
        hit(p1, { type: 'st', idx: i }); hit(p2, { type: 'st', idx: i });
      });
      m.wls.forEach((W, j) => {
        if (!fam.wl) return;
        const p1 = [this.P(-lay.pad * 0.3, W.z), this.P(Loa, W.z)];
        const p2 = [this.Bp(Bd, W.z, 'aft'), this.Bp(Bd, W.z, 'fwd')];
        stroke(p1, col('wl'), tw, null, traceA);
        stroke(p2, col('wl'), tw, null, traceA);
        hit(p1, { type: 'wl', idx: j }); hit(p2, { type: 'wl', idx: j });
      });
      m.bts.forEach((Bt, k) => {
        if (!fam.bt) return;
        const p1 = [this.Hb(-lay.pad * 0.3, Bt.c), this.Hb(Loa, Bt.c)];
        const p2 = [this.Bp(Bt.c, 0, 'aft'), this.Bp(Bt.c, zTop, 'aft')];
        const p3 = [this.Bp(Bt.c, 0, 'fwd'), this.Bp(Bt.c, zTop, 'fwd')];
        stroke(p1, col('bt'), tw, null, traceA);
        stroke(p2, col('bt'), tw, null, traceA);
        stroke(p3, col('bt'), tw, null, traceA);
        hit(p1, { type: 'bt', idx: k }); hit(p2, { type: 'bt', idx: k }); hit(p3, { type: 'bt', idx: k });
      });
    }

    /* ---- 2. Đường chuẩn: đường cơ bản, đường tâm, ĐNTK ---- */
    stroke([this.P(-lay.pad * 0.6, 0), this.P(Loa + lay.pad * 0.4, 0)], C.ink, 1.3);
    stroke([this.Bp(Bd + lay.pad * 0.3, 0, 'aft'), this.Bp(Bd + lay.pad * 0.3, 0, 'fwd')], C.ink, 1.3);
    stroke([this.Hb(-lay.pad * 0.6, 0), this.Hb(Loa + lay.pad * 0.4, 0)], C.ink, 1, [14, 4, 2, 4]);
    stroke([this.Bp(0, -lay.pad * 0.3, 'fwd'), this.Bp(0, zTop + lay.pad * 0.3, 'fwd')], C.ink, 1, [14, 4, 2, 4]);
    // ĐNTK – nét chấm gạch đậm trên hình chiếu đứng và cạnh
    stroke([this.P(-lay.pad * 0.6, m.T), this.P(Loa + lay.pad * 0.4, m.T)], col('wl'), 1.2, [10, 3, 2, 3], 0.9);
    stroke([this.Bp(Bd + lay.pad * 0.3, m.T, 'aft'), this.Bp(Bd + lay.pad * 0.3, m.T, 'fwd')], col('wl'), 1.2, [10, 3, 2, 3], 0.9);
    // AP, FP
    stroke([this.P(0, -lay.pad * 0.4), this.P(0, zTop + lay.pad * 0.2)], C.ink, 1, [6, 3]);
    stroke([this.P(m.L, -lay.pad * 0.4), this.P(m.L, zTop + lay.pad * 0.2)], C.ink, 1, [6, 3]);

    /* ---- 3. Các đường cong (hình dạng thật) ---- */
    const lw = 1.6;
    // Hình chiếu cạnh: sườn
    if (fam.st) m.stations.forEach((S, i) => {
      const sides = S.side === 'mid' ? ['aft', 'fwd'] : [S.side];
      sides.forEach(sd => {
        const pts = S.curve.map(p => this.Bp(p.y, p.z, sd));
        stroke(pts, col('st'), S.half ? 1.1 : lw);
        hit(pts, { type: 'st', idx: i });
      });
    });
    // Hình chiếu bằng: đường nước
    if (fam.wl) m.wls.forEach((W, j) => {
      const pts = W.curve.map(p => this.Hb(p.x, p.y));
      stroke(pts, col('wl'), W.isDWL ? 2 : lw);
      hit(pts, { type: 'wl', idx: j });
    });
    // Hình chiếu đứng: cắt dọc
    if (fam.bt) m.bts.forEach((Bt, k) => {
      Bt.segs.forEach(seg => {
        const pts = seg.map(p => this.P(p.x, p.z));
        stroke(pts, col('bt'), lw);
        hit(pts, { type: 'bt', idx: k });
      });
    });

    /* ---- 4. Đường bao vỏ (mực đen) ---- */
    const ink = C.ink, ow = 2;
    // Hình chiếu đứng: sống, sống mũi, mép boong, transom
    const keelP = m.keelPts.filter(p => p.x <= m.L).map(p => this.P(p.x, p.z));
    stroke(keelP, ink, ow);
    stroke(m.stemPts.map(p => this.P(p.x, p.z)), ink, ow);
    stroke(m.sheerPts.map(p => this.P(p.x, p.z)), ink, ow);
    stroke([this.P(0, m.fn.keelZ(0)), this.P(0, m.fn.sheerZ(0))], ink, ow);
    // Hình chiếu bằng: mép boong & transom
    stroke(m.deckPts.map(p => this.Hb(p.x, p.y)), ink, ow);
    stroke([this.Hb(0, 0), this.Hb(0, m.fn.deckY(0))], ink, ow);
    // Hình chiếu cạnh: đường mép boong
    const deckAft = [], deckFwd = [];
    for (let i = 0; i <= 80; i++) {
      const x = Loa * i / 80, yd = m.fn.deckY(x), zs = m.fn.sheerZ(x);
      if (x <= m.L / 2) deckAft.push(this.Bp(yd, zs, 'aft'));
      if (x >= m.L / 2) deckFwd.push(this.Bp(yd, zs, 'fwd'));
    }
    stroke(deckAft, ink, 1.4); stroke(deckFwd, ink, 1.4);

    /* ---- 5. Nhãn ---- */
    const fs = 11;
    if (showLabels) {
      // nhãn sườn: trên hình chiếu đứng và dưới hình chiếu bằng
      const placed = [];
      if (fam.st) m.stations.forEach((S, i) => {
        if (S.half && s < 18) return;
        const c = isSel('st', i) ? C.sel : col('st');
        const [x1, y1] = this.P(S.x, zTop); text(S.label, x1, y1 - 10, { color: c, size: S.half ? 9 : fs, weight: 600 });
        const [x2, y2] = this.Hb(S.x, Bd); text(S.label, x2, y2 + 11, { color: c, size: S.half ? 9 : fs, weight: 600 });
        // nhãn trên hình chiếu cạnh – ở đầu mép boong
        if (!S.half) {
          const top = S.curve[S.curve.length - 1];
          const sides = S.side === 'mid' ? ['aft', 'fwd'] : [S.side];
          sides.forEach(sd => {
            const [x3, y3] = this.Bp(top.y, top.z, sd);
            const lx = x3 + (sd === 'aft' ? -8 : 8), ly = y3 - 8;
            if (placed.some(([px, py]) => Math.abs(px - lx) < 11 && Math.abs(py - ly) < 11) && !isSel('st', i)) return;
            placed.push([lx, ly]);
            text(S.label, lx, ly, { color: c, size: 10, weight: 600, halo: true });
          });
        }
      });
      const wlStep = s * (m.wls.length > 1 ? m.wls[1].z - m.wls[0].z : 1) < 12 ? 2 : 1;
      if (fam.wl) m.wls.forEach((W, j) => {
        if (wlStep > 1 && (j + 1) % 2 && !W.isDWL && !isSel('wl', j)) return;
        const c = isSel('wl', j) ? C.sel : col('wl');
        const [x1, y1] = this.P(-lay.pad * 0.6, W.z); text(I18N.lbl(W.label), x1 - 4, y1, { color: c, align: 'right', weight: 600 });
        const [x2, y2] = this.Bp(Bd + lay.pad * 0.3, W.z, 'fwd'); text(I18N.lbl(W.label), x2 + 4, y2, { color: c, align: 'left', weight: 600 });
      });
      if (fam.bt) m.bts.forEach((Bt, k) => {
        const c = isSel('bt', k) ? C.sel : col('bt');
        const [x1, y1] = this.Hb(-lay.pad * 0.6, Bt.c); text(I18N.lbl(Bt.label), x1 - 4, y1, { color: c, align: 'right', weight: 600 });
        if (s * m.hb / (m.bts.length + 1) < 26) return;   // quá sát nhau thì chỉ ghi nhãn trên hình chiếu bằng
        const [x2, y2] = this.Bp(Bt.c, 0, 'aft'); text(I18N.lbl(Bt.label), x2, y2 + 12, { color: c, size: 10, weight: 600 });
        const [x3, y3] = this.Bp(Bt.c, 0, 'fwd'); text(I18N.lbl(Bt.label), x3, y3 + 12, { color: c, size: 10, weight: 600 });
      });
      // đường chuẩn
      const [ax, ay] = this.P(0, -lay.pad * 0.4); text('AP', ax, ay + 9, { size: 10, color: C.muted });
      const [fx, fy] = this.P(m.L, -lay.pad * 0.4); text('FP', fx, fy + 9, { size: 10, color: C.muted });
      const [bx, by] = this.P(Loa + lay.pad * 0.4, 0); text(I18N.tr('ĐCB'), bx + 4, by, { size: 10, color: C.muted, align: 'left' });
      const [cx, cy] = this.Hb(Loa + lay.pad * 0.4, 0); text(I18N.tr('ĐT'), cx + 4, cy, { size: 10, color: C.muted, align: 'left' });
      const [tx, ty] = this.Bp(0, zTop + lay.pad * 0.3, 'fwd'); text(I18N.tr('ĐT'), tx, ty - 8, { size: 10, color: C.muted });
      const [qx, qy] = this.Bp(Bd * 0.55, zTop + lay.pad * 0.3, 'aft'); text(I18N.tr('← ĐUÔI'), qx, qy - 8, { size: 10, color: C.muted, weight: 600 });
      const [mx, my] = this.Bp(Bd * 0.55, zTop + lay.pad * 0.3, 'fwd'); text(I18N.tr('MŨI →'), mx, my - 8, { size: 10, color: C.muted, weight: 600 });
    }
    // tên hình chiếu
    const titled = (x, y, title, sub) => {
      ctx.save();
      ctx.font = `700 12px ${C.sans}`;
      const w = ctx.measureText(title).width;
      ctx.restore();
      text(title, x, y, { font: C.sans, size: 12, weight: 700, align: 'left', color: C.ink });
      ctx.save(); ctx.font = `400 11px ${C.sans}`; const w2 = ctx.measureText(sub).width; ctx.restore();
      if (s > 14 && x + w + 10 + w2 < this.W - 4) text(sub, x + w + 10, y, { font: C.sans, size: 11, weight: 400, align: 'left', color: C.muted });
    };
    { const [x, y] = this.P(0, zTop + lay.pad * 1.1); titled(x, y - 6, I18N.tr('HÌNH CHIẾU ĐỨNG'), I18N.tr('cắt dọc hiện hình dạng thật')); }
    { const [x, y] = this.Hb(0, Bd + lay.pad * 0.6); titled(x, y + 22, I18N.tr('HÌNH CHIẾU BẰNG'), I18N.tr('đường nước hiện hình dạng thật')); }
    { const [x, y] = this.Bp(Bd, zTop + lay.pad * 1.1, 'aft'); titled(x, y - 6, I18N.tr('HÌNH CHIẾU CẠNH'), I18N.tr('sườn hiện hình dạng thật')); }

    /* ---- 6. Đường dóng 45° ---- */
    if (o.guides && sel) {
      stroke([this.w2s(Xbp, -gap), this.w2s(Xbp + Bd, -gap - Bd)], C.guide, 1, [5, 4], 0.9);
      stroke([this.w2s(Xbp, -gap), this.w2s(Xbp - Bd, -gap - Bd)], C.guide, 1, [5, 4], 0.9);
      const [lx, ly] = this.w2s(Xbp + Bd * 0.72, -gap - Bd * 0.72);
      text(I18N.tr('đường dóng 45°'), lx + 6, ly, { size: 10, color: C.guide, align: 'left', halo: true });
    }

    /* ---- 7. Đường đang chọn / đang trỏ ---- */
    const drawFocus = (sl, color, wide, withPts) => {
      const W2 = wide ? 3.6 : 2.6;
      if (sl.type === 'st') {
        const S = m.stations[sl.idx]; if (!S) return;
        const sides = S.side === 'mid' ? ['aft', 'fwd'] : [S.side];
        sides.forEach(sd => stroke(S.curve.map(p => this.Bp(p.y, p.z, sd)), color, W2));
        stroke([this.P(S.x, m.fn.keelZ(S.x)), this.P(S.x, m.fn.sheerZ(S.x))], color, W2 * 0.8, [8, 4]);
        stroke([this.Hb(S.x, 0), this.Hb(S.x, m.fn.deckY(S.x))], color, W2 * 0.8, [8, 4]);
      } else if (sl.type === 'wl') {
        const W = m.wls[sl.idx]; if (!W) return;
        stroke(W.curve.map(p => this.Hb(p.x, p.y)), color, W2);
        const e = m.offsets.wlEnds[sl.idx];
        stroke([this.P(e.xa, W.z), this.P(e.xf, W.z)], color, W2 * 0.8, [8, 4]);
        const yAft = Math.max(0, ...m.stations.filter(S => S.side !== 'fwd').map(S => m.fn.halfBreadth(S.x, W.z) || 0));
        const yFwd = Math.max(0, ...m.stations.filter(S => S.side !== 'aft').map(S => m.fn.halfBreadth(S.x, W.z) || 0));
        stroke([this.Bp(yAft, W.z, 'aft'), this.Bp(yFwd, W.z, 'fwd')], color, W2 * 0.8, [8, 4]);
      } else if (sl.type === 'bt') {
        const Bt = m.bts[sl.idx]; if (!Bt) return;
        Bt.segs.forEach(seg => stroke(seg.map(p => this.P(p.x, p.z)), color, W2));
        const xs = Bt.segs.flat().map(p => p.x);
        stroke([this.Hb(Math.min(...xs), Bt.c), this.Hb(Math.max(...xs), Bt.c)], color, W2 * 0.8, [8, 4]);
        const zMin = Math.min(...Bt.segs.flat().map(p => p.z));
        ['aft', 'fwd'].forEach(sd => stroke([this.Bp(Bt.c, zMin, sd), this.Bp(Bt.c, zTop, sd)], color, W2 * 0.8, [8, 4]));
      }
      if (withPts) this.drawIntersections(sl, C, o.guides, stroke, text);
    };
    if (hov && !(sel && hov.type === sel.type && hov.idx === sel.idx)) drawFocus(hov, C.hover, false, false);
    if (sel) drawFocus(sel, C.sel, true, true);

    /* ---- 8. Điểm tọa độ được chọn từ bảng ---- */
    if (st.point) {
      const p = st.point;
      const side = p.x < m.L / 2 ? 'aft' : 'fwd';
      const marks = [this.P(p.x, p.z), this.Hb(p.x, p.y), this.Bp(p.y, p.z, side)];
      if (o.guides) {
        stroke([marks[0], [marks[0][0], marks[1][1]]], C.sel, 1, [3, 3]);
        stroke([marks[0], [marks[2][0], marks[0][1]]], C.sel, 1, [3, 3]);
      }
      marks.forEach(([x, y], i) => {
        ctx.save();
        ctx.fillStyle = C.paper; ctx.strokeStyle = C.sel; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.sel; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        text(p.label || 'P', x + 10, y - 10, { color: C.sel, weight: 700, align: 'left', halo: true, size: 12 });
      });
    }

    /* ---- 9. Khung tên (góc phải dưới) ---- */
    if (o.titleBlock && this.W > 700) this.drawTitleBlock(C);
  }

  /* Giao điểm của đường đang chọn với các họ đường khác + đường dóng */
  drawIntersections(sl, C, guides, stroke, text) {
    const m = this.model, ctx = this.ctx, gap = this.lay.gap, Xbp = this.lay.Xbp;
    const dot = ([x, y], color) => {
      ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    const g = (pts) => guides && stroke(pts, C.guide, 1, [4, 3], 0.85);
    // nửa rộng y tại (x, z) → đường dóng từ hình chiếu bằng qua đường 45° lên hình chiếu cạnh
    const mitre = (x, y, z, side) => {
      const a = this.Hb(x, y);
      const mx = Xbp + (side === 'aft' ? -y : y);
      const b = this.w2s(mx, -gap - y);
      const c = this.Bp(y, z, side);
      g([a, b, c]);
      dot(a, C.wl); dot(c, C.wl);
    };
    const sideOf = x => (x < m.L / 2 - 1e-6 ? 'aft' : 'fwd');
    const btCross = (Bt, z) => {     // các x mà cắt dọc cắt đường nước z
      const out = [];
      Bt.segs.forEach(seg => {
        for (let i = 0; i < seg.length - 1; i++) {
          const a = seg[i], b = seg[i + 1];
          if ((a.z - z) * (b.z - z) <= 0 && a.z !== b.z) {
            const t = (z - a.z) / (b.z - a.z);
            out.push(a.x + t * (b.x - a.x));
          }
        }
      });
      return out.filter((x, i, arr) => i === 0 || Math.abs(x - arr[i - 1]) > 1e-4);
    };

    if (sl.type === 'st') {
      const S = m.stations[sl.idx];
      const side = S.side === 'mid' ? 'fwd' : S.side;
      m.wls.forEach(W => {
        const y = m.fn.halfBreadth(S.x, W.z);
        if (y != null) mitre(S.x, y, W.z, side);
      });
      m.bts.forEach(Bt => {
        const z = m.fn.heightAt(S.x, Bt.c);
        if (z == null) return;
        const a = this.P(S.x, z), b = this.Bp(Bt.c, z, side);
        g([a, b]); dot(a, C.bt); dot(b, C.bt);
      });
    } else if (sl.type === 'wl') {
      const W = m.wls[sl.idx];
      m.stations.forEach(S => {
        const y = m.fn.halfBreadth(S.x, W.z);
        if (y != null && !S.half) mitre(S.x, y, W.z, sideOf(S.x));
      });
      m.bts.forEach(Bt => {
        btCross(Bt, W.z).forEach(x => {
          const a = this.P(x, W.z), b = this.Hb(x, Bt.c);
          g([a, b]); dot(a, C.bt); dot(b, C.bt);
        });
      });
    } else if (sl.type === 'bt') {
      const Bt = m.bts[sl.idx];
      m.stations.forEach(S => {
        if (S.half) return;
        const z = m.fn.heightAt(S.x, Bt.c);
        if (z == null) return;
        const sd = sideOf(S.x);
        const a = this.P(S.x, z), b = this.Bp(Bt.c, z, sd);
        g([a, b]); dot(a, C.st); dot(b, C.st);
      });
      m.wls.forEach(W => {
        btCross(Bt, W.z).forEach(x => {
          const a = this.P(x, W.z), b = this.Hb(x, Bt.c);
          g([a, b]); dot(a, C.wl); dot(b, C.wl);
        });
      });
    }
  }

  drawTitleBlock(C) {
    const ctx = this.ctx, m = this.model, h = m.hydro;
    const w = 250, rh = 17, rows = [
      [I18N.tr('BẢN VẼ ĐƯỜNG HÌNH'), 'LINES PLAN'],
      [I18N.tr('Tàu'), m.P.name ? I18N.tr(m.P.name) : I18N.tr('Tùy chỉnh')],
      ['Lpp × B × T × D', `${fmt(m.L)} × ${fmt(m.B)} × ${fmt(m.T)} × ${fmt(m.D)} m`],
      [I18N.tr('Lượng chiếm nước Δ'), `${fmt(h.disp, 1)} t · Cb ${fmt(h.Cb, 3)}`],
      [I18N.tr('Tỉ lệ trên màn hình'), '≈ 1:' + Math.round(1000 / (this.view.s * 0.2646))]
    ];
    const x0 = this.W - w - 12, y0 = this.H - rows.length * rh - 12;
    ctx.save();
    ctx.fillStyle = C.paper; ctx.globalAlpha = 0.92;
    ctx.fillRect(x0, y0, w, rows.length * rh);
    ctx.globalAlpha = 1; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, w, rows.length * rh);
    rows.forEach((r, i) => {
      const y = y0 + i * rh;
      if (i) { ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x0, y + 0.5); ctx.lineTo(x0 + w, y + 0.5); ctx.stroke(); }
      ctx.fillStyle = i === 0 ? C.ink : C.muted;
      ctx.font = `${i === 0 ? 700 : 500} ${i === 0 ? 11 : 10}px ${i === 0 ? C.sans : C.sans}`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(r[0], x0 + 6, y + rh / 2);
      ctx.fillStyle = C.ink; ctx.textAlign = 'right';
      ctx.font = `${i === 0 ? 600 : 500} 10px ${i === 0 ? C.sans : C.mono}`;
      ctx.fillText(r[1], x0 + w - 6, y + rh / 2);
    });
    ctx.restore();
  }
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function fmt(v, d = 2) { return (v == null || isNaN(v)) ? '—' : v.toFixed(d).replace('.', ','); }
