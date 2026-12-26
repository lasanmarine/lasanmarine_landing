/* ==========================================================================
   app.js — Điều khiển giao diện v2: thanh công cụ bật/tắt từng vùng,
   cột thông số ẩn được, vùng 2D / 3D / bảng tọa độ thu gọn – ẩn – phóng to,
   song ngữ Việt/Anh; liên kết bản vẽ 2D, mô hình 3D, bảng tọa độ,
   phần lý thuyết và bài kiểm tra.
   ========================================================================== */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('lines-plan.' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('lines-plan.' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  };
  // Khung cùng tên miền (trang công cụ trên lasanmarine.com) vẫn tải file được; chỉ ẩn nút tải khi bị nhúng từ tên miền khác.
  const inFrame = (() => { try { return window.self !== window.top && !window.top.document; } catch (e) { return true; } })();
  if (inFrame) $$('.local-only').forEach(e => { e.hidden = true; });

  const tr = I18N.tr, L = I18N.L, lbl = I18N.lbl;
  const nf = (v, d = 2) => I18N.num(v, d);
  const narrow = () => window.matchMedia('(max-width: 760px)').matches;
  const HINT2D = () => L('Nhấp vào một đường để chọn · lăn chuột để phóng to · kéo để di chuyển · nhấp đúp để xem toàn bộ',
    'Click a line to select it · scroll to zoom · drag to pan · double-click to fit');

  /* ---------------- trạng thái ---------------- */
  const S = {
    presetKey: 'fishing', P: null, model: null, modified: false,
    fam: 'st', sel: null, point: null,
    opts2d: { showSt: true, showWl: true, showBt: true, grid: true, guides: true, labels: true },
    unit: 'mm', playTimer: null, page: null,
    lay: { params: false, p2d: 'open', p3d: 'open', ptable: 'hidden', max: null, selOpen: true, info: false, ltab: '3d' }
  };
  const saved = store.get('state');
  if (saved && saved.P && HullModel.PRESETS[saved.presetKey]) {
    S.presetKey = saved.presetKey;
    S.P = Object.assign({}, HullModel.PRESETS[saved.presetKey], saved.P, { name: HullModel.PRESETS[saved.presetKey].name });
    S.modified = !!saved.modified;
  } else S.P = Object.assign({}, HullModel.PRESETS.fishing);
  const savedLay = store.get('layout');
  if (savedLay) Object.assign(S.lay, savedLay);
  S.lay.max = null;
  if (store.get('unit') === 'm') S.unit = 'm';
  const presetName = () => tr(HullModel.PRESETS[S.presetKey].name) + (S.modified ? ' ' + tr('(đã chỉnh)') : '');

  /* ---------------- giao diện sáng / tối ---------------- */
  const savedTheme = store.get('theme');
  if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
  $('#theme-btn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const nxt = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nxt);
    store.set('theme', nxt);
    refreshColors();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshColors);
  function refreshColors() { sheet.draw(); quizSheet.draw(); if (S.model) { view3d.setModel(S.model); view3d.setSelection(S.sel, S.point); } }

  /* ---------------- thành phần chính ---------------- */
  const sheet = new LinesSheet($('#sheet'), {
    onSelect: sel => { stopPlay(); if (sel) { S.fam = sel.type; setSel(sel); } else setSel(null); },
    onHover: t => { $('#status').textContent = t || HINT2D(); },
    describe: sel => describe(sel)
  });
  const view3d = new Hull3D($('#view3d'));
  const quizSheet = new LinesSheet($('#quiz-sheet'), { noHover: true });

  // hiển thị tỉ lệ phóng so với "xem toàn bộ"
  const draw0 = sheet.draw.bind(sheet);
  sheet.draw = () => { draw0(); updateZoom(); };
  function updateZoom() {
    const lay = sheet.lay; if (!lay) return;
    const b = lay.bounds.all;
    const s0 = Math.min((sheet.W - 48) / (b[2] - b[0]), (sheet.H - 48) / (b[3] - b[1]));
    $('#zoom-fit').textContent = Math.round(100 * sheet.view.s / Math.max(0.5, s0)) + '%';
  }
  function fit2d(name) {
    sheet.fit(name);
    $$('[data-fit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fit === name)));
  }
  $$('[data-fit]').forEach(b => b.addEventListener('click', () => fit2d(b.dataset.fit)));
  $('#zoom-in').addEventListener('click', () => sheet.zoomAt(sheet.W / 2, sheet.H / 2, 1.25));
  $('#zoom-out').addEventListener('click', () => sheet.zoomAt(sheet.W / 2, sheet.H / 2, 0.8));
  $('#zoom-fit').addEventListener('click', () => fit2d('all'));

  /* ======================================================================
     BỐ CỤC: cột thông số, các vùng, trang lý thuyết / kiểm tra
     ====================================================================== */
  const PANELS = ['p2d', 'p3d', 'ptable'];
  function applyLayout() {
    const lay = S.lay, page = S.page;
    // cột thông số
    $('#params-panel').hidden = !lay.params;
    $('#scrim').hidden = !(lay.params && narrow());
    $('[data-toggle="params"]').setAttribute('aria-pressed', String(lay.params));
    // các vùng
    if (lay.max && lay[lay.max] !== 'open') lay.max = null;
    PANELS.forEach(id => {
      const el = $('#' + id), st = lay[id];
      el.hidden = !!page || st === 'hidden';
      el.dataset.state = st === 'collapsed' ? 'collapsed' : 'open';
      el.querySelector('.ph-collapse').setAttribute('aria-expanded', String(st !== 'collapsed'));
      if (lay.max === id) el.dataset.maxed = ''; else delete el.dataset.maxed;
      $(`[data-toggle="${id}"]`).setAttribute('aria-pressed', String(!page && st !== 'hidden'));
    });
    if (lay.max && !page) $('#work').dataset.max = lay.max; else delete $('#work').dataset.max;
    // trang
    $('#page-theory').hidden = page !== 'theory';
    $('#page-quiz').hidden = page !== 'quiz';
    $$('[data-page]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.page === page)));
    $('#empty').hidden = !!page || PANELS.some(id => lay[id] !== 'hidden');
    // nhóm chọn đường
    $('#selgroup').dataset.open = String(lay.selOpen);
    $('#sel-toggle').setAttribute('aria-expanded', String(lay.selOpen));
    $('#info-btn').setAttribute('aria-pressed', String(lay.info));
    updateSelCard();
    store.set('layout', Object.assign({}, lay, { max: null }));
  }
  function updateSelCard() {
    const vis = (id) => S.lay[id] === 'open' && (!S.lay.max || S.lay.max === id);
    $('#sel-card').hidden = !(S.lay.info && S.sel && !S.page && (vis('p2d') || vis('p3d')));
  }
  function showOnly(list) {
    S.page = null; S.lay.max = null;
    PANELS.forEach(id => { S.lay[id] = list.includes(id) ? 'open' : 'hidden'; });
    if (narrow()) S.lay.params = false;
    applyLayout();
  }
  function openPage(p) {
    S.page = S.page === p ? null : p;
    if (narrow()) S.lay.params = false;
    applyLayout();
    if (S.page === 'quiz') { quizSheet.setModel(S.model); if (!quiz.cur) quiz.next(); else quiz.show(); }
    setHash();
  }

  $$('[data-toggle]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.toggle;
    if (k === 'params') { S.lay.params = !S.lay.params; applyLayout(); return; }
    if (S.page) { S.page = null; if (S.lay[k] === 'hidden') S.lay[k] = 'open'; }
    else {
      S.lay[k] = S.lay[k] === 'hidden' ? 'open' : 'hidden';
      if (S.lay[k] === 'open' && S.lay.max) S.lay.max = null;
    }
    applyLayout(); setHash();
  }));
  $('#params-close').addEventListener('click', () => { S.lay.params = false; applyLayout(); });
  $('#scrim').addEventListener('click', () => { S.lay.params = false; applyLayout(); });
  $$('[data-page]').forEach(b => b.addEventListener('click', () => openPage(b.dataset.page)));
  $$('[data-close-page]').forEach(b => b.addEventListener('click', () => { S.page = null; applyLayout(); setHash(); }));
  $('#empty-reset').addEventListener('click', () => showOnly(['p2d', 'p3d']));

  PANELS.forEach(id => {
    const el = $('#' + id);
    el.querySelector('.ph-collapse').addEventListener('click', e => {
      e.stopPropagation();
      S.lay[id] = S.lay[id] === 'collapsed' ? 'open' : 'collapsed';
      if (S.lay.max === id) S.lay.max = null;
      applyLayout();
    });
    el.querySelector('.ph').addEventListener('click', e => {
      if (S.lay[id] !== 'collapsed') return;
      if (e.target.closest('button') && !e.target.closest('.ph-open')) return;
      S.lay[id] = 'open'; applyLayout();
    });
    el.querySelector('.ph-hide').addEventListener('click', e => { e.stopPropagation(); S.lay[id] = 'hidden'; applyLayout(); setHash(); });
    el.querySelector('.ph-max').addEventListener('click', e => { e.stopPropagation(); S.lay.max = S.lay.max === id ? null : id; applyLayout(); });
  });
  $('#sel-toggle').addEventListener('click', () => { S.lay.selOpen = !S.lay.selOpen; applyLayout(); });
  $('#info-btn').addEventListener('click', () => { S.lay.info = !S.lay.info; applyLayout(); });
  $('#sel-card-close').addEventListener('click', () => { S.lay.info = false; applyLayout(); });

  /* ---------------- menu thả xuống (lớp hiển thị, xuất) ---------------- */
  function placePop(btn, pop, right) {
    const r = btn.getBoundingClientRect();
    pop.style.top = (r.bottom + 6) + 'px';
    const w = pop.offsetWidth, vw = document.documentElement.clientWidth;
    let x = right ? r.right - w : r.left;
    x = Math.max(8, Math.min(vw - w - 8, x));
    pop.style.left = x + 'px';
  }
  const DROPS = [['#layers-btn', '#layers-pop', false], ['#export-btn', '#export-pop', true]];
  function closePops(except) {
    DROPS.forEach(([b, p]) => { if (p !== except) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
  }
  DROPS.forEach(([b, p, right]) => {
    $(b).addEventListener('click', e => {
      e.stopPropagation();
      const pop = $(p), open = pop.hidden;
      closePops(p);
      pop.hidden = !open; $(b).setAttribute('aria-expanded', String(open));
      if (open) placePop($(b), pop, right);
    });
    $(p).addEventListener('click', e => e.stopPropagation());
  });
  document.addEventListener('click', () => closePops());
  window.addEventListener('resize', () => { closePops(); applyLayout(); });
  $('.toolbar').addEventListener('scroll', () => closePops());
  $$('#export-pop button').forEach(b => b.addEventListener('click', () => closePops()));

  function setLtab(t) {
    S.lay.ltab = t;
    $$('[data-ltab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ltab === t)));
    $$('[data-lpane]').forEach(p => { p.hidden = p.dataset.lpane !== t; });
    store.set('layout', Object.assign({}, S.lay, { max: null }));
  }
  $$('[data-ltab]').forEach(b => b.addEventListener('click', () => setLtab(b.dataset.ltab)));

  /* ======================================================================
     MẪU TÀU & THÔNG SỐ
     ====================================================================== */
  const preset = $('#preset');
  function fillPresets() {
    preset.innerHTML = Object.entries(HullModel.PRESETS)
      .map(([k, p]) => `<option value="${k}">${tr(p.name)}</option>`).join('');
    preset.value = S.presetKey;
  }
  preset.addEventListener('change', () => {
    S.presetKey = preset.value;
    S.P = Object.assign({}, HullModel.PRESETS[S.presetKey]);
    S.modified = false; S.point = null;
    syncInputs(); rebuild(true);
  });
  $('#reset-btn').addEventListener('click', () => {
    S.P = Object.assign({}, HullModel.PRESETS[S.presetKey]);
    S.modified = false; S.point = null;
    syncInputs(); rebuild(true);
  });

  // Chia nhóm "Hình dáng thân tàu" thành hai nhóm nhỏ cho dễ tìm
  const DECK_KEYS = ['sheerAft', 'sheerFwd', 'overhang', 'forefootStart', 'keelRiseEnd'];
  function paramGroups() {
    const out = [];
    HullModel.SPEC.forEach(g => {
      if (g.group === 'Hình dáng thân tàu') {
        out.push({ key: 'form', group: g.group, items: g.items.filter(i => !DECK_KEYS.includes(i.k)) });
        out.push({ key: 'deck', group: L('Boong & đường sống', 'Deck & keel profile'), raw: true, items: DECK_KEYS.map(k => g.items.find(i => i.k === k)).filter(Boolean) });
      } else out.push({ key: g.group === 'Kích thước chính' ? 'main' : 'grid', group: g.group, items: g.items });
    });
    return out;
  }
  const groupOpen = Object.assign({ hydro: false, main: true, form: true, deck: false, grid: false }, store.get('groups') || {});
  function buildParams() {
    const host = $('#params');
    host.querySelectorAll('details.group[data-g]').forEach(d => d.remove());
    paramGroups().forEach(g => {
      const d = document.createElement('details');
      d.className = 'group'; d.dataset.g = g.key; d.open = !!groupOpen[g.key];
      const cnt = g.key === 'grid' ? `<em class="cnt" id="grid-cnt"></em>` : `<em class="cnt">${g.items.length} ${L('thông số', 'parameters')}</em>`;
      d.innerHTML = `<summary><svg class="ic sm chev"><use href="#i-right"/></svg><span>${g.raw ? g.group : tr(g.group)}</span>${cnt}</summary>`;
      g.items.forEach(it => {
        const w = document.createElement('div');
        w.className = 'param';
        const id = 'p-' + it.k;
        w.innerHTML = `<label for="${id}">${tr(it.label)}</label>
          <span class="numbox"><input type="number" id="${id}" min="${it.min}" max="${it.max}" step="${it.step}">${it.unit ? `<i>${it.unit}</i>` : ''}</span>
          <input type="range" id="${id}-r" min="${it.min}" max="${it.max}" step="${it.step}" aria-label="${tr(it.label)}">
          ${it.hint ? `<span class="hint">${tr(it.hint)}</span>` : ''}`;
        d.appendChild(w);
        const num = w.querySelector('input[type=number]'), rng = w.querySelector('input[type=range]');
        const apply = v => {
          v = parseFloat(String(v).replace(',', '.')); if (isNaN(v)) return;
          v = Math.min(it.max, Math.max(it.min, v));
          S.P[it.k] = v; num.value = v; rng.value = v;
          S.modified = true;
          scheduleRebuild();
        };
        rng.addEventListener('input', () => apply(rng.value));
        num.addEventListener('change', () => apply(num.value));
      });
      if (g.key === 'grid') {
        const c = document.createElement('label');
        c.className = 'check';
        c.innerHTML = `<input type="checkbox" id="p-halfSt"> ${L('Thêm sườn phụ ½, 1½, 8½, 9½', 'Add half stations ½, 1½, 8½, 9½')}`;
        d.appendChild(c);
        c.querySelector('input').addEventListener('change', e => { S.P.halfSt = e.target.checked; S.modified = true; scheduleRebuild(); });
      }
      d.addEventListener('toggle', () => { groupOpen[g.key] = d.open; store.set('groups', groupOpen); });
      $('#params').appendChild(d);
    });
    const hd = $('#params details.group:not([data-g])');
    hd.open = !!groupOpen.hydro;
    if (!hd._bound) { hd._bound = true; hd.addEventListener('toggle', () => { groupOpen.hydro = hd.open; store.set('groups', groupOpen); }); }
    syncInputs();
  }
  function syncInputs() {
    HullModel.SPEC.forEach(g => g.items.forEach(it => {
      const n = $('#p-' + it.k), r = $('#p-' + it.k + '-r');
      if (n) n.value = S.P[it.k];
      if (r) r.value = S.P[it.k];
    }));
    const h = $('#p-halfSt'); if (h) h.checked = !!S.P.halfSt;
    preset.value = S.presetKey;
  }

  let rbPending = false;
  function scheduleRebuild() {
    if (rbPending) return;
    rbPending = true;
    requestAnimationFrame(() => { rbPending = false; rebuild(false); });
  }

  /* ---------------- dựng lại mô hình ---------------- */
  function rebuild(resetView) {
    const prevSel = S.sel ? describeKey(S.sel) : null;
    S.model = HullModel.build(S.P);
    const m = S.model;
    if (prevSel) S.sel = findByKey(prevSel);
    if (!S.sel && !S._init) { S.sel = findByKey({ type: 'st', num: 3 }); S._init = true; }
    if (S.point) S.point = null;
    if (resetView) sheet.userMoved = false;
    sheet.setModel(m);
    view3d.setModel(m);
    if (resetView) view3d.fitView();
    renderHydro();
    renderTable();
    updateSelUI();
    store.set('state', { presetKey: S.presetKey, P: S.P, modified: S.modified });
    if (quiz.cur && S.page === 'quiz') quizSheet.setModel(m);
  }
  function describeKey(sel) {
    const m = S.model; if (!m) return null;
    const it = familyArr(sel.type)[sel.idx]; return it ? { type: sel.type, num: it.num } : null;
  }
  function findByKey(k) {
    const arr = familyArr(k.type);
    let i = arr.findIndex(e => e.num === k.num);
    if (i < 0) i = Math.min(arr.length - 1, Math.max(0, Math.round(arr.length / 2)));
    return { type: k.type, idx: i };
  }

  function renderHydro() {
    const h = S.model.hydro, m = S.model;
    const cells = [
      [L('Thể tích chiếm nước V', 'Displaced volume V'), nf(h.V, 1) + ' m³'], [L('Lượng chiếm nước Δ', 'Displacement Δ'), nf(h.disp, 1) + ' t'],
      [L('Hệ số béo thể tích Cb', 'Block coefficient Cb'), nf(h.Cb, 3)], [L('Hệ số béo sườn giữa Cm', 'Midship coefficient Cm'), nf(h.Cm, 3)],
      [L('Hệ số béo lăng trụ Cp', 'Prismatic coefficient Cp'), nf(h.Cp, 3)], [L('Hệ số béo đường nước Cwp', 'Waterplane coefficient Cwp'), nf(h.Cwp, 3)],
      [L('Tâm nổi LCB (từ sườn giữa)', 'LCB (from midship)'), nf(h.lcbPct, 2) + ' %L'], [L('Diện tích đường nước Awp', 'Waterplane area Awp'), nf(h.Aw, 1) + ' m²'],
      [L('Tâm nổi KB', 'Centre of buoyancy KB'), nf(h.KB, 2) + ' m'], [L('Bán kính tâm nghiêng BM', 'Metacentric radius BM'), nf(h.BM, 2) + ' m'],
      [L('Chiều cao tâm nghiêng KM', 'Metacentre height KM'), nf(h.KM, 2) + ' m'], [L('Tỉ số L/B · B/T', 'Ratios L/B · B/T'), nf(m.L / m.B, 2) + ' · ' + nf(m.B / m.T, 2)]
    ];
    $('#hydro').innerHTML = cells.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    $('#warnings').innerHTML = m.warnings.map(w => `<p class="warn">⚠ ${w}</p>`).join('');
    const sb = [
      ['Δ', nf(h.disp, 1) + ' t'], ['V', nf(h.V, 1) + ' m³'], ['Cb', nf(h.Cb, 3)], ['Cm', nf(h.Cm, 3)], ['Cp', nf(h.Cp, 3)],
      ['Cwp', nf(h.Cwp, 3)], ['LCB', nf(h.lcbPct, 2) + ' %L'], ['KB', nf(h.KB, 2) + ' m'], ['BM', nf(h.BM, 2) + ' m'], ['KM', nf(h.KM, 2) + ' m']
    ];
    let html = sb.map(([a, b]) => `<span><i>${a}</i>${b}</span>`).join('');
    if (m.warnings.length) html = `<span class="warn-sb" title="${m.warnings.join('\n').replace(/"/g, '&quot;')}">⚠ ${m.warnings.length} ${L('cảnh báo', m.warnings.length > 1 ? 'warnings' : 'warning')}</span>` + html;
    $('#sb-hydro').innerHTML = html;
    const gc = $('#grid-cnt'); if (gc) gc.textContent = `${L('ĐN', 'WL')}: ${S.P.nWL} · ${L('CD', 'BT')}: ${S.P.nBt}`;
    $('#table-sub').textContent = `${presetName()} · ${L('đơn vị', 'unit')} ${S.unit}`;
  }

  /* ======================================================================
     CHỌN ĐƯỜNG
     ====================================================================== */
  const lineName = (type, it) => type === 'st' ? `${tr('Sườn')} ${it.label}` : lbl(it.label);
  function describe(sel) {
    const m = S.model; if (!m || !sel) return '';
    if (sel.type === 'st') { const s = m.stations[sel.idx]; return `${tr('Sườn')} ${s.label} (x = ${nf(s.x)} m)`; }
    if (sel.type === 'wl') { const w = m.wls[sel.idx]; return `${lbl(w.label)} (z = ${nf(w.z)} m)`; }
    const b = m.bts[sel.idx]; return `${lbl(b.label)} (y = ${nf(b.c)} m)`;
  }
  function setSel(sel) {
    S.sel = sel;
    if (sel) S.fam = sel.type;
    updateSelUI();
  }
  function familyArr(f) { const m = S.model; return f === 'st' ? m.stations : f === 'wl' ? m.wls : m.bts; }
  function updateSelUI() {
    $$('[data-fam]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fam === S.fam)));
    const arr = familyArr(S.fam);
    const mem = $('#member');
    mem.innerHTML = `<option value="" disabled>${L('— chọn —', '— select —')}</option>` +
      arr.map((e, i) => `<option value="${i}">${lineName(S.fam, e)}</option>`).join('');
    mem.value = S.sel && S.sel.type === S.fam ? String(S.sel.idx) : '';
    mem.style.borderColor = S.sel ? '' : 'var(--rule)';
    $('#sel-info').innerHTML = selInfo();
    sheet.setState({ sel: S.sel, point: S.point, opts: S.opts2d });
    view3d.setSelection(S.sel, S.point);
    highlightTable();
    updateStatusSel();
    updateSelCard();
  }
  function updateStatusSel() {
    const m = S.model, sel = S.sel;
    let h = '';
    if (sel) {
      const it = familyArr(sel.type)[sel.idx];
      const v = sel.type === 'st' ? `x = ${nf(it.x)} m` : sel.type === 'wl' ? `z = ${nf(it.z)} m` : `y = ${nf(it.c)} m`;
      h = `<i class="swatch sw-sel"></i><span>${lineName(sel.type, it)} · ${v}</span>`;
    } else h = `<span style="color:var(--muted)">${L('Chưa chọn đường', 'No line selected')}</span>`;
    if (S.point) {
      const p = S.point;
      h += `<span style="color:var(--muted)">→</span><span>P (${nf(p.x, 3)}; ${nf(p.y, 3)}; ${nf(p.z, 3)}) m</span>`;
    }
    $('#sb-sel').innerHTML = h;
  }
  function selInfo() {
    const m = S.model, sel = S.sel;
    let html = '';
    const g = S.opts2d.guides;
    if (!sel) html = L('Chưa chọn đường nào. Chọn họ đường và số hiệu trên thanh công cụ, hoặc nhấp trực tiếp vào một đường trên bản vẽ 2D.',
      'No line selected. Pick a family and a line on the toolbar, or click a line on the 2D drawing.');
    else if (sel.type === 'st') {
      const s = m.stations[sel.idx];
      const part = s.side === 'aft' ? L('phần đuôi (nửa trái hình chiếu cạnh)', 'the aft body (left half of the body plan)')
        : s.side === 'fwd' ? L('phần mũi (nửa phải hình chiếu cạnh)', 'the fore body (right half of the body plan)')
        : L('sườn giữa (vẽ ở cả hai nửa)', 'midship (drawn on both halves)');
      html = L(`<b>Sườn ${s.label}</b> là giao tuyến của vỏ tàu với mặt phẳng ngang thân <b>x = ${nf(s.x)} m</b>, thuộc ${part}. Hình dạng thật thấy trên <b>hình chiếu cạnh</b>; trên hình chiếu đứng và hình chiếu bằng nó chỉ là đoạn thẳng đứng.` +
        (g ? ' Các chấm cho thấy giao điểm với đường nước (dóng qua đường 45°) và với cắt dọc (dóng ngang).' : ''),
        `<b>Station ${s.label}</b> is the intersection of the hull with the transverse plane <b>x = ${nf(s.x)} m</b>, in ${part}. Its true shape is seen on the <b>body plan</b>; on the profile and the half-breadth plan it is only a vertical line.` +
        (g ? ' The dots show its intersections with the waterlines (transferred via the 45° line) and with the buttocks (projected horizontally).' : ''));
    } else if (sel.type === 'wl') {
      const w = m.wls[sel.idx];
      html = L(`<b>${w.label === 'ĐNTK' ? 'Đường nước thiết kế ĐNTK' : 'Đường nước ' + w.label}</b> là giao tuyến của vỏ tàu với mặt phẳng nằm ngang <b>z = ${nf(w.z)} m</b> song song mặt phẳng cơ bản. Hình dạng thật thấy trên <b>hình chiếu bằng</b>; trên hình chiếu đứng và hình chiếu cạnh nó là đoạn thẳng nằm ngang.` +
        (g ? ' Đường dóng đứng nối giao điểm với cắt dọc giữa hình chiếu bằng và hình chiếu đứng.' : ''),
        `<b>${w.label === 'ĐNTK' ? 'Design waterline DWL' : 'Waterline ' + lbl(w.label)}</b> is the intersection of the hull with the horizontal plane <b>z = ${nf(w.z)} m</b>, parallel to the base plane. Its true shape is seen on the <b>half-breadth plan</b>; on the profile and the body plan it is a horizontal line.` +
        (g ? ' Vertical projection lines link its intersections with the buttocks between the half-breadth plan and the profile.' : ''));
    } else {
      const b = m.bts[sel.idx];
      html = L(`<b>Cắt dọc ${b.label}</b> là giao tuyến của vỏ tàu với mặt phẳng <b>y = ${nf(b.c)} m</b> song song mặt phẳng đối xứng. Hình dạng thật thấy trên <b>hình chiếu đứng</b>; trên hình chiếu bằng nó là đoạn thẳng nằm ngang, trên hình chiếu cạnh là đoạn thẳng đứng.`,
        `<b>Buttock ${lbl(b.label)}</b> is the intersection of the hull with the plane <b>y = ${nf(b.c)} m</b>, parallel to the centreplane. Its true shape is seen on the <b>profile</b>; on the half-breadth plan it is a horizontal line and on the body plan a vertical line.`);
    }
    if (S.point) {
      const p = S.point;
      html += `<br><span class="tag">${L('Điểm P', 'Point P')}</span> ${p.desc}: x = ${nf(p.x, 3)} m, y = ${nf(p.y, 3)} m, z = ${nf(p.z, 3)} m. ` +
        L('P hiện ở (x, z) trên hình chiếu đứng, (x, y) trên hình chiếu bằng và (y, z) trên hình chiếu cạnh.',
          'P appears at (x, z) on the profile, (x, y) on the half-breadth plan and (y, z) on the body plan.');
    }
    return html;
  }

  $$('[data-fam]').forEach(b => b.addEventListener('click', () => {
    stopPlay();
    S.fam = b.dataset.fam;
    const arr = familyArr(S.fam);
    let idx = Math.floor(arr.length / 2);
    if (S.fam === 'st') idx = Math.max(0, arr.findIndex(s => s.num === 3));
    if (S.fam === 'wl') idx = Math.max(0, arr.findIndex(w => w.isDWL) - 1);
    setSel({ type: S.fam, idx });
  }));
  $('#member').addEventListener('change', e => { stopPlay(); setSel({ type: S.fam, idx: +e.target.value }); });
  const step = d => {
    const arr = familyArr(S.fam);
    let i = S.sel && S.sel.type === S.fam ? S.sel.idx + d : 0;
    i = (i + arr.length) % arr.length;
    setSel({ type: S.fam, idx: i });
  };
  $('#prev-btn').addEventListener('click', () => { stopPlay(); step(-1); });
  $('#next-btn').addEventListener('click', () => { stopPlay(); step(1); });
  $('#clear-btn').addEventListener('click', () => { stopPlay(); S.point = null; setSel(null); });
  $('#play-btn').addEventListener('click', () => {
    if (S.playTimer) { stopPlay(); return; }
    $('#play-btn').setAttribute('aria-pressed', 'true');
    S.playTimer = setInterval(() => step(1), 900);
  });
  function stopPlay() {
    if (!S.playTimer) return;
    clearInterval(S.playTimer); S.playTimer = null;
    $('#play-btn').setAttribute('aria-pressed', 'false');
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closePops();
      if (S.lay.params && narrow()) { S.lay.params = false; applyLayout(); }
      else if (S.lay.max) { S.lay.max = null; applyLayout(); }
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || S.page) return;
    if (e.key === 'ArrowRight') { stopPlay(); step(1); }
    if (e.key === 'ArrowLeft') { stopPlay(); step(-1); }
  });

  /* ---------------- lớp hiển thị 2D / 3D ---------------- */
  $$('[data-layer]').forEach(c => c.addEventListener('change', () => {
    S.opts2d[c.dataset.layer] = c.checked;
    $('#sel-info').innerHTML = selInfo();
    sheet.setState({ sel: S.sel, point: S.point, opts: S.opts2d });
  }));
  $$('[data-view]').forEach(b => b.addEventListener('click', () => setView3(b.dataset.view)));
  function setView3(v) {
    view3d.setView(v);
    $$('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.view === v)));
  }
  $$('[data-opt3]').forEach(c => c.addEventListener('change', () => view3d.setOption(c.dataset.opt3, c.checked)));
  function setOpt3(k, v) { const c = $(`[data-opt3="${k}"]`); c.checked = v; view3d.setOption(k, v); }
  function setLayer(k, v) { S.opts2d[k] = v; $(`[data-layer="${k}"]`).checked = v; }
  // chế độ hiển thị 3D: vỏ tàu / chỉ đường / điểm tọa độ
  function setMode3(md) {
    if (!['hull', 'lines', 'points'].includes(md)) md = 'hull';
    $$('[data-mode3]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode3 === md)));
    ['transparent', 'paint', 'deck'].forEach(k => { $(`[data-opt3="${k}"]`).disabled = md !== 'hull'; });
    $('[data-opt3="lines"]').disabled = md === 'lines';
    $('.legend3d .pt-hint').hidden = md !== 'points';
    view3d.setOption('mode', md);
    store.set('mode3', md);
  }
  $$('[data-mode3]').forEach(b => b.addEventListener('click', () => setMode3(b.dataset.mode3)));
  view3d.onPick = p => { stopPlay(); pickCell(p.kind, p.r, p.c); };

  /* ---------------- xuất ---------------- */
  const download = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); };
  $('#png-btn').addEventListener('click', () => download($('#sheet').toDataURL('image/png'), L('ban-ve-duong-hinh.png', 'lines-plan.png')));
  $('#png3d-btn').addEventListener('click', () => {
    if (!view3d.ok) return;
    view3d.render();
    download(view3d.renderer.domElement.toDataURL('image/png'), L('mo-hinh-3d.png', 'hull-3d.png'));
  });

  /* ======================================================================
     BẢNG TỌA ĐỘ
     ====================================================================== */
  function setUnit(u) {
    S.unit = u; store.set('unit', u);
    $$('[data-unit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === u)));
    renderTable(); renderHydro();
  }
  $$('[data-unit]').forEach(b => b.addEventListener('click', () => setUnit(b.dataset.unit)));
  function val(v) {
    if (v == null) return '—';
    return S.unit === 'mm' ? String(Math.round(v * 1000)) : nf(v, 3);
  }
  function renderTable() {
    const m = S.model, o = m.offsets, st = m.stations;
    const unit = S.unit;
    let h = `<table class="offsets"><thead><tr><th class="rowh">${tr('Sườn')} →</th>`;
    st.forEach((s, i) => { h += `<th data-col="${i}">${s.label}</th>`; });
    h += `<th class="end-h">${L('Đầu đuôi x', 'Aft end x')}</th><th class="end-h">${L('Đầu mũi x', 'Fwd end x')}</th></tr><tr><th class="rowh">${L('x từ AP (m)', 'x from AP (m)')}</th>`;
    st.forEach((s, i) => { h += `<th data-col="${i}">${nf(s.x, 2)}</th>`; });
    h += '<th></th><th></th></tr></thead><tbody>';
    const ncol = st.length + 3;
    h += `<tr class="grp"><th colspan="${ncol}"><span>${L('Nửa chiều rộng y', 'Half-breadth y')} (${unit}) — ${L('đo từ mặt phẳng đối xứng', 'from the centreplane')}</span></th></tr>`;
    h += `<tr data-row="deck"><th class="rowh">${tr('Mép boong')}</th>` + st.map((s, i) => cell(o.deck[i], 'deck', 0, i)).join('') + '<td class="na">—</td><td class="na">—</td></tr>';
    for (let j = m.wls.length - 1; j >= 0; j--) {
      const w = m.wls[j], e = o.wlEnds[j];
      h += `<tr data-row="wl${j}"><th class="rowh wl-h">${lbl(w.label)}<span class="sub">z = ${nf(w.z)}</span></th>` +
        st.map((s, i) => cell(o.half[j][i], 'wl', j, i)).join('') +
        `<td>${nf(e.xa, 3)}</td><td>${nf(e.xf, 3)}</td></tr>`;
    }
    h += `<tr class="grp"><th colspan="${ncol}"><span>${L('Chiều cao z', 'Height z')} (${unit}) — ${L('đo từ mặt phẳng cơ bản', 'from the base plane')}</span></th></tr>`;
    h += `<tr data-row="sheer"><th class="rowh">${tr('Mép boong')}</th>` + st.map((s, i) => cell(o.sheer[i], 'sheer', 0, i)).join('') + '<td class="na">—</td><td class="na">—</td></tr>';
    for (let k = m.bts.length - 1; k >= 0; k--) {
      const b = m.bts[k];
      h += `<tr data-row="bt${k}"><th class="rowh bt-h">${lbl(b.label)}<span class="sub">y = ${nf(b.c)}</span></th>` +
        st.map((s, i) => cell(o.bt[k][i], 'bt', k, i)).join('') + '<td class="na">—</td><td class="na">—</td></tr>';
    }
    h += `<tr data-row="keel"><th class="rowh">${L('Sống (ki)', 'Keel')}</th>` + st.map((s, i) => cell(o.keel[i], 'keel', 0, i)).join('') + '<td class="na">—</td><td class="na">—</td></tr>';
    h += '</tbody></table>';
    h += `<p class="table-note">${L('“Đầu đuôi x” và “Đầu mũi x”: vị trí (m, tính từ AP) nơi đường nước kết thúc ở đuôi (transom hoặc sống đuôi) và ở mũi (sống mũi). Ô “—”: đường đó không cắt sườn đó.',
      '“Aft end x” and “Fwd end x”: position (m from AP) where the waterline ends at the stern (transom or sternpost) and at the bow (stem). A “—” cell: the line does not cut that station.')}</p>`;
    $('#offset-table').innerHTML = h;
    highlightTable();
  }
  function cell(v, kind, r, c) {
    if (v == null) return `<td class="na" data-col="${c}">—</td>`;
    return `<td class="cell" data-kind="${kind}" data-r="${r}" data-c="${c}" data-col="${c}" tabindex="0">${val(v)}</td>`;
  }
  $('#offset-table').addEventListener('click', e => {
    const td = e.target.closest('td.cell'); if (!td) return;
    stopPlay(); pickCell(td.dataset.kind, +td.dataset.r, +td.dataset.c);
  });
  $('#offset-table').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const td = e.target.closest('td.cell'); if (!td) return;
    e.preventDefault(); pickCell(td.dataset.kind, +td.dataset.r, +td.dataset.c);
  });
  function pickCell(kind, r, c) {
    const m = S.model, s = m.stations[c], o = m.offsets, st = `${tr('Sườn')} ${s.label}`;
    let p;
    if (kind === 'wl') p = { x: s.x, y: o.half[r][c], z: m.wls[r].z, desc: L(`giao của ${st} và ${m.wls[r].label}`, `intersection of ${st} and ${lbl(m.wls[r].label)}`) };
    else if (kind === 'deck' || kind === 'sheer') p = { x: s.x, y: o.deck[c], z: o.sheer[c], desc: L(`mép boong tại ${st}`, `deck edge at ${st}`) };
    else if (kind === 'bt') p = { x: s.x, y: m.bts[r].c, z: o.bt[r][c], desc: L(`giao của ${st} và ${m.bts[r].label}`, `intersection of ${st} and ${lbl(m.bts[r].label)}`) };
    else p = { x: s.x, y: 0, z: o.keel[c], desc: L(`đường sống tại ${st}`, `keel line at ${st}`) };
    p.label = 'P'; p.kind = kind; p.r = r; p.c = c;
    S.point = p;
    if (kind === 'wl') { S.fam = 'wl'; S.sel = { type: 'wl', idx: r }; }
    else if (kind === 'bt') { S.fam = 'bt'; S.sel = { type: 'bt', idx: r }; }
    else { S.fam = 'st'; S.sel = { type: 'st', idx: c }; }
    updateSelUI();
  }
  function highlightTable() {
    const tb = $('#offset-table table'); if (!tb) return;
    tb.querySelectorAll('.hl, .on').forEach(e => e.classList.remove('hl', 'on'));
    const sel = S.sel;
    if (sel && sel.type === 'st') tb.querySelectorAll(`[data-col="${sel.idx}"]`).forEach(e => e.classList.add('hl'));
    if (sel && sel.type === 'wl') { const r = tb.querySelector(`tr[data-row="wl${sel.idx}"]`); r && r.classList.add('hl'); }
    if (sel && sel.type === 'bt') { const r = tb.querySelector(`tr[data-row="bt${sel.idx}"]`); r && r.classList.add('hl'); }
    if (S.point && S.point.kind) {
      const p = S.point;
      const td = tb.querySelector(`td.cell[data-kind="${p.kind}"][data-r="${p.r}"][data-c="${p.c}"]`);
      if (td) {
        td.classList.add('on');
        if (td.parentElement) td.parentElement.classList.add('hl');
        tb.querySelectorAll(`[data-col="${p.c}"]`).forEach(e => e.classList.add('hl'));
      }
    }
  }
  function csv() {
    const m = S.model, o = m.offsets, st = m.stations;
    const f = v => v == null ? '' : (S.unit === 'mm' ? Math.round(v * 1000) : v.toFixed(4));
    const rows = [];
    rows.push([L('Bảng tọa độ đường hình', 'Offset table'), presetName(), `Lpp=${m.L}`, `B=${m.B}`, `T=${m.T}`, `D=${m.D}`, L('đơn vị=', 'unit=') + S.unit]);
    rows.push([tr('Sườn'), ...st.map(s => s.label)]);
    rows.push([L('x từ AP (m)', 'x from AP (m)'), ...st.map(s => s.x.toFixed(3))]);
    rows.push([L('NỬA CHIỀU RỘNG', 'HALF-BREADTHS')]);
    rows.push([tr('Mép boong'), ...o.deck.map(f)]);
    for (let j = m.wls.length - 1; j >= 0; j--) rows.push([`${lbl(m.wls[j].label)} (z=${m.wls[j].z.toFixed(3)})`, ...o.half[j].map(f)]);
    rows.push([L('CHIỀU CAO', 'HEIGHTS')]);
    rows.push([tr('Mép boong'), ...o.sheer.map(f)]);
    for (let k = m.bts.length - 1; k >= 0; k--) rows.push([`${lbl(m.bts[k].label)} (y=${m.bts[k].c.toFixed(3)})`, ...o.bt[k].map(f)]);
    rows.push([tr('Đường sống'), ...o.keel.map(f)]);
    return rows.map(r => r.map(c => /[",;]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
  }
  function copyCsv(btn) {
    const lab = btn.querySelector('span') || btn, old = lab.innerHTML;
    const done = ok => { lab.textContent = ok ? L('Đã sao chép', 'Copied') : L('Không sao chép được', 'Copy failed'); setTimeout(() => { lab.innerHTML = old; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(csv()).then(() => done(true), () => done(false));
    else done(false);
  }
  $('#copy-csv').addEventListener('click', e => copyCsv(e.currentTarget));
  $('#copy-csv-menu').addEventListener('click', e => copyCsv($('#copy-csv')));
  const dlCsv = () => {
    const blob = new Blob(['﻿' + csv()], { type: 'text/csv;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    download(href, L('bang-toa-do-duong-hinh.csv', 'offset-table.csv'));
    setTimeout(() => URL.revokeObjectURL(href), 2000);
  };
  $('#dl-csv').addEventListener('click', dlCsv);
  $('#dl-csv2').addEventListener('click', dlCsv);

  /* ---------------- địa chỉ (hash) ---------------- */
  function setHash() {
    const h = S.page === 'theory' ? 'ly-thuyet' : S.page === 'quiz' ? 'kiem-tra' : '';
    try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* bỏ qua */ }
  }
  function fromHash() {
    const h = location.hash.slice(1);
    if (h === 'ly-thuyet') { S.page = 'theory'; }
    else if (h === 'kiem-tra') { S.page = 'quiz'; }
    else if (h === 'tong-quan') showOnly(['p2d', 'p3d']);
    else if (h === 'ban-ve-2d') showOnly(['p2d']);
    else if (h === 'mo-hinh-3d') showOnly(['p3d']);
    else if (h === 'bang-toa-do') showOnly(['p2d', 'ptable']);
    applyLayout();
    if (S.page === 'quiz') { quizSheet.setModel(S.model); if (!quiz.cur) quiz.next(); else quiz.show(); }
  }
  window.addEventListener('hashchange', fromHash);

  /* ---------------- liên kết từ phần lý thuyết ---------------- */
  $$('[data-demo]').forEach(b => b.addEventListener('click', () => {
    const d = b.dataset.demo;
    stopPlay(); S.point = null;
    if (d === 'planes') { showOnly(['p3d']); setOpt3('planes', true); setView3('persp'); setSel(S.sel); }
    else if (d === 'st') { showOnly(['p2d', 'p3d']); setSel(findByKey({ type: 'st', num: 2 })); }
    else if (d === 'wl') { showOnly(['p2d', 'p3d']); setSel(findByKey({ type: 'wl', num: 2 })); }
    else if (d === 'bt') { showOnly(['p2d', 'p3d']); setSel(findByKey({ type: 'bt', num: 1 })); }
    else if (d === 'views') { showOnly(['p2d', 'p3d']); setSel(findByKey({ type: 'st', num: 8 })); setView3('bow'); fit2d('body'); }
    else if (d === 'guides') { showOnly(['p2d']); setLayer('guides', true); setLayer('grid', true); setSel(findByKey({ type: 'wl', num: 2 })); fit2d('all'); }
    else if (d === 'table') { showOnly(['p2d', 'ptable']); }
    else if (d === 'points') { showOnly(['p3d']); setMode3('points'); setView3('persp'); setSel(findByKey({ type: 'st', num: 3 })); }
    setHash();
  }));

  /* ======================================================================
     KIỂM TRA KIẾN THỨC
     ====================================================================== */
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const BANK = [
    { q: ['Đường nước hiện hình dạng thật trên hình chiếu nào?', 'On which view does a waterline show its true shape?'],
      a: ['Hình chiếu bằng', 'Half-breadth plan'], w: [['Hình chiếu đứng', 'Hình chiếu cạnh', 'Cả ba hình chiếu'], ['Profile', 'Body plan', 'All three views']],
      e: ['Đường nước nằm trong mặt phẳng song song mặt phẳng cơ bản, nên khi nhìn từ trên xuống (hình chiếu bằng) ta thấy đúng hình dạng của nó.',
        'A waterline lies in a plane parallel to the base plane, so seen from above (half-breadth plan) it shows its true shape.'] },
    { q: ['Sườn lý thuyết hiện hình dạng thật trên hình chiếu nào?', 'On which view does a station show its true shape?'],
      a: ['Hình chiếu cạnh', 'Body plan'], w: [['Hình chiếu đứng', 'Hình chiếu bằng', 'Không hình chiếu nào'], ['Profile', 'Half-breadth plan', 'None of them']],
      e: ['Sườn nằm trong mặt phẳng ngang thân x = hằng số; nhìn dọc trục tàu (hình chiếu cạnh) sẽ thấy hình dạng thật.',
        'A station lies in the transverse plane x = constant; looking along the ship (body plan) shows its true shape.'] },
    { q: ['Cắt dọc là giao tuyến của vỏ tàu với mặt phẳng nào?', 'A buttock is the intersection of the hull with which plane?'],
      a: ['Mặt phẳng song song mặt phẳng đối xứng', 'A plane parallel to the centreplane'],
      w: [['Mặt phẳng song song mặt phẳng cơ bản', 'Mặt phẳng song song mặt phẳng sườn giữa', 'Mặt phẳng nghiêng 45° qua đường tâm'],
        ['A plane parallel to the base plane', 'A plane parallel to the midship plane', 'A plane inclined 45° through the centreline']],
      e: ['Cắt dọc (buttock) là y = hằng số, song song mặt phẳng đối xứng. Mặt phẳng nghiêng qua đường tâm cho ta đường chéo (diagonal).',
        'A buttock is y = constant, parallel to the centreplane. An inclined plane through the centreline gives a diagonal.'] },
    { q: ['Trong bảng tọa độ, nửa chiều rộng được đo từ đâu?', 'In the offset table, half-breadths are measured from where?'],
      a: ['Từ mặt phẳng đối xứng (đường tâm)', 'From the centreplane (centreline)'],
      w: [['Từ mặt phẳng cơ bản', 'Từ đường vuông góc đuôi AP', 'Từ mạn tàu vào trong'], ['From the base plane', 'From the aft perpendicular AP', 'From the ship side inwards']],
      e: ['Nửa chiều rộng y đo từ mặt phẳng đối xứng; chiều cao z đo từ mặt phẳng cơ bản; vị trí x đo từ AP.',
        'Half-breadth y is measured from the centreplane; height z from the base plane; position x from AP.'] },
    { q: ['Trên hình chiếu cạnh, nửa bên trái thường vẽ những gì?', 'On the body plan, what is usually drawn on the left half?'],
      a: ['Các sườn phần đuôi tàu', 'The aft stations'], w: [['Các sườn phần mũi tàu', 'Mạn trái của tàu', 'Các đường nước'], ['The forward stations', 'The port side of the ship', 'The waterlines']],
      e: ['Vì tàu đối xứng, hình chiếu cạnh tận dụng hai nửa: nửa trái cho sườn phần đuôi (S0–S5), nửa phải cho sườn phần mũi (S5–S10).',
        'Because the ship is symmetric, the body plan uses both halves: the left for the aft stations (0–5), the right for the forward stations (5–10).'] },
    { q: ['Vì sao hình chiếu bằng chỉ vẽ một nửa tàu?', 'Why is only half of the ship drawn on the half-breadth plan?'],
      a: ['Vì vỏ tàu đối xứng qua mặt phẳng dọc tâm', 'Because the hull is symmetric about the centreplane'],
      w: [['Vì nửa còn lại bị boong che khuất', 'Vì quy định khổ giấy', 'Vì nửa còn lại nằm dưới nước'], ['Because the deck hides the other half', 'Because of the paper size rules', 'Because the other half is under water']],
      e: ['Vỏ tàu đối xứng nên chỉ cần biểu diễn một nửa; nửa kia suy ra bằng phép đối xứng.',
        'The hull is symmetric, so one half is enough; the other half follows by symmetry.'] },
    { q: ['Để kiểm tra giao điểm của một đường nước và một cắt dọc, ta so sánh tọa độ nào giữa hai hình chiếu nào?', 'To check the intersection of a waterline and a buttock, which coordinate is compared between which two views?'],
      a: ['Tọa độ x trên hình chiếu bằng và hình chiếu đứng', 'x on the half-breadth plan and the profile'],
      w: [['Tọa độ y trên hình chiếu bằng và hình chiếu cạnh', 'Tọa độ z trên hình chiếu đứng và hình chiếu cạnh', 'Tọa độ x trên hình chiếu cạnh và hình chiếu bằng'],
        ['y on the half-breadth plan and the body plan', 'z on the profile and the body plan', 'x on the body plan and the half-breadth plan']],
      e: ['Điểm giao có y = c (của cắt dọc) và z = độ cao đường nước; tọa độ x còn lại phải trùng nhau trên hình chiếu bằng và hình chiếu đứng, nên dóng bằng đường thẳng đứng.',
        'The point has y = c (of the buttock) and z = the waterline height; the remaining x must agree on the half-breadth plan and the profile, so it is projected vertically.'] },
    { q: ['Hệ số béo thể tích Cb là tỉ số giữa hai đại lượng nào?', 'The block coefficient Cb is the ratio of which two quantities?'],
      a: ['Thể tích chiếm nước và tích L·B·T', 'Displaced volume and L·B·T'],
      w: [['Diện tích sườn giữa và tích B·T', 'Diện tích đường nước và tích L·B', 'Thể tích chiếm nước và tích Am·L'], ['Midship area and B·T', 'Waterplane area and L·B', 'Displaced volume and Am·L']],
      e: ['Cb = V / (L·B·T). Còn Cm = Am/(B·T), Cwp = Awp/(L·B), Cp = V/(Am·L).', 'Cb = V / (L·B·T). Also Cm = Am/(B·T), Cwp = Awp/(L·B), Cp = V/(Am·L).'] },
    { q: ['Vì sao thường thêm sườn phụ ½, 1½, 8½, 9½?', 'Why are half stations ½, 1½, 8½, 9½ often added?'],
      a: ['Vì hình dạng vỏ thay đổi nhanh ở hai đầu tàu', 'Because the hull shape changes quickly at the ends'],
      w: [['Vì đó là vị trí vách ngăn kín nước', 'Để tăng độ bền của tàu', 'Vì Lpp không chia hết cho 10'], ['Because watertight bulkheads are there', 'To increase hull strength', 'Because Lpp is not divisible by 10']],
      e: ['Ở mũi và đuôi, độ cong vỏ thay đổi nhanh; sườn phụ giúp mô tả chính xác hơn và làm trơn đường hình dễ hơn.',
        'At bow and stern the curvature changes quickly; half stations describe it better and make fairing easier.'] },
    { q: ['Trên hình chiếu đứng, đường nước được thể hiện như thế nào?', 'How does a waterline appear on the profile?'],
      a: ['Đoạn thẳng nằm ngang', 'A horizontal straight line'], w: [['Đường cong', 'Đoạn thẳng đứng', 'Không thấy được'], ['A curve', 'A vertical line', 'It is not visible']],
      e: ['Mặt phẳng đường nước vuông góc với mặt phẳng hình chiếu đứng, nên chiếu lên đó thành đoạn thẳng nằm ngang (vết của mặt phẳng).',
        'The waterplane is perpendicular to the profile plane, so it projects as a horizontal line (the trace of the plane).'] },
    { q: ['Mặt phẳng cơ bản là gì?', 'What is the base plane?'],
      a: ['Mặt phẳng nằm ngang qua mép dưới ki tại sườn giữa', 'The horizontal plane through the underside of the keel at midship'],
      w: [['Mặt phẳng đường nước thiết kế', 'Mặt phẳng boong chính', 'Mặt phẳng dọc tâm tàu'], ['The design waterplane', 'The main deck plane', 'The centreplane']],
      e: ['Mặt phẳng cơ bản là gốc đo chiều cao z; vết của nó trên hình chiếu đứng và cạnh là đường cơ bản (ĐCB).',
        'The base plane is the datum for heights z; its trace on the profile and body plan is the baseline (BL).'] },
    { q: ['Thợ phóng dạng dùng bảng tọa độ để làm gì trước tiên?', 'What does the loftsman use the offset table for first?'],
      a: ['Đặt điểm và vẽ lại đường hình tỉ lệ 1:1 trên sàn phóng dạng', 'To set out points and redraw the lines full size on the loft floor'],
      w: [['Tính lượng chiếm nước', 'Chọn máy chính', 'Tính sức bền dọc'], ['To compute displacement', 'To choose the main engine', 'To compute longitudinal strength']],
      e: ['Từ bảng tọa độ, thợ phóng dạng vẽ lại đường hình tỉ lệ thật, làm trơn, rồi lấy dưỡng sườn và số liệu hạ liệu.',
        'From the offsets the loftsman redraws the lines full size, fairs them, then takes frame templates and cutting data.'] }
  ];
  const li = () => I18N.lang === 'en' ? 1 : 0;

  const quiz = {
    score: 0, total: 0, cur: null, answered: false, bankOrder: shuffle(BANK.map((_, i) => i)), bankPos: 0,
    next() {
      const m = S.model;
      const kinds = ['identify', 'identify', 'index', 'point', 'cell', 'bank', 'bank'];
      const k = kinds[rnd(kinds.length)];
      this.cur = this['gen_' + k](m);
      this.answered = false;
      this.show();
    },
    gen_identify(m) {
      const fams = ['st', 'wl', 'bt'];
      const f = fams[rnd(3)];
      const arr = f === 'st' ? m.stations.filter(s => !s.half && s.num > 0 && s.num < 10) : f === 'wl' ? m.wls : m.bts;
      const item = arr[rnd(arr.length)];
      const idx = familyArr(f).indexOf(item);
      const names = { st: L('Sườn lý thuyết', 'Station'), wl: L('Đường nước', 'Waterline'), bt: L('Cắt dọc', 'Buttock') };
      const truth = { st: L('hình chiếu cạnh', 'the body plan'), wl: L('hình chiếu bằng', 'the half-breadth plan'), bt: L('hình chiếu đứng', 'the profile') };
      return {
        q: L('Đường tô đậm màu cam (đường cong trên một hình chiếu, đoạn thẳng nét đứt trên hai hình chiếu còn lại) thuộc họ đường nào?',
          'The bold orange line (a curve on one view, a dashed straight line on the other two) belongs to which family?'),
        options: shuffle([
          { t: names.st, ok: f === 'st' }, { t: names.wl, ok: f === 'wl' }, { t: names.bt, ok: f === 'bt' },
          { t: L('Đường chéo', 'Diagonal'), ok: false }
        ]),
        e: L(`Đó là ${names[f]} ${item.label}. Nó cong (hình dạng thật) trên ${truth[f]} và chỉ là đoạn thẳng trên hai hình chiếu còn lại.`,
          `It is ${names[f]} ${lbl(item.label)}. It is curved (true shape) on ${truth[f]} and only a straight line on the other two views.`),
        sheet: { sel: { type: f, idx }, point: null, opts: { mono: true, labels: false, grid: true, guides: false, titleBlock: false } }
      };
    },
    gen_index(m) {
      const cand = m.stations.filter(s => !s.half && s.num >= 1 && s.num <= 9);
      const item = cand[rnd(cand.length)];
      const idx = m.stations.indexOf(item);
      const wrong = shuffle(cand.filter(s => s !== item)).slice(0, 3);
      const st = tr('Sườn');
      const side = item.num < 5 ? L('thuộc phần đuôi nên vẽ ở nửa trái', 'is in the aft body, so it is drawn on the left half')
        : item.num > 5 ? L('thuộc phần mũi nên vẽ ở nửa phải', 'is in the fore body, so it is drawn on the right half')
        : L('giữa được vẽ ở cả hai nửa', 'is midship and drawn on both halves');
      return {
        q: L('Trên hình chiếu cạnh, đường cong tô đậm là sườn số mấy? (Gợi ý: dóng sang hình chiếu đứng để đọc số sườn.)',
          'On the body plan, which station is the bold curve? (Hint: project across to the profile to read the station number.)'),
        options: shuffle([{ t: st + ' ' + item.label, ok: true }, ...wrong.map(s => ({ t: st + ' ' + s.label, ok: false }))]),
        e: L(`Đó là sườn ${item.label} tại x = ${nf(item.x)} m. Vết của nó trên hình chiếu đứng và hình chiếu bằng là đoạn thẳng đứng đi qua số ${item.label}. Sườn ${side} hình chiếu cạnh.`,
          `It is station ${item.label} at x = ${nf(item.x)} m. Its trace on the profile and half-breadth plan is the vertical line through number ${item.label}. The station ${side} of the body plan.`),
        sheet: { sel: { type: 'st', idx }, point: null, opts: { labels: true, grid: true, guides: false, titleBlock: false } }
      };
    },
    gen_point(m) {
      const cand = [];
      m.stations.forEach((s, i) => {
        if (s.half || s.num < 1 || s.num > 9) return;
        m.wls.forEach((w, j) => { const y = m.offsets.half[j][i]; if (y != null && y > 0.05) cand.push({ i, j, y }); });
      });
      const c = cand[rnd(cand.length)];
      const s = m.stations[c.i], w = m.wls[c.j], st = tr('Sườn'), and = L('và', 'and');
      const pair = (a, b) => `${st} ${a.label} ${and} ${lbl(b.label)}`;
      const right = pair(s, w);
      const alt = shuffle([
        pair(m.stations[Math.min(m.stations.length - 1, c.i + 1)], w),
        pair(s, m.wls[c.j > 0 ? c.j - 1 : c.j + 1]),
        pair(m.stations[Math.max(0, c.i - 1)], m.wls[c.j < m.wls.length - 1 ? c.j + 1 : c.j - 1]),
        pair(s, m.bts[0])
      ]).filter(t => t !== right);
      return {
        q: L('Điểm P được đánh dấu trên cả ba hình chiếu. P là giao điểm của hai đường nào?', 'Point P is marked on all three views. P is the intersection of which two lines?'),
        options: shuffle([{ t: right, ok: true }, ...[...new Set(alt)].slice(0, 3).map(t => ({ t, ok: false }))]),
        e: L(`P nằm trên sườn ${s.label} (x = ${nf(s.x)} m) và ${w.label} (z = ${nf(w.z)} m), với nửa chiều rộng y = ${Math.round(c.y * 1000)} mm. Trên hình chiếu đứng đọc được x và z, trên hình chiếu bằng đọc x và y, trên hình chiếu cạnh đọc y và z.`,
          `P lies on station ${s.label} (x = ${nf(s.x)} m) and ${lbl(w.label)} (z = ${nf(w.z)} m), with half-breadth y = ${Math.round(c.y * 1000)} mm. The profile gives x and z, the half-breadth plan x and y, the body plan y and z.`),
        sheet: { sel: null, point: { x: s.x, y: c.y, z: w.z, label: 'P' }, opts: { labels: true, grid: true, guides: true, titleBlock: false } }
      };
    },
    gen_cell(m) {
      const ints = m.stations.map((s, i) => ({ s, i })).filter(o => !o.s.half);
      const cand = [];
      ints.forEach(({ s, i }) => m.wls.forEach((w, j) => { if (m.offsets.half[j][i] != null && s.num > 0 && s.num < 10) cand.push({ i, j }); }));
      const c = cand[rnd(cand.length)];
      const s = m.stations[c.i], w = m.wls[c.j], wl = lbl(w.label);
      let tbl = '<div class="wide"><table class="mini-table"><tr><th></th>' + ints.map(o => `<th>${o.s.label}</th>`).join('') + '</tr>';
      for (let j = m.wls.length - 1; j >= 0; j--) {
        tbl += `<tr><th>${lbl(m.wls[j].label)}</th>` + ints.map(o => {
          const v = m.offsets.half[j][o.i];
          const on = o.i === c.i && j === c.j;
          return `<td${on ? ' style="background:var(--c-sel);color:#1a0d00;font-weight:700"' : ''}>${v == null ? '—' : Math.round(v * 1000)}</td>`;
        }).join('') + '</tr>';
      }
      tbl += `</table></div><p style="margin:4px 0 0;font-size:11.5px;color:var(--muted)">${L('Trích bảng nửa chiều rộng (mm). Cột: số sườn; hàng: đường nước.', 'Extract of the half-breadth table (mm). Columns: stations; rows: waterlines.')}</p>`;
      const v = Math.round(m.offsets.half[c.j][c.i] * 1000);
      return {
        q: L(`Ô được tô màu trong trích đoạn bảng tọa độ (giá trị ${v}) cho biết điều gì?`, `What does the highlighted cell in the offset extract (value ${v}) tell you?`),
        extra: tbl,
        options: shuffle([
          { t: L(`Nửa chiều rộng của ${w.label} tại sườn ${s.label}, đo từ mặt phẳng đối xứng`, `Half-breadth of ${wl} at station ${s.label}, from the centreplane`), ok: true },
          { t: L(`Chiều cao của ${w.label} tại sườn ${s.label}, đo từ mặt phẳng cơ bản`, `Height of ${wl} at station ${s.label}, from the base plane`), ok: false },
          { t: L(`Toàn bộ chiều rộng tàu tại sườn ${s.label}`, `Full breadth of the ship at station ${s.label}`), ok: false },
          { t: L(`Khoảng cách từ AP đến sườn ${s.label}`, `Distance from AP to station ${s.label}`), ok: false }
        ]),
        e: L(`Đúng là nửa chiều rộng. Điểm này nằm ở (x = ${nf(s.x)}, y = ${nf(m.offsets.half[c.j][c.i], 3)}, z = ${nf(w.z)}) m. Hình bên đã đánh dấu điểm đó trên ba hình chiếu. Chiều rộng toàn phần bằng hai lần giá trị trong bảng.`,
          `It is the half-breadth. The point is at (x = ${nf(s.x)}, y = ${nf(m.offsets.half[c.j][c.i], 3)}, z = ${nf(w.z)}) m, now marked on the three views. The full breadth is twice the tabulated value.`),
        sheet: { sel: null, point: null, opts: { labels: true, grid: true, guides: false, titleBlock: false } },
        reveal: { sel: { type: 'wl', idx: c.j }, point: { x: s.x, y: m.offsets.half[c.j][c.i], z: w.z, label: 'P' }, opts: { labels: true, grid: true, guides: true, titleBlock: false } }
      };
    },
    gen_bank() {
      const b = BANK[this.bankOrder[this.bankPos++ % BANK.length]], k = li();
      return {
        q: b.q[k],
        options: shuffle([{ t: b.a[k], ok: true }, ...b.w[k].map(t => ({ t, ok: false }))]),
        e: b.e[k],
        sheet: { sel: null, point: null, opts: { labels: true, grid: true, guides: false, titleBlock: false } }
      };
    },
    show() {
      const c = this.cur; if (!c) return;
      quizSheet.setModel(S.model);
      quizSheet.setState(this.answered && c.reveal ? c.reveal : c.sheet);
      const card = $('#quiz-card');
      card.innerHTML = `
        <div class="q-meta"><span>${L('Câu', 'Question')} ${this.total + (this.answered ? 0 : 1)}</span><span class="score">${L('Đúng', 'Correct')} ${this.score} / ${this.total}</span></div>
        <h3>${c.q}</h3>
        ${c.extra || ''}
        <div class="opts">${c.options.map((o, i) => `<button type="button" data-i="${i}">${String.fromCharCode(65 + i)}. ${o.t}</button>`).join('')}</div>
        <div class="explain" id="q-exp" hidden></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="button" id="q-next">${L('Câu tiếp theo', 'Next question')}</button>
        <button class="btn" type="button" id="q-reset">${L('Làm lại từ đầu', 'Start over')}</button></div>`;
      card.querySelectorAll('.opts button').forEach(b => b.addEventListener('click', () => this.answer(+b.dataset.i)));
      $('#q-next').addEventListener('click', () => this.next());
      $('#q-reset').addEventListener('click', () => { this.score = 0; this.total = 0; this.next(); });
    },
    answer(i) {
      if (this.answered) return;
      const c = this.cur;
      this.answered = true; this.total++;
      const ok = c.options[i].ok;
      if (ok) this.score++;
      $$('#quiz-card .opts button').forEach((b, k) => {
        b.disabled = true;
        if (c.options[k].ok) b.classList.add('right');
        else if (k === i) b.classList.add('wrong');
      });
      const exp = $('#q-exp');
      exp.hidden = false;
      exp.innerHTML = `<b style="color:var(${ok ? '--good' : '--bad'})">${ok ? L('Chính xác.', 'Correct.') : L('Chưa đúng.', 'Not quite.')}</b> ${c.e}`;
      $('#quiz-card .score').textContent = `${L('Đúng', 'Correct')} ${this.score} / ${this.total}`;
      if (c.reveal) quizSheet.setState(c.reveal);
      else if (c.sheet.opts.mono) quizSheet.setState({ ...c.sheet, opts: { ...c.sheet.opts, mono: false, labels: true } });
    }
  };

  /* ======================================================================
     NGÔN NGỮ
     ====================================================================== */
  function setLangButtons() { $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === I18N.lang))); }
  $$('[data-lang]').forEach(b => b.addEventListener('click', () => { if (b.dataset.lang !== I18N.lang) I18N.set(b.dataset.lang); }));
  I18N.onChange(() => {
    setLangButtons();
    document.title = L('Lines Plan · Mô phỏng đường hình tàu thủy', 'Lines Plan · Ship lines simulator');
    fillPresets(); buildParams();
    rebuild(false);
    $('#status').textContent = HINT2D();
    if (S.page === 'quiz') quiz.next(); else quiz.cur = null;
  });

  /* ---------------- khởi động ---------------- */
  I18N.apply();
  setLangButtons();
  fillPresets();
  buildParams();
  setLtab(S.lay.ltab || '3d');
  $$('[data-unit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === S.unit)));
  rebuild(true);
  setMode3(store.get('mode3') || 'hull');
  $('#status').textContent = HINT2D();
  fromHash();
})();
