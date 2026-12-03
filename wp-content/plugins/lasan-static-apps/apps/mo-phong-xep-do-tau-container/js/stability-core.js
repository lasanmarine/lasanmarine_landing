/* ===================== LÕI TÍNH TOÁN (stability core) =====================
   Hệ tọa độ tàu: x tính từ đường vuông góc lái (AP) về mũi (m),
   y dương về mạn phải (m), z tính từ đáy (keel) lên (m).
   Trim dương = chúi lái. Góc nghiêng dương = nghiêng sang mạn phải.
=========================================================================== */
const SHIP = {
  name: 'SV Feeder 1200',
  L: 140, B: 25, D: 14, Tsummer: 8.6,
  tankTop: 1.5, coamingTop: 15.4, deckTierBase: 15.5,
  eyeZ: 31, eyeX: 16,
  bayPitch: 12.8, holdStart: 27.0, nBays40: 8,
  rowPitch: 2.5,
  tierH: 2.591, cLen20: 6.058, cLen40: 12.192, cW: 2.438,
  holdTiers: 5, deckTiers: 4,
  stackLimitHold: 120, stackLimitDeck: 80,
};

/* ---------- Hình dạng vỏ tàu tham số ---------- */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hullParams(x) {
  const u = clamp(x / SHIP.L, 0, 1), half = SHIP.B / 2;
  let a, H, p, z0 = 0;
  if (u >= 0.66) {            // phần mũi
    const t = (u - 0.66) / 0.34;
    a = half * Math.max(0.04, Math.pow(Math.max(0, 1 - Math.pow(Math.min(t, 1), 2.4)), 0.55));
    H = 2.6 + (SHIP.D - 0.5 - 2.6) * Math.pow(t, 1.1);
    p = 3.4 - 2.0 * Math.pow(t, 0.8);
    if (u > 0.94) z0 = 2.2 * Math.pow((u - 0.94) / 0.06, 2);
  } else if (u <= 0.40) {     // phần lái
    const t = (0.40 - u) / 0.40;
    a = half * (1 - 0.22 * t * t);
    H = 2.6 + 9.6 * Math.pow(t, 0.85);
    p = 3.4 - 2.1 * Math.pow(t, 1.0);
    if (u < 0.07) z0 = 3.4 * Math.pow((0.07 - u) / 0.07, 1.6);
  } else { a = half; H = 2.6; p = 3.4; }
  return { a, H, p, z0 };
}
function halfBreadth(x, z) {
  if (x < 0 || x > SHIP.L) return 0;
  const { a, H, p, z0 } = hullParams(x);
  if (z <= z0) return 0;
  const zz = z - z0, HH = Math.max(0.5, H - z0);
  if (zz >= HH) return a;
  const r = 1 - Math.pow((HH - zz) / HH, p);
  return a * Math.pow(Math.max(r, 0), 1 / p);
}

/* ---------- Bảng tích phân sẵn cho thủy tĩnh ---------- */
const NX = 57, DX = SHIP.L / (NX - 1), DZ = 0.05, NZ = Math.round(SHIP.D / DZ) + 1;
const XS = [], Y = [], CUMA = [], CUMAZ = [];
for (let i = 0; i < NX; i++) {
  const x = i * DX; XS.push(x);
  const y = new Float64Array(NZ), ca = new Float64Array(NZ), caz = new Float64Array(NZ);
  for (let k = 0; k < NZ; k++) y[k] = halfBreadth(x, k * DZ);
  for (let k = 1; k < NZ; k++) {
    const dA = (y[k] + y[k - 1]) * DZ;           // 2 * trung bình * dz
    ca[k] = ca[k - 1] + dA;
    caz[k] = caz[k - 1] + dA * ((k - 0.5) * DZ);
  }
  Y.push(y); CUMA.push(ca); CUMAZ.push(caz);
}
function simpsonW(i) { return (i === 0 || i === NX - 1) ? 1 : (i % 2 ? 4 : 2); }
function sectArea(i, T) {
  const f = clamp(T / DZ, 0, NZ - 1), k = Math.floor(f), r = f - k;
  if (k >= NZ - 1) return [CUMA[i][NZ - 1], CUMAZ[i][NZ - 1]];
  return [CUMA[i][k] + (CUMA[i][k + 1] - CUMA[i][k]) * r, CUMAZ[i][k] + (CUMAZ[i][k + 1] - CUMAZ[i][k]) * r];
}

/* Thủy tĩnh ở mớn T (tàu cân bằng mũi lái) */
function hydro(T, rho) {
  let V = 0, Mx = 0, Mz = 0, Aw = 0, Awx = 0, Awx2 = 0, It = 0;
  for (let i = 0; i < NX; i++) {
    const w = simpsonW(i) * DX / 3, x = XS[i];
    const [A, Az] = sectArea(i, T), y = halfBreadth(x, T);
    V += w * A; Mx += w * A * x; Mz += w * Az;
    Aw += w * 2 * y; Awx += w * 2 * y * x; Awx2 += w * 2 * y * x * x;
    It += w * (2 / 3) * y * y * y;
  }
  const LCB = Mx / V, KB = Mz / V, LCF = Awx / Aw;
  const IL = Awx2 - Aw * LCF * LCF;
  const BMt = It / V, BML = IL / V, disp = V * rho;
  return {
    T, V, disp, LCB, KB, Aw, LCF, BMt, BML, KMt: KB + BMt, KML: KB + BML,
    TPC: Aw * rho / 100, MCTC: disp * BML / (100 * SHIP.L),
    Cb: V / (SHIP.L * SHIP.B * T), Cw: Aw / (SHIP.L * SHIP.B),
  };
}
function draftForDisp(disp, rho) {
  let lo = 0.3, hi = SHIP.D - 0.01;
  if (hydro(hi, rho).disp < disp) return null;
  for (let it = 0; it < 40; it++) {
    const m = (lo + hi) / 2;
    if (hydro(m, rho).disp < disp) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/* ---------- Đa giác mặt cắt dùng cho tính KN ở góc nghiêng lớn ---------- */
const POLYS = XS.map((x) => {
  const { z0 } = hullParams(x), pts = [];
  const zs = [];
  const n = 30;
  for (let k = 0; k <= n; k++) zs.push(z0 + (SHIP.D - z0) * Math.pow(k / n, 1.6));
  for (const z of zs) pts.push([halfBreadth(x, z + 1e-6), z]);
  for (let k = zs.length - 1; k >= 0; k--) pts.push([-halfBreadth(x, zs[k] + 1e-6), zs[k]]);
  return pts;
});
function clipArea(poly, c, s, d) {
  // phần đa giác có h = z*c - y*s <= d ; trả về [diện tích, mô men y, mô men z]
  let A = 0, Sy = 0, Sz = 0;
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const P = poly[i], Q = poly[(i + 1) % n];
    const hp = P[1] * c - P[0] * s - d, hq = Q[1] * c - Q[0] * s - d;
    if (hp <= 0) out.push(P);
    if ((hp <= 0) !== (hq <= 0)) {
      const t = hp / (hp - hq);
      out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
    }
  }
  const m = out.length;
  for (let i = 0; i < m; i++) {
    const [x1, y1] = out[i], [x2, y2] = out[(i + 1) % m];
    const cr = x1 * y2 - x2 * y1;
    A += cr; Sy += (x1 + x2) * cr; Sz += (y1 + y2) * cr;
  }
  A /= 2; Sy /= 6; Sz /= 6;
  if (A < 0) { A = -A; Sy = -Sy; Sz = -Sz; }
  return [A, Sy, Sz];
}
const KN_ANGLES = [0, 2.5, 5, 7.5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70];
function knCurve(Vtarget) {
  const res = [0];
  for (let j = 1; j < KN_ANGLES.length; j++) {
    const ph = KN_ANGLES[j] * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph);
    let lo = -SHIP.B, hi = SHIP.D + SHIP.B, ans = 0;
    for (let it = 0; it < 32; it++) {
      const d = (lo + hi) / 2;
      let V = 0;
      for (let i = 0; i < NX; i++) V += simpsonW(i) * DX / 3 * clipArea(POLYS[i], c, s, d)[0];
      if (V < Vtarget) lo = d; else hi = d;
    }
    const d = (lo + hi) / 2;
    let V = 0, My = 0, Mz = 0;
    for (let i = 0; i < NX; i++) {
      const w = simpsonW(i) * DX / 3, [A, Sy, Sz] = clipArea(POLYS[i], c, s, d);
      V += w * A; My += w * Sy; Mz += w * Sz;
    }
    ans = (My / V) * c + (Mz / V) * s;    // tay đòn ngang của B so với K
    res.push(ans);
  }
  return res;
}
function interpKN(kn, deg) {
  const a = Math.abs(deg), sg = Math.sign(deg) || 1;
  if (a >= 70) return sg * kn[kn.length - 1];
  for (let j = 1; j < KN_ANGLES.length; j++) {
    if (a <= KN_ANGLES[j]) {
      const t = (a - KN_ANGLES[j - 1]) / (KN_ANGLES[j] - KN_ANGLES[j - 1]);
      return sg * (kn[j - 1] + (kn[j] - kn[j - 1]) * t);
    }
  }
  return 0;
}

/* ---------- Ô xếp container (bay - row - tier) ---------- */
const ROWS = [];          // 10 hàng ngang, chỉ số 0..9 từ trái (port) sang phải (stbd)
for (let r = 0; r < 10; r++) {
  const y = -11.25 + r * SHIP.rowPitch;
  const n = y > 0 ? 2 * Math.round((y + 1.25) / 2.5) - 1 : 2 * Math.round((-y + 1.25) / 2.5);
  ROWS.push({ y, label: String(n).padStart(2, '0') });
}
const TIERS = [];
for (let t = 0; t < SHIP.holdTiers; t++) TIERS.push({ z: SHIP.tankTop + t * SHIP.tierH, hold: true, label: String(2 + 2 * t).padStart(2, '0') });
for (let t = 0; t < SHIP.deckTiers; t++) TIERS.push({ z: SHIP.deckTierBase + t * SHIP.tierH, hold: false, label: String(82 + 2 * t) });
const NB20 = SHIP.nBays40 * 2, NR = ROWS.length, NT = TIERS.length;
function bay40X(k) { return SHIP.holdStart + k * SHIP.bayPitch + SHIP.bayPitch / 2; }
function bay20X(b) { const k = b >> 1; return bay40X(k) + (b & 1 ? 1 : -1) * (SHIP.cLen40 - SHIP.cLen20) / 2; }
function bayLabel20(b) { const k = b >> 1, j = SHIP.nBays40 - 1 - k; return String(b & 1 ? 4 * j + 1 : 4 * j + 3).padStart(2, '0'); }
function bayLabel40(k) { const j = SHIP.nBays40 - 1 - k; return String(4 * j + 2).padStart(2, '0'); }
const VALID = new Uint8Array(NB20 * NR * NT);
function cid(b, r, t) { return (b * NR + r) * NT + t; }
(function buildSlots() {
  for (let b = 0; b < NB20; b++) for (let r = 0; r < NR; r++) for (let t = 0; t < NT; t++) {
    const xc = bay20X(b), y = Math.abs(ROWS[r].y) + SHIP.cW / 2, T = TIERS[t];
    const xs = [xc - SHIP.cLen20 / 2, xc + SHIP.cLen20 / 2];
    let ok = true;
    if (T.hold) {
      if (Math.abs(ROWS[r].y) > 9) ok = false;
      for (const x of xs) for (const z of [T.z + 0.05, T.z + SHIP.tierH]) if (y + 0.25 > halfBreadth(x, Math.min(z, SHIP.D))) ok = false;
    } else {
      for (const x of xs) if (y > halfBreadth(x, SHIP.D) + 0.6) ok = false;
    }
    VALID[cid(b, r, t)] = ok ? 1 : 0;
  }
})();

/* ---------- Két ---------- */
const TANKS = [
  { id: 'FPT', name: 'Két mũi (Fore peak)', kind: 'WB', cap: 520, rho: 1.025, x0: 130, x1: 138, tcg: 0, z0: 2.5, h: 9, b: 7, l: 8 },
  { id: 'DB1P', name: 'Két đáy số 1 trái', kind: 'WB', cap: 300, rho: 1.025, x0: 104, x1: 127, tcg: -5.2, z0: 0.1, h: 1.4, b: 9.5, l: 23 },
  { id: 'DB1S', name: 'Két đáy số 1 phải', kind: 'WB', cap: 300, rho: 1.025, x0: 104, x1: 127, tcg: 5.2, z0: 0.1, h: 1.4, b: 9.5, l: 23 },
  { id: 'DB2P', name: 'Két đáy số 2 trái', kind: 'WB', cap: 420, rho: 1.025, x0: 72, x1: 104, tcg: -6, z0: 0.1, h: 1.4, b: 11.5, l: 32 },
  { id: 'DB2S', name: 'Két đáy số 2 phải', kind: 'WB', cap: 420, rho: 1.025, x0: 72, x1: 104, tcg: 6, z0: 0.1, h: 1.4, b: 11.5, l: 32 },
  { id: 'DB3P', name: 'Két đáy số 3 trái', kind: 'WB', cap: 400, rho: 1.025, x0: 42, x1: 72, tcg: -6, z0: 0.1, h: 1.4, b: 11.5, l: 30 },
  { id: 'DB3S', name: 'Két đáy số 3 phải', kind: 'WB', cap: 400, rho: 1.025, x0: 42, x1: 72, tcg: 6, z0: 0.1, h: 1.4, b: 11.5, l: 30 },
  { id: 'HLP', name: 'Két chống nghiêng trái', kind: 'WB', cap: 240, rho: 1.025, x0: 58, x1: 70, tcg: -11.4, z0: 1.6, h: 11, b: 1.8, l: 12 },
  { id: 'HLS', name: 'Két chống nghiêng phải', kind: 'WB', cap: 240, rho: 1.025, x0: 58, x1: 70, tcg: 11.4, z0: 1.6, h: 11, b: 1.8, l: 12 },
  { id: 'APT', name: 'Két lái (Aft peak)', kind: 'WB', cap: 300, rho: 1.025, x0: 1, x1: 7, tcg: 0, z0: 4.5, h: 7, b: 10, l: 6 },
  { id: 'HFO', name: 'Két dầu nhiên liệu', kind: 'FO', cap: 850, rho: 0.95, x0: 28, x1: 41, tcg: 0, z0: 0.1, h: 5, b: 14, l: 13 },
  { id: 'FW', name: 'Két nước ngọt', kind: 'FW', cap: 220, rho: 1.0, x0: 3, x1: 10, tcg: 0, z0: 10, h: 3, b: 10, l: 7 },
];

/* ---------- Tàu không (phân bố để tính sức bền) ---------- */
const LIGHT_PARTS = [
  { name: 'Thân vỏ', w: 4000, vcg: 7.0, dist: 'hull' },
  { name: 'Buồng máy', w: 900, vcg: 5.0, x0: 12, x1: 28 },
  { name: 'Thượng tầng & ống khói', w: 500, vcg: 22, x0: 4, x1: 20 },
  { name: 'Thiết bị mũi', w: 250, vcg: 12, x0: 128, x1: 140 },
  { name: 'Nắp hầm hàng', w: 400, vcg: 15.2, x0: 27, x1: 129.4 },
];
const CONSTANT = { name: 'Thuyền viên, dự trữ', w: 120, x: 14, vcg: 16, tcg: 0 };
const HULL_GIRTH = XS.map((x) => halfBreadth(x, SHIP.D) * 2 + SHIP.D * 1.2 * (halfBreadth(x, SHIP.D) > 0.5 ? 1 : 0.4));
const LIGHT = (() => {
  let w = 0, mx = 0, mz = 0;
  const gsum = HULL_GIRTH.reduce((s, g, i) => s + g * simpsonW(i) * DX / 3, 0);
  for (const p of LIGHT_PARTS) {
    let lcg;
    if (p.dist === 'hull') lcg = HULL_GIRTH.reduce((s, g, i) => s + g * XS[i] * simpsonW(i) * DX / 3, 0) / gsum;
    else lcg = (p.x0 + p.x1) / 2;
    p.lcg = lcg; w += p.w; mx += p.w * lcg; mz += p.w * p.vcg;
  }
  return { w, lcg: mx / w, vcg: mz / w, tcg: 0, gsum };
})();
const PERMISSIBLE = { SF: 3000, BM: 72000 };

/* ---------- Tính toán một trạng thái tải ---------- */
function tankState(tk, fill) {
  const f = clamp(fill, 0, 100) / 100, w = tk.cap * f * tk.rho;
  const fsm = (f > 0.005 && f < 0.995) ? tk.rho * tk.l * Math.pow(tk.b, 3) / 12 : 0;
  return { w, lcg: (tk.x0 + tk.x1) / 2, vcg: tk.z0 + tk.h * f / 2, tcg: tk.tcg, fsm };
}
function containerItems(cargo) {
  return cargo.map((c) => {
    const x = c.size === 40 ? bay40X(c.b >> 1) : bay20X(c.b);
    return { w: c.w, lcg: x, tcg: ROWS[c.r].y, vcg: TIERS[c.t].z + SHIP.tierH * 0.45, len: c.size === 40 ? SHIP.cLen40 : SHIP.cLen20 };
  });
}
function gzAt(kn, KG, TCG, deg) {
  const ph = deg * Math.PI / 180;
  return interpKN(kn, deg) - KG * Math.sin(ph) - TCG * Math.cos(ph);
}
function compute(state) {
  const rho = state.rho || 1.025;
  const items = [];
  items.push({ name: 'Tàu không', w: LIGHT.w, lcg: LIGHT.lcg, vcg: LIGHT.vcg, tcg: 0, group: 'light' });
  items.push({ name: CONSTANT.name, w: CONSTANT.w, lcg: CONSTANT.x, vcg: CONSTANT.vcg, tcg: 0, group: 'const' });
  let FSM = 0, wTank = 0, wCargo = 0;
  const tanks = TANKS.map((tk) => {
    const s = tankState(tk, state.tanks[tk.id] || 0);
    FSM += s.fsm * (rho / rho); wTank += s.w;
    items.push({ name: tk.name, w: s.w, lcg: s.lcg, vcg: s.vcg, tcg: s.tcg, group: 'tank' });
    return { ...tk, ...s, fill: state.tanks[tk.id] || 0 };
  });
  const cItems = containerItems(state.cargo);
  let cm = { w: 0, x: 0, y: 0, z: 0 };
  for (const it of cItems) { cm.w += it.w; cm.x += it.w * it.lcg; cm.y += it.w * it.tcg; cm.z += it.w * it.vcg; }
  wCargo = cm.w;
  if (cm.w > 0) items.push({ name: 'Container', w: cm.w, lcg: cm.x / cm.w, vcg: cm.z / cm.w, tcg: cm.y / cm.w, group: 'cargo' });

  let W = 0, MX = 0, MY = 0, MZ = 0;
  for (const it of items) { W += it.w; MX += it.w * it.lcg; MY += it.w * it.tcg; MZ += it.w * it.vcg; }
  const LCG = MX / W, TCG = MY / W, KG = MZ / W;
  const Tm = draftForDisp(W, rho);
  const R = { rho, items, tanks, W, LCG, TCG, KG, FSM, wCargo, wTank, DWT: W - LIGHT.w, sinking: Tm === null };
  if (Tm === null) return R;
  const h = hydro(Tm, rho);
  const FSC = FSM / W, KGf = KG + FSC;
  const GM0 = h.KMt - KG, GM = h.KMt - KGf;
  const trim = W * (h.LCB - LCG) / (100 * h.MCTC);          // m, dương = chúi lái
  const Ta = Tm + trim * (h.LCF / SHIP.L), Tf = Tm - trim * ((SHIP.L - h.LCF) / SHIP.L);
  const Tmid = (Ta + Tf) / 2;
  const kn = knCurve(h.V);
  // cân bằng nghiêng: GZ(φ) có kể TCG
  let heel = null;
  const cands = [];
  let prev = gzAt(kn, KGf, TCG, -70);
  for (let d = -69.75; d <= 70; d += 0.25) {
    const g = gzAt(kn, KGf, TCG, d);
    if ((prev <= 0 && g > 0) || (prev < 0 && g >= 0)) {
      let a = d - 0.25, bb = d;
      for (let it = 0; it < 20; it++) { const m = (a + bb) / 2; if (gzAt(kn, KGf, TCG, m) < 0) a = m; else bb = m; }
      cands.push((a + bb) / 2);
    }
    prev = g;
  }
  if (cands.length) { const sg = TCG < -1e-6 ? -1 : 1; cands.sort((p, q) => (Math.abs(p) - (Math.sign(p) === sg ? 1e-3 : 0)) - (Math.abs(q) - (Math.sign(q) === sg ? 1e-3 : 0))); heel = cands[0]; }
  const capsized = heel === null;
  // đường cong GZ để kiểm tra tiêu chuẩn (không kể mô men nghiêng)
  const gz = [];
  for (let d = 0; d <= 70; d += 0.5) gz.push([d, gzAt(kn, KGf, 0, d)]);
  const gzT = [];
  for (let d = 0; d <= 70; d += 0.5) gzT.push([d, gzAt(kn, KGf, TCG, d * (TCG >= 0 ? 1 : -1)) * (TCG >= 0 ? 1 : -1)]);
  const area = (a, b) => { let s = 0; for (let i = 1; i < gz.length; i++) { const [d0, g0] = gz[i - 1], [d1, g1] = gz[i]; if (d1 <= a || d0 >= b) continue; s += (Math.max(0, g0) + Math.max(0, g1)) / 2 * (0.5 * Math.PI / 180); } return s; };
  let gzMax = -9, angMax = 0;
  for (const [d, g] of gz) if (d <= 60 && g > gzMax) { gzMax = g; angMax = d; }
  let vanish = 70;
  for (let i = 1; i < gz.length; i++) if (gz[i - 1][1] > 0 && gz[i][1] <= 0 && gz[i][0] > 5) { vanish = gz[i][0]; break; }
  const gz30 = gzAt(kn, KGf, 0, 30);
  const crit = [
    { id: 'a30', name: 'Diện tích GZ 0°–30°', val: area(0, 30), req: 0.055, unit: 'm·rad', d: 3 },
    { id: 'a40', name: 'Diện tích GZ 0°–40°', val: area(0, 40), req: 0.090, unit: 'm·rad', d: 3 },
    { id: 'a3040', name: 'Diện tích GZ 30°–40°', val: area(30, 40), req: 0.030, unit: 'm·rad', d: 3 },
    { id: 'gz30', name: 'GZ tại góc ≥ 30°', val: Math.max(gz30, gzMax >= 0 && angMax >= 30 ? gzMax : gz30), req: 0.20, unit: 'm', d: 2 },
    { id: 'angmax', name: 'Góc ứng với GZ lớn nhất', val: angMax, req: 25, unit: '°', d: 1 },
    { id: 'gm', name: 'Chiều cao thế vững GM', val: GM, req: 0.15, unit: 'm', d: 2 },
  ].map((c) => ({ ...c, ok: c.val >= c.req }));
  // sức bền dọc
  const strength = longStrength(state, R, Ta, Tf, rho);
  // tầm nhìn buồng lái (SOLAS V/22)
  const vis = visibility(state, Ta, Tf);
  const rollT = GM > 0.05 ? 2 * 0.4 * SHIP.B / Math.sqrt(GM) : null;
  Object.assign(R, { Tm, Ta, Tf, Tmid, trim, h, FSC, KGf, GM0, GM, kn, heel, capsized, gz, gzT, crit, gzMax, angMax, vanish, strength, vis, rollT,
    freeboard: SHIP.D - Math.max(Ta, Tf), Tmax: Math.max(Ta, Tf) });
  return R;
}

function longStrength(state, R, Ta, Tf, rho) {
  const w = new Float64Array(NX);   // tải trọng phân bố t/m tại các trạm
  const addBlock = (W, x0, x1) => {
    x0 = clamp(x0, 0, SHIP.L); x1 = clamp(x1, 0, SHIP.L);
    if (x1 - x0 < DX) { const c = (x0 + x1) / 2; x0 = c - DX / 2; x1 = c + DX / 2; }
    const q = W / (x1 - x0);
    for (let i = 0; i < NX; i++) {
      const a = Math.max(x0, XS[i] - DX / 2), b = Math.min(x1, XS[i] + DX / 2);
      if (b > a) w[i] += q * (b - a) / DX;
    }
  };
  for (const p of LIGHT_PARTS) {
    if (p.dist === 'hull') for (let i = 0; i < NX; i++) w[i] += p.w * HULL_GIRTH[i] / LIGHT.gsum;
    else addBlock(p.w, p.x0, p.x1);
  }
  addBlock(CONSTANT.w, CONSTANT.x - 4, CONSTANT.x + 4);
  for (const t of R.tanks) if (t.w > 0) addBlock(t.w, t.x0, t.x1);
  for (const c of containerItems(state.cargo)) addBlock(c.w, c.lcg - c.len / 2, c.lcg + c.len / 2);
  const bq = new Float64Array(NX);
  for (let i = 0; i < NX; i++) { const T = Ta + (Tf - Ta) * XS[i] / SHIP.L; bq[i] = sectArea(i, T)[0] * rho; }
  // cân lại tổng lực nổi đúng bằng tổng trọng lượng
  let sw = 0, sb = 0;
  for (let i = 0; i < NX; i++) { sw += w[i] * simpsonW(i) * DX / 3; sb += bq[i] * simpsonW(i) * DX / 3; }
  for (let i = 0; i < NX; i++) bq[i] *= sw / sb;
  const SF = new Float64Array(NX), BM = new Float64Array(NX);
  for (let i = 1; i < NX; i++) SF[i] = SF[i - 1] + ((bq[i] - w[i]) + (bq[i - 1] - w[i - 1])) / 2 * DX;
  const sfEnd = SF[NX - 1];
  for (let i = 0; i < NX; i++) SF[i] -= sfEnd * XS[i] / SHIP.L;
  for (let i = 1; i < NX; i++) BM[i] = BM[i - 1] + (SF[i] + SF[i - 1]) / 2 * DX;
  const bmEnd = BM[NX - 1];
  for (let i = 0; i < NX; i++) BM[i] = -(BM[i] - bmEnd * XS[i] / SHIP.L);    // dương = hogging
  let sfMax = 0, bmMax = 0, sfAt = 0, bmAt = 0;
  for (let i = 0; i < NX; i++) {
    if (Math.abs(SF[i]) > Math.abs(sfMax)) { sfMax = SF[i]; sfAt = XS[i]; }
    if (Math.abs(BM[i]) > Math.abs(bmMax)) { bmMax = BM[i]; bmAt = XS[i]; }
  }
  return { x: XS, w, b: bq, SF, BM, sfMax, bmMax, sfAt, bmAt, sfPct: Math.abs(sfMax) / PERMISSIBLE.SF * 100, bmPct: Math.abs(bmMax) / PERMISSIBLE.BM * 100 };
}

function visibility(state, Ta, Tf) {
  const top = new Float64Array(NB20).fill(0);
  for (const c of state.cargo) {
    if (TIERS[c.t].hold) continue;
    const zt = TIERS[c.t].z + SHIP.tierH;
    const bs = c.size === 40 ? [c.b & ~1, (c.b & ~1) + 1] : [c.b];
    for (const b of bs) top[b] = Math.max(top[b], zt);
  }
  const Tat = (x) => Ta + (Tf - Ta) * x / SHIP.L;
  const eyeH = SHIP.eyeZ - Tat(SHIP.eyeX);
  let worst = 0, worstBay = -1;
  for (let b = 0; b < NB20; b++) {
    if (!top[b]) continue;
    const xa = bay20X(b) + SHIP.cLen20 / 2;          // mép trước của chồng hàng (tia nhìn sát mép này)
    const objH = top[b] - Tat(xa), dx = xa - SHIP.eyeX;
    if (objH >= eyeH) return { blind: Infinity, limit: Math.min(2 * SHIP.L, 500), bay: b };
    const dist = dx * eyeH / (eyeH - objH) - (SHIP.L - SHIP.eyeX);
    if (dist > worst) { worst = dist; worstBay = b; }
  }
  return { blind: worst, limit: Math.min(2 * SHIP.L, 500), bay: worstBay };
}

if (typeof module !== 'undefined') module.exports = { SHIP, hydro, draftForDisp, knCurve, compute, VALID, NB20, NR, NT, cid, TANKS, LIGHT, ROWS, TIERS, bay20X, bay40X, halfBreadth };
