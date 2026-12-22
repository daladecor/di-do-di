function renderElevSheet() {
  const box = $('elSheet'); box.style.display = elMode === 'measure' ? 'block' : 'none'; if (elMode !== 'measure') return;
  const L = elevItems(); if (!L.some(x => x.id === elSel)) { const f = L.find(x => S.meas[x.id] == null) || L[0]; elSel = f ? f.id : null; elTyped = ''; }
  const it = L.find(x => x.id === elSel), done = L.filter(x => S.meas[x.id] != null).length;
  box.innerHTML = (it ? `<div class="cur"><div class="lab">${it.label}</div><div class="val">${elTyped || `<span class="ph">${S.meas[it.id] != null ? Math.round(S.meas[it.id]) : ''}</span>`}<i class="caret"></i><small>mm</small></div>
    <div class="hint">${S.meas[it.id] != null ? 'Đã đo' : 'Bản vẽ ~' + Math.round(it.nom)} · ${done}/${L.length}</div></div>` : '<div class="cur"><div class="lab">Chưa có hạng mục</div></div>') +
    laserBox() + '<div class="keys">' + '1234567890'.split('').map(d => `<button data-e="${d}">${d}</button>`).join('') + '</div>' +
    `<div class="keys k2"><button data-e="prev">◀</button><button data-e="say">🔊</button><button data-e="mic" class="${elGuide ? 'on' : ''}">🎤</button><button data-e="dot">.</button><button data-e="del">⌫</button><button data-e="enter" class="ent">ENTER</button><button data-e="next">▶</button><button data-e="list" class="${elList ? 'on' : ''}">☰</button></div>` +
    (elList ? '<table>' + L.map(x => `<tr data-el="${x.id}" class="${x.id === elSel ? 'sel' : ''}"><td>${x.label}</td><td class="${S.meas[x.id] != null ? '' : 'est'}">${S.meas[x.id] != null ? Math.round(S.meas[x.id]) : '~' + Math.round(x.nom)}</td></tr>`).join('') + '</table>' : '');
}
function elFocus(dir, speakIt) {
  const L = elevItems(); if (!L.length) return;
  let i = L.findIndex(x => x.id === elSel);
  if (dir === 'next') { let n = null; for (let k = 1; k <= L.length; k++) { const c = L[(i + k) % L.length]; if (S.meas[c.id] == null) { n = c; break; } } if (!n) { elSel = null; renderElevSheet(); say('Đã đo xong mặt dựng'); return; } elSel = n.id; }
  else if (dir === 'step+') elSel = L[(i + 1) % L.length].id; else if (dir === 'step-') elSel = L[(i - 1 + L.length) % L.length].id;
  elTyped = ''; drawElev(); renderElevSheet();
  const it = L.find(x => x.id === elSel); if (speakIt && it) say(spoken(it.label)).then(() => { if (elGuide && elSel === it.id) listen(); });
}
$('elSheet').addEventListener('click', e => {
  const r = e.target.closest('tr[data-el]'); if (r) { elSel = r.dataset.el; return elFocus(null, true); }
  const b = e.target.closest('[data-e]'); if (!b) return; const k = b.dataset.e;
  if (/^\d$/.test(k)) { if (elTyped.length < 7) elTyped += k; }
  else if (k === 'dot') { if (!elTyped.includes('.')) elTyped += elTyped ? '.' : '0.'; }
  else if (k === 'list') elList = !elList;
  else if (k === 'mic') { elGuide = !elGuide; if (elGuide) listen(); else stopVoice(); }
  else if (k === 'del') elTyped = elTyped.slice(0, -1);
  else if (k === 'say') { const it = elevItems().find(x => x.id === elSel); if (it) say(spoken(it.label)); return; }
  else if (k === 'prev') return elFocus('step-', true);
  else if (k === 'next') return elFocus('step+', true);
  else if (k === 'enter') {
    const it = elevItems().find(x => x.id === elSel);
    if (it && elTyped !== '') { elApply(it, Number(elTyped)); elevRefresh(); }
    return elFocus('next', true);
  }
  renderElevSheet();
});
let elPType = 'dam';
const EL_HINT = {draw: 'Vẽ nét trần / tường bằng 1 ngón · 2 ngón để zoom', shape: 'Vẽ hộc, kệ, bậc bằng 1 ngón', place: 'Chọn chi tiết rồi chạm lên mặt dựng', measure: 'Nhập số đo thực, mặt dựng tự chỉnh theo', erase: 'Chạm vào chi tiết để xóa', view: 'Kéo 1 ngón để di chuyển · 2 ngón để zoom'};
function setElMode(m) {
  elMode = m; document.querySelectorAll('#elBar [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === m));
  $('elPal').classList.toggle('show', m === 'place'); $('elInfo').textContent = EL_HINT[m] || '';
  const had = $('elSheet').style.display; renderElevSheet(); if ($('elSheet').style.display !== had) fitElev(); drawElev();
  if (m === 'measure') { const it = elevItems().find(x => x.id === elSel); if (it) say(spoken(it.label)); }
}
document.querySelectorAll('#elBar [data-t]').forEach(b => b.onclick = () => setElMode(b.dataset.t));
document.querySelectorAll('#elPal [data-p]').forEach(b => b.onclick = () => { elPType = b.dataset.p; document.querySelectorAll('#elPal [data-p]').forEach(x => x.classList.toggle('on', x === b)); });
function elNear(p) {
  const tolmm = 22 / EV.z; let best = null, bd = tolmm;
  elArr().forEach(it => {
    let d;
    if (it.type === 'dam' || it.type === 'tran') d = (p.x >= it.x0 && p.x <= it.x1 && p.y >= EV.E.H - it.h && p.y <= EV.E.H) ? 0 : Infinity;
    else if (it.type === 'shape' || it.type === 'cut') d = Math.min(...it.pts.slice(0, it.type === 'cut' ? -1 : undefined).map((a, i) => { const b = it.pts[(i + 1) % it.pts.length]; return pdist(p, a, b); }));
    else d = Math.hypot(p.x - it.x, p.y - it.z);
    if (d <= bd) { bd = d; best = it; }
  });
  return best;
}
function elTap(px, py) {
  const p = toMM(px, py), E = EV.E, A = elArr();
  if (elMode === 'erase') { const it = elNear(p); if (it) { pushUndo(); S.elev[elevWall] = A.filter(x => x !== it); commit(); elevRefresh(); msg('Đã xóa ' + EL_N[it.type].toLowerCase()); } return; }
  if (elMode === 'measure') {
    const it = elNear(p); if (it) { const m = elevItems().find(x => x.it === it); if (m) { elSel = m.id; elFocus(null, true); } } return;
  }
  if (elMode !== 'place') return;
  const tp = elPType; pushUndo();
  const it = {id: S.nid++, type: tp};
  if (tp === 'dam') Object.assign(it, {x0: Math.round(p.x - 110), x1: Math.round(p.x + 110), h: 400});
  else if (tp === 'tran') Object.assign(it, {x0: Math.round(Math.max(0, p.x - 600)), x1: Math.round(Math.min(E.L, p.x + 600)), h: 300});
  else Object.assign(it, {x: Math.round(p.x), z: Math.round(Math.max(0, p.y))}, tp === 'drain' ? {dk: 90} : {});
  A.push(it); commit(); elevRefresh(); msg('Đã đặt ' + EL_N[it.type].toLowerCase());
}
// Cắt đường gấp khúc vào khung [0,L]×[0,H]: bỏ phần nằm ngoài, giữ điểm cắt trên mép
function clipToBox(pts, L, H) {
  const inside = p => p.x >= 0 && p.x <= L && p.y >= 0 && p.y <= H, out = [];
  const cut = (a, b) => {   // điểm cắt của đoạn ab với mép khung (Liang–Barsky)
    let t0 = 0, t1 = 1; const dx = b.x - a.x, dy = b.y - a.y;
    for (const [p, q] of [[-dx, a.x], [dx, L - a.x], [-dy, a.y], [dy, H - a.y]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) return null; continue; }
      const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    }
    return t0 <= t1 ? [{x: a.x + dx * t0, y: a.y + dy * t0}, {x: a.x + dx * t1, y: a.y + dy * t1}] : null;
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const c = cut(pts[i], pts[i + 1]); if (!c) continue;
    if (!out.length || Math.hypot(out[out.length-1].x - c[0].x, out[out.length-1].y - c[0].y) > 1) out.push(c[0]);
    out.push(c[1]);
  }
  if (!out.length) return pts.map(p => ({x: Math.max(0, Math.min(L, p.x)), y: Math.max(0, Math.min(H, p.y))}));
  return out;
}
function elFinishStroke(s) {
  if (s.length < 2) return;
  const tolmm = 1 / EV.z;
  let pts = dp(s, 12 * tolmm).map(p => ({x: p.x, y: p.y})); ortho(pts);
  const f = pts[0], l = pts[pts.length - 1], closed = pts.length > 3 && Math.hypot(l.x - f.x, l.y - f.y) < 30 * tolmm;
  if (closed) { pts.pop(); const pv = pts[pts.length - 1]; if (Math.abs(f.x - pv.x) >= Math.abs(f.y - pv.y)) pv.y = f.y; else pv.x = f.x; }
  if (elMode === 'draw') {
    // ngang: cắt phần lố ra ngoài 2 tường; đứng: co dáng cho đỉnh vừa chạm trần (giữ độ dốc tương đối)
    const E = EV.E, H = S.ceil || 2700; pts = clipToBox(pts, E.L, 1e9).map(p => ({x: p.x, y: Math.max(0, p.y)}));
    const top = Math.max(...pts.map(p => p.y)); if (top > H) pts.forEach(p => p.y = p.y * H / top);
  }
  pts = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i-1].x, p.y - pts[i-1].y) > 20 * tolmm);
  if (pts.length < 2) return;
  pts.forEach(p => { p.x = Math.round(p.x); p.y = Math.round(p.y); });
  pushUndo();
  if (elMode === 'draw') { elArr().push({id: S.nid++, type: 'cut', pts: closed ? [...pts, {x: pts[0].x, y: pts[0].y}] : pts, t: S.wallMM}); syncCutPeaks(); }
  else elArr().push({id: S.nid++, type: 'shape', pts, closed});
  commit(); elevRefresh();
}
// cử chỉ trên mặt dựng: 1 ngón = vẽ (chế độ Vẽ tay) hoặc kéo/chạm; 2 ngón = zoom
(() => {
  const c = () => $('elc'), P = new Map(); let pin = null, dr = null;
  const rel = e => { const r = c().getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  c().addEventListener('pointerdown', e => {
    c().setPointerCapture(e.pointerId); P.set(e.pointerId, rel(e));
    if (P.size === 2) { const [a, b] = [...P.values()]; pin = {d: Math.hypot(a.x - b.x, a.y - b.y), m: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, z: EV.z, ox: EV.ox, oy: EV.oy}; dr = null; elStroke = null; drawElev(); return; }
    const p = rel(e);
    if (elMode === 'draw' || elMode === 'shape') elStroke = [toMM(p.x, p.y)]; else dr = {x: p.x, y: p.y, ox: EV.ox, oy: EV.oy, moved: false};
  });
  c().addEventListener('pointermove', e => {
    if (!P.has(e.pointerId) || !EV) return; const p = rel(e); P.set(e.pointerId, p);
    if (pin && P.size >= 2) {
      const [a, b] = [...P.values()], dd = Math.hypot(a.x - b.x, a.y - b.y), m = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, nz = pin.z * dd / pin.d;
      const wx = (pin.m.x - pin.ox) / pin.z, wy = (pin.m.y - pin.oy) / pin.z; EV.z = nz; EV.ox = m.x - wx * nz; EV.oy = m.y - wy * nz; drawElev();
    } else if (elStroke) { elStroke.push(toMM(p.x, p.y)); drawElev(); }
    else if (dr) { if (Math.hypot(p.x - dr.x, p.y - dr.y) > 8) dr.moved = true; if (dr.moved) { EV.ox = dr.ox + p.x - dr.x; EV.oy = dr.oy + p.y - dr.y; drawElev(); } }
  });
  const up = (e, cancel) => {
    if (!P.has(e.pointerId)) return; P.delete(e.pointerId);
    if (pin) { if (P.size < 2) pin = null; return; }
    if (elStroke) { const s = elStroke; elStroke = null; if (!cancel) elFinishStroke(s); drawElev(); return; }
    if (dr) { const d = dr; dr = null; if (!d.moved && !cancel) elTap(d.x, d.y); }
  };
  c().addEventListener('pointerup', e => up(e, false)); c().addEventListener('pointercancel', e => up(e, true));
  c().addEventListener('wheel', e => {
    if (!EV) return; e.preventDefault(); const p = rel(e), f = Math.exp(-e.deltaY * 0.0015), wx = (p.x - EV.ox) / EV.z, wy = (p.y - EV.oy) / EV.z;
    EV.z *= f; EV.ox = p.x - wx * EV.z; EV.oy = p.y - wy * EV.z; drawElev();
  }, {passive: false});
})();


// ---------- Xuất / nhập ----------
function exportJSON() {
  const s = sc();
  const data = {
    app: 'dodac', version: 2, unit: 'mm', ceilingHeightMM: S.ceil, wallThicknessMM: S.wallMM,
    walls: S.walls.map(w => ({id: w.id, no: wallNo(w), start: [w.x1*s, w.y1*s], end: [w.x2*s, w.y2*s], lengthMM: wmm(w)})),
    openings: S.ops.map(o => ({id: o.id, type: o.type, wallId: o.wallId, centerOffsetMM: o.t * wmm(wallById(o.wallId)), widthMM: o.w, heightMM: o.h})),
    points: [...labels()].map(([key, p]) => ({name: p.name, xMM: p.x * s, yMM: p.y * s})),
    measurements: items().map(it => ({id: it.id, label: it.label, nominal: it.nom, actual: S.meas[it.id] ?? null, unit: it.unit || 'mm'})),
    project: S
  };
  showText('Dữ liệu JSON (lưu lên Drive hoặc dùng dựng SketchUp)', JSON.stringify(data, null, 2),
    {download: `do-dac-${new Date().toISOString().slice(0,10)}.json`});
}
function importJSON(txt) {
  try {
    const d = JSON.parse(txt);
    if (!d.project) throw new Error('no project');
    const id = newId(); sset('dodac-p:' + id, JSON.stringify(d.project)); PJ.list.unshift({id, name: d.name || 'Công trình nhập', upd: Date.now(), dirty: true}); savePJ(); openProject(id); msg('Đã nhập thành công trình mới');
  } catch (e) { msg('JSON không hợp lệ'); }
}

window.addEventListener('resize', draw);
$('v3dx').onclick = () => $('v3d').classList.remove('show');
$('v3ddae').onclick = exportDAE;
$('elevBtn').onclick = openElev;
$('elevX').onclick = () => $('elev').classList.remove('show');
$('elevFit').onclick = () => { fitElev(); drawElev(); };
$('elevPng').onclick = saveElevPNG;
try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
setMode('draw');
if (S.walls.length && !sget('dodac3-view')) fitView();
setTimeout(() => { try { if (trimStubs()) { ensureCaps(); commit(); } } catch (e) {} }, 0);   // dọn phần thừa ở bản vẽ cũ

