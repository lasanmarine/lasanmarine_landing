/* ==========================================================================
   hull.js — Mô hình hình học vỏ tàu tham số (dạng vỏ tròn hông – round bilge)
   --------------------------------------------------------------------------
   Hệ tọa độ (mét):
     x : dọc tàu, x = 0 tại đường vuông góc đuôi (AP, trùng vách đuôi transom),
         x = L tại đường vuông góc mũi (FP – giao sống mũi với ĐNTK).
     y : nửa chiều rộng, tính từ mặt phẳng đối xứng (đường tâm – ĐT), y >= 0.
     z : chiều cao, tính từ mặt phẳng cơ bản (đường cơ bản – ĐCB), z = 0 tại ki.
   Mặt vỏ được mô tả bởi hàm giải tích y = f(x, z), nhờ đó mọi giao tuyến
   (sườn, đường nước, cắt dọc) đều tính chính xác, không phụ thuộc lưới.
   ========================================================================== */
'use strict';

const HullModel = (function () {
  const rad = d => d * Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = s => { s = clamp(s, 0, 1); return s * s * (3 - 2 * s); };

  /* Các mẫu tàu: số liệu điển hình, dùng cho giảng dạy (không phải tàu thật cụ thể). */
  const PRESETS = {
    fishing: {
      name: 'Tàu cá vỏ thép 24 m',
      L: 24, B: 6.6, T: 2.4, D: 3.4, Cm: 0.80, pmbAft: 0.42, pmbFwd: 0.52, iE: 24,
      transom: 0.62, aftExp: 2.0, nStern: 2.2, nBow: 1.0, transomImm: 0.22,
      keelRiseEnd: 0.28, forefootStart: 0.80, forefootExp: 2.0, flare: 14,
      sheerAft: 0.45, sheerFwd: 1.10, overhang: 1.8, nWL: 4, nBt: 3, halfSt: true
    },
    tug: {
      name: 'Tàu kéo / dịch vụ 30 m',
      L: 30, B: 9.4, T: 3.4, D: 4.6, Cm: 0.86, pmbAft: 0.38, pmbFwd: 0.50, iE: 32,
      transom: 0.78, aftExp: 2.4, nStern: 2.8, nBow: 1.3, transomImm: 0.12,
      keelRiseEnd: 0.32, forefootStart: 0.84, forefootExp: 2.4, flare: 16,
      sheerAft: 0.30, sheerFwd: 1.40, overhang: 2.0, nWL: 4, nBt: 3, halfSt: true
    },
    cargo: {
      name: 'Tàu hàng ven biển 60 m',
      L: 60, B: 11, T: 4.2, D: 5.6, Cm: 0.97, pmbAft: 0.34, pmbFwd: 0.64, iE: 28,
      transom: 0.66, aftExp: 2.2, nStern: 3.0, nBow: 1.8, transomImm: 0.06,
      keelRiseEnd: 0.22, forefootStart: 0.92, forefootExp: 3.0, flare: 4,
      sheerAft: 0.40, sheerFwd: 1.20, overhang: 2.6, nWL: 4, nBt: 4, halfSt: true
    },
    launch: {
      name: 'Xuồng công tác 12 m (sườn chữ V)',
      L: 12, B: 3.8, T: 1.0, D: 1.9, Cm: 0.62, pmbAft: 0.40, pmbFwd: 0.48, iE: 20,
      transom: 0.82, aftExp: 2.0, nStern: 1.4, nBow: 1.0, transomImm: 0.35,
      keelRiseEnd: 0.18, forefootStart: 0.70, forefootExp: 1.6, flare: 18,
      sheerAft: 0.15, sheerFwd: 0.55, overhang: 1.1, nWL: 4, nBt: 2, halfSt: true
    }
  };

  /* Giới hạn & bước nhập cho bảng điều khiển */
  const SPEC = [
    { group: 'Kích thước chính', items: [
      { k: 'L', label: 'Chiều dài giữa hai đường vuông góc Lpp', unit: 'm', min: 8, max: 120, step: 0.5 },
      { k: 'B', label: 'Chiều rộng thiết kế B', unit: 'm', min: 2, max: 24, step: 0.1 },
      { k: 'T', label: 'Chiều chìm thiết kế T', unit: 'm', min: 0.5, max: 10, step: 0.05 },
      { k: 'D', label: 'Chiều cao mạn D', unit: 'm', min: 1, max: 14, step: 0.05 }
    ]},
    { group: 'Hình dáng thân tàu', items: [
      { k: 'Cm', label: 'Độ béo sườn giữa Cm', unit: '', min: 0.55, max: 0.985, step: 0.005,
        hint: 'Cm nhỏ → sườn chữ V; Cm lớn → sườn chữ U, đáy bằng.' },
      { k: 'pmbAft', label: 'Đầu sau đoạn thân ống (x/L)', unit: '', min: 0.2, max: 0.5, step: 0.01 },
      { k: 'pmbFwd', label: 'Đầu trước đoạn thân ống (x/L)', unit: '', min: 0.45, max: 0.75, step: 0.01 },
      { k: 'iE', label: 'Nửa góc vào nước ở mũi iE', unit: '°', min: 8, max: 45, step: 0.5,
        hint: 'Góc giữa ĐNTK và mặt phẳng đối xứng tại sống mũi.' },
      { k: 'nBow', label: 'Dạng sườn mũi (1 = V, lớn = U)', unit: '', min: 1, max: 4, step: 0.1 },
      { k: 'nStern', label: 'Dạng sườn đuôi (1 = V, lớn = U)', unit: '', min: 1, max: 5, step: 0.1 },
      { k: 'transom', label: 'Chiều rộng transom / B tại ĐNTK', unit: '', min: 0.2, max: 0.95, step: 0.01 },
      { k: 'transomImm', label: 'Độ ngập transom / T', unit: '', min: 0, max: 0.8, step: 0.01 },
      { k: 'keelRiseEnd', label: 'Điểm bắt đầu nâng sống đuôi (x/L)', unit: '', min: 0.08, max: 0.4, step: 0.01 },
      { k: 'forefootStart', label: 'Điểm bắt đầu nâng sống mũi (x/L)', unit: '', min: 0.6, max: 0.97, step: 0.01 },
      { k: 'flare', label: 'Góc loe mạn trên ĐNTK', unit: '°', min: 0, max: 30, step: 0.5 },
      { k: 'sheerAft', label: 'Độ cong dọc boong ở đuôi', unit: 'm', min: 0, max: 2, step: 0.05 },
      { k: 'sheerFwd', label: 'Độ cong dọc boong ở mũi', unit: 'm', min: 0, max: 3, step: 0.05 },
      { k: 'overhang', label: 'Độ nghiêng sống mũi (nhô ra trước FP)', unit: 'm', min: 0, max: 6, step: 0.05 }
    ]},
    { group: 'Lưới đường hình', items: [
      { k: 'nWL', label: 'Số khoảng đường nước dưới ĐNTK', unit: '', min: 2, max: 8, step: 1 },
      { k: 'nBt', label: 'Số mặt cắt dọc', unit: '', min: 1, max: 6, step: 1 }
    ]}
  ];

  /* ------------------------------------------------------------------ */
  function build(P0) {
    const P = Object.assign({}, P0);
    const warnings = [];
    if (P.D <= P.T + 0.05) { P.D = P.T + 0.05; warnings.push(I18N.tr('Chiều cao mạn D phải lớn hơn chiều chìm T – đã tự hiệu chỉnh.')); }
    if (P.pmbFwd < P.pmbAft) { const t = P.pmbFwd; P.pmbFwd = P.pmbAft; P.pmbAft = t; }
    if (P.forefootStart <= P.keelRiseEnd + 0.05) P.forefootStart = P.keelRiseEnd + 0.05;

    const L = P.L, B = P.B, T = P.T, D = P.D, hb = B / 2;
    const oh = Math.max(0, P.overhang);
    const Loa = L + oh;
    const cm = clamp(P.Cm, 0.3, 0.985);
    const nMid = cm / (1 - cm);            // ∫(1-(1-η)^n)dη = n/(n+1) = Cm
    let pf = 2 * L * (1 - P.pmbFwd) * Math.tan(rad(P.iE)) / B;
    if (pf < 1) {
      warnings.push(I18N.L(`Góc vào nước iE = ${P.iE}° quá nhỏ so với L/B và đoạn thân ống – đã giới hạn.`, `Entrance angle iE = ${P.iE}° is too small for this L/B and parallel body – limited.`));
      pf = 1;
    }
    const pfd = Math.max(1.2, 1.6 * pf);
    const flareK = Math.tan(rad(P.flare)) * (D - T) / hb;
    const xm = 0.5 * L;
    const nStern = Math.max(1, P.nStern), nBow = Math.max(1, P.nBow);
    const z0 = T * (1 - P.transomImm);
    const q = 1.6;

    /* ---- Các hàm hình dạng theo chiều dọc ---- */
    function sheerZ(x) {
      if (x < xm) { const s = 1 - x / xm; return D + P.sheerAft * s * s; }
      const s = (x - xm) / (Loa - xm); return D + P.sheerFwd * s * s;
    }
    const zHead = sheerZ(Loa);
    const H = zHead - T;

    function wlFrac(x) {            // nửa rộng ĐNTK / (B/2)
      if (x >= L) return 0;
      const xi = x / L;
      if (xi < P.pmbAft) {
        const s = xi / P.pmbAft;
        return P.transom + (1 - P.transom) * (1 - Math.pow(1 - s, P.aftExp));
      }
      if (xi > P.pmbFwd) {
        const s = clamp((xi - P.pmbFwd) / (1 - P.pmbFwd), 0, 1);
        return 1 - Math.pow(s, pf);
      }
      return 1;
    }
    function deckFrac(x) {          // nửa rộng mép boong / (B/2)
      const xa = P.pmbAft * L, xf = P.pmbFwd * L;
      const rt = Math.min(1, P.transom + 0.15);
      let base = 1;
      if (x < xa) {
        const s = x / xa;
        base = rt + (1 - rt) * (1 - Math.pow(1 - s, P.aftExp));
      } else if (x > xf) {
        const s = clamp((x - xf) / (Loa - xf), 0, 1);
        base = 1 - Math.pow(s, pfd);
      }
      return Math.max(0, base) * (1 + flareK);
    }
    function keelZ(x) {             // đường sống (ki – sống đuôi – sống mũi)
      if (x > L) {
        const u = clamp((x - L) / oh, 0, 1);
        return T + H * Math.pow(u, 1 / q);
      }
      const xi = x / L;
      if (xi < P.keelRiseEnd) { const s = 1 - xi / P.keelRiseEnd; return z0 * s * s; }
      if (xi > P.forefootStart) {
        const s = (xi - P.forefootStart) / (1 - P.forefootStart);
        return T * Math.pow(clamp(s, 0, 1), P.forefootExp);
      }
      return 0;
    }
    function nSec(x) {              // số mũ dạng sườn (1 = V ... lớn = U)
      if (x >= L) return nBow;
      const xi = x / L;
      const lm = Math.log(nMid);
      if (xi < P.pmbAft) {
        const w = smooth(xi / P.pmbAft);
        return Math.exp((1 - w) * Math.log(nStern) + w * lm);
      }
      if (xi > P.pmbFwd) {
        const w = smooth((xi - P.pmbFwd) / (1 - P.pmbFwd));
        return Math.exp((1 - w) * lm + w * Math.log(nBow));
      }
      return nMid;
    }
    const topExp = n => 1 + 0.4 * clamp((n - 1) / 1.5, 0, 1);

    /* Thông tin một mặt cắt ngang tại x */
    function secInfo(x) {
      const n = nSec(x);
      return { zk: keelZ(x), zs: sheerZ(x), b: hb * wlFrac(x), bd: hb * deckFrac(x), n, e: topExp(n) };
    }

    /* y = f(x, z): nửa chiều rộng vỏ tại độ cao z, null nếu ngoài vỏ */
    function halfBreadth(x, z, S) {
      if (x < -1e-9 || x > Loa + 1e-9) return null;
      S = S || secInfo(x);
      if (z < S.zk - 1e-9 || z > S.zs + 1e-9) return null;
      if (S.zk < T) {
        if (z <= T) {
          const eta = clamp((z - S.zk) / (T - S.zk), 0, 1);
          return S.b * (1 - Math.pow(1 - eta, S.n));
        }
        const t = clamp((z - T) / (S.zs - T), 0, 1);
        return S.b + (S.bd - S.b) * Math.pow(t, S.e);
      }
      const t = clamp((z - S.zk) / Math.max(1e-9, S.zs - S.zk), 0, 1);
      return S.bd * Math.pow(t, S.e);
    }
    /* z = g(x, y): độ cao của cắt dọc y = c tại x (nghịch đảo của f) */
    function heightAt(x, c, S) {
      if (x < -1e-9 || x > Loa + 1e-9) return null;
      S = S || secInfo(x);
      if (c > S.bd + 1e-9 || S.bd <= 0) return null;
      if (S.zk < T) {
        if (c <= S.b) {
          if (S.b <= 0) return S.zk;
          const eta = 1 - Math.pow(Math.max(0, 1 - c / S.b), 1 / S.n);
          return S.zk + eta * (T - S.zk);
        }
        const t = Math.pow((c - S.b) / Math.max(1e-9, S.bd - S.b), 1 / S.e);
        return T + t * (S.zs - T);
      }
      const t = Math.pow(c / S.bd, 1 / S.e);
      return S.zk + t * (S.zs - S.zk);
    }

    /* Đường cong một mặt cắt ngang (y, z) từ ki lên mép boong */
    function sectionCurve(x, nb = 40, na = 16) {
      const S = secInfo(x);
      const pts = [];
      if (S.zk < T) {
        for (let i = 0; i < nb; i++) {
          const eta = 0.5 * (1 - Math.cos(Math.PI * i / nb));
          const z = S.zk + eta * (T - S.zk);
          pts.push({ y: halfBreadth(x, z, S), z });
        }
        for (let i = 0; i <= na; i++) {
          const z = T + (S.zs - T) * i / na;
          pts.push({ y: halfBreadth(x, z, S), z });
        }
      } else {
        const m = nb + na;
        for (let i = 0; i <= m; i++) {
          const z = S.zk + (S.zs - S.zk) * i / m;
          pts.push({ y: halfBreadth(x, z, S), z });
        }
      }
      return pts;
    }

    /* Tìm x mà keelZ(x) = z trên đoạn [a, b] (keelZ đơn điệu trên đoạn) */
    function solveKeel(z, a, b) {
      let fa = keelZ(a) - z;
      for (let it = 0; it < 60; it++) {
        const m = 0.5 * (a + b), fm = keelZ(m) - z;
        if ((fa <= 0) === (fm <= 0)) { a = m; fa = fm; } else b = m;
      }
      return 0.5 * (a + b);
    }
    /* Đầu sau và đầu trước của đường nước ở độ cao z */
    function wlEnds(z) {
      const xa = z >= z0 ? 0 : solveKeel(z, 0, P.keelRiseEnd * L);
      let xf;
      if (z <= T) xf = solveKeel(z, P.forefootStart * L, L);
      else xf = oh > 0 ? L + oh * Math.pow(clamp((z - T) / H, 0, 1), q) : L;
      return { xa, xf };
    }

    /* Đường nước ở độ cao z: [{x, y}] (gồm cả đoạn trên transom nếu có) */
    function waterlineCurve(z, n = 160) {
      const { xa, xf } = wlEnds(z);
      const pts = [];
      if (xa === 0 && z > z0) pts.push({ x: 0, y: 0 });
      for (let i = 0; i <= n; i++) {
        const u = 0.5 * (1 - Math.cos(Math.PI * i / n));
        const x = xa + (xf - xa) * u;
        let y = halfBreadth(x, Math.max(z, keelZ(x)));
        if (y == null) y = 0;
        if (i === n) y = 0;
        pts.push({ x, y });
      }
      return pts;
    }

    /* Cắt dọc y = c: danh sách các đoạn [{x, z}] (gồm đoạn đứng trên transom) */
    function buttockCurve(c, n = 320) {
      const segs = [];
      let cur = null;
      for (let i = 0; i <= n; i++) {
        const x = Loa * i / n;
        const z = heightAt(x, c);
        if (z == null) { if (cur) { segs.push(cur); cur = null; } continue; }
        if (!cur) {
          cur = [];
          if (i === 0) cur.push({ x: 0, z: sheerZ(0) });   // vết trên mặt transom
          else {
            // tinh chỉnh điểm cắt mép boong giữa x(i-1) và x(i)
            let a = Loa * (i - 1) / n, b = x;
            for (let it = 0; it < 40; it++) { const m = 0.5 * (a + b); if (heightAt(m, c) == null) a = m; else b = m; }
            cur.push({ x: b, z: sheerZ(b) });
          }
        }
        cur.push({ x, z });
        // điểm cuối phía trước
        if (i < n && heightAt(Loa * (i + 1) / n, c) == null) {
          let a = x, b = Loa * (i + 1) / n;
          for (let it = 0; it < 40; it++) { const m = 0.5 * (a + b); if (heightAt(m, c) == null) b = m; else a = m; }
          cur.push({ x: a, z: sheerZ(a) });
        }
      }
      if (cur) segs.push(cur);
      return segs;
    }

    /* ---- Lưới đường hình ---- */
    const stations = [];
    const stList = [];
    for (let i = 0; i <= 10; i++) stList.push(i);
    if (P.halfSt) stList.push(0.5, 1.5, 8.5, 9.5);
    stList.sort((a, b) => a - b);
    stList.forEach(i => {
      const x = i * L / 10;
      stations.push({
        num: i, x, label: i === 0.5 ? '½' : String(i).replace('.5', '½'),
        half: i % 1 !== 0, side: x < L / 2 - 1e-6 ? 'aft' : (x > L / 2 + 1e-6 ? 'fwd' : 'mid'),
        curve: sectionCurve(x)
      });
    });

    const dz = T / Math.max(1, Math.round(P.nWL));
    const wls = [];
    for (let j = 1; j * dz <= D - 0.02 + 1e-9; j++) {
      const z = j * dz;
      const isDWL = Math.abs(z - T) < 1e-6;
      wls.push({ num: j, z, label: isDWL ? 'ĐNTK' : 'ĐN' + j, isDWL, curve: waterlineCurve(z) });
    }
    const nBt = Math.max(1, Math.round(P.nBt));
    const bts = [];
    for (let k = 1; k <= nBt; k++) {
      const c = k * hb / (nBt + 1);
      bts.push({ num: k, c, label: 'CD' + k, segs: buttockCurve(c) });
    }

    /* ---- Đường bao: sống, mép boong, transom ---- */
    const keelPts = [], sheerPts = [], deckPts = [];
    const NK = 300;
    for (let i = 0; i <= NK; i++) {
      const x = Loa * i / NK;
      keelPts.push({ x, z: keelZ(x) });
      sheerPts.push({ x, z: sheerZ(x) });
      deckPts.push({ x, y: hb * deckFrac(x) });
    }
    // sống mũi trên ĐNTK: vẽ chính xác theo tham số z để đủ mịn
    const stemPts = [];
    for (let i = 0; i <= 60; i++) {
      const z = T + H * i / 60;
      stemPts.push({ x: oh > 0 ? L + oh * Math.pow(i / 60, q) : L, z });
    }
    const transomCurve = sectionCurve(0);

    /* ---- Thủy tĩnh tại ĐNTK, tàu không chúi ---- */
    const hydro = (function () {
      const N = 600, h = L / N;
      let V = 0, Mx = 0, Mz = 0, Aw = 0, Mxw = 0, IT = 0, Amax = 0;
      const sac = [];
      const sw = i => (i === 0 || i === N) ? 1 : (i % 2 ? 4 : 2);
      for (let i = 0; i <= N; i++) {
        const x = i * h, S = secInfo(x);
        let A = 0, Az = 0;
        if (S.zk < T) {
          // tích phân giải tích của y = b(1-(1-η)^n), z = zk + η(T-zk)
          const hz = T - S.zk, n = S.n;
          A = 2 * S.b * hz * n / (n + 1);
          Az = 2 * S.b * hz * (S.zk * n / (n + 1) + hz * (0.5 - 1 / ((n + 1) * (n + 2))));
        }
        const b = S.zk < T ? S.b : 0;
        sac.push({ x, A, b });
        Amax = Math.max(Amax, A);
        const w = sw(i);
        V += w * A; Mx += w * A * x; Mz += w * Az;
        Aw += w * 2 * b; Mxw += w * 2 * b * x; IT += w * (2 / 3) * b * b * b;
      }
      V *= h / 3; Mx *= h / 3; Mz *= h / 3; Aw *= h / 3; Mxw *= h / 3; IT *= h / 3;
      const LCB = Mx / V, LCF = Mxw / Aw;
      let IL = 0;
      for (let i = 0; i <= N; i++) {
        const x = i * h, b = sac[i].b;
        IL += sw(i) * 2 * b * (x - LCF) * (x - LCF);
      }
      IL *= h / 3;
      const KB = Mz / V, BM = IT / V, BML = IL / V;
      const Am = sac[Math.round(N / 2)].A;
      return {
        V, disp: 1.025 * V, Aw, LCB, LCF, KB, BM, KM: KB + BM, BML,
        Cb: V / (L * B * T), Cm: Am / (B * T), Cp: V / (Amax * L), Cwp: Aw / (L * B),
        lcbPct: (LCB - L / 2) / L * 100, sac
      };
    })();

    /* ---- Bảng tọa độ (offset table) ---- */
    const offsets = {
      half: wls.map(w => stations.map(s => halfBreadth(s.x, w.z))),
      deck: stations.map(s => hb * deckFrac(s.x)),
      sheer: stations.map(s => sheerZ(s.x)),
      keel: stations.map(s => keelZ(s.x)),
      bt: bts.map(b => stations.map(s => heightAt(s.x, b.c))),
      wlEnds: wls.map(w => wlEnds(w.z))
    };

    const zTop = Math.max(sheerZ(0), zHead, D);
    const Bd = hb * (1 + flareK);   // nửa rộng lớn nhất ở mép boong

    return {
      P, L, B, T, D, hb, Loa, oh, zTop, Bd, z0, warnings,
      stations, wls, bts, keelPts, sheerPts, deckPts, stemPts, transomCurve,
      hydro, offsets,
      fn: { halfBreadth, heightAt, keelZ, sheerZ, secInfo, sectionCurve, wlEnds,
            deckY: x => hb * deckFrac(x), wlY: x => hb * wlFrac(x) }
    };
  }

  return { PRESETS, SPEC, build };
})();
