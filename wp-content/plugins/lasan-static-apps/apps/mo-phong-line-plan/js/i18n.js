/* ==========================================================================
   i18n.js — Song ngữ Việt / Anh.
     • Văn bản tĩnh trong HTML: thuộc tính data-en (nội dung), data-en-title,
       data-en-aria, data-en-ph. Bản tiếng Việt lấy từ chính HTML.
     • Văn bản trong JS: I18N.tr('chuỗi tiếng Việt') tra từ điển D;
       I18N.L(vi, en) cho chuỗi có tham số; I18N.lbl('ĐN2') đổi ký hiệu đường.
   ========================================================================== */
'use strict';
const I18N = (() => {
  let lang = 'vi';
  try { lang = JSON.parse(localStorage.getItem('lines-plan.lang')) || 'vi'; } catch (e) { /* bỏ qua */ }
  if (lang !== 'en') lang = 'vi';
  const subs = [];

  const D = {
    // bản vẽ 2D
    'HÌNH CHIẾU ĐỨNG': 'PROFILE', 'HÌNH CHIẾU BẰNG': 'HALF-BREADTH PLAN', 'HÌNH CHIẾU CẠNH': 'BODY PLAN',
    'cắt dọc hiện hình dạng thật': 'buttocks in true shape', 'đường nước hiện hình dạng thật': 'waterlines in true shape',
    'sườn hiện hình dạng thật': 'stations in true shape', 'đường dóng 45°': '45° transfer line',
    'ĐCB': 'BL', 'ĐT': 'CL', '← ĐUÔI': '← AFT', 'MŨI →': 'FWD →',
    'BẢN VẼ ĐƯỜNG HÌNH': 'LINES PLAN', 'Tàu': 'Vessel', 'Tùy chỉnh': 'Custom',
    'Lượng chiếm nước Δ': 'Displacement Δ', 'Tỉ lệ trên màn hình': 'Screen scale',
    'Hình chiếu cạnh': 'Body plan', 'Hình chiếu bằng': 'Half-breadth plan', 'Hình chiếu đứng': 'Profile',
    'phía đuôi': 'aft half', 'phía mũi': 'forward half',
    // 3D
    'Mặt phẳng đối xứng (ĐT)': 'Centreplane (CL)', 'Mặt phẳng cơ bản (ĐCB)': 'Base plane (BL)',
    'Mặt phẳng sườn giữa': 'Midship plane', 'MŨI': 'BOW', 'ĐUÔI': 'STERN', 'Sườn': 'Stn',
    'Mép boong': 'Deck edge', 'Đường sống': 'Keel line',
    // mẫu tàu & thông số
    'Tàu cá vỏ thép 24 m': 'Steel fishing vessel 24 m', 'Tàu kéo / dịch vụ 30 m': 'Tug / workboat 30 m',
    'Tàu hàng ven biển 60 m': 'Coastal cargo ship 60 m', 'Xuồng công tác 12 m (sườn chữ V)': 'Work launch 12 m (V sections)',
    '(đã chỉnh)': '(modified)',
    'Kích thước chính': 'Main dimensions', 'Hình dáng thân tàu': 'Hull form', 'Lưới đường hình': 'Lines grid',
    'Chiều dài giữa hai đường vuông góc Lpp': 'Length between perpendiculars Lpp',
    'Chiều rộng thiết kế B': 'Moulded breadth B', 'Chiều chìm thiết kế T': 'Design draught T',
    'Chiều cao mạn D': 'Moulded depth D', 'Độ béo sườn giữa Cm': 'Midship coefficient Cm',
    'Đầu sau đoạn thân ống (x/L)': 'Parallel body, aft end (x/L)', 'Đầu trước đoạn thân ống (x/L)': 'Parallel body, fwd end (x/L)',
    'Nửa góc vào nước ở mũi iE': 'Half angle of entrance iE', 'Dạng sườn mũi (1 = V, lớn = U)': 'Bow section shape (1 = V, high = U)',
    'Dạng sườn đuôi (1 = V, lớn = U)': 'Stern section shape (1 = V, high = U)',
    'Chiều rộng transom / B tại ĐNTK': 'Transom breadth / B at DWL', 'Độ ngập transom / T': 'Transom immersion / T',
    'Điểm bắt đầu nâng sống đuôi (x/L)': 'Keel rise start, aft (x/L)', 'Điểm bắt đầu nâng sống mũi (x/L)': 'Forefoot start (x/L)',
    'Góc loe mạn trên ĐNTK': 'Flare angle above DWL', 'Độ cong dọc boong ở đuôi': 'Sheer at stern',
    'Độ cong dọc boong ở mũi': 'Sheer at bow', 'Độ nghiêng sống mũi (nhô ra trước FP)': 'Stem rake (overhang forward of FP)',
    'Số khoảng đường nước dưới ĐNTK': 'Waterline spacings below DWL', 'Số mặt cắt dọc': 'Number of buttocks',
    'Cm nhỏ → sườn chữ V; Cm lớn → sườn chữ U, đáy bằng.': 'Low Cm → V sections; high Cm → U sections with a flat bottom.',
    'Góc giữa ĐNTK và mặt phẳng đối xứng tại sống mũi.': 'Angle between the DWL and the centreplane at the stem.',
    'Chiều cao mạn D phải lớn hơn chiều chìm T – đã tự hiệu chỉnh.': 'Depth D must exceed draught T – corrected automatically.'
  };

  const tr = s => (lang === 'en' && D[s] != null) ? D[s] : s;
  const L = (vi, en) => lang === 'en' ? en : vi;
  // ký hiệu đường: ĐNTK → DWL, ĐN2 → WL2, CD1 → BT1
  const lbl = s => {
    if (lang !== 'en' || s == null) return s;
    return String(s).replace(/^ĐNTK$/, 'DWL').replace(/^ĐN(\d+)$/, 'WL$1').replace(/^CD(\d+)$/, 'BT$1');
  };
  // số: tiếng Việt dùng dấu phẩy thập phân
  const num = (v, d = 2) => (v == null || isNaN(v)) ? '—' : (lang === 'en' ? v.toFixed(d) : v.toFixed(d).replace('.', ','));

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-en]').forEach(el => {
      if (el.dataset.vi == null) el.dataset.vi = el.innerHTML;
      el.innerHTML = lang === 'en' ? el.dataset.en : el.dataset.vi;
    });
    [['title', 'enTitle', 'viTitle'], ['aria-label', 'enAria', 'viAria'], ['placeholder', 'enPh', 'viPh']].forEach(([attr, en, vi]) => {
      root.querySelectorAll(`[data-${en.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}]`).forEach(el => {
        if (el.dataset[vi] == null) el.dataset[vi] = el.getAttribute(attr) || '';
        el.setAttribute(attr, lang === 'en' ? el.dataset[en] : el.dataset[vi]);
      });
    });
    root.querySelectorAll('[lang-only]').forEach(el => { el.hidden = el.getAttribute('lang-only') !== lang; });
  }
  function set(l) {
    lang = l === 'en' ? 'en' : 'vi';
    try { localStorage.setItem('lines-plan.lang', JSON.stringify(lang)); } catch (e) { /* bỏ qua */ }
    apply();
    subs.forEach(f => f(lang));
  }
  return { get lang() { return lang; }, tr, L, lbl, num, apply, set, onChange: f => subs.push(f) };
})();
