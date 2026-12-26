/* ==========================================================================
   view3d.js — Mô hình 3D vỏ tàu và các đường hình (Three.js r128)
   Ánh xạ tọa độ tàu → Three:  X3 = x − Loa/2,  Y3 = z − zc,  Z3 = y (mạn phải +)
   ========================================================================== */
'use strict';

class Hull3D {
  constructor(container) {
    this.el = container;
    this.ok = typeof THREE !== 'undefined';
    if (!this.ok) {
      container.innerHTML = '<p class="fallback">' + I18N.L('Không tải được thư viện Three.js nên không hiển thị được mô hình 3D. Kiểm tra tệp lib/three.min.js hoặc kết nối mạng.', 'Three.js could not be loaded, so the 3D model cannot be shown. Check lib/three.min.js or your network connection.') + '</p>';
      return;
    }
    // mode: 'hull' = vỏ tàu · 'lines' = chỉ các đường · 'points' = điểm tọa độ
    this.opts = { mode: 'hull', paint: false, transparent: false, water: true, planes: false, lines: true, deck: true };
    this.state = { sel: null, point: null };
    this.onPick = null;      // gọi khi nhấp vào một điểm tọa độ
    this.pts = null;         // danh sách điểm tọa độ đang hiển thị
    this.tip = document.createElement('div'); this.tip.className = 'tip3d'; this.tip.hidden = true;
    container.appendChild(this.tip);
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    container.appendChild(r.domElement);
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.persp = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
    this.useOrtho = false;
    this.orb = { theta: 0.85, phi: 1.12, r: 40, target: new THREE.Vector3() };
    this.goal = null;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a96a3, 0.55));
    const d1 = new THREE.DirectionalLight(0xffffff, 0.35); d1.position.set(1, 2, 1.5); this.scene.add(d1);
    this.headlight = new THREE.DirectionalLight(0xffffff, 0.6);   // đèn đi theo camera
    this.scene.add(this.headlight);

    this.root = new THREE.Group(); this.scene.add(this.root);
    this.selGroup = new THREE.Group(); this.scene.add(this.selGroup);

    this.bindControls();
    new ResizeObserver(() => this.resize()).observe(container);
    this.dirty = true;
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.goal) this.stepGoal();
      if (this.dirty) { this.render(); this.dirty = false; }
    };
    loop();
  }

  colors() {
    const cs = getComputedStyle(document.documentElement);
    const g = n => cs.getPropertyValue(n).trim();
    return { paper: g('--paper'), ink: g('--ink'), st: g('--c-st'), wl: g('--c-wl'), bt: g('--c-bt'),
      sel: g('--c-sel'), water: g('--c-water'), hull: g('--c-hull'), deck: g('--c-deck'), plane: g('--muted') };
  }

  map(x, y, z) { return new THREE.Vector3(x - this.m.Loa / 2, z - this.zc, y); }

  /* ---------------- dựng mô hình ---------------- */
  setModel(m) {
    if (!this.ok) return;
    const first = !this.m;
    this.m = m; this.zc = m.D / 2;
    this.C = this.colors();
    this.scene.background = new THREE.Color(this.C.paper);
    disposeGroup(this.root);
    this.pts = null; this.ptMesh = null; this.hoverPt = null; this.tip.hidden = true;
    if (this.opts.mode === 'hull') this.buildHull();
    this.buildLines();
    if (this.opts.mode === 'points') this.buildPoints();
    this.buildExtras();
    this.applySel();
    if (first) this.fitView();
    this.dirty = true;
  }

  buildHull() {
    const m = this.m, fn = m.fn, C = this.C;
    const nx = 170, nb = 30, na = 16, ns = nb + na + 1;
    const cols = [];
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const x = m.Loa * (0.5 - 0.5 * Math.cos(Math.PI * u)) * 0.35 + m.Loa * u * 0.65;
      const S = fn.secInfo(x);
      const col = [];
      for (let j = 0; j < nb; j++) {
        const eta = 0.5 * (1 - Math.cos(Math.PI * j / nb));
        const z = S.zk < m.T ? S.zk + eta * (m.T - S.zk) : S.zk;
        col.push([x, fn.halfBreadth(x, z, S) || 0, z]);
      }
      const zb = Math.max(m.T, S.zk);
      for (let j = 0; j <= na; j++) {
        const z = zb + (S.zs - zb) * j / na;
        col.push([x, fn.halfBreadth(x, z, S) || 0, z]);
      }
      cols.push(col);
    }
    const bottom = new THREE.Color('#a4433a'), boot = new THREE.Color('#2a2f36'), top = new THREE.Color('#e9ecef');
    const plain = new THREE.Color(C.hull);
    const colorAt = z => {
      if (!this.opts.paint) return plain;
      if (z < m.T - 1e-6) return bottom;
      if (z < m.T + 0.1 * (m.D - m.T)) return boot;
      return top;
    };
    const pos = [], clr = [], idx = [];
    [1, -1].forEach(sgn => {
      const base = pos.length / 3;
      cols.forEach(col => col.forEach(([x, y, z]) => {
        const v = this.map(x, sgn * y, z); pos.push(v.x, v.y, v.z);
        const c = colorAt(z); clr.push(c.r, c.g, c.b);
      }));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ns - 1; j++) {
        const a = base + i * ns + j, b = base + (i + 1) * ns + j, c = b + 1, d = a + 1;
        if (sgn > 0) idx.push(a, b, d, b, c, d); else idx.push(a, d, b, b, d, c);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tr = this.opts.transparent;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide,
      transparent: tr, opacity: tr ? 0.32 : 1, depthWrite: !tr,
      polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5
    });
    this.root.add(new THREE.Mesh(geo, mat));

    // vách đuôi (transom) và boong
    const strip = (pairs, color, opacity = 1) => {
      const p = [], ix = [];
      pairs.forEach(([a, b], i) => {
        p.push(a.x, a.y, a.z, b.x, b.y, b.z);
        if (i) { const k = 2 * i; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix); g.computeVertexNormals();
      const mt = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide,
        transparent: tr || opacity < 1, opacity: tr ? 0.25 : opacity, depthWrite: !tr,
        polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5 });
      this.root.add(new THREE.Mesh(g, mt));
    };
    const tc = cols[0];
    strip(tc.map(([x, y, z]) => [this.map(x, y, z), this.map(x, -y, z)]), this.opts.paint ? '#d8dde2' : C.hull);
    if (this.opts.deck) {
      strip(cols.map(col => { const [x, y, z] = col[col.length - 1]; return [this.map(x, y, z), this.map(x, -y, z)]; }), C.deck);
    }
  }

  line(pts, color, opacity = 1) {
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const mt = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
    const l = new THREE.Line(g, mt);
    return l;
  }

  buildLines() {
    const m = this.m, C = this.C, mode = this.opts.mode;
    const g = new THREE.Group(); this.lineGroup = g; this.root.add(g);
    g.visible = mode === 'lines' || this.opts.lines;
    // ở chế độ điểm, các đường chỉ làm nền mờ để thấy lưới
    const f = mode === 'points' ? 0.28 : 1;
    [1, -1].forEach(sg => {
      m.stations.forEach(S => g.add(this.line(S.curve.map(p => this.map(S.x, sg * p.y, p.z)), C.st, (S.half ? 0.6 : 1) * f)));
      m.wls.forEach(W => g.add(this.line(W.curve.map(p => this.map(p.x, sg * p.y, W.z)), C.wl, f)));
      m.bts.forEach(Bt => Bt.segs.forEach(seg => g.add(this.line(seg.map(p => this.map(p.x, sg * Bt.c, p.z)), C.bt, f))));
      g.add(this.line(m.sheerPts.map((p, i) => this.map(p.x, sg * m.deckPts[i].y, p.z)), C.ink, f));
    });
    g.add(this.line(m.keelPts.filter(p => p.x <= m.L).map(p => this.map(p.x, 0, p.z)).concat(m.stemPts.map(p => this.map(p.x, 0, p.z))), C.ink, f));
    // mép trên vách đuôi (nối hai mép boong ở đuôi) để khung đường khép kín
    const s0 = m.sheerPts[0], d0 = m.deckPts[0];
    if (s0 && d0 && d0.y > 1e-6) g.add(this.line([this.map(s0.x, -d0.y, s0.z), this.map(s0.x, d0.y, s0.z)], C.ink, f));
  }

  /* ---------------- điểm tọa độ (giao điểm trong bảng tọa độ) ---------------- */
  buildPoints() {
    const m = this.m, o = m.offsets, C = this.C, pts = [];
    m.stations.forEach((s, i) => {
      m.wls.forEach((w, j) => { const y = o.half[j][i]; if (y != null) pts.push({ x: s.x, y, z: w.z, kind: 'wl', r: j, c: i }); });
      m.bts.forEach((b, k) => { const z = o.bt[k][i]; if (z != null) pts.push({ x: s.x, y: b.c, z, kind: 'bt', r: k, c: i }); });
      if (o.deck[i] != null && o.sheer[i] != null) pts.push({ x: s.x, y: o.deck[i], z: o.sheer[i], kind: 'deck', r: 0, c: i });
      if (o.keel[i] != null) pts.push({ x: s.x, y: 0, z: o.keel[i], kind: 'keel', r: 0, c: i });
    });
    pts.forEach(p => { p.v = this.map(p.x, p.y, p.z); });
    this.pts = pts;
    const geo = new THREE.SphereGeometry(m.Loa * 0.0042, 14, 10);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
    this.ptMesh = mesh; this.root.add(mesh);
    this.ptColors = { wl: new THREE.Color(C.wl), bt: new THREE.Color(C.bt), deck: new THREE.Color(C.ink), keel: new THREE.Color(C.ink), sel: new THREE.Color(C.sel) };
    this.stylePoints();
    // vòng đánh dấu điểm đang rê chuột
    const hv = new THREE.Mesh(new THREE.SphereGeometry(m.Loa * 0.0085, 18, 12),
      new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, opacity: 0.35, depthWrite: false }));
    hv.visible = false; this.hoverMesh = hv; this.root.add(hv);
  }

  // tô màu + phóng to các điểm nằm trên đường đang chọn
  stylePoints() {
    const mesh = this.ptMesh; if (!mesh) return;
    const sel = this.state.sel, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), K = this.ptColors;
    const onSel = p => sel && (sel.type === 'st' ? p.c === sel.idx : sel.type === p.kind && p.r === sel.idx);
    this.pts.forEach((p, i) => {
      const hit = onSel(p), s = hit ? 1.7 : 1;
      M.compose(p.v, Q, new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, M);
      mesh.setColorAt(i, hit ? K.sel : K[p.kind]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  describePt(p) {
    const m = this.m, s = m.stations[p.c], L = I18N.L, lb = I18N.lbl, st = I18N.tr('Sườn');
    const head = p.kind === 'wl' ? `${st} ${s.label} × ${lb(m.wls[p.r].label)}`
      : p.kind === 'bt' ? `${st} ${s.label} × ${lb(m.bts[p.r].label)}`
      : p.kind === 'deck' ? `${I18N.tr('Mép boong')} · ${st} ${s.label}` : `${I18N.tr('Đường sống')} · ${st} ${s.label}`;
    const cellTxt = p.kind === 'wl' ? L(`ô nửa chiều rộng, hàng ${m.wls[p.r].label}`, `half-breadth cell, row ${lb(m.wls[p.r].label)}`)
      : p.kind === 'bt' ? L(`ô chiều cao, hàng ${m.bts[p.r].label}`, `height cell, row ${lb(m.bts[p.r].label)}`)
      : p.kind === 'deck' ? L('hàng Mép boong', 'row Deck edge') : L('hàng Đường sống', 'row Keel line');
    const f = v => I18N.num(v, 3);
    return `<b>${head}</b><span>x = ${f(p.x)} · y = ${f(p.y)} · z = ${f(p.z)} m</span><span class="dim">${L('Bảng tọa độ', 'Offset table')}: ${cellTxt}, ${L('cột Sườn', 'column Stn')} ${s.label}</span>`;
  }

  // điểm gần con trỏ nhất trên màn hình (bán kính bắt điểm 12 px)
  nearestPt(cx, cy) {
    if (!this.pts) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const cam = this.useOrtho ? this.ortho : this.persp;
    const v = new THREE.Vector3();
    let best = null, bd = 144, bz = Infinity;
    this.pts.forEach(p => {
      v.copy(p.v).project(cam);
      if (v.z > 1) return;
      const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height;
      const d = (sx - cx) ** 2 + (sy - cy) ** 2;
      if (d < bd - 4 || (d < 144 && Math.abs(d - bd) <= 4 && v.z < bz)) { best = p; bd = d; bz = v.z; }
    });
    return best;
  }

  hover(cx, cy) {
    const p = this.nearestPt(cx, cy);
    if (p === this.hoverPt) { if (p) this.placeTip(cx, cy); return; }
    this.hoverPt = p;
    if (!p) { this.tip.hidden = true; this.hoverMesh.visible = false; this.renderer.domElement.style.cursor = ''; this.dirty = true; return; }
    this.hoverMesh.position.copy(p.v); this.hoverMesh.visible = true;
    this.tip.innerHTML = this.describePt(p); this.tip.hidden = false;
    this.renderer.domElement.style.cursor = 'pointer';
    this.placeTip(cx, cy);
    this.dirty = true;
  }
  placeTip(cx, cy) {
    const r = this.el.getBoundingClientRect(), t = this.tip;
    let x = cx - r.left + 14, y = cy - r.top + 14;
    if (x + t.offsetWidth > r.width - 6) x = cx - r.left - t.offsetWidth - 14;
    if (y + t.offsetHeight > r.height - 6) y = cy - r.top - t.offsetHeight - 14;
    t.style.left = Math.max(4, x) + 'px'; t.style.top = Math.max(4, y) + 'px';
  }

  buildExtras() {
    const m = this.m, C = this.C;
    // mặt nước tại ĐNTK
    const wg = new THREE.PlaneGeometry(m.Loa * 1.3, m.B * 2.2);
    wg.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: C.water, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    water.position.set(0, m.T - this.zc, 0);
    water.visible = this.opts.water; this.water = water; this.root.add(water);
    const we = new THREE.LineSegments(new THREE.EdgesGeometry(wg), new THREE.LineBasicMaterial({ color: C.water, transparent: true, opacity: 0.6 }));
    we.position.copy(water.position); we.visible = this.opts.water; this.waterEdge = we; this.root.add(we);

    // ba mặt phẳng cơ bản
    const pg = new THREE.Group(); this.planes = pg; pg.visible = this.opts.planes; this.root.add(pg);
    const mk = (geo, pos, label, lpos) => {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C.plane, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.copy(pos); pg.add(mesh);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: C.plane }));
      e.position.copy(pos); pg.add(e);
      const s = makeLabel(label, C.ink, m.Loa); s.position.copy(lpos); pg.add(s);
    };
    const H = m.zTop * 1.25, W = m.Loa * 1.2, Bw = m.Bd * 2.6;
    mk(new THREE.PlaneGeometry(W, H), new THREE.Vector3(0, H / 2 - this.zc - 0.1 * H, 0), I18N.tr('Mặt phẳng đối xứng (ĐT)'), this.map(m.Loa * 0.98, 0, m.zTop * 1.12));
    const bg = new THREE.PlaneGeometry(W, Bw); bg.rotateX(-Math.PI / 2);
    mk(bg, new THREE.Vector3(0, -this.zc, 0), I18N.tr('Mặt phẳng cơ bản (ĐCB)'), this.map(m.Loa * 0.06, m.Bd * 1.25, 0));
    const mg = new THREE.PlaneGeometry(Bw, H); mg.rotateY(Math.PI / 2);
    mk(mg, new THREE.Vector3(m.L / 2 - m.Loa / 2, H / 2 - this.zc - 0.1 * H, 0), I18N.tr('Mặt phẳng sườn giữa'), this.map(m.L / 2, -m.Bd * 1.2, m.zTop * 1.12));

    // nhãn hướng
    const a = makeLabel(I18N.tr('MŨI'), C.ink, m.Loa); a.position.copy(this.map(m.Loa + m.L * 0.06, 0, m.zTop)); this.root.add(a);
    const b = makeLabel(I18N.tr('ĐUÔI'), C.ink, m.Loa); b.position.copy(this.map(-m.L * 0.07, 0, m.zTop)); this.root.add(b);
  }

  /* ---------------- đường đang chọn ---------------- */
  setSelection(sel, point) {
    this.state = { sel, point };
    if (this.ok && this.m) { this.applySel(); this.dirty = true; }
  }

  applySel() {
    disposeGroup(this.selGroup);
    this.stylePoints();
    const m = this.m, C = this.C, sel = this.state.sel;
    const rad = m.Loa * 0.0035;
    const tube = pts => {
      if (pts.length < 2) return;
      const path = new THREE.CurvePath();
      for (let i = 0; i < pts.length - 1; i++) if (pts[i].distanceTo(pts[i + 1]) > 1e-6) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
      if (!path.curves.length) return;
      const g = new THREE.TubeGeometry(path, Math.min(400, pts.length * 2), rad, 6, false);
      this.selGroup.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.sel })));
    };
    const plane = (geo, pos) => {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C.sel, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.copy(pos); this.selGroup.add(mesh);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: C.sel }));
      e.position.copy(pos); this.selGroup.add(e);
    };
    if (sel) {
      const H = m.zTop * 1.3, W = m.Loa * 1.18, Bw = m.Bd * 2.7;
      if (sel.type === 'st' && m.stations[sel.idx]) {
        const S = m.stations[sel.idx];
        [1, -1].forEach(sg => tube(S.curve.map(p => this.map(S.x, sg * p.y, p.z))));
        const g = new THREE.PlaneGeometry(Bw, H); g.rotateY(Math.PI / 2);
        plane(g, new THREE.Vector3(S.x - m.Loa / 2, H / 2 - this.zc - 0.12 * H, 0));
        const lb = makeLabel(I18N.tr('Sườn') + ' ' + S.label, C.sel, m.Loa); lb.position.copy(this.map(S.x, m.Bd * 1.2, m.zTop * 1.12)); this.selGroup.add(lb);
      } else if (sel.type === 'wl' && m.wls[sel.idx]) {
        const Wl = m.wls[sel.idx];
        [1, -1].forEach(sg => tube(Wl.curve.map(p => this.map(p.x, sg * p.y, Wl.z))));
        const g = new THREE.PlaneGeometry(W, Bw); g.rotateX(-Math.PI / 2);
        plane(g, new THREE.Vector3(0, Wl.z - this.zc, 0));
        const lb = makeLabel(I18N.lbl(Wl.label), C.sel, m.Loa); lb.position.copy(this.map(-m.L * 0.08, m.Bd * 1.2, Wl.z)); this.selGroup.add(lb);
      } else if (sel.type === 'bt' && m.bts[sel.idx]) {
        const Bt = m.bts[sel.idx];
        Bt.segs.forEach(seg => tube(seg.map(p => this.map(p.x, Bt.c, p.z))));
        Bt.segs.forEach(seg => tube(seg.map(p => this.map(p.x, -Bt.c, p.z))));
        const g = new THREE.PlaneGeometry(W, H);
        plane(g, new THREE.Vector3(0, H / 2 - this.zc - 0.12 * H, Bt.c));
        const lb = makeLabel(I18N.lbl(Bt.label), C.sel, m.Loa); lb.position.copy(this.map(m.L * 0.5, Bt.c, m.zTop * 1.18)); this.selGroup.add(lb);
      }
    }
    const p = this.state.point;
    if (p) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(m.Loa * 0.009, 20, 14), new THREE.MeshBasicMaterial({ color: C.sel }));
      s.position.copy(this.map(p.x, p.y, p.z)); this.selGroup.add(s);
      const lb = makeLabel(p.label || 'P', C.sel, m.Loa * 0.8); lb.position.copy(this.map(p.x, p.y + m.B * 0.12, p.z + m.D * 0.12)); this.selGroup.add(lb);
    }
  }

  setOption(k, v) {
    this.opts[k] = v;
    if (!this.ok || !this.m) return;
    if (k === 'water') { this.water.visible = v; this.waterEdge.visible = v; }
    else if (k === 'planes') this.planes.visible = v;
    else if (k === 'lines') this.lineGroup.visible = v || this.opts.mode === 'lines';
    else this.setModel(this.m);
    this.dirty = true;
  }

  /* ---------------- camera ---------------- */
  setView(name) {
    if (!this.ok) return;
    const R = this.orb.r;
    const goals = {
      persp: { theta: 0.85, phi: 1.12, ortho: false },
      side: { theta: 0, phi: Math.PI / 2, ortho: true },
      top: { theta: 0, phi: 0.0005, ortho: true },
      bow: { theta: Math.PI / 2, phi: Math.PI / 2, ortho: true },
      stern: { theta: -Math.PI / 2, phi: Math.PI / 2, ortho: true }
    };
    const g = goals[name]; if (!g) return;
    // chọn hướng quay ngắn nhất
    let dt = g.theta - this.orb.theta;
    dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    const m = this.m, w = this.el.clientWidth || 4, h = this.el.clientHeight || 3;
    const tv = Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2)), th = tv * w / h;
    let r = R;
    if (name === 'side') r = Math.max(m.Loa * 0.58 / th, m.zTop * 0.75 / tv);
    else if (name === 'top') r = Math.max(m.Loa * 0.58 / th, m.Bd * 1.3 / tv);
    else if (name === 'bow' || name === 'stern') r = Math.max(m.Bd * 1.4 / th, m.zTop * 0.7 / tv);
    else r = Math.max(m.Loa * 0.74 / th, (m.zTop + m.Bd) * 0.8 / tv);
    this.goal = { theta: this.orb.theta + dt, phi: g.phi, r, t0: performance.now(), from: { theta: this.orb.theta, phi: this.orb.phi, r: this.orb.r }, ortho: g.ortho };
    if (!g.ortho) this.useOrtho = false;
    this.orb.target.set(0, 0, 0);
  }
  stepGoal() {
    const g = this.goal;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = reduce ? 1 : Math.min(1, (performance.now() - g.t0) / 700);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    this.orb.theta = g.from.theta + (g.theta - g.from.theta) * e;
    this.orb.phi = g.from.phi + (g.phi - g.from.phi) * e;
    this.orb.r = g.from.r + (g.r - g.from.r) * e;
    if (t >= 1) { this.useOrtho = g.ortho; this.goal = null; }
    this.updateCamera();
  }
  fitView() {
    if (!this.m) return;
    const w = this.el.clientWidth || 4, h = this.el.clientHeight || 3;
    const tv = Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2)), th = tv * w / h;
    this.orb.r = Math.max(this.m.Loa * 0.74 / th, (this.m.zTop + this.m.Bd) * 0.8 / tv);
    this.orb.target.set(0, 0, 0);
    this.updateCamera();
  }

  updateCamera() {
    const o = this.orb;
    const off = new THREE.Vector3(Math.sin(o.phi) * Math.sin(o.theta), Math.cos(o.phi), Math.sin(o.phi) * Math.cos(o.theta)).multiplyScalar(o.r);
    const cam = this.useOrtho ? this.ortho : this.persp;
    cam.position.copy(o.target).add(off);
    cam.up.set(0, 1, 0);
    cam.lookAt(o.target);
    this.headlight.position.copy(off).add(new THREE.Vector3(0, o.r * 0.4, 0));
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    const hh = o.r * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
    this.ortho.left = -hh * w / h; this.ortho.right = hh * w / h; this.ortho.top = hh; this.ortho.bottom = -hh;
    this.ortho.updateProjectionMatrix();
    this.dirty = true;
  }
  resize() {
    if (!this.ok) return;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    if (!this.userOrbit && !this.goal) this.fitView(); else this.updateCamera();
  }
  render() { this.renderer.render(this.scene, this.useOrtho ? this.ortho : this.persp); }

  bindControls() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    const ptrs = new Map();
    let last = null, mode = null, pinch = null, down = null;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerleave', () => { if (!ptrs.size && this.pts) this.hover(-1e4, -1e4); });
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      down = ptrs.size ? null : { x: e.clientX, y: e.clientY, b: e.button };
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.goal = null; this.userOrbit = true;
      if (ptrs.size === 1) { last = { x: e.clientX, y: e.clientY }; mode = (e.button === 2 || e.shiftKey || e.ctrlKey) ? 'pan' : 'rot'; }
      else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: this.orb.r, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        mode = 'pinch';
      }
    });
    el.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) { if (!ptrs.size && this.pts && e.pointerType !== 'touch') this.hover(e.clientX, e.clientY); return; }
      if (this.hoverPt) this.hover(-1e4, -1e4);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (mode === 'pinch' && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.orb.r = clampR(pinch.r * pinch.d / Math.max(1, d), this.m);
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        this.pan(cx - pinch.cx, cy - pinch.cy); pinch.cx = cx; pinch.cy = cy;
        this.updateCamera(); return;
      }
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (mode === 'rot') {
        this.orb.theta -= dx * 0.008;
        this.orb.phi = Math.min(Math.PI - 0.001, Math.max(0.0005, this.orb.phi - dy * 0.008));
        if (this.useOrtho && Math.abs(dx) + Math.abs(dy) > 0) this.useOrtho = this.useOrtho; // giữ phép chiếu hiện tại
      } else this.pan(dx, dy);
      this.updateCamera();
    });
    const up = e => {
      // nhấp (không kéo) vào một điểm tọa độ → chọn điểm đó
      if (e.type === 'pointerup' && down && down.b === 0 && ptrs.size === 1 && this.pts &&
          Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
        const p = this.nearestPt(e.clientX, e.clientY);
        if (p && this.onPick) this.onPick(p);
        if (p && e.pointerType !== 'touch') this.hover(e.clientX, e.clientY);
      }
      down = null;
      ptrs.delete(e.pointerId); if (!ptrs.size) { last = null; mode = null; } if (ptrs.size < 2) pinch = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => {
      e.preventDefault(); this.userOrbit = true;
      this.orb.r = clampR(this.orb.r * Math.exp(e.deltaY * 0.0012), this.m);
      this.updateCamera();
    }, { passive: false });
  }
  pan(dx, dy) {
    const cam = this.useOrtho ? this.ortho : this.persp;
    const h = this.el.clientHeight || 1;
    const k = 2 * this.orb.r * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2)) / h;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0);
    const upv = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    this.orb.target.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k);
  }
  snapshot() { this.render(); return this.renderer.domElement.toDataURL('image/png'); }
}

function clampR(r, m) { const L = m ? m.Loa : 30; return Math.min(L * 6, Math.max(L * 0.15, r)); }

function makeLabel(text, color, scaleRef) {
  const c = document.createElement('canvas');
  const fs = 44, pad = 12;
  const ctx = c.getContext('2d');
  const font = `700 ${fs}px "Be Vietnam Pro", "Segoe UI", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.width = w; c.height = fs + pad * 2;
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle';
  ctx.fillText(text, pad, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const h = scaleRef * 0.028;
  sp.scale.set(h * c.width / c.height, h, 1);
  sp.renderOrder = 10;
  return sp;
}

function disposeGroup(g) {
  if (!g) return;
  for (let i = g.children.length - 1; i >= 0; i--) {
    const o = g.children[i];
    if (o.children && o.children.length) disposeGroup(o);
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    g.remove(o);
  }
}
