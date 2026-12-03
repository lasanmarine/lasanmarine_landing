/* ===================== ỨNG DỤNG ===================== */
(function () {
'use strict';
const L = SHIP.L, D = SHIP.D, H = SHIP.tierH, CW = SHIP.cW;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = (v, d = 2) => (v == null || !isFinite(v)) ? '–' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const DEG = Math.PI / 180;
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const portById = (id) => PORTS.find((p) => p.id === id) || PORTS[0];
const HYD_S = hydro(SHIP.Tsummer, 1.025);
const FWA = HYD_S.disp / (4 * HYD_S.TPC) / 1000;   // m

/* ---------- trạng thái ---------- */
const app = {
  state: { rho: 1.025, depth: 11, tanks: {}, cargo: [] },
  nextId: 1, mode: 'load', size: 20, weight: 14, randomW: false, pod: 1, colorBy: 'pod',
  speed: 4, selBay: 3, region: 'auto', R: null, history: [], log: [], queue: [], hatch: false,
  plan: new Int32Array(NB20 * NR * NT), recById: new Map(), overstow: new Set(), stackOver: new Set(), stackW: null,
};

function snapshot() { return JSON.stringify({ cargo: app.state.cargo, tanks: app.state.tanks }); }
function pushHistory() { app.history.push(snapshot()); if (app.history.length > 80) app.history.shift(); }
function restore(json) {
  const s = JSON.parse(json);
  app.state.cargo = s.cargo; app.state.tanks = s.tanks;
  app.nextId = 1 + app.state.cargo.reduce((m, c) => Math.max(m, c.id || 0), 0);
  app.state.cargo.forEach((c) => { if (!c.id) c.id = app.nextId++; });
  rebuildPlan(); syncTanksUI(); requestCalc(true);
}

/* ---------- quản lý ô xếp ---------- */
function cellsOf(c) { return c.size === 40 ? [cid(c.b, c.r, c.t), cid(c.b + 1, c.r, c.t)] : [cid(c.b, c.r, c.t)]; }
function rebuildPlan() {
  app.plan.fill(0); app.recById.clear();
  const leaving = new Set(app.queue.filter((q) => q.type === 'unload').map((q) => q.c.id));
  for (const c of app.state.cargo) { app.recById.set(c.id, c); if (!leaving.has(c.id)) for (const i of cellsOf(c)) app.plan[i] = c.id; }
  for (const q of app.queue) if (q.type === 'load') { app.recById.set(q.c.id, q.c); for (const i of cellsOf(q.c)) app.plan[i] = q.c.id; }
}
function deckOnBay(k) {
  for (const b of [2 * k, 2 * k + 1]) for (let r = 0; r < NR; r++) for (let t = SHIP.holdTiers; t < NT; t++) if (app.plan[cid(b, r, t)]) return true;
  return false;
}
function canPlace(size, b, r, t) {
  if (t < 0) return { ok: false, why: 'Chồng hàng đã đầy.' };
  const bs = size === 40 ? [b & ~1, (b & ~1) + 1] : [b];
  for (const bb of bs) {
    const i = cid(bb, r, t);
    if (!VALID[i]) return { ok: false, why: size === 40 ? 'Vị trí này không đủ chỗ cho container 40 feet (vỏ tàu thu hẹp).' : 'Ô này nằm ngoài kết cấu hầm hoặc boong.' };
    if (app.plan[i]) return { ok: false, why: 'Ô này đã có container.' };
    const base = t === 0 || t === SHIP.holdTiers;
    if (!base) {
      const below = app.plan[cid(bb, r, t - 1)];
      if (!below) return { ok: false, why: 'Không có container đỡ bên dưới.' };
      const rb = app.recById.get(below);
      if (size === 20 && rb && rb.size === 40) return { ok: false, why: 'Không xếp container 20 feet lên trên container 40 feet.' };
    }
  }
  if (TIERS[t].hold && deckOnBay(b >> 1)) return { ok: false, why: 'Nắp hầm bay ' + bayLabel40(b >> 1) + ' đang có hàng trên boong. Dỡ hàng trên boong trước rồi mới mở hầm.' };
  return { ok: true };
}
function lowestFree(size, b, r, hold) {
  const bs = size === 40 ? [b & ~1, (b & ~1) + 1] : [b];
  for (let t = 0; t < NT; t++) {
    if (TIERS[t].hold !== hold) continue;
    if (bs.every((bb) => !app.plan[cid(bb, r, t)])) return t;
  }
  return -1;
}
function canRemove(c) {
  for (const i of cellsOf(c)) {
    const t = i % NT;
    if (t + 1 < NT && TIERS[t + 1].hold === TIERS[t].hold && app.plan[i + 1]) return { ok: false, why: 'Có container khác xếp chồng bên trên. Dỡ container phía trên trước.' };
  }
  if (TIERS[c.t].hold && deckOnBay(c.b >> 1)) return { ok: false, why: 'Hầm đang đóng vì có hàng trên nắp hầm bay ' + bayLabel40(c.b >> 1) + '. Dỡ hàng trên boong trước.' };
  return { ok: true };
}
function slotCode(c) { const bl = c.size === 40 ? bayLabel40(c.b >> 1) : bayLabel20(c.b); return bl + ROWS[c.r].label + TIERS[c.t].label; }
function newContainer(b, r, t) {
  const size = app.size;
  let w = app.randomW ? Math.round((4 + Math.random() * 24) * 10) / 10 : app.weight;
  w = Math.max(size === 40 ? 3.8 : 2.2, Math.min(30.48, w));
  return { id: app.nextId++, b: size === 40 ? (b & ~1) : b, r, t, size, w, pod: app.pod };
}

/* ---------- tính toán ---------- */
let calcPending = false, forceInst = false;
function requestCalc(inst) { if (inst) forceInst = true; if (calcPending) return; calcPending = true; requestAnimationFrame(doCalc); }
function doCalc() {
  calcPending = false;
  app.state.cargo.forEach((c) => app.recById.set(c.id, c));
  app.R = compute(app.state);
  analyseStacks();
  updateAll();
  updateInstances();
  forceInst = false;
}
function analyseStacks() {
  const cargo = app.state.cargo, occ = new Map();
  for (const c of cargo) for (const i of cellsOf(c)) occ.set(i, c);
  // khối lượng chồng
  const sw = new Map(); app.stackOver = new Set();
  for (const c of cargo) {
    const hold = TIERS[c.t].hold;
    const share = c.size === 40 ? c.w / 2 : c.w;
    for (const i of cellsOf(c)) { const col = Math.floor(i / NT) + (hold ? 'h' : 'd'); sw.set(col, (sw.get(col) || 0) + share); }
  }
  for (const [k, v] of sw) if (v > (k.endsWith('h') ? SHIP.stackLimitHold : SHIP.stackLimitDeck)) app.stackOver.add(k);
  app.stackW = sw;
  // đảo chuyển (overstow): container ở trên có cảng dỡ muộn hơn
  app.overstow = new Set();
  for (const c of cargo) {
    let blocked = false;
    for (const i of cellsOf(c)) {
      const base = Math.floor(i / NT) * NT;
      for (let t = c.t + 1; t < NT; t++) { const o = occ.get(base + t); if (o && o.pod > c.pod && (TIERS[t].hold === TIERS[c.t].hold)) blocked = true; }
    }
    if (TIERS[c.t].hold) {
      const k = c.b >> 1;
      for (const o of cargo) if (!TIERS[o.t].hold && (o.b >> 1) === k && o.pod > c.pod) blocked = true;
    }
    if (blocked) app.overstow.add(c.id);
  }
}

/* ---------- kiểm tra ---------- */
function allowedDraft() { return SHIP.Tsummer + FWA * (1.025 - app.state.rho) / 0.025; }
function checks(R) {
  const out = [];
  if (R.sinking) { out.push({ lv: 'bad', t: 'Quá tải: lượng chiếm nước vượt sức nổi đến mép boong. Tàu sẽ chìm.' }); return out; }
  if (R.capsized) out.push({ lv: 'bad', t: 'Mất ổn định: không có vị trí cân bằng, tàu bị lật.' });
  const failed = R.crit.filter((c) => !c.ok);
  if (failed.length) out.push({ lv: 'bad', t: 'Không đạt ' + failed.length + '/6 tiêu chuẩn ổn định IMO (xem tab Đường cong GZ).' });
  else out.push({ lv: 'ok', t: 'Đạt cả 6 tiêu chuẩn ổn định nguyên vẹn IMO.' });
  if (R.GM < 0 && !R.capsized) out.push({ lv: 'bad', t: 'GM âm: tàu nghiêng lưng chừng (góc loll ' + fmt(Math.abs(R.heel), 1) + '°). Hạ trọng tâm bằng nước dằn đáy, không dùng két chống nghiêng.' });
  if (!R.capsized) {
    const ah = Math.abs(R.heel);
    if (ah > 5) out.push({ lv: 'bad', t: 'Góc nghiêng ' + fmt(ah, 1) + '° vượt mức cho phép khi làm hàng (khuyến nghị dưới 2°).' });
    else if (ah > 2) out.push({ lv: 'warn', t: 'Góc nghiêng ' + fmt(ah, 1) + '°: nên cân bằng bằng két chống nghiêng.' });
  }
  const ad = allowedDraft();
  if (R.Tm > ad + 0.005) out.push({ lv: 'bad', t: 'Mớn trung bình ' + fmt(R.Tm) + ' m vượt mớn cho phép ' + fmt(ad) + ' m (dấu chuyên chở).' });
  const ukc = app.state.depth - maxDraftHeeled(R);
  if (ukc < 0) out.push({ lv: 'bad', t: 'Tàu chạm đáy: mớn lớn nhất vượt độ sâu cầu bến.' });
  else if (ukc < 0.5) out.push({ lv: 'warn', t: 'Khoảng nước dưới ki chỉ còn ' + fmt(ukc) + ' m.' });
  if (R.trim < -0.3) out.push({ lv: 'warn', t: 'Tàu chúi mũi ' + fmt(-R.trim) + ' m: chân vịt và bánh lái kém hiệu quả.' });
  else if (R.trim > 3) out.push({ lv: 'warn', t: 'Chúi lái lớn ' + fmt(R.trim) + ' m: tầm nhìn và mớn lái bất lợi.' });
  const s = R.strength;
  const lvS = (p) => p > 100 ? 'bad' : p > 90 ? 'warn' : null;
  if (lvS(s.bmPct)) out.push({ lv: lvS(s.bmPct), t: 'Mô men uốn đạt ' + fmt(s.bmPct, 0) + '% giới hạn (' + (s.bmMax > 0 ? 'võng lên' : 'võng xuống') + ').' });
  if (lvS(s.sfPct)) out.push({ lv: lvS(s.sfPct), t: 'Lực cắt đạt ' + fmt(s.sfPct, 0) + '% giới hạn.' });
  if (R.vis.blind > R.vis.limit) out.push({ lv: 'bad', t: 'Vùng mù trước mũi ' + (isFinite(R.vis.blind) ? fmt(R.vis.blind, 0) + ' m' : 'không giới hạn') + ', vượt ' + fmt(R.vis.limit, 0) + ' m theo SOLAS V/22.' });
  if (app.stackOver.size) out.push({ lv: 'bad', t: app.stackOver.size + ' chồng hàng vượt tải trọng chồng cho phép (hầm ' + SHIP.stackLimitHold + ' t, boong ' + SHIP.stackLimitDeck + ' t).' });
  if (app.overstow.size) out.push({ lv: 'warn', t: app.overstow.size + ' container bị đè bởi hàng dỡ ở cảng sau (phải đảo chuyển).' });
  return out;
}
function maxDraftHeeled(R) { return R.Tmax + (R.heel && !R.capsized ? SHIP.B / 2 * Math.sin(Math.abs(R.heel) * DEG) : 0); }

/* ======================= GIAO DIỆN 2D ======================= */
function updateAll() {
  const R = app.R;
  renderStatus(R); renderReadouts(R); renderProfile(R); renderIncl(R);
  const tab = currentTab();
  if (tab === 'bay') renderBayPlan();
  if (tab === 'gz') renderGZ(R);
  if (tab === 'str') renderStrength(R);
  if (tab === 'tank') updateTankValues(R);
  if (tab === 'exp') renderExplain(R);
  updateMotionTargets(R);
  $('#undoBtn').disabled = !app.history.length;
}
function renderStatus(R) {
  const cs = checks(R), el = $('#status');
  const bad = cs.filter((c) => c.lv === 'bad').length, warn = cs.filter((c) => c.lv === 'warn').length;
  const lv = bad ? 'bad' : warn ? 'warn' : 'ok';
  el.className = 'status ' + lv;
  const icon = lv === 'ok' ? '<path d="M5 12l5 5 9-10"/>' : '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>';
  const title = lv === 'ok' ? 'Trạng thái tải an toàn' : lv === 'warn' ? 'Cần lưu ý ' + warn + ' điểm' : 'Không an toàn: ' + bad + ' lỗi nghiêm trọng';
  const sub = lv === 'ok' ? 'Có thể tiếp tục làm hàng.' : (cs.find((c) => c.lv === lv) || {}).t;
  el.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + icon + '</svg><div>' + title + '<small>' + sub + '</small></div>';
  $('#checks').innerHTML = cs.map((c) => '<li><span class="dot ' + c.lv + '"></span><span>' + c.t + '</span></li>').join('');
  const al = $('#alarm');
  if (R.sinking) { al.style.display = 'block'; al.innerHTML = 'Tàu quá tải và chìm<small>Dỡ bớt hàng hoặc xả nước dằn.</small>'; }
  else if (R.capsized) { al.style.display = 'block'; al.innerHTML = 'Tàu mất ổn định và bị lật<small>Hoàn tác thao tác vừa rồi hoặc hạ trọng tâm.</small>'; }
  else al.style.display = 'none';
}
function kv(el, rows) { el.innerHTML = rows.map(([k, v, c]) => '<dt>' + k + '</dt><dd class="' + (c || '') + '">' + v + '</dd>').join(''); }
function renderReadouts(R) {
  if (R.sinking) { ['#dA', '#dM', '#dF'].forEach((s) => $(s).textContent = '–'); $('#gmVal').textContent = '–'; kv($('#kvWeight'), [['Lượng chiếm nước', fmt(R.W, 0) + ' t', 'bad']]); return; }
  $('#dA').textContent = fmt(R.Ta); $('#dM').textContent = fmt(R.Tmid); $('#dF').textContent = fmt(R.Tf);
  const ad = allowedDraft(), ukc = app.state.depth - maxDraftHeeled(R);
  kv($('#kvDraft'), [
    ['Hiệu số mớn (trim)', (Math.abs(R.trim) < 0.005 ? 'cân bằng' : (R.trim > 0 ? 'chúi lái ' : 'chúi mũi ') + fmt(Math.abs(R.trim)) + ' m'), R.trim < -0.3 ? 'warn' : ''],
    ['Mớn tại LCF', fmt(R.Tm) + ' m'],
    ['Mớn cho phép (ρ ' + fmt(app.state.rho, 3) + ')', fmt(ad) + ' m', R.Tm > ad ? 'bad' : ''],
    ['Mạn khô nhỏ nhất', fmt(R.freeboard) + ' m'],
    ['Khoảng nước dưới ki', fmt(ukc) + ' m', ukc < 0 ? 'bad' : ukc < 0.5 ? 'warn' : ''],
  ]);
  const gmLv = R.GM < 0.15 ? 'bad' : R.GM < 0.5 ? 'warn' : 'ok';
  $('#gmBox').className = 'gm ' + gmLv; $('#gmVal').textContent = fmt(R.GM);
  kv($('#kvStab'), [
    ['KM (tra bảng)', fmt(R.h.KMt) + ' m'],
    ['KG', fmt(R.KG) + ' m'],
    ['Hiệu chỉnh mặt thoáng FSC', fmt(R.FSC) + ' m', R.FSC > 0.3 ? 'warn' : ''],
    ['GM chưa hiệu chỉnh', fmt(R.GM0) + ' m'],
    ['Góc nghiêng cân bằng', R.capsized ? 'lật' : fmt(Math.abs(R.heel), 1) + '° ' + (Math.abs(R.heel) < 0.05 ? '' : R.heel > 0 ? 'phải' : 'trái'), R.capsized || Math.abs(R.heel) > 5 ? 'bad' : Math.abs(R.heel) > 2 ? 'warn' : ''],
    ['Chu kỳ lắc ước tính', R.rollT ? fmt(R.rollT, 1) + ' s' : '–'],
    ['GZ lớn nhất', fmt(R.gzMax) + ' m ở ' + fmt(R.angMax, 0) + '°'],
  ]);
  const n20 = app.state.cargo.filter((c) => c.size === 20).length, n40 = app.state.cargo.length - n20;
  kv($('#kvWeight'), [
    ['Lượng chiếm nước Δ', fmt(R.W, 0) + ' t'],
    ['Trọng tải (DWT)', fmt(R.DWT, 0) + ' t'],
    ['Container', n20 + ' × 20′, ' + n40 + ' × 40′ (' + (n20 + 2 * n40) + ' TEU)'],
    ['Khối lượng hàng', fmt(R.wCargo, 0) + ' t'],
    ['Chất lỏng trong két', fmt(R.wTank, 0) + ' t'],
  ]);
}
function renderProfile(R) {
  const sx = (x) => 10 + x * 2, sz = (z) => 104 - z * 3.6;
  let p = '';
  // thân tàu
  let pts = [];
  for (let x = 0; x <= L; x += 2) { const z0 = (() => { for (let z = 0; z <= D; z += 0.1) if (halfBreadth(x, z) > 0.05) return z; return D; })(); pts.push(sx(x) + ',' + sz(z0)); }
  pts.push(sx(L) + ',' + sz(D + 2.6), sx(128) + ',' + sz(D + 2.6), sx(128) + ',' + sz(D), sx(20) + ',' + sz(D), sx(20) + ',' + sz(32), sx(6) + ',' + sz(32), sx(6) + ',' + sz(D), sx(0) + ',' + sz(D));
  p += '<polygon points="' + pts.join(' ') + '" fill="var(--ink)" opacity=".85"/>';
  // chồng hàng
  const top = new Array(NB20).fill(0);
  for (const c of app.state.cargo) { if (TIERS[c.t].hold) continue; const zt = TIERS[c.t].z + H; for (const i of cellsOf(c)) { const b = Math.floor(i / NT / NR); top[b] = Math.max(top[b], zt); } }
  for (let b = 0; b < NB20; b++) if (top[b]) p += '<rect x="' + sx(bay20X(b) - 3) + '" y="' + sz(top[b]) + '" width="' + (6 * 2 - 0.6) + '" height="' + (sz(D + 1.4) - sz(top[b])) + '" fill="var(--signal)" opacity=".9"/>';
  // dấu chuyên chở
  p += '<line x1="4" x2="296" y1="' + sz(SHIP.Tsummer) + '" y2="' + sz(SHIP.Tsummer) + '" stroke="var(--bad)" stroke-dasharray="4 3" stroke-width="1"/>';
  p += '<text x="296" y="' + (sz(SHIP.Tsummer) - 3) + '" font-size="9" text-anchor="end" fill="var(--bad)">mớn mùa hè</text>';
  if (!R.sinking) {
    const ya = sz(R.Ta), yf = sz(R.Tf);
    const yA0 = ya + (ya - yf) * (10 / 280), yF1 = yf - (ya - yf) * (10 / 280);
    p += '<polygon points="0,' + yA0 + ' 300,' + yF1 + ' 300,112 0,112" fill="var(--sea)" opacity=".35"/>';
    p += '<line x1="0" y1="' + yA0 + '" x2="300" y2="' + yF1 + '" stroke="var(--sea)" stroke-width="1.6"/>';
  }
  p += '<text x="6" y="10" font-size="9" fill="var(--ink-2)">Lái</text><text x="294" y="10" font-size="9" text-anchor="end" fill="var(--ink-2)">Mũi</text>';
  $('#profileSvg').innerHTML = p;
}
function renderIncl(R) {
  const hl = R.sinking ? 0 : R.capsized ? 60 * (R.TCG >= 0 ? 1 : -1) : R.heel;
  const cx = 85, cy = 84, r = 70;
  let s = '<path d="M' + (cx - r * Math.sin(45 * DEG)) + ' ' + (cy - r * Math.cos(45 * DEG)) + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r * Math.sin(45 * DEG)) + ' ' + (cy - r * Math.cos(45 * DEG)) + '" fill="none" stroke="var(--line)" stroke-width="10"/>';
  for (const [a0, a1, col] of [[-45, -5, 'var(--warn)'], [5, 45, 'var(--warn)'], [-2, 2, 'var(--ok)']]) {
    s += '<path d="M' + (cx + r * Math.sin(a0 * DEG)) + ' ' + (cy - r * Math.cos(a0 * DEG)) + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r * Math.sin(a1 * DEG)) + ' ' + (cy - r * Math.cos(a1 * DEG)) + '" fill="none" stroke="' + col + '" stroke-width="3" opacity=".7"/>';
  }
  for (let a = -40; a <= 40; a += 5) {
    const l = a % 10 === 0 ? 9 : 5;
    s += '<line x1="' + (cx + (r - 5) * Math.sin(a * DEG)) + '" y1="' + (cy - (r - 5) * Math.cos(a * DEG)) + '" x2="' + (cx + (r - 5 - l) * Math.sin(a * DEG)) + '" y2="' + (cy - (r - 5 - l) * Math.cos(a * DEG)) + '" stroke="var(--ink-2)" stroke-width="1"/>';
    if (a % 20 === 0) s += '<text x="' + (cx + (r - 24) * Math.sin(a * DEG)) + '" y="' + (cy - (r - 24) * Math.cos(a * DEG) + 3) + '" font-size="9" text-anchor="middle" fill="var(--ink-2)">' + Math.abs(a) + '</text>';
  }
  const a = Math.max(-45, Math.min(45, hl));
  s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + (r - 2) * Math.sin(a * DEG)) + '" y2="' + (cy - (r - 2) * Math.cos(a * DEG)) + '" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>';
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="var(--ink)"/>';
  s += '<text x="10" y="88" font-size="9" fill="var(--ink-2)">Trái</text><text x="160" y="88" font-size="9" text-anchor="end" fill="var(--ink-2)">Phải</text>';
  $('#inclSvg').innerHTML = s;
  $('#heelTxt').textContent = R.sinking ? '–' : R.capsized ? 'lật' : fmt(Math.abs(R.heel), 1) + '°' + (Math.abs(R.heel) < 0.05 ? '' : R.heel > 0 ? ' phải' : ' trái');
  $('#trimLbl').textContent = R.sinking ? 'Chúi' : R.trim >= 0 ? 'Chúi lái' : 'Chúi mũi';
  $('#trimTxt').textContent = R.sinking ? '–' : fmt(Math.abs(R.trim)) + ' m';
}

/* ---------- màu container ---------- */
function weightColor(w) {
  const t = Math.max(0, Math.min(1, (w - 2) / 28));
  const stops = [[0, [0.62, 0.80, 0.86]], [0.45, [0.93, 0.78, 0.30]], [0.75, [0.85, 0.45, 0.20]], [1, [0.55, 0.12, 0.12]]];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [t0, c0] = stops[i - 1], [t1, c1] = stops[i], u = (t - t0) / (t1 - t0);
    return c0.map((v, j) => v + (c1[j] - v) * u);
  }
  return stops[3][1];
}
function contColorHex(c) {
  if (app.colorBy === 'weight') { const [r, g, b] = weightColor(c.w); return 'rgb(' + Math.round(r * 255) + ',' + Math.round(g * 255) + ',' + Math.round(b * 255) + ')'; }
  return portById(c.pod).color;
}
function renderLegend() {
  const el = $('#legend');
  if (app.colorBy === 'pod') el.innerHTML = PORTS.map((p) => '<span><i style="background:' + p.color + '"></i>' + p.name + '</span>').join('') + '<span style="width:100%">Thứ tự dỡ: Đà Nẵng, Hải Phòng, Hồng Kông</span>';
  else {
    const g = [0, 0.25, 0.5, 0.75, 1].map((t) => { const [r, gg, b] = weightColor(2 + 28 * t); return 'rgb(' + Math.round(r * 255) + ',' + Math.round(gg * 255) + ',' + Math.round(b * 255) + ')'; }).join(',');
    el.innerHTML = '<span>2 t</span><span class="wgrad" style="background:linear-gradient(90deg,' + g + ')"></span><span>30 t</span>';
  }
}

/* ---------- sơ đồ bay ---------- */
function renderBayChips() {
  const el = $('#bayChips'); let h = '';
  for (let k = SHIP.nBays40 - 1; k >= 0; k--) h += '<button data-k="' + k + '" aria-pressed="' + (k === app.selBay) + '">' + bayLabel40(k) + '</button>';
  el.innerHTML = h;
}
function renderBayPlan() {
  const R = app.R, k = app.selBay;
  const cw = 26, ch = 19, gx = 2, gy = 2, left = 30, topPad = 22;
  const W = left + NR * (cw + gx) + 8;
  const yOf = (t) => { const deckRows = SHIP.deckTiers; if (TIERS[t].hold) return topPad + deckRows * (ch + gy) + 26 + (SHIP.holdTiers - 1 - t) * (ch + gy); return topPad + (NT - 1 - t) * (ch + gy); };
  const Hh = topPad + NT * (ch + gy) + 26 + 40;
  const sy = (z) => { // nội suy tọa độ đứng theo tầng
    if (z <= SHIP.tankTop) return yOf(0) + ch + (SHIP.tankTop - z) * (ch + gy) / H;
    if (z <= SHIP.tankTop + SHIP.holdTiers * H) { const f = (z - SHIP.tankTop) / H; const t = Math.floor(Math.min(f, SHIP.holdTiers - 0.001)); return yOf(t) + ch - (f - t) * (ch + gy); }
    if (z <= SHIP.deckTierBase) { const y0 = yOf(SHIP.holdTiers - 1) - gy, y1 = yOf(SHIP.holdTiers) + ch; return y0 + (y1 - y0) * (z - (SHIP.tankTop + SHIP.holdTiers * H)) / (SHIP.deckTierBase - SHIP.tankTop - SHIP.holdTiers * H); }
    const f = (z - SHIP.deckTierBase) / H; return yOf(SHIP.holdTiers) + ch - f * (ch + gy);
  };
  const sxm = (y) => left + (y + 12.5) / 2.5 * (cw + gx) - gx / 2;
  let out = '';
  for (const b of [2 * k + 1, 2 * k]) {
    const x = bay20X(b);
    let s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="' + W + '" role="img" aria-label="Sơ đồ bay ' + bayLabel20(b) + '">';
    // hình mặt cắt
    let poly = [];
    for (let z = 0; z <= D; z += 0.25) poly.push(sxm(halfBreadth(x, z)) + ',' + sy(z));
    for (let z = D; z >= 0; z -= 0.25) poly.push(sxm(-halfBreadth(x, z)) + ',' + sy(z));
    s += '<polygon points="' + poly.join(' ') + '" fill="var(--panel-2)" stroke="var(--ink-2)" stroke-width="1"/>';
    s += '<line x1="' + sxm(-12.6) + '" x2="' + sxm(12.6) + '" y1="' + sy(SHIP.deckTierBase - 0.1) + '" y2="' + sy(SHIP.deckTierBase - 0.1) + '" stroke="var(--ink-2)" stroke-width="2"/>';
    // đường nước có nghiêng
    if (R && !R.sinking) {
      const Tx = R.Ta + (R.Tf - R.Ta) * x / L, ph = (R.capsized ? 0 : R.heel) * DEG;
      const zl = Tx - 12.5 * Math.tan(ph), zr = Tx + 12.5 * Math.tan(ph);
      s += '<line x1="' + sxm(-14) + '" y1="' + sy(zl) + '" x2="' + sxm(14) + '" y2="' + sy(zr) + '" stroke="var(--sea)" stroke-width="1.6"/>';
    }
    for (let r = 0; r < NR; r++) s += '<text x="' + (left + r * (cw + gx) + cw / 2) + '" y="13" font-size="10" text-anchor="middle" fill="var(--ink-2)">' + ROWS[r].label + '</text>';
    for (let t = 0; t < NT; t++) s += '<text x="' + (left - 6) + '" y="' + (yOf(t) + ch / 2 + 3.5) + '" font-size="10" text-anchor="end" fill="var(--ink-2)">' + TIERS[t].label + '</text>';
    for (let r = 0; r < NR; r++) for (let t = 0; t < NT; t++) {
      const i = cid(b, r, t); if (!VALID[i]) continue;
      const x0 = left + r * (cw + gx), y0 = yOf(t);
      const id = app.plan[i];
      const c = app.state.cargo.find((cc) => cellsOf(cc).includes(i));
      if (c) {
        const ov = app.overstow.has(c.id);
        s += '<g class="cell" data-b="' + b + '" data-r="' + r + '" data-t="' + t + '"><rect x="' + x0 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" rx="2" fill="' + contColorHex(c) + '" stroke="var(--ink)" stroke-width=".6"/>';
        s += '<text x="' + (x0 + cw / 2) + '" y="' + (y0 + ch / 2 + 3.5) + '" font-size="9.5" text-anchor="middle" fill="#10293A" font-weight="600">' + fmt(c.w, c.w >= 10 ? 0 : 1) + '</text>';
        if (c.size === 40) s += '<rect x="' + x0 + '" y="' + y0 + '" width="5" height="' + ch + '" fill="#10293A" opacity=".55"/>';
        if (ov) s += '<path d="M' + (x0 + cw - 8) + ' ' + y0 + ' h8 v8 z" fill="var(--bad)"/>';
        s += '<title>' + slotCode(c) + ': ' + (c.size === 40 ? '40′' : '20′') + ', ' + fmt(c.w, 1) + ' t, dỡ tại ' + portById(c.pod).name + (ov ? ' (bị đè, phải đảo chuyển)' : '') + '</title></g>';
      } else {
        const reserved = id !== 0;
        s += '<rect class="cell" data-b="' + b + '" data-r="' + r + '" data-t="' + t + '" x="' + x0 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" rx="2" fill="' + (reserved ? 'var(--signal)' : 'transparent') + '" fill-opacity="' + (reserved ? .35 : 1) + '" stroke="var(--ink-2)" stroke-opacity=".55" stroke-dasharray="' + (reserved ? '3 2' : '') + '"><title>' + bayLabel20(b) + ROWS[r].label + TIERS[t].label + (reserved ? ': đang chờ cẩu' : ': ô trống') + '</title></rect>';
      }
    }
    // tải trọng chồng
    const yS = Hh - 26;
    s += '<text x="' + (left - 6) + '" y="' + (yS + 4) + '" font-size="9" text-anchor="end" fill="var(--ink-2)">boong</text><text x="' + (left - 6) + '" y="' + (yS + 17) + '" font-size="9" text-anchor="end" fill="var(--ink-2)">hầm</text>';
    for (let r = 0; r < NR; r++) {
      const col = b * NR + r;
      for (const [suf, yy] of [['d', yS + 4], ['h', yS + 17]]) {
        const v = app.stackW && app.stackW.get(col + suf);
        if (!v) continue;
        const over = app.stackOver.has(col + suf);
        s += '<text x="' + (left + r * (cw + gx) + cw / 2) + '" y="' + yy + '" font-size="9" text-anchor="middle" fill="' + (over ? 'var(--bad)' : 'var(--ink-2)') + '" font-weight="' + (over ? 700 : 400) + '">' + fmt(v, 0) + '</text>';
      }
    }
    s += '</svg>';
    out += '<div><p class="bp-title">Bay ' + bayLabel20(b) + (b & 1 ? ' (nửa phía mũi)' : ' (nửa phía lái)') + ', nhìn từ lái về mũi</p>' + s + '</div>';
  }
  out += '<div style="font-size:12px;color:var(--ink-2);max-width:240px;align-self:center">Mỗi ô ghi khối lượng (t). Vạch tối bên trái: container 40 feet chiếm cả hai nửa bay. Tam giác đỏ: container bị hàng của cảng sau đè lên. Hàng số dưới cùng: tổng tải trọng từng chồng. Đường xanh: mặt nước thực tế tại mặt cắt này.</div>';
  $('#bayPlan').innerHTML = out;
}

/* ---------- đường cong GZ ---------- */
function renderGZ(R) {
  const svg = $('#gzSvg');
  if (R.sinking) { svg.innerHTML = '<text x="20" y="40" fill="var(--bad)">Tàu quá tải, không có đường cong ổn định.</text>'; $('#critTbl').innerHTML = ''; return; }
  const m = { l: 46, r: 14, t: 14, b: 32 }, W = 620, Hh = 250;
  const ys = R.gz.map((p) => p[1]).concat(R.gzT.map((p) => p[1]));
  let ymax = Math.max(0.6, Math.max(...ys) * 1.12), ymin = Math.min(-0.3, Math.min(...ys) * 1.1);
  ymin = Math.max(ymin, -3);
  const X = (d) => m.l + d / 70 * (W - m.l - m.r), Y = (g) => m.t + (ymax - g) / (ymax - ymin) * (Hh - m.t - m.b);
  let s = '';
  const step = ymax - ymin > 4 ? 1 : ymax - ymin > 2 ? 0.5 : 0.2;
  for (let g = Math.ceil(ymin / step) * step; g <= ymax; g += step) s += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="var(--line)"/><text x="' + (m.l - 6) + '" y="' + (Y(g) + 3.5) + '" font-size="10" text-anchor="end" fill="var(--ink-2)">' + fmt(g, step < 0.5 ? 1 : 1) + '</text>';
  for (let d = 0; d <= 70; d += 10) s += '<line x1="' + X(d) + '" x2="' + X(d) + '" y1="' + m.t + '" y2="' + (Hh - m.b) + '" stroke="var(--line)"/><text x="' + X(d) + '" y="' + (Hh - m.b + 14) + '" font-size="10" text-anchor="middle" fill="var(--ink-2)">' + d + '°</text>';
  s += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="var(--ink-2)"/>';
  // vùng diện tích
  const area = (a, b, col, op) => { let pts = [X(a) + ',' + Y(0)]; for (const [d, g] of R.gz) if (d >= a && d <= b) pts.push(X(d) + ',' + Y(Math.max(0, g))); pts.push(X(b) + ',' + Y(0)); return '<polygon points="' + pts.join(' ') + '" fill="' + col + '" opacity="' + op + '"/>'; };
  s += area(0, 30, 'var(--sea)', .22) + area(30, 40, 'var(--signal)', .35);
  s += '<text x="' + X(15) + '" y="' + (Y(0) - 6) + '" font-size="10" text-anchor="middle" fill="var(--ink-2)">0–30°</text><text x="' + X(35) + '" y="' + (Y(0) - 6) + '" font-size="10" text-anchor="middle" fill="var(--ink-2)">30–40°</text>';
  // tiếp tuyến GM
  if (R.GM > 0) {
    const gEnd = Math.min(R.GM, ymax * 0.92), aEnd = 57.3 * gEnd / R.GM;
    s += '<line x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(aEnd) + '" y2="' + Y(gEnd) + '" stroke="var(--ink-2)" stroke-dasharray="3 3"/>';
    if (aEnd >= 57.2) s += '<line x1="' + X(57.3) + '" x2="' + X(57.3) + '" y1="' + Y(0) + '" y2="' + Y(R.GM) + '" stroke="var(--ink-2)" stroke-dasharray="2 3"/>';
    s += '<text x="' + Math.min(X(aEnd) + 4, W - 150) + '" y="' + (Y(gEnd) + (aEnd >= 57.2 ? 4 : 12)) + '" font-size="10" fill="var(--ink-2)">tiếp tuyến tại gốc: GM = ' + fmt(R.GM) + ' m</text>';
  }
  const path = (arr) => arr.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(Math.max(ymin, p[1])).toFixed(1)).join(' ');
  if (Math.abs(R.TCG) > 0.005) s += '<path d="' + path(R.gzT) + '" fill="none" stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"/>';
  s += '<path d="' + path(R.gz) + '" fill="none" stroke="var(--ink)" stroke-width="2.2"/>';
  if (R.gzMax > -9) s += '<circle cx="' + X(R.angMax) + '" cy="' + Y(R.gzMax) + '" r="3.5" fill="var(--ink)"/>';
  if (!R.capsized && Math.abs(R.heel) > 0.05) s += '<circle cx="' + X(Math.abs(R.heel)) + '" cy="' + Y(0) + '" r="4.5" fill="var(--bad)"/><text x="' + (X(Math.abs(R.heel)) + 6) + '" y="' + (Y(0) + 14) + '" font-size="10" fill="var(--bad)">cân bằng ' + fmt(Math.abs(R.heel), 1) + '°</text>';
  s += '<text x="' + (m.l + 4) + '" y="' + (m.t + 10) + '" font-size="10" fill="var(--ink-2)">GZ (m)</text>';
  svg.innerHTML = s;
  $('#gzCap').innerHTML = 'Đường liền: GZ = KN − KG<sub>hc</sub>·sinφ. ' + (Math.abs(R.TCG) > 0.005 ? 'Đường đứt đỏ: có kể trọng tâm lệch ngang TCG = ' + fmt(R.TCG, 3) + ' m, cắt trục ngang tại góc nghiêng cân bằng. ' : '') + 'Góc GZ triệt tiêu ≈ ' + fmt(R.vanish, 0) + '°.';
  $('#critTbl').innerHTML = '<tr><td></td><td style="color:var(--ink-2)">Tiêu chuẩn</td><td class="v" style="font-size:12px;color:var(--ink-2)">Thực tế</td><td class="v" style="font-size:12px;color:var(--ink-2)">Yêu cầu</td></tr>' +
    R.crit.map((c) => '<tr><td><span class="dot ' + (c.ok ? 'ok' : 'bad') + '"></span></td><td>' + c.name + '</td><td class="v">' + fmt(c.val, c.d) + '</td><td class="v">≥ ' + fmt(c.req, c.d) + ' ' + c.unit + '</td></tr>').join('');
}

/* ---------- sức bền dọc ---------- */
function renderStrength(R) {
  if (R.sinking) { $('#loadSvg').innerHTML = $('#sfbmSvg').innerHTML = ''; return; }
  const s = R.strength, W = 520, Hh = 210, m = { l: 44, r: 10, t: 12, b: 34 };
  const X = (x) => m.l + x / L * (W - m.l - m.r);
  const shipStrip = () => { let p = ''; const y = Hh - 16; p += '<rect x="' + X(0) + '" y="' + y + '" width="' + (X(L) - X(0)) + '" height="5" fill="var(--ink-2)" opacity=".4"/>'; for (let k = 0; k < SHIP.nBays40; k++) { const xx = bay40X(k); p += '<rect x="' + X(xx - 6.1) + '" y="' + (y - 1) + '" width="' + (X(xx + 6.1) - X(xx - 6.1)) + '" height="7" fill="none" stroke="' + (k === app.selBay ? 'var(--signal)' : 'var(--ink-2)') + '" stroke-width="' + (k === app.selBay ? 2 : .6) + '"/><text x="' + X(xx) + '" y="' + (y + 16) + '" font-size="9" text-anchor="middle" fill="var(--ink-2)">' + bayLabel40(k) + '</text>'; } p += '<text x="' + X(0) + '" y="' + (y + 16) + '" font-size="9" fill="var(--ink-2)">AP</text><text x="' + X(L) + '" y="' + (y + 16) + '" font-size="9" text-anchor="end" fill="var(--ink-2)">FP</text>'; return p; };
  // tải trọng
  const ymax = Math.max(...s.w, ...s.b) * 1.1;
  const Y1 = (v) => m.t + (ymax - v) / ymax * (Hh - m.t - m.b);
  let p = '';
  for (let v = 0; v <= ymax; v += ymax > 400 ? 100 : 50) p += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y1(v) + '" y2="' + Y1(v) + '" stroke="var(--line)"/><text x="' + (m.l - 5) + '" y="' + (Y1(v) + 3.5) + '" font-size="9.5" text-anchor="end" fill="var(--ink-2)">' + v + '</text>';
  const bars = s.x.map((x, i) => '<rect x="' + X(x - 1.25) + '" y="' + Y1(s.w[i]) + '" width="' + (X(2.5) - X(0) - 0.4) + '" height="' + (Y1(0) - Y1(s.w[i])) + '" fill="var(--signal)" opacity=".75"/>').join('');
  const bl = s.x.map((x, i) => (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y1(s.b[i]).toFixed(1)).join(' ');
  p += bars + '<path d="' + bl + '" fill="none" stroke="var(--sea)" stroke-width="2"/>';
  p += '<rect x="' + (W - 160) + '" y="' + (m.t) + '" width="10" height="8" fill="var(--signal)"/><text x="' + (W - 146) + '" y="' + (m.t + 8) + '" font-size="10" fill="var(--ink-2)">trọng lượng</text><line x1="' + (W - 82) + '" x2="' + (W - 68) + '" y1="' + (m.t + 4) + '" y2="' + (m.t + 4) + '" stroke="var(--sea)" stroke-width="2"/><text x="' + (W - 64) + '" y="' + (m.t + 8) + '" font-size="10" fill="var(--ink-2)">lực nổi</text>';
  $('#loadSvg').innerHTML = p + shipStrip();
  // SF, BM %
  const sf = Array.from(s.SF, (v) => v / PERMISSIBLE.SF * 100), bm = Array.from(s.BM, (v) => v / PERMISSIBLE.BM * 100);
  const lim = Math.max(120, ...sf.map(Math.abs), ...bm.map(Math.abs));
  const Y2 = (v) => m.t + (lim - v) / (2 * lim) * (Hh - m.t - m.b);
  let q = '<rect x="' + m.l + '" y="' + Y2(100) + '" width="' + (W - m.l - m.r) + '" height="' + (Y2(-100) - Y2(100)) + '" fill="var(--ok-soft)"/>';
  for (const v of [-100, -50, 0, 50, 100]) q += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y2(v) + '" y2="' + Y2(v) + '" stroke="' + (Math.abs(v) === 100 ? 'var(--bad)' : 'var(--line)') + '" stroke-dasharray="' + (Math.abs(v) === 100 ? '4 3' : '') + '"/><text x="' + (m.l - 5) + '" y="' + (Y2(v) + 3.5) + '" font-size="9.5" text-anchor="end" fill="var(--ink-2)">' + v + '%</text>';
  const pl = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + X(s.x[i]).toFixed(1) + ' ' + Y2(v).toFixed(1)).join(' ');
  q += '<path d="' + pl(sf) + '" fill="none" stroke="var(--sea)" stroke-width="1.8"/><path d="' + pl(bm) + '" fill="none" stroke="var(--ink)" stroke-width="2.2"/>';
  q += '<line x1="' + (W - 170) + '" x2="' + (W - 156) + '" y1="' + (m.t + 4) + '" y2="' + (m.t + 4) + '" stroke="var(--sea)" stroke-width="2"/><text x="' + (W - 152) + '" y="' + (m.t + 8) + '" font-size="10" fill="var(--ink-2)">lực cắt</text><line x1="' + (W - 104) + '" x2="' + (W - 90) + '" y1="' + (m.t + 4) + '" y2="' + (m.t + 4) + '" stroke="var(--ink)" stroke-width="2.2"/><text x="' + (W - 86) + '" y="' + (m.t + 8) + '" font-size="10" fill="var(--ink-2)">mô men uốn</text>';
  $('#sfbmSvg').innerHTML = q + shipStrip();
  $('#strCap').innerHTML = 'Mô men uốn lớn nhất ' + fmt(Math.abs(s.bmMax), 0) + ' t·m (' + fmt(s.bmPct, 0) + '%, ' + (s.bmMax >= 0 ? 'võng lên – hogging' : 'võng xuống – sagging') + ') tại x = ' + fmt(s.bmAt, 0) + ' m. Lực cắt lớn nhất ' + fmt(Math.abs(s.sfMax), 0) + ' t (' + fmt(s.sfPct, 0) + '%). Giới hạn minh họa: ' + fmt(PERMISSIBLE.BM, 0) + ' t·m và ' + fmt(PERMISSIBLE.SF, 0) + ' t.';
}

/* ---------- két ---------- */
const KIND = { WB: 'Nước dằn', FO: 'Dầu nhiên liệu', FW: 'Nước ngọt' };
let tankDirty = false;
function buildTanks() {
  $('#tankGrid').innerHTML = TANKS.map((t) => '<div class="tank"><div>' + t.name + '<div class="k">' + KIND[t.kind] + ', ' + fmt(t.cap, 0) + ' m³ <span class="fs" data-fs="' + t.id + '"></span></div></div><input type="range" min="0" max="100" step="1" data-tank="' + t.id + '" aria-label="Mức chứa ' + t.name + '"><output data-pct="' + t.id + '"></output><output data-w="' + t.id + '"></output></div>').join('');
  $$('#tankGrid input').forEach((inp) => {
    inp.addEventListener('input', () => { if (!tankDirty) { pushHistory(); tankDirty = true; } app.state.tanks[inp.dataset.tank] = +inp.value; requestCalc(); });
    inp.addEventListener('change', () => { tankDirty = false; const t = TANKS.find((x) => x.id === inp.dataset.tank); addLog('Điều chỉnh ' + t.name.toLowerCase() + ' lên ' + inp.value + '%'); });
  });
  syncTanksUI();
}
function syncTanksUI() { $$('#tankGrid input').forEach((inp) => { inp.value = app.state.tanks[inp.dataset.tank] || 0; }); }
function updateTankValues(R) {
  if (!R || !R.tanks) return;
  for (const t of R.tanks) {
    const o = $('[data-pct="' + t.id + '"]'), w = $('[data-w="' + t.id + '"]'), fs = $('[data-fs="' + t.id + '"]');
    if (o) o.textContent = fmt(t.fill, 0) + '%';
    if (w) w.textContent = fmt(t.w, 0) + ' t';
    if (fs) fs.textContent = t.fsm > 0 ? ', có mặt thoáng' : '';
  }
}
function autoHeel() {
  pushHistory();
  for (let it = 0; it < 4; it++) {
    const R = compute(app.state); if (R.sinking) break;
    const need = -R.TCG * R.W;    // mô men ngang cần bổ sung (t·m)
    const P = TANKS.find((t) => t.id === 'HLP'), S = TANKS.find((t) => t.id === 'HLS');
    const perPct = P.cap * P.rho / 100 * Math.abs(S.tcg);
    let fp = app.state.tanks.HLP || 0, fs = app.state.tanks.HLS || 0;
    const d = need / perPct;       // dương: tăng mạn phải
    fs += d / 2; fp -= d / 2;
    if (fs > 100) { fp -= fs - 100; fs = 100; } if (fp > 100) { fs -= fp - 100; fp = 100; }
    if (fs < 0) { fp += -fs; fs = 0; } if (fp < 0) { fs += -fp; fp = 0; }
    app.state.tanks.HLP = Math.round(Math.max(0, Math.min(100, fp))); app.state.tanks.HLS = Math.round(Math.max(0, Math.min(100, fs)));
  }
  syncTanksUI(); requestCalc();
  const R = compute(app.state);
  addLog('Cân bằng nghiêng: két chống nghiêng trái ' + app.state.tanks.HLP + '%, phải ' + app.state.tanks.HLS + '%');
  if (!R.sinking && Math.abs(R.TCG) * R.W > 30 && (app.state.tanks.HLP === 0 || app.state.tanks.HLS === 0)) toast('Két chống nghiêng không đủ để cân bằng hoàn toàn. Hãy sắp xếp lại hàng.');
}
function autoTrim() {
  pushHistory();
  for (let it = 0; it < 6; it++) {
    const R = compute(app.state); if (R.sinking) break;
    const target = 0.5, dTrim = target - R.trim;    // cần thêm (m)
    if (Math.abs(dTrim) < 0.05) break;
    const tid = dTrim > 0 ? 'APT' : 'FPT', other = dTrim > 0 ? 'FPT' : 'APT';
    const tk = TANKS.find((t) => t.id === tid), ot = TANKS.find((t) => t.id === other);
    // ưu tiên xả két đối diện trước
    const lever = (x) => Math.abs((x - R.h.LCF)) / (100 * R.h.MCTC);
    if ((app.state.tanks[other] || 0) > 0) {
      const dw = Math.abs(dTrim) / lever((ot.x0 + ot.x1) / 2);
      const pct = dw / (ot.cap * ot.rho) * 100;
      app.state.tanks[other] = Math.max(0, Math.round((app.state.tanks[other] || 0) - pct));
    } else {
      const dw = Math.abs(dTrim) / lever((tk.x0 + tk.x1) / 2);
      const pct = dw / (tk.cap * tk.rho) * 100;
      app.state.tanks[tid] = Math.min(100, Math.round((app.state.tanks[tid] || 0) + pct));
    }
  }
  syncTanksUI(); requestCalc();
  addLog('Điều chỉnh chúi: két mũi ' + app.state.tanks.FPT + '%, két lái ' + app.state.tanks.APT + '%');
}

/* ---------- giải thích công thức ---------- */
function renderExplain(R) {
  const el = $('#explain');
  if (R.sinking) { el.innerHTML = '<p>Tổng trọng lượng ' + fmt(R.W, 0) + ' t vượt lượng chiếm nước lớn nhất của vỏ tàu đến mép boong. Không thể tính tiếp.</p>'; return; }
  const groups = [['Tàu không', (i) => i.group === 'light'], ['Thuyền viên, dự trữ', (i) => i.group === 'const'], ['Chất lỏng trong két', (i) => i.group === 'tank'], ['Container', (i) => i.group === 'cargo']];
  let rows = '', tw = 0, tx = 0, tz = 0, ty = 0;
  for (const [n, f] of groups) {
    const it = R.items.filter(f); const w = it.reduce((s, i) => s + i.w, 0); if (w <= 0) continue;
    const mx = it.reduce((s, i) => s + i.w * i.lcg, 0), mz = it.reduce((s, i) => s + i.w * i.vcg, 0), my = it.reduce((s, i) => s + i.w * i.tcg, 0);
    tw += w; tx += mx; tz += mz; ty += my;
    rows += '<tr><td>' + n + '</td><td>' + fmt(w, 1) + '</td><td>' + fmt(mx / w) + '</td><td>' + fmt(mz / w) + '</td><td>' + fmt(my / w, 3) + '</td><td>' + fmt(mx, 0) + '</td><td>' + fmt(mz, 0) + '</td><td>' + fmt(my, 0) + '</td></tr>';
  }
  rows += '<tr style="font-weight:600"><td><b>Tổng</b></td><td>' + fmt(tw, 1) + '</td><td>' + fmt(R.LCG) + '</td><td>' + fmt(R.KG) + '</td><td>' + fmt(R.TCG, 3) + '</td><td>' + fmt(tx, 0) + '</td><td>' + fmt(tz, 0) + '</td><td>' + fmt(ty, 0) + '</td></tr>';
  const h = R.h;
  const step = (n, html) => '<div class="step"><span class="n">' + n + '</span><div>' + html + '</div></div>';
  el.innerHTML = '<div class="tblwrap"><table><tr><th>Khoản mục</th><th>w (t)</th><th>LCG (m)</th><th>VCG (m)</th><th>TCG (m)</th><th>w·LCG</th><th>w·VCG</th><th>w·TCG</th></tr>' + rows + '</table></div>' +
    step(1, 'Lượng chiếm nước bằng tổng trọng lượng: <span class="f">Δ = Σw<sub>i</sub> = <b>' + fmt(R.W, 1) + '</b> t</span>.') +
    step(2, 'Trọng tâm tàu từ tổng mô men: <span class="f">KG = Σ(w<sub>i</sub>·VCG<sub>i</sub>) / Δ = ' + fmt(tz, 0) + ' / ' + fmt(R.W, 1) + ' = <b>' + fmt(R.KG, 3) + '</b> m</span>; tương tự <span class="f">LCG = <b>' + fmt(R.LCG, 3) + '</b> m</span> tính từ đường vuông góc lái, <span class="f">TCG = <b>' + fmt(R.TCG, 3) + '</b> m</span> (dương về mạn phải).') +
    step(3, 'Tra bảng thủy tĩnh với Δ và tỷ trọng nước ρ = ' + fmt(app.state.rho, 3) + ' t/m³: mớn tại LCF <span class="f">T = <b>' + fmt(R.Tm, 3) + '</b> m</span>, <span class="f">KM = <b>' + fmt(h.KMt, 3) + '</b> m</span>, <span class="f">LCB = ' + fmt(h.LCB, 2) + '</span> m, <span class="f">LCF = ' + fmt(h.LCF, 2) + '</span> m, <span class="f">MCTC = ' + fmt(h.MCTC, 1) + '</span> t·m/cm, <span class="f">TPC = ' + fmt(h.TPC, 2) + '</span> t/cm.') +
    step(4, 'Hiệu chỉnh mặt thoáng chất lỏng trong các két không đầy: <span class="f">FSC = ΣFSM / Δ = ' + fmt(R.FSM, 0) + ' / ' + fmt(R.W, 1) + ' = <b>' + fmt(R.FSC, 3) + '</b> m</span>, với FSM = ρ<sub>lỏng</sub>·l·b³/12 của mỗi két.') +
    step(5, 'Chiều cao thế vững: <span class="f">GM = KM − (KG + FSC) = ' + fmt(h.KMt, 3) + ' − ' + fmt(R.KGf, 3) + ' = <b>' + fmt(R.GM, 3) + '</b> m</span>.') +
    step(6, 'Hiệu số mớn nước: <span class="f">t = Δ·(LCB − LCG) / (100·MCTC) = ' + fmt(R.W, 0) + '·(' + fmt(h.LCB, 2) + ' − ' + fmt(R.LCG, 2) + ') / (100·' + fmt(h.MCTC, 1) + ') = <b>' + fmt(R.trim, 3) + '</b> m</span> (dương là chúi lái).') +
    step(7, 'Mớn lái và mớn mũi: <span class="f">T<sub>A</sub> = T + t·LCF/L = <b>' + fmt(R.Ta, 3) + '</b> m</span>; <span class="f">T<sub>F</sub> = T − t·(L − LCF)/L = <b>' + fmt(R.Tf, 3) + '</b> m</span>.') +
    step(8, 'Góc nghiêng góc nhỏ: <span class="f">tan φ ≈ TCG / GM = ' + fmt(R.TCG, 3) + ' / ' + fmt(R.GM, 3) + '</span>' + (R.GM > 0.05 ? ' → φ ≈ <b class="f">' + fmt(Math.atan(R.TCG / R.GM) / DEG, 2) + '°</b>' : ' (không dùng được khi GM gần 0 hoặc âm)') + '. Kết quả chính xác lấy từ điểm GZ(φ) = KN(φ) − KG<sub>hc</sub>·sinφ − TCG·cosφ = 0: <b class="f">' + (R.capsized ? 'không có (lật)' : fmt(R.heel, 2) + '°') + '</b>.') +
    step(9, 'Chu kỳ lắc ngang gần đúng: <span class="f">T<sub>r</sub> ≈ 2·C·B / √GM</span> với C ≈ 0,4: ' + (R.rollT ? '<b class="f">' + fmt(R.rollT, 1) + '</b> s. GM lớn: tàu “cứng”, lắc nhanh và gắt; GM nhỏ: tàu “mềm”, lắc chậm.' : 'không xác định khi GM ≤ 0.')) +
    '<p class="assume">Mô hình phục vụ giảng dạy: vỏ tàu tham số hóa (L = 140 m, B = 25 m), bảng thủy tĩnh và cánh tay đòn KN được tính trực tiếp từ hình dáng vỏ; KN tính với tàu cân bằng mũi lái, chỉ kể phần thân kín nước đến boong chính; chưa kể tiêu chuẩn thời tiết, mô men xoắn và lực gió. Giới hạn sức bền dọc là giá trị minh họa, không phải số liệu của tàu thật.</p>';
}

/* ---------- nhật ký ---------- */
function addLog(text) {
  const R = compute(app.state);
  const d = new Date();
  app.log.unshift({ time: d.toTimeString().slice(0, 8), text, res: R.sinking ? 'quá tải' : 'GM ' + fmt(R.GM) + ' m, mớn ' + fmt(R.Tm) + ' m, nghiêng ' + (R.capsized ? 'lật' : fmt(R.heel, 1) + '°') });
  if (app.log.length > 300) app.log.pop();
  if (currentTab() === 'log') renderLog();
}
function renderLog() {
  $('#logList').innerHTML = app.log.length ? app.log.map((l) => '<li><time>' + l.time + '</time><span>' + l.text + '</span><span class="res">' + l.res + '</span></li>').join('') : '<li class="empty" style="display:block">Chưa có thao tác. Mỗi lần xếp, dỡ hay bơm két sẽ được ghi lại kèm GM, mớn và góc nghiêng.</li>';
}

/* ---------- tab ---------- */
function currentTab() { const b = $('.tabs [aria-selected="true"]'); return b ? b.dataset.tab : 'bay'; }
function showTab(t) {
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $$('.tabpanel').forEach((p) => { p.hidden = p.id !== 'tab-' + t; });
  const R = app.R; if (!R) return;
  if (t === 'bay') renderBayPlan(); if (t === 'gz') renderGZ(R); if (t === 'str') renderStrength(R);
  if (t === 'tank') updateTankValues(R); if (t === 'exp') renderExplain(R); if (t === 'log') renderLog();
}
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }

/* ======================= CẢNH 3D ======================= */
let renderer, scene, camera, controls, hemi, sun, shipRoot, shipBody, inst20, inst40, pickMesh, pickCells = [], ghost, ghostEdge, bayBox, water, hatchGroup, craneObj;
const MAXI = 1300;
let map20 = [], map40 = [];
const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpC = new THREE.Color();
const toLocal = (x, y, z) => new THREE.Vector3(x, z, y);   // tàu (x, y mạn phải, z cao) → three (x, z, y)

function initThree() {
  const host = $('#viewport');
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.insertBefore(renderer.domElement, host.firstChild);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.5, 5000);
  camera.position.set(140, 80, 190);
  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 6, 0); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49; controls.minDistance = 15; controls.maxDistance = 900;
  hemi = new THREE.HemisphereLight(0xe4f1ff, 0x40525a, 0.8); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffffff, 0.9); sun.position.set(-90, 170, 130); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 20, far: 520 });
  sun.shadow.bias = -0.0006; scene.add(sun);
  scene.fog = new THREE.Fog(0xdce7ea, 400, 2200);

  shipRoot = new THREE.Group(); scene.add(shipRoot);
  shipBody = new THREE.Group(); shipRoot.add(shipBody);
  buildHull(); buildDeck(); buildSuperstructure(); buildDraftMarks(); buildContainers(); buildPicker(); buildWater(); buildQuay();
  craneObj = buildCrane();
  applyTheme3D();
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  bindPointer();
}
function resize() {
  const host = $('#viewport'), w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function applyTheme3D() {
  const fog = new THREE.Color(css('--fog') || '#dce7ea');
  scene.fog.color.copy(fog);
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  hemi.intensity = dark ? 0.55 : 0.8; sun.intensity = dark ? 0.55 : 0.9;
  if (water) {
    water.material.uniforms.uDeep.value.set(css('--water-deep') || '#1d5671');
    water.material.uniforms.uSky.value.set(css('--water-sky') || '#9cc6d8');
    water.material.uniforms.uFog.value.copy(fog);
  }
}

/* ---------- vỏ tàu ---------- */
function buildHull() {
  const nx = 141, pos = [], col = [], idx = [];
  const red = new THREE.Color('#9b3a2c'), blue = new THREE.Color('#1d4a63'), white = new THREE.Color('#e9eceb');
  const zcut = [SHIP.Tsummer + 0.25, D - 0.35];
  const ringZ = (z0) => {
    const zs = []; const n = 34;
    for (let k = 0; k <= n; k++) zs.push(z0 + (D - z0) * Math.pow(k / n, 1.5));
    for (const zc of zcut) if (zc > z0) { zs.push(zc - 0.001, zc + 0.001); }
    return zs.sort((a, b) => a - b);
  };
  const colorAt = (z) => z < zcut[0] ? red : z < zcut[1] ? blue : white;
  let ringLen = -1; const rings = [];
  for (let i = 0; i < nx; i++) {
    const x = i * L / (nx - 1), { z0 } = hullParams(x), zs = ringZ(z0);
    const ring = [];
    for (let k = zs.length - 1; k >= 0; k--) ring.push([x, -halfBreadth(x, zs[k] + 1e-6), zs[k]]);
    for (let k = 1; k < zs.length; k++) ring.push([x, halfBreadth(x, zs[k] + 1e-6), zs[k]]);
    rings.push(ring); ringLen = ring.length;
  }
  for (const ring of rings) for (const [x, y, z] of ring) { pos.push(x, z, y); const c = colorAt(z); col.push(c.r, c.g, c.b); }
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ringLen - 1; j++) {
    const a = i * ringLen + j, b = a + 1, c = a + ringLen, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // đóng đuôi (transom) và mũi
  for (const i of [0, nx - 1]) {
    const ring = rings[i], x = ring[0][0], zc = (hullParams(x).z0 + D) / 2;
    const ci = pos.length / 3; pos.push(x, zc, 0); const c = colorAt(zc); col.push(c.r, c.g, c.b);
    for (let j = 0; j < ringLen - 1; j++) { const a = i * ringLen + j; i === 0 ? idx.push(ci, a, a + 1) : idx.push(ci, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true; shipBody.add(m);
}
function outlineShape(x0, x1, z, inset, step = 1) {
  const s = new THREE.Shape(); const pts = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) pts.push([x, Math.max(0.05, halfBreadth(x, z) - inset)]);
  if (pts[pts.length - 1][0] < x1) pts.push([x1, Math.max(0.05, halfBreadth(x1, z) - inset)]);
  s.moveTo(pts[0][0], -(-pts[0][1]));
  pts.forEach(([x, y]) => s.lineTo(x, y));
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i][0], -pts[i][1]);
  return s;
}
function hatchRect(k) {
  const x0 = SHIP.holdStart + k * SHIP.bayPitch + 0.2, x1 = x0 + SHIP.bayPitch - 0.4;
  let w = 10.3; for (let x = x0; x <= x1; x += 0.5) w = Math.min(w, halfBreadth(x, D) - 1.3);
  return { x0, x1, w };
}
function buildDeck() {
  const deckMat = new THREE.MeshStandardMaterial({ color: '#66746f', roughness: 0.9, side: THREE.DoubleSide });
  const shape = outlineShape(0, L, D, 0, 1);
  for (let k = 0; k < SHIP.nBays40; k++) {
    const { x0, x1, w } = hatchRect(k);
    const hole = new THREE.Path(); hole.moveTo(x0, -w); hole.lineTo(x1, -w); hole.lineTo(x1, w); hole.lineTo(x0, w); hole.lineTo(x0, -w);
    shape.holes.push(hole);
  }
  const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, D, 0);
  const deck = new THREE.Mesh(g, deckMat); deck.receiveShadow = true; shipBody.add(deck);
  // mặt nạ che nước bên trong thân tàu
  const mg = new THREE.ShapeGeometry(outlineShape(0, L, D, 0, 1)); mg.rotateX(-Math.PI / 2); mg.translate(0, D + 0.02, 0);
  const mask = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  mask.renderOrder = 1; shipBody.add(mask);
  // đáy hầm, vách ngang
  const holdMat = new THREE.MeshStandardMaterial({ color: '#7f8b88', roughness: 0.95, side: THREE.DoubleSide });
  for (let k = 0; k < SHIP.nBays40; k++) {
    const { x0, x1 } = hatchRect(k);
    const tg = new THREE.ShapeGeometry(outlineShape(x0 - 0.2, x1 + 0.2, SHIP.tankTop, 0.05, 0.5)); tg.rotateX(-Math.PI / 2); tg.translate(0, SHIP.tankTop, 0);
    const tt = new THREE.Mesh(tg, holdMat); tt.receiveShadow = true; shipBody.add(tt);
  }
  for (let k = 0; k <= SHIP.nBays40; k += 2) {
    const x = SHIP.holdStart + k * SHIP.bayPitch, s = new THREE.Shape();
    const zs = []; for (let z = SHIP.tankTop; z <= D + 1e-6; z += 0.5) zs.push(z);
    s.moveTo(-halfBreadth(x, zs[0]), zs[0]); zs.forEach((z) => s.lineTo(-halfBreadth(x, z), z)); for (let i = zs.length - 1; i >= 0; i--) s.lineTo(halfBreadth(x, zs[i]), zs[i]);
    const g2 = new THREE.ShapeGeometry(s); g2.rotateY(-Math.PI / 2); g2.translate(x, 0, 0);
    const bh = new THREE.Mesh(g2, holdMat); bh.receiveShadow = true; shipBody.add(bh);
  }
  // thành miệng hầm và nắp hầm
  const coamMat = new THREE.MeshStandardMaterial({ color: '#4f5d58', roughness: 0.8 });
  hatchGroup = new THREE.Group(); shipBody.add(hatchGroup);
  const coverMat = new THREE.MeshStandardMaterial({ color: '#33586b', roughness: 0.7, transparent: true, opacity: 0.92 });
  const ch = SHIP.coamingTop - D;
  for (let k = 0; k < SHIP.nBays40; k++) {
    const { x0, x1, w } = hatchRect(k), lx = x1 - x0;
    for (const zSide of [-w, w]) { const b = new THREE.Mesh(new THREE.BoxGeometry(lx + 0.6, ch, 0.3), coamMat); b.position.set((x0 + x1) / 2, D + ch / 2, zSide); b.castShadow = true; shipBody.add(b); }
    for (const xe of [x0, x1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, ch, 2 * w + 0.3), coamMat); b.position.set(xe, D + ch / 2, 0); b.castShadow = true; shipBody.add(b); }
    for (let p = 0; p < 3; p++) {
      const cw = (2 * w + 0.6) / 3;
      const cov = new THREE.Mesh(new THREE.BoxGeometry(lx + 0.5, 0.12, cw - 0.12), coverMat);
      cov.position.set((x0 + x1) / 2, SHIP.coamingTop + 0.04, -w - 0.3 + cw * (p + 0.5)); cov.receiveShadow = true; cov.castShadow = true;
      hatchGroup.add(cov);
    }
  }
  hatchGroup.visible = app.hatch;
  // mũi (forecastle)
  const fg = new THREE.ExtrudeGeometry(outlineShape(127.5, L, D, 0, 0.5), { depth: 2.6, bevelEnabled: false });
  fg.rotateX(-Math.PI / 2); fg.translate(0, D, 0);
  const fc = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#e9eceb', roughness: 0.7 })); fc.castShadow = true; shipBody.add(fc);
  // vùng chọn bay
  bayBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(SHIP.bayPitch, 27, 26)), new THREE.LineBasicMaterial({ color: '#E2A400' }));
  shipBody.add(bayBox);
}
function buildSuperstructure() {
  const white = new THREE.MeshStandardMaterial({ color: '#eef1ef', roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#23313a', roughness: 0.5 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; shipBody.add(m); return m; };
  const top = 29.3;
  add(new THREE.BoxGeometry(13, top - D, 19), white, 12.5, (D + top) / 2, 0);
  add(new THREE.BoxGeometry(7.5, 2.8, 25.4), white, 15.6, top + 1.4, 0);
  for (let y = D + 2.6; y < top; y += 2.8) add(new THREE.BoxGeometry(0.1, 0.9, 16), dark, 19.03, y, 0);
  add(new THREE.BoxGeometry(0.1, 1.2, 24.8), dark, 19.38, top + 1.6, 0);
  add(new THREE.BoxGeometry(4.5, 7, 6), white, 4.8, top + 3.5, 0);
  const fun = add(new THREE.BoxGeometry(4.6, 1.4, 6.1), new THREE.MeshStandardMaterial({ color: '#E2A400', roughness: 0.6 }), 4.8, top + 5, 0);
  fun.castShadow = false;
  add(new THREE.CylinderGeometry(0.25, 0.25, 9, 8), dark, 15.6, top + 7.3, 0);
  add(new THREE.CylinderGeometry(0.3, 0.3, 11, 8), dark, 133, D + 2.6 + 5.5, 0);
  const lb = add(new THREE.BoxGeometry(6.5, 2.4, 2.6), new THREE.MeshStandardMaterial({ color: '#e46b1f', roughness: 0.6 }), 2.5, D + 4.2, 0);
  lb.rotation.z = -0.5;
}
function buildDraftMarks() {
  const mk = (label) => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 2048;
    const g = cv.getContext('2d'); const pxm = cv.height / D;
    g.fillStyle = '#ffffff'; g.font = 'bold 15px Arial';
    for (let z = 1; z < D; z += 0.2) {
      const yy = cv.height - z * pxm, isM = Math.abs(z - Math.round(z)) < 0.01;
      const txt = isM ? Math.round(z) + 'M' : String(Math.round((z % 1) * 10));
      g.fillText(txt, isM ? 10 : 24, yy - 1);
    }
    return new THREE.CanvasTexture(cv);
  };
  const tex = mk();
  for (const xc of [3.5, 70, 135.5]) {
    const pos = [], uv = [], idx = [];
    const n = 40, w = 0.9;
    for (let k = 0; k <= n; k++) {
      const z = D * k / n;
      for (const dx of [-w, w]) {
        const x = xc + dx;
        const y = halfBreadth(x, Math.max(z, hullParams(x).z0 + 0.01)) + 0.04;
        pos.push(x, z, y); uv.push(dx < 0 ? 0 : 1, k / n);
      }
    }
    for (let k = 0; k < n; k++) { const a = 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    shipBody.add(m);
  }
  // dấu chuyên chở (Plimsoll) ở giữa tàu, phóng to 3 lần để dễ nhìn
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 8;
  g.beginPath(); g.arc(150, 128, 70, 0, Math.PI * 2); g.stroke(); g.fillRect(50, 124, 200, 9);
  const s = 150 / 1.0; // px trên mét (sau khi phóng to)
  g.fillRect(290, 126 - FWA * s, 12, FWA * s + 2);
  const marks = [['F', -FWA], ['S', 0], ['W', SHIP.Tsummer / 48]];
  for (const [t, dz] of marks) { const y = 128 + dz * s; g.fillRect(302, y - 4, 70, 8); g.font = 'bold 26px Arial'; g.fillText(t, 380, y + 9); }
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  pm.position.set(66, SHIP.Tsummer, SHIP.B / 2 + 0.05); shipBody.add(pm);
}
function containerTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 6) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, 0, 2, 64); }
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 61, 256, 3); g.fillRect(0, 0, 3, 64); g.fillRect(253, 0, 3, 64);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
}
function buildContainers() {
  const tex = containerTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.15 });
  inst20 = new THREE.InstancedMesh(new THREE.BoxGeometry(SHIP.cLen20 - 0.04, H - 0.04, CW - 0.04), mat, MAXI);
  inst40 = new THREE.InstancedMesh(new THREE.BoxGeometry(SHIP.cLen40 - 0.04, H - 0.04, CW - 0.04), mat, MAXI);
  for (const m of [inst20, inst40]) { for (let i = 0; i < MAXI; i++) m.setColorAt(i, tmpC.set('#ffffff')); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); shipBody.add(m); }
  const gm = new THREE.MeshBasicMaterial({ color: '#23845A', transparent: true, opacity: 0.42, depthWrite: false, depthTest: false });
  ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), gm); ghost.visible = false; ghost.renderOrder = 5;
  ghostEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
  ghostEdge.renderOrder = 6;
  ghost.add(ghostEdge); shipBody.add(ghost);
}
function contLocal(c) { const x = c.size === 40 ? bay40X(c.b >> 1) : bay20X(c.b); return toLocal(x, ROWS[c.r].y, TIERS[c.t].z + H / 2); }
function updateInstances() {
  map20 = []; map40 = []; let n20 = 0, n40 = 0;
  for (const c of app.state.cargo) {
    const p = contLocal(c); tmpM.makeTranslation(p.x, p.y, p.z);
    tmpC.set(contColorHex(c));
    if (c.size === 40) { inst40.setMatrixAt(n40, tmpM); inst40.setColorAt(n40, tmpC); map40[n40++] = c; }
    else { inst20.setMatrixAt(n20, tmpM); inst20.setColorAt(n20, tmpC); map20[n20++] = c; }
  }
  inst20.count = n20; inst40.count = n40;
  for (const m of [inst20, inst40]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  bayBox.position.copy(toLocal(bay40X(app.selBay), 0, 14.5));
}
function buildPicker() {
  const cells = [];
  for (let i = 0; i < VALID.length; i++) if (VALID[i]) cells.push(i);
  pickMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(SHIP.cLen20, H, CW), new THREE.MeshBasicMaterial({ visible: false }), cells.length);
  cells.forEach((i, n) => {
    const t = i % NT, r = Math.floor(i / NT) % NR, b = Math.floor(i / NT / NR);
    const p = toLocal(bay20X(b), ROWS[r].y, TIERS[t].z + H / 2); tmpM.makeTranslation(p.x, p.y, p.z); pickMesh.setMatrixAt(n, tmpM);
  });
  pickMesh.instanceMatrix.needsUpdate = true; pickCells = cells;
  shipBody.add(pickMesh);
}
function buildWater() {
  const g = new THREE.PlaneGeometry(4000, 4000, 220, 220); g.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    extensions: { derivatives: true },
    uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color('#1d5671') }, uSky: { value: new THREE.Color('#9cc6d8') }, uFog: { value: new THREE.Color('#dce7ea') }, uSun: { value: new THREE.Vector3(-0.45, 0.75, 0.5).normalize() } },
    vertexShader: 'uniform float uTime; varying vec3 vW; void main(){ vec3 p = position; float d = length(p.xz); float a = 0.12*smoothstep(80.0, 260.0, d) + 0.05; p.y += a*(sin(p.x*0.07+uTime*0.8)+0.7*sin(p.z*0.09-uTime*1.05)+0.4*sin((p.x+p.z)*0.19+uTime*1.6)); vec4 w = modelMatrix*vec4(p,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uFog; uniform vec3 uSun; varying vec3 vW; void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if(n.y<0.0) n=-n; vec3 v = normalize(cameraPosition - vW); float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0); vec3 c = mix(uDeep, uSky, 0.25 + 0.65*fr); vec3 h = normalize(uSun + v); c += vec3(1.0)*pow(max(dot(n,h),0.0), 120.0)*0.6; float dist = length(cameraPosition - vW); float f = smoothstep(500.0, 2100.0, dist); gl_FragColor = vec4(mix(c, uFog, f), 0.88 - 0.1*fr*(1.0-f)); }',
  });
  water = new THREE.Mesh(g, mat); water.renderOrder = 2; scene.add(water);
}
function buildQuay() {
  const conc = new THREE.MeshStandardMaterial({ color: '#a7aaa4', roughness: 0.95 });
  const quay = new THREE.Mesh(new THREE.BoxGeometry(520, 14, 90), conc); quay.position.set(0, -4, -15.6 - 45); quay.receiveShadow = true; scene.add(quay);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(520, 0.05, 0.4), new THREE.MeshBasicMaterial({ color: '#E2A400' })); edge.position.set(0, 3.03, -16.2); scene.add(edge);
  const lane = new THREE.Mesh(new THREE.BoxGeometry(520, 0.04, 0.25), new THREE.MeshBasicMaterial({ color: '#f4f4f0' })); lane.position.set(0, 3.03, -27); scene.add(lane);
  const lane2 = lane.clone(); lane2.position.z = -35; scene.add(lane2);
  const fmat = new THREE.MeshStandardMaterial({ color: '#1f2326', roughness: 0.9 });
  for (let x = -100; x <= 100; x += 20) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 3.2, 12), fmat); f.rotation.z = Math.PI / 2; f.position.set(x, 1.2, -15.0); scene.add(f); }
  const rail = new THREE.MeshStandardMaterial({ color: '#555b5e' });
  for (const z of [-19, -43]) { const r = new THREE.Mesh(new THREE.BoxGeometry(520, 0.2, 0.5), rail); r.position.set(0, 3.1, z); scene.add(r); }
  // bãi container nền
  const stackMat = new THREE.MeshStandardMaterial({ color: '#8c9a9e', roughness: 0.9 });
  for (let i = 0; i < 14; i++) { const h = 2.6 * (1 + (i * 7 % 4)); const s = new THREE.Mesh(new THREE.BoxGeometry(12.2, h, 7.5), stackMat); s.position.set(-130 + i * 20, 3 + h / 2, -80); s.castShadow = true; scene.add(s); }
}

/* ---------- cần cẩu bờ (STS) ---------- */
const PICK_Z = -31, TRUCK_TOP = 3 + 1.55, SAFE_Y = 35;
function buildCrane() {
  const g = new THREE.Group(); scene.add(g);
  const y = new THREE.MeshStandardMaterial({ color: '#E2A400', roughness: 0.55, metalness: 0.2 });
  const dk = new THREE.MeshStandardMaterial({ color: '#2b343a', roughness: 0.6 });
  const box = (sx, sy, sz, x, yy, z, m = y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, yy, z); b.castShadow = true; g.add(b); return b; };
  for (const x of [-9, 9]) for (const z of [-19, -43]) box(1.3, 39, 1.3, x, 3 + 19.5, z);
  for (const z of [-19, -43]) { box(19.3, 1.3, 1.3, 0, 5, z); box(19.3, 1.6, 1.6, 0, 40, z); }
  for (const x of [-9, 9]) { box(1.4, 1.6, 25.3, x, 40, -31); box(0.6, 0.6, 33, x, 22, -31).rotation.x = Math.atan2(35, 24); }
  for (const x of [-2.6, 2.6]) box(1.2, 2.2, 104, x, 45.5, -18);
  for (let z = -66; z <= 32; z += 7) box(6.4, 0.4, 0.4, 0, 44.6, z);
  box(10, 6, 13, 0, 49.5, -60, dk);
  for (const x of [-4, 4]) { const a = box(1, 22, 1, x, 56, -36); a.rotation.x = -0.18; const b = box(1, 22, 1, x, 56, -24); b.rotation.x = 0.18; }
  box(9, 1.2, 1.2, 0, 66.5, -30);
  const stayM = new THREE.LineBasicMaterial({ color: '#7a6400' });
  const stays = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3, 66.5, -30), new THREE.Vector3(-2.6, 46.5, 32), new THREE.Vector3(3, 66.5, -30), new THREE.Vector3(2.6, 46.5, 32), new THREE.Vector3(-3, 66.5, -30), new THREE.Vector3(-2.6, 46.5, -66), new THREE.Vector3(3, 66.5, -30), new THREE.Vector3(2.6, 46.5, -66), new THREE.Vector3(0, 66.5, -30), new THREE.Vector3(0, 46.5, 10)]);
  g.add(new THREE.LineSegments(stays, stayM));
  const trolley = new THREE.Group(); g.add(trolley);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.8, 5), dk); tb.position.y = 44.2; tb.castShadow = true; trolley.add(tb);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.6), new THREE.MeshStandardMaterial({ color: '#eef1ef' })); cab.position.set(3.6, 42.2, 0); trolley.add(cab);
  const spreader = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.55, 2.5), dk); spreader.castShadow = true; g.add(spreader);
  const cableG = new THREE.BufferGeometry(); cableG.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3));
  const cables = new THREE.LineSegments(cableG, new THREE.LineBasicMaterial({ color: '#2b343a' })); g.add(cables);
  return { g, trolley, spreader, cables, x: 0, z: PICK_Z, y: SAFE_Y, carry: null, carryMesh: null };
}
function updateCraneVisual() {
  const c = craneObj; c.g.position.x = c.x; c.trolley.position.z = c.z;
  const sz = c.carry && c.carry.size === 20 ? 6.06 : 12.2;
  c.spreader.scale.x = sz / 12.2; c.spreader.position.set(0, c.y + 0.28, c.z);
  const p = c.cables.geometry.attributes.position;
  const pts = [[-2, 0.8], [2, 0.8], [-2, -0.8], [2, -0.8]];
  pts.forEach(([dx, dz], i) => { p.setXYZ(2 * i, dx, 43.3, c.z + dz); p.setXYZ(2 * i + 1, dx * 1.5 * sz / 12.2, c.y + 0.55, c.z + dz); });
  p.needsUpdate = true;
  if (c.carryMesh) {
    c.carryMesh.position.set(c.x, c.y - H / 2, c.z);
    if (c.z > -16) c.carryMesh.quaternion.slerp(shipRoot.quaternion, 0.2); else c.carryMesh.quaternion.slerp(new THREE.Quaternion(), 0.2);
  }
}
const trucks = [];
function makeTruck(x, withBox, c) {
  const g = new THREE.Group();
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.5, 2.4), new THREE.MeshStandardMaterial({ color: '#2b343a' })); chassis.position.y = 3 + 1.3; g.add(chassis);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.5), new THREE.MeshStandardMaterial({ color: '#c8d1d4' })); cab.position.set(7.9, 3 + 1.9, 0); g.add(cab);
  g.position.set(x, 0, PICK_Z); g.traverse((o) => { o.castShadow = true; });
  let box = null;
  if (withBox) { box = contMesh(c); box.position.set(0, TRUCK_TOP + H / 2, 0); g.add(box); }
  scene.add(g); const tr = { g, box, leave: false, v: 0 }; trucks.push(tr); return tr;
}
function contMesh(c) {
  const geo = c.size === 40 ? inst40.geometry : inst20.geometry;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: inst20.material.map, color: contColorHex(c), roughness: 0.65, metalness: 0.15 }));
  m.castShadow = true; return m;
}

/* ---------- hàng đợi thao tác cẩu ---------- */
let job = null;
function slotWorld(c) { shipRoot.updateMatrixWorld(true); return shipBody.localToWorld(contLocal(c)); }
function enqueue(type, c) {
  if (app.speed === 0) {
    if (type === 'load') { app.state.cargo.push(c); } else { app.state.cargo = app.state.cargo.filter((x) => x.id !== c.id); }
    rebuildPlan(); requestCalc(true); return;
  }
  app.queue.push({ type, c }); rebuildPlan(); updateQueueUI(); if (currentTab() === 'bay') renderBayPlan();
}
function updateQueueUI() {
  const n = app.queue.length, el = $('#queueCard');
  el.classList.toggle('on', n > 0);
  $('#queueTxt').textContent = n ? 'Cần cẩu đang làm hàng, còn ' + n + ' container trong hàng đợi' : '';
}
function makeJob(op) {
  const c = op.c, steps = [];
  const top = () => slotWorld(c).y + H / 2;
  if (op.type === 'load') {
    let tr;
    steps.push({ fn: () => { tr = makeTruck(slotWorld(c).x, true, c); } });
    steps.push({ move: { x: () => slotWorld(c).x, z: () => PICK_Z, y: () => SAFE_Y } });
    steps.push({ move: { y: () => TRUCK_TOP + H } });
    steps.push({ fn: () => { tr.g.remove(tr.box); craneObj.carry = c; craneObj.carryMesh = tr.box; scene.add(tr.box); tr.leave = true; } });
    steps.push({ move: { y: () => SAFE_Y } });
    steps.push({ move: { z: () => slotWorld(c).z, x: () => slotWorld(c).x } });
    steps.push({ move: { y: top, z: () => slotWorld(c).z, x: () => slotWorld(c).x } });
    steps.push({ fn: () => { scene.remove(craneObj.carryMesh); craneObj.carryMesh = null; craneObj.carry = null; app.state.cargo.push(c); requestCalc(true); } });
    steps.push({ move: { y: () => SAFE_Y } });
  } else {
    let tr;
    steps.push({ fn: () => { tr = makeTruck(slotWorld(c).x, false); } });
    steps.push({ move: { x: () => slotWorld(c).x, z: () => slotWorld(c).z, y: () => SAFE_Y } });
    steps.push({ move: { y: top, z: () => slotWorld(c).z, x: () => slotWorld(c).x } });
    steps.push({ fn: () => { const m = contMesh(c); m.position.copy(slotWorld(c)); m.quaternion.copy(shipRoot.quaternion); scene.add(m); craneObj.carry = c; craneObj.carryMesh = m; app.state.cargo = app.state.cargo.filter((x) => x.id !== c.id); requestCalc(true); } });
    steps.push({ move: { y: () => SAFE_Y } });
    steps.push({ move: { z: () => PICK_Z } });
    steps.push({ move: { y: () => TRUCK_TOP + H } });
    steps.push({ fn: () => { const m = craneObj.carryMesh; scene.remove(m); m.position.set(0, TRUCK_TOP + H / 2, 0); m.quaternion.identity(); tr.g.add(m); tr.leave = true; craneObj.carryMesh = null; craneObj.carry = null; } });
    steps.push({ move: { y: () => SAFE_Y } });
  }
  return { op, steps, i: 0 };
}
function stepCrane(dt) {
  if (!job && app.queue.length) job = makeJob(app.queue[0]);
  if (job) {
    const sp = app.speed || 16;
    let guard = 0;
    while (job && guard++ < 6) {
      const st = job.steps[job.i];
      if (!st) { app.queue.shift(); job = null; rebuildPlan(); updateQueueUI(); if (currentTab() === 'bay') renderBayPlan(); break; }
      if (st.fn) { st.fn(); job.i++; continue; }
      const v = { x: 12 * sp, z: 9 * sp, y: 7 * sp };
      let done = true;
      for (const ax of ['x', 'z', 'y']) {
        if (!st.move[ax]) continue;
        const tgt = st.move[ax](), cur = craneObj[ax], d = tgt - cur, mx = v[ax] * dt;
        if (Math.abs(d) <= mx + 0.01) craneObj[ax] = tgt; else { craneObj[ax] = cur + Math.sign(d) * mx; done = false; }
      }
      if (done) { job.i++; continue; }
      break;
    }
  }
  for (let i = trucks.length - 1; i >= 0; i--) {
    const tr = trucks[i];
    if (tr.leave) { tr.v = Math.min(tr.v + dt * 10 * Math.max(1, app.speed / 4), 30); tr.g.position.x -= tr.v * dt * Math.max(1, (app.speed || 16) / 4); if (tr.g.position.x < -260) { scene.remove(tr.g); trucks.splice(i, 1); } }
  }
  updateCraneVisual();
}
function stopQueue() {
  // hủy các thao tác chưa bắt đầu; thao tác đang dở vẫn hoàn tất
  if (!app.queue.length) return;
  const keep = job ? [app.queue[0]] : [];
  const dropped = app.queue.length - keep.length;
  app.queue = keep; pendingLogs.length = Math.min(pendingLogs.length, keep.length); lastQ = app.queue.length; rebuildPlan(); updateQueueUI(); if (currentTab() === 'bay') renderBayPlan();
  toast('Đã hủy ' + dropped + ' thao tác cẩu đang chờ.');
}

/* ---------- chuyển động của tàu ---------- */
const motion = { T: SHIP.Tsummer / 2, trim: 0, heel: 0, vel: 0, tT: 4, tTrim: 0, tHeel: 0, omega: 0.5 };
function updateMotionTargets(R) {
  if (R.sinking) { motion.tT = D + 2; motion.tTrim = 0; motion.tHeel = 0; return; }
  motion.tT = R.Tmid; motion.tTrim = Math.atan(R.trim / L);
  if (R.capsized) { motion.tHeel = 78 * DEG * (R.TCG >= 0 ? 1 : -1); motion.omega = 0.6; }
  else {
    motion.tHeel = R.heel * DEG;
    const per = R.rollT ? Math.min(R.rollT, 40) : 30;
    motion.omega = 2 * Math.PI / per * 3;     // tăng tốc 3 lần để dễ quan sát
  }
}
function stepShip(dt, t) {
  const k = 1 - Math.exp(-dt / 0.9);
  motion.T += (motion.tT - motion.T) * k; motion.trim += (motion.tTrim - motion.trim) * k;
  const w = motion.omega, z = 0.1;
  const acc = -w * w * (motion.heel - motion.tHeel) - 2 * z * w * motion.vel;
  motion.vel += acc * dt; motion.heel += motion.vel * dt;
  const bob = 0.03 * Math.sin(t * 0.9), roll = 0.0012 * Math.sin(t * 0.55);
  shipBody.position.set(-L / 2, -motion.T + bob, 0);
  shipRoot.rotation.set(motion.heel + roll, 0, motion.trim);
}

/* ---------- chọn và di chuột ---------- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let hoverReq = null, hoverInfo = null, downPos = null;
function bindPointer() {
  const el = renderer.domElement;
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); hoverReq = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; });
  el.addEventListener('pointerleave', () => { hoverReq = null; hoverInfo = null; ghost.visible = false; $('#tip').style.display = 'none'; });
  el.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!downPos) return; const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]); downPos = null;
    if (moved > 6) return;
    const r = el.getBoundingClientRect(); doHover({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height });
    clickAction();
  });
}
function doHover(q) {
  mouse.set(q.x / q.w * 2 - 1, -(q.y / q.h) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(app.mode === 'load' ? [inst20, inst40, pickMesh] : [inst20, inst40], false);
  hoverInfo = null;
  for (const h of hits) {
    if (h.object === pickMesh) {
      const i = pickCells[h.instanceId], t = i % NT, r = Math.floor(i / NT) % NR, b = Math.floor(i / NT / NR);
      hoverInfo = { kind: 'cell', b, r, t }; break;
    }
    const c = h.object === inst20 ? map20[h.instanceId] : map40[h.instanceId];
    if (c) { let b = c.b; if (c.size === 40) { const lp = shipBody.worldToLocal(h.point.clone()); b = lp.x > bay40X(c.b >> 1) ? c.b + 1 : c.b; } hoverInfo = { kind: 'cont', c, b, r: c.r, t: c.t }; break; }
  }
  resolveHover(q);
}
function resolveHover(q) {
  const tip = $('#tip');
  ghost.visible = false; tip.style.display = 'none';
  if (!hoverInfo) return;
  const hv = hoverInfo;
  if (app.mode === 'load') {
    const b = hv.b, r = hv.r;
    let hold;
    if (app.region === 'hold') hold = true;
    else if (app.region === 'deck') hold = false;
    else if (hv.kind === 'cont') hold = TIERS[hv.t].hold;
    else { const tH = lowestFree(app.size, b, r, true); hold = tH >= 0 && canPlace(app.size, b, r, tH).ok; }
    const t = lowestFree(app.size, b, r, hold);
    const chk = canPlace(app.size, b, r, t);
    hv.place = { b: app.size === 40 ? (b & ~1) : b, r, t, ok: chk.ok, why: chk.why };
    if (t >= 0) {
      const x = app.size === 40 ? bay40X(b >> 1) : bay20X(b);
      ghost.position.copy(toLocal(x, ROWS[r].y, TIERS[t].z + H / 2));
      ghost.scale.set(app.size === 40 ? SHIP.cLen40 : SHIP.cLen20, H, CW);
      ghost.material.color.set(chk.ok ? '#23845A' : '#BF342B'); ghost.visible = true;
    }
    const code = t >= 0 ? (app.size === 40 ? bayLabel40(b >> 1) : bayLabel20(b)) + ROWS[r].label + TIERS[t].label : '';
    tip.innerHTML = (code ? '<div class="code">' + code + '</div>' : '') + '<div>' + (chk.ok ? 'Xếp container ' + app.size + ' feet, ' + (app.randomW ? 'khối lượng ngẫu nhiên' : fmt(app.weight, 1) + ' t') + ', dỡ tại ' + portById(app.pod).name : '') + '</div>' + (chk.ok ? '' : '<div class="why">' + chk.why + '</div>');
  } else if (hv.kind === 'cont') {
    const c = hv.c, chk = app.mode === 'unload' ? canRemove(c) : { ok: true };
    ghost.position.copy(contLocal(c)); ghost.scale.set((c.size === 40 ? SHIP.cLen40 : SHIP.cLen20) + 0.2, H + 0.2, CW + 0.2);
    ghost.material.color.set(app.mode === 'view' ? '#E2A400' : chk.ok ? '#23845A' : '#BF342B'); ghost.visible = true;
    tip.innerHTML = '<div class="code">' + slotCode(c) + '</div><div>' + (c.size === 40 ? '40 feet' : '20 feet') + ', ' + fmt(c.w, 1) + ' t, dỡ tại ' + portById(c.pod).name + '</div>' + (app.overstow.has(c.id) ? '<div class="why">Bị hàng của cảng sau đè lên</div>' : '') + (app.mode === 'unload' ? (chk.ok ? '<div>Bấm để cẩu container này xuống bến</div>' : '<div class="why">' + chk.why + '</div>') : '');
  } else return;
  if (q) { tip.style.display = 'block'; const tw = tip.offsetWidth, vw = $('#viewport').clientWidth; tip.style.left = Math.min(q.x + 14, vw - tw - 8) + 'px'; tip.style.top = (q.y + 16) + 'px'; }
}
function clickAction() {
  const hv = hoverInfo; if (!hv) return;
  app.selBay = hv.b >> 1; renderBayChips();
  if (app.mode === 'load' && hv.place) {
    if (!hv.place.ok) { toast(hv.place.why); return; }
    doLoad(hv.place.b, hv.place.r, hv.place.t);
  } else if (app.mode === 'unload' && hv.kind === 'cont') {
    doUnload(hv.c);
  } else { if (currentTab() === 'bay') renderBayPlan(); updateInstances(); }
  hoverInfo = null; ghost.visible = false; $('#tip').style.display = 'none';
}
function doLoad(b, r, t) {
  const chk = canPlace(app.size, b, r, t); if (!chk.ok) { toast(chk.why); return false; }
  pushHistory();
  const c = newContainer(b, r, t);
  enqueue('load', c);
  addLogLater('Xếp container ' + c.size + ' feet ' + fmt(c.w, 1) + ' t vào ' + slotCode(c) + ' (dỡ tại ' + portById(c.pod).name + ')');
  if (currentTab() === 'bay') renderBayPlan();
  return true;
}
function doUnload(c) {
  const chk = canRemove(c); if (!chk.ok) { toast(chk.why); return false; }
  pushHistory(); enqueue('unload', c);
  addLogLater('Dỡ container ' + slotCode(c) + ' (' + fmt(c.w, 1) + ' t) xuống bến');
  if (currentTab() === 'bay') renderBayPlan();
  return true;
}
function addLogLater(text) { if (app.speed === 0) addLog(text); else { const qlen = app.queue.length; pendingLogs.push({ text, at: qlen }); } }
const pendingLogs = [];
let lastQ = 0;
function flushLogs() {
  // ghi nhật ký khi container đã thực sự được đặt
  const done = lastQ - app.queue.length;
  if (done > 0) for (let i = 0; i < done && pendingLogs.length; i++) addLog(pendingLogs.shift().text);
  lastQ = app.queue.length;
}

/* ---------- camera ---------- */
let camTween = null;
function setView(v) {
  let pos, tgt;
  const bx = bay40X(app.selBay) - L / 2;
  if (v === 'overview') { pos = [150, 85, 185]; tgt = [0, 6, 0]; }
  if (v === 'side') { pos = [5, 14, 230]; tgt = [0, 4, 0]; }
  if (v === 'stern') { pos = [-200, 20, 48]; tgt = [0, 6, 2]; }
  if (v === 'top') { pos = [0, 250, 30]; tgt = [0, 0, 0]; }
  if (v === 'bay') { pos = [bx - 30, 34, 52]; tgt = [bx, 10, 0]; }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  camTween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...tgt), k: reduce ? 1 : 0 };
}

/* ---------- vòng lặp ---------- */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
  stepShip(dt, t); stepCrane(dt); flushLogs();
  if (camTween) { camTween.k = Math.min(1, camTween.k + dt / 0.9); const e = 1 - Math.pow(1 - camTween.k, 3); camera.position.lerpVectors(camTween.p0, camTween.p1, e); controls.target.lerpVectors(camTween.t0, camTween.t1, e); if (camTween.k >= 1) camTween = null; }
  controls.update();
  water.material.uniforms.uTime.value = t;
  shipRoot.updateMatrixWorld(true);
  if (hoverReq && !downPos) { doHover(hoverReq); hoverReq = null; }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ======================= ĐIỀU KHIỂN ======================= */
function seg(id, onPick) {
  const el = $(id);
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onPick(b.dataset.v); });
}
function bindUI() {
  $('#shipline').textContent = 'Tàu mẫu ' + SHIP.name + ': Lpp ' + SHIP.L + ' m, B ' + SHIP.B + ' m, D ' + SHIP.D + ' m, mớn mùa hè ' + fmt(SHIP.Tsummer) + ' m, sức chở ' + VALID.reduce((a, v) => a + v, 0) + ' TEU';
  seg('#modeSeg', (v) => {
    app.mode = v; ghost.visible = false;
    $('#modeNote').textContent = v === 'load' ? 'Bấm vào một chồng hàng hoặc ô trống trên tàu để cẩu container lên đó.' : v === 'unload' ? 'Bấm vào container trên cùng của một chồng để cẩu xuống bến.' : 'Di chuột lên container để xem vị trí và thông tin. Bấm để chọn bay.';
  });
  seg('#sizeSeg', (v) => { app.size = +v; });
  seg('#regionSeg', (v) => { app.region = v; });
  seg('#colorSeg', (v) => { app.colorBy = v; renderLegend(); updateInstances(); if (currentTab() === 'bay') renderBayPlan(); });
  seg('#speedSeg', (v) => { app.speed = +v; });
  const wI = $('#wInput'); wI.addEventListener('input', () => { app.weight = +wI.value; $('#wOut').textContent = fmt(app.weight, 1) + ' t'; });
  $('#randW').addEventListener('change', (e) => { app.randomW = e.target.checked; wI.disabled = app.randomW; });
  $('#podPick').innerHTML = PORTS.map((p) => '<button class="pod" data-id="' + p.id + '" aria-pressed="' + (p.id === app.pod) + '"><i style="background:' + p.color + '"></i>' + p.name + '</button>').join('');
  $('#podPick').addEventListener('click', (e) => { const b = e.target.closest('.pod'); if (!b) return; app.pod = +b.dataset.id; $$('.pod').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  const sel = $('#scenSel'); sel.innerHTML = SCENARIOS.map((s, i) => '<option value="' + i + '">' + s.name + '</option>').join('');
  const showDesc = () => { $('#scenDesc').textContent = SCENARIOS[+sel.value].desc; }; sel.addEventListener('change', showDesc); showDesc();
  $('#scenBtn').addEventListener('click', () => loadScenario(+sel.value, $('#scenAnim').checked));
  $('#rhoSel').addEventListener('change', (e) => { app.state.rho = +e.target.value; addLog('Đổi tỷ trọng nước thành ' + fmt(app.state.rho, 3)); requestCalc(); });
  $('#depthIn').addEventListener('change', (e) => { app.state.depth = Math.max(2, +e.target.value || 11); requestCalc(); });
  $('#hatchChk').addEventListener('change', (e) => { app.hatch = e.target.checked; hatchGroup.visible = app.hatch; });
  $('#clearBtn').addEventListener('click', () => { if (app.queue.length) { toast('Cần cẩu đang làm hàng. Bấm Dừng trước.'); return; } pushHistory(); app.state.cargo = []; rebuildPlan(); requestCalc(true); addLog('Dỡ toàn bộ hàng'); });
  $('#undoBtn').addEventListener('click', () => { if (app.queue.length) { toast('Đợi cần cẩu làm xong hoặc bấm Dừng trước khi hoàn tác.'); return; } const s = app.history.pop(); if (s) { restore(s); addLog('Hoàn tác'); } });
  $('#stopBtn').addEventListener('click', stopQueue);
  $('#saveBtn').addEventListener('click', () => { try { localStorage.setItem('sv-stowage-plan', JSON.stringify({ ...JSON.parse(snapshot()), rho: app.state.rho, depth: app.state.depth })); toast('Đã lưu phương án vào trình duyệt này.'); } catch (e) { toast('Trình duyệt không cho phép lưu dữ liệu.'); } });
  $('#loadBtn').addEventListener('click', () => {
    if (app.queue.length) { toast('Đợi cần cẩu làm xong trước khi mở phương án.'); return; }
    let s = null; try { s = localStorage.getItem('sv-stowage-plan'); } catch (e) { }
    if (!s) { toast('Chưa có phương án nào được lưu trên trình duyệt này.'); return; }
    pushHistory(); const o = JSON.parse(s); app.state.rho = o.rho || 1.025; app.state.depth = o.depth || 11; $('#rhoSel').value = app.state.rho.toFixed(3); $('#depthIn').value = app.state.depth;
    restore(JSON.stringify({ cargo: o.cargo, tanks: o.tanks })); addLog('Mở phương án đã lưu'); toast('Đã mở phương án đã lưu.');
  });
  $('#themeBtn').addEventListener('click', () => {
    const root = document.documentElement, cur = getComputedStyle(root).colorScheme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark'); applyTheme3D(); updateAll();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme3D(); updateAll(); });
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('.tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const bs = $$('.tabs button'), i = bs.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; showTab(n.dataset.tab); n.focus();
  });
  $$('.views button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#bayChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; app.selBay = +b.dataset.k; renderBayChips(); renderBayPlan(); updateInstances(); });
  $('#bayPlan').addEventListener('click', (e) => {
    const g = e.target.closest('.cell'); if (!g) return;
    const b = +g.dataset.b, r = +g.dataset.r, t = +g.dataset.t;
    const c = app.state.cargo.find((cc) => cellsOf(cc).includes(cid(b, r, t)));
    if (app.mode === 'load') { if (c) { toast('Ô này đã có container.'); return; } doLoad(app.size === 40 ? (b & ~1) : b, r, t); }
    else if (app.mode === 'unload') { if (c) doUnload(c); }
  });
  $('#autoHeel').addEventListener('click', autoHeel);
  $('#autoTrim').addEventListener('click', autoTrim);
  $('#fillDB').addEventListener('click', () => { pushHistory(); TANKS.filter((t) => t.id.startsWith('DB')).forEach((t) => app.state.tanks[t.id] = 100); syncTanksUI(); requestCalc(); addLog('Bơm đầy các két đáy'); });
  $('#emptyWB').addEventListener('click', () => { pushHistory(); TANKS.filter((t) => t.kind === 'WB').forEach((t) => app.state.tanks[t.id] = 0); syncTanksUI(); requestCalc(); addLog('Xả hết nước dằn'); });
}
function loadScenario(i, anim) {
  if (app.queue.length) { toast('Cần cẩu đang làm hàng. Bấm Dừng trước khi nạp kịch bản.'); return; }
  const s = SCENARIOS[i], d = s.make();
  pushHistory();
  app.state.tanks = d.tanks; syncTanksUI();
  app.state.cargo = [];
  d.cargo.forEach((c) => { c.id = app.nextId++; });
  if (anim && app.speed !== 0) {
    rebuildPlan(); requestCalc(true);
    for (const c of d.cargo) app.queue.push({ type: 'load', c });
    rebuildPlan(); updateQueueUI();
    addLog('Bắt đầu kịch bản: ' + s.name + ' (' + d.cargo.length + ' container sẽ được cẩu lên)');
  } else {
    app.state.cargo = d.cargo; rebuildPlan(); requestCalc(true);
    addLog('Nạp kịch bản: ' + s.name);
  }
}

/* ---------- khởi động ---------- */
function start() {
  if (!window.THREE || !THREE.OrbitControls) { $('#loading').textContent = 'Không tải được thư viện 3D. Kiểm tra kết nối mạng rồi tải lại trang.'; return; }
  initThree(); bindUI(); buildTanks(); renderBayChips(); renderLegend();
  const s0 = SCENARIOS[0].make(); app.state.tanks = s0.tanks; syncTanksUI();
  rebuildPlan();
  app.R = compute(app.state); analyseStacks();
  motion.T = app.R.Tmid; motion.trim = Math.atan(app.R.trim / L);
  updateAll(); updateInstances();
  craneObj.x = 0; updateCraneVisual();
  $('#loading').style.display = 'none';
  addLog('Tàu ' + SHIP.name + ' cập cầu, trạng thái chạy ballast');
  requestAnimationFrame(loop);
}
start();
})();
