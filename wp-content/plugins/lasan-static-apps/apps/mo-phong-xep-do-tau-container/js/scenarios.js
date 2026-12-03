/* ===================== KỊCH BẢN MẪU ===================== */
const PORTS = [
  { id: 1, code: 'DAD', name: 'Đà Nẵng', color: '#3E8ED0' },
  { id: 2, code: 'HPH', name: 'Hải Phòng', color: '#E2A33B' },
  { id: 3, code: 'HKG', name: 'Hồng Kông', color: '#5BAA7C' },
];
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tanksPreset(p) {
  const o = {};
  for (const tk of TANKS) {
    if (tk.kind === 'FO') o[tk.id] = p.fo ?? 75;
    else if (tk.kind === 'FW') o[tk.id] = p.fw ?? 70;
    else if (tk.id.startsWith('DB')) o[tk.id] = p.db ?? 0;
    else if (tk.id === 'FPT') o[tk.id] = p.fpt ?? 0;
    else if (tk.id === 'APT') o[tk.id] = p.apt ?? 0;
    else o[tk.id] = p.hl ?? 0;
  }
  return o;
}
/* Sinh hàng: duyệt bay → hàng → tầng, theo thứ tự xếp thực tế (hầm trước, boong sau) */
function genCargo(opt) {
  const R = rng(opt.seed || 7), cargo = [];
  const occ = new Set();
  const keyOf = (b, r, t) => cid(b, r, t);
  const order = [];
  for (const region of ['hold', 'deck']) {
    for (let k = 0; k < SHIP.nBays40; k++) {
      const ts = [];
      for (let t = 0; t < NT; t++) if (TIERS[t].hold === (region === 'hold')) ts.push(t);
      for (const t of ts) for (let r = 0; r < NR; r++) order.push([k, r, t]);
    }
  }
  for (const [k, r, t] of order) {
    if (opt.filter && !opt.filter(k, r, t)) continue;
    const hold = TIERS[t].hold;
    const tierIdx = hold ? t : t - SHIP.holdTiers;
    const b0 = 2 * k, b1 = 2 * k + 1;
    const use40 = R() < (opt.p40 ?? 0.5);
    const wRange = hold ? opt.wHold : opt.wDeck;
    const pod = opt.pod ? opt.pod(hold, tierIdx, R) : 1 + Math.floor(R() * 3);
    const can = (b) => VALID[keyOf(b, r, t)] && !occ.has(keyOf(b, r, t)) && (t === 0 || t === SHIP.holdTiers || occ.has(keyOf(b, r, t - 1)));
    if (use40 && can(b0) && can(b1)) {
      const w = +(wRange[0] + R() * (wRange[1] - wRange[0])).toFixed(1);
      cargo.push({ b: b0, r, t, size: 40, w: Math.max(3.8, Math.min(30.48, w * 1.25)), pod });
      occ.add(keyOf(b0, r, t)); occ.add(keyOf(b1, r, t));
    } else {
      for (const b of [b0, b1]) if (can(b)) {
        const w = +(wRange[0] + R() * (wRange[1] - wRange[0])).toFixed(1);
        cargo.push({ b, r, t, size: 20, w: Math.max(2.2, Math.min(30.48, w)), pod });
        occ.add(keyOf(b, r, t));
      }
    }
  }
  return cargo;
}
const podGood = (hold, tierIdx, R) => {
  // tầng thấp: cảng xa; tầng cao: cảng gần (tránh đảo chuyển)
  if (hold) return tierIdx <= 1 ? 3 : 2;
  return tierIdx === 0 ? 2 : 1;
};
const SCENARIOS = [
  { id: 'ballast', name: 'Tàu chạy ballast, chưa có hàng', desc: 'Trạng thái xuất phát quen thuộc: két đáy đầy nước dằn, GM rất lớn, tàu chúi lái nhẹ. Bắt đầu tự xếp hàng từ đây.',
    make: () => ({ cargo: [], tanks: tanksPreset({ db: 100, fpt: 100, apt: 60, hl: 50 }) }) },
  { id: 'good', name: 'Phương án xếp hợp lý', desc: 'Hàng nặng ở hầm, hàng nhẹ trên boong, đối xứng hai mạn, cảng gần ở trên. Đạt các tiêu chuẩn IMO.',
    make: () => ({ cargo: genCargo({ seed: 11, wHold: [14, 24], wDeck: [8, 15], filter: (k, r, t) => t < SHIP.holdTiers + 3, pod: podGood }), tanks: tanksPreset({ db: 100, fpt: 0, apt: 70, hl: 50 }) }) },
  { id: 'topheavy', name: 'Sai: hàng nặng xếp trên boong', desc: 'Hàng nhẹ dưới hầm, hàng nặng trên cao. Trọng tâm G lên cao, GM âm, tàu nghiêng lưng chừng (góc loll).',
    make: () => ({ cargo: genCargo({ seed: 21, wHold: [3, 6], wDeck: [8, 12], filter: (k, r, t) => true, pod: podGood }), tanks: tanksPreset({ db: 0, hl: 50 }) }) },
  { id: 'list', name: 'Sai: xếp lệch về mạn phải', desc: 'Nhiều chồng hàng chỉ đặt ở mạn phải. Tàu nghiêng; thử bơm két chống nghiêng để cân bằng.',
    make: () => ({ cargo: genCargo({ seed: 31, wHold: [12, 20], wDeck: [8, 14], filter: (k, r, t) => (TIERS[t].hold ? true : ROWS[r].y > 0 && t < SHIP.holdTiers + 2), pod: podGood }), tanks: tanksPreset({ db: 100, hl: 50 }) }) },
  { id: 'fsm', name: 'Sai: các két nước dằn lưng chừng', desc: 'Cùng hàng như phương án hợp lý nhưng mọi két dằn chỉ đầy một nửa. Mặt thoáng chất lỏng làm giảm GM.',
    make: () => ({ cargo: genCargo({ seed: 11, wHold: [14, 24], wDeck: [8, 15], filter: (k, r, t) => t < SHIP.holdTiers + 3, pod: podGood }), tanks: tanksPreset({ db: 50, fpt: 50, apt: 50, hl: 50 }) }) },
  { id: 'head', name: 'Sai: dồn hàng về phía mũi', desc: 'Hàng chỉ xếp ở các bay phía mũi. Tàu chúi mũi mạnh, ứng suất uốn tăng.',
    make: () => ({ cargo: genCargo({ seed: 41, wHold: [16, 26], wDeck: [8, 14], filter: (k, r, t) => k >= 4 && t < SHIP.holdTiers + 3, pod: podGood }), tanks: tanksPreset({ db: 100, hl: 50 }) }) },
  { id: 'hog', name: 'Sai: hàng nặng dồn hai đầu tàu', desc: 'Hàng nặng ở bay đầu và cuối, giữa tàu để trống. Mô men uốn võng lên (hogging) vượt giới hạn.',
    make: () => ({ cargo: genCargo({ seed: 51, wHold: [24, 30], wDeck: [14, 20], filter: (k, r, t) => (k <= 1 || k >= 6), pod: podGood }), tanks: tanksPreset({ db: 0, fpt: 100, apt: 100, hl: 50 }) }) },
  { id: 'vis', name: 'Sai: chồng hàng che tầm nhìn buồng lái', desc: 'Xếp đủ 4 tầng trên boong. Vùng mù phía trước mũi vượt giới hạn SOLAS (2L hoặc 500 m).',
    make: () => ({ cargo: genCargo({ seed: 61, wHold: [14, 24], wDeck: [3, 6], filter: (k, r, t) => true, pod: podGood }), tanks: tanksPreset({ db: 100, hl: 50 }) }) },
];
if (typeof module !== 'undefined') module.exports = { SCENARIOS, PORTS };
