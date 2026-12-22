
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const dpr = window.devicePixelRatio || 1;
const TYPES = {
  door:   {n:'Cửa đi',     w:800,  h:2100},
  door2:  {n:'Cửa 2 cánh', w:1400, h:2100},
  window: {n:'Cửa sổ',     w:1200, h:1200},
  outlet: {n:'Ổ điện',     w:0,    h:300},
  water:  {n:'Cấp nước',   w:0,    h:600},
  drain:  {n:'Thoát nước', w:0,    h:0},
  column: {n:'Trụ',        w:300,  h:0, d:200}
};

// ---------- Lưu trữ (bọc try/catch vì có môi trường chặn bộ nhớ) ----------
function sget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function sset(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

function blank() { return {scaled:false, mmPerPx:20, ceil:2700, wallMM:110, walls:[], ops:[], meas:{}, nid:1, elev:{}}; }
function migrate(d) {
  d = Object.assign(blank(), d || {});
  d.nid = d.nid || 1;
  d.walls.forEach(w => { if (w.id == null) w.id = d.nid++; });
  d.ops.forEach(o => {
    if (o.id == null) o.id = d.nid++;
    if (o.wallId == null && o.wall != null) { const w = d.walls[o.wall]; o.wallId = w ? w.id : null; delete o.wall; }
  });
  d.ops = d.ops.filter(o => d.walls.some(w => w.id === o.wallId));
  if (!d.mmPerPx) d.mmPerPx = 20;
  d.elev = d.elev || {};
  if (d.wallMM !== 110) d.wallMM = 110; // tường mặc định 110 mm, chỉ đổi theo dày khung bao cửa đi
  d.walls.forEach(w => { if (w.ux == null) { const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1; w.ux = (w.x2 - w.x1) / L; w.uy = (w.y2 - w.y1) / L; } });
  d.ops.forEach(o => { if (o.t == null) { const w = d.walls.find(x => x.id === o.wallId), L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * d.mmPerPx; o.t = L ? (o.off || 0) / L : .5; delete o.off; } });
  return d;
}
// Cắt phần thừa do vẽ tay lố qua góc: đầu tường tự do nằm sát sau 1 điểm chữ T (tường khác chạm vào giữa) thì cắt về điểm đó
function trimStubs(maxMM = 700) {
  let changed = false;
  const k = (x, y) => Math.round(x * 100) + ',' + Math.round(y * 100), ends = new Map();
  S.walls.forEach(w => [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => ends.set(k(x, y), (ends.get(k(x, y)) || 0) + 1)));
  S.walls.forEach(w => {
    if (w.cap) return;
    [0, 1].forEach(e => {
      const L = segLen(w); if (!L) return;
      const ex = e ? w.x2 : w.x1, ey = e ? w.y2 : w.y1; if ((ends.get(k(ex, ey)) || 0) > 1) return;   // đầu này đã nối góc
      const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L; let best = null;
      S.walls.forEach(o => { if (o === w) return; [[o.x1, o.y1], [o.x2, o.y2]].forEach(([x, y]) => {
        const t = (x - w.x1) * ux + (y - w.y1) * uy, d = Math.abs((x - w.x1) * uy - (y - w.y1) * ux);
        if (d > 0.5 || t < 0.5 || t > L - 0.5) return;
        const stub = e ? L - t : t; if (stub * sc() <= maxMM && (!best || stub < best.stub)) best = {t, stub};
      }); });
      if (!best) return;
      const t0 = e ? 0 : best.t, t1 = e ? best.t : L, nl = t1 - t0;
      S.ops = S.ops.filter(o => { if (o.wallId !== w.id || o.at || o.t == null) return true; const p = o.t * L; if (p < t0 || p > t1) return false; o.t = (p - t0) / nl; return true; });
      if (e) { w.x2 = w.x1 + ux * best.t; w.y2 = w.y1 + uy * best.t; } else { w.x1 = w.x1 + ux * best.t; w.y1 = w.y1 + uy * best.t; }
      changed = true;
    });
  });
  return changed;
}
// ---------- Danh sách công trình (lưu trên máy, đồng bộ OneDrive) ----------
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let PJ = JSON.parse(sget('dodac-pj') || 'null');
if (!PJ) {   // lần đầu: bản vẽ đang có thành "Công trình 1"
  const id = newId(); PJ = {cur: id, list: [{id, name: 'Công trình 1', upd: Date.now(), dirty: true}], del: []};
  sset('dodac-p:' + id, sget('dodac3') || 'null'); sset('dodac-pj', JSON.stringify(PJ));
}
const curPJ = () => PJ.list.find(p => p.id === PJ.cur) || PJ.list[0];
const savePJ = () => sset('dodac-pj', JSON.stringify(PJ));
let S = migrate(JSON.parse(sget('dodac-p:' + curPJ().id) || 'null'));
Object.values(S.elev || {}).forEach(a => (a || []).forEach(it => { if (it.type === 'switch') it.type = 'socket'; }));
let V = JSON.parse(sget('dodac3-view') || 'null') || {z:1, ox:0, oy:0};
let mode = 'draw', ptype = 'door', selId = null, stroke = null, undo = [], redo = [];

const sc = () => S.mmPerPx || 1;
const tol = px => px / V.z;
const segLen = w => Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
const wmm = w => segLen(w) * sc();
const wallById = id => S.walls.find(w => w.id === id);
const wallNo = w => S.walls.indexOf(w) + 1;

function msg(t) {
  const m = $('msg'); m.textContent = t; m.style.display = 'block';
  clearTimeout(msg.t); msg.t = setTimeout(() => m.style.display = 'none', 2600);
}
function pushUndo() { undo.push(JSON.stringify(S)); if (undo.length > 80) undo.shift(); redo = []; }
function commit() {
  const j = JSON.stringify(S); sset('dodac3', j);
  const p = curPJ(); if (p) { sset('dodac-p:' + p.id, j); p.upd = Date.now(); p.dirty = true; savePJ(); odSoon(); }
  draw(); renderSheet();
}
function saveView() { sset('dodac3-view', JSON.stringify(V)); }

// ---------- Hộp thoại (prompt/alert bị chặn ở một số nơi) ----------
function ask(label, def) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'ov';
    o.innerHTML = '<div class="box"><p></p><input type="number" step="any" inputmode="decimal"><div class="btns"><button data-k="no">Hủy</button><button data-k="ok" class="pri">OK</button></div></div>';
    o.querySelector('p').textContent = label;
    const inp = o.querySelector('input'); inp.value = def;
    document.body.appendChild(o); inp.focus(); inp.select();
    const done = v => { o.remove(); res(v); };
    inp.onkeydown = e => { if (e.key === 'Enter') done(Number(inp.value)); };
    o.onclick = e => { const k = e.target.dataset.k; if (k) done(k === 'ok' ? Number(inp.value) : null); };
  });
}
function confirmBox(label) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'ov';
    o.innerHTML = '<div class="box"><p></p><div class="btns"><button data-k="no">Hủy</button><button data-k="ok" class="pri">Đồng ý</button></div></div>';
    o.querySelector('p').textContent = label; document.body.appendChild(o);
    o.onclick = e => { const k = e.target.dataset.k; if (k) { o.remove(); res(k === 'ok'); } };
  });
}
function showText(title, text, opts = {}) {
  const o = document.createElement('div'); o.className = 'ov';
  o.innerHTML = '<div class="box"><p></p><textarea></textarea><div class="btns">' +
    (opts.file ? '<button data-k="file">Chọn file…</button><input type="file" accept=".json,application/json" hidden>' : '') +
    (opts.download ? '<button data-k="dl">Tải file</button>' : '') +
    '<button data-k="copy">Copy</button>' +
    (opts.apply ? '<button data-k="apply" class="pri">Áp dụng</button>' : '') +
    '<button data-k="close">Đóng</button></div></div>';
  o.querySelector('p').textContent = title;
  const ta = o.querySelector('textarea'); ta.value = text;
  document.body.appendChild(o);
  const fi = o.querySelector('input[type=file]');
  if (fi) fi.onchange = async () => { if (fi.files[0]) ta.value = await fi.files[0].text(); };
  o.onclick = async e => {
    const k = e.target.dataset.k;
    if (k === 'close') o.remove();
    else if (k === 'file') fi.click();
    else if (k === 'copy') {
      ta.select();
      try { await navigator.clipboard.writeText(ta.value); } catch (err) { document.execCommand('copy'); }
      msg('Đã copy');
    }
    else if (k === 'dl') {
      try {
        const url = URL.createObjectURL(new Blob([ta.value], {type: 'application/json'}));
        const a = document.createElement('a'); a.href = url; a.download = opts.download; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) { msg('Không tải được ở đây, hãy dùng Copy'); }
    }
    else if (k === 'apply') { opts.apply(ta.value); o.remove(); }
  };
}

// ---------- Hình học ----------
function pdist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx*dx + dy*dy;
  if (!L2) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x)*dx + (p.y - a.y)*dy) / L2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t*dx), p.y - (a.y + t*dy));
}
function projT(p, w) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx*dx + dy*dy;
  return Math.max(0, Math.min(1, ((p.x - w.x1)*dx + (p.y - w.y1)*dy) / L2));
}
function nearWall(p, maxD) {
  let best = null, bd = maxD;
  S.walls.forEach(w => { const d = pdist(p, {x:w.x1, y:w.y1}, {x:w.x2, y:w.y2}); if (d <= bd) { bd = d; best = w; } });
  return best;
}
const isCorner = o => o.type === 'column' && o.at === 'corner';
const isFree = o => o.type === 'column' && o.at === 'free';
const hasSpan = o => isOpening(o) || (o.type === 'column' && !o.at);
function opPos(o) {
  if (isFree(o)) return {x: o.x, y: o.y, w: wallById(o.wallId)};
  const w = wallById(o.wallId), t = isCorner(o) ? o.end : o.t;
  return {x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t, w};
}
function nearOp(p, maxD) {
  let best = null, bd = maxD;
  S.ops.forEach(o => { const q = opPos(o), d = Math.hypot(q.x - p.x, q.y - p.y); if (d <= bd) { bd = d; best = o; } });
  return best;
}
function dp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0, idx = 0; const a = pts[0], b = pts[pts.length-1];
  for (let i = 1; i < pts.length-1; i++) { const d = pdist(pts[i], a, b); if (d > maxD) { maxD = d; idx = i; } }
  if (maxD > eps) return dp(pts.slice(0, idx+1), eps).slice(0,-1).concat(dp(pts.slice(idx), eps));
  return [a, b];
}

// ---------- Làm sạch nét tay: thẳng góc, gióng trục, nối tường ----------
function ortho(pts) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
    const ang = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI) % 90;
    if (ang < 15 || ang > 75) { if (Math.abs(dx) >= Math.abs(dy)) b.y = a.y; else b.x = a.x; }
  }
}
function alignAxes(pts) {
  const xs = [], ys = [];
  S.walls.forEach(w => { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); });
  const near = (arr, v) => { let b = null, bd = tol(10); arr.forEach(u => { const d = Math.abs(u - v); if (d < bd) { bd = d; b = u; } }); return b; };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i];
    if (a.y === b.y) { const y = near(ys, a.y); if (y !== null) a.y = b.y = y; }
    else if (a.x === b.x) { const x = near(xs, a.x); if (x !== null) a.x = b.x = x; }
  }
}
function extendEnd(p, q) {
  let bd = tol(25), hit = null; const m = tol(5);
  S.walls.forEach(w => {
    if (p.y === q.y && w.x1 === w.x2) {
      const lo = Math.min(w.y1, w.y2) - m, hi = Math.max(w.y1, w.y2) + m, d = Math.abs(w.x1 - p.x);
      if (p.y >= lo && p.y <= hi && d < bd) { bd = d; hit = {x: w.x1, y: p.y}; }
    }
    if (p.x === q.x && w.y1 === w.y2) {
      const lo = Math.min(w.x1, w.x2) - m, hi = Math.max(w.x1, w.x2) + m, d = Math.abs(w.y1 - p.y);
      if (p.x >= lo && p.x <= hi && d < bd) { bd = d; hit = {x: p.x, y: w.y1}; }
    }
  });
  S.walls.forEach(w => [[w.x1,w.y1],[w.x2,w.y2]].forEach(([x,y]) => {
    const d = Math.hypot(x - p.x, y - p.y); if (d < tol(18) && d <= bd) { bd = d; hit = {x, y}; }
  }));
  if (hit) { p.x = hit.x; p.y = hit.y; }
}
function cleanStroke(pts) {
  if (pts.length < 2) return pts;
  ortho(pts); alignAxes(pts);
  const n = pts.length - 1, f = pts[0], l = pts[n];
  if (n >= 2 && Math.hypot(l.x - f.x, l.y - f.y) < tol(30)) {
    l.x = f.x; l.y = f.y;
    const pv = pts[n-1];
    if (Math.abs(l.x - pv.x) >= Math.abs(l.y - pv.y)) pv.y = l.y; else pv.x = l.x;
  } else {
    extendEnd(f, pts[1]); extendEnd(l, pts[n-1]);
  }
  return pts;
}

// ---------- Điểm đặt tên (A, B, C…) và danh sách đo ----------
const isOpening = o => o.type === 'door' || o.type === 'door2' || o.type === 'window';
const vkey = (x, y) => 'v' + Math.round(x * 100) + ',' + Math.round(y * 100);
function letter(n) { return n < 26 ? String.fromCharCode(65 + n) : letter(Math.floor(n / 26) - 1) + letter(n % 26); }
// Các điểm trên một tường theo thứ tự: đầu tường, chân tường giao (chữ T), mép cửa, model, cuối tường
function rayHits(p, dx, dy, skip) {
  return S.walls.some(w => {
    if (w === skip) return false;
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return false;
    const qx = w.x1 - p.x, qy = w.y1 - p.y, t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
    return t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6;
  });
}
const escapes = p => [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => !rayHits(p, dx, dy, null));
// +1/-1: tường dày về phía pháp tuyến (+n)/ngược lại; 0: tường ngăn, dày đều 2 bên nét
function sideOf(w) {
  if (w.cap) return 0;
  const L = segLen(w) || 1, nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L, mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, e = 0.5;
  const a = escapes({x: mx + nx * e, y: my + ny * e}), b = escapes({x: mx - nx * e, y: my - ny * e});
  return a && !b ? 1 : b && !a ? -1 : 0;
}
const thMM = w => w.th || S.wallMM;
// Tường đi qua đầu mút (x,y), không kể tường w
const wallAtEnd = (w, x, y) => S.walls.find(o => o !== w && (Math.hypot(o.x1 - x, o.y1 - y) < 0.5 || Math.hypot(o.x2 - x, o.y2 - y) < 0.5));
const wdir = w => { const L = segLen(w) || 1; return {x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L}; };
function freeEnds() {
  const ends = [];
  S.walls.forEach(w => {
    if (w.cap) return;
    [[w.x1, w.y1, 0], [w.x2, w.y2, 1]].forEach(([x, y, e]) => {
      const hit = S.walls.some(o => o !== w && (Math.hypot(o.x1 - x, o.y1 - y) < 0.5 || Math.hypot(o.x2 - x, o.y2 - y) < 0.5 || pdist({x, y}, {x: o.x1, y: o.y1}, {x: o.x2, y: o.y2}) < 0.5));
      if (!hit) ends.push({w, e, x, y});
    });
  });
  return ends;
}
function ensureCaps() {
  // bỏ cạnh đầu tường không còn nối 2 tường
  S.walls = S.walls.filter(c => !c.cap || [[c.x1, c.y1], [c.x2, c.y2]].every(([x, y]) => S.walls.some(o => !o.cap && (Math.hypot(o.x1 - x, o.y1 - y) < 0.5 || Math.hypot(o.x2 - x, o.y2 - y) < 0.5))));
  const ends = freeEnds(), used = new Set(); let added = false;
  ends.forEach(a => {
    if (used.has(a)) return;
    let best = null, bd = Infinity; const ua = wdir(a.w);
    ends.forEach(b => {
      if (b === a || b.w === a.w || used.has(b)) return;
      const ub = wdir(b.w); if (Math.abs(ua.x * ub.x + ua.y * ub.y) < 0.95) return;
      const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 1e-6) return;
      if (Math.abs(((b.x - a.x) * ua.x + (b.y - a.y) * ua.y) / d) > 0.5) return;
      const lim = Math.min(0.35 * Math.min(segLen(a.w), segLen(b.w)), tol(90));
      if (d < lim && d < bd) { bd = d; best = b; }
    });
    if (!best) return;
    used.add(a); used.add(best);
    // đi theo chiều vẽ: từ đầu cuối của tường trước sang đầu của tường kia
    const [p, q] = a.e === 1 ? [a, best] : best.e === 1 ? [best, a] : [a, best];
    let nx = -ua.y, ny = ua.x; if ((q.x - p.x) * nx + (q.y - p.y) * ny < 0) { nx = -nx; ny = -ny; }
    const cw = {id: S.nid++, cap: true, x1: p.x, y1: p.y, x2: q.x, y2: q.y, ux: nx, uy: ny};
    S.walls.splice(S.walls.indexOf(p.w) + 1, 0, cw); added = true;
  });
  return added;
}
function wallPoints(w) {
  const L = segLen(w), A = {x:w.x1, y:w.y1}, B = {x:w.x2, y:w.y2};
  const pts = [{t:0, key:vkey(w.x1, w.y1), x:w.x1, y:w.y1}, {t:1, key:vkey(w.x2, w.y2), x:w.x2, y:w.y2}];
  S.walls.forEach(o => {
    if (o === w) return;
    [[o.x1, o.y1], [o.x2, o.y2]].forEach(([x, y]) => {
      if (pdist({x, y}, A, B) < 0.5) { const t = projT({x, y}, w); if (t > 0.001 && t < 0.999) pts.push({t, key:vkey(x, y), x, y}); }
    });
  });
  S.ops.filter(isCorner).forEach(o => {
    const g = cornerGeo(o); if (!g) return; const Lmm = L * sc();
    const put = (dist, key) => { const atStart = Math.hypot(w.x1 - g.P.x, w.y1 - g.P.y) < 0.5, t = atStart ? dist / Lmm : 1 - dist / Lmm; if (t > 0 && t < 1) pts.push({t, key, x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t}); };
    if (g.w1 === w) put(o.a || 300, 'o' + o.id + 'a');
    if (g.w2 === w) put(o.b || 300, 'o' + o.id + 'b');
  });
  S.ops.filter(o => o.wallId === w.id && !o.at).forEach(o => {
    const Lmm = L * sc(), ed = hasSpan(o) ? [[o.t - o.w/2/Lmm, 'a'], [o.t + o.w/2/Lmm, 'b']] : [[o.t, 'c']];
    ed.forEach(([t, s]) => { pts.push({t, key:'o' + o.id + s, x:w.x1 + (w.x2 - w.x1) * t, y:w.y1 + (w.y2 - w.y1) * t}); });
  });
  pts.sort((a, b) => a.t - b.t);
  return pts.filter((p, i, r) => i === 0 || p.key !== r[i-1].key);
}
function labels() {
  // Chỉ đặt chữ cái cho góc tường và chỗ tường giao; cửa và model gọi theo tên + số thứ tự
  const map = new Map(); let n = 0;
  S.walls.forEach(w => wallPoints(w).forEach(p => { if (p.key[0] === 'v' && !map.has(p.key)) map.set(p.key, {name:letter(n++), x:p.x, y:p.y}); }));
  return map;
}
function vertex(A, B) {
  const ea = [[{x:A.x1,y:A.y1},{x:A.x2,y:A.y2}], [{x:A.x2,y:A.y2},{x:A.x1,y:A.y1}]];
  const eb = [[{x:B.x1,y:B.y1},{x:B.x2,y:B.y2}], [{x:B.x2,y:B.y2},{x:B.x1,y:B.y1}]];
  for (const [P, O1] of ea) for (const [Q, O2] of eb) {
    if (Math.hypot(P.x-Q.x, P.y-Q.y) < 0.5) {
      const u = {x:O1.x-P.x, y:O1.y-P.y}, v = {x:O2.x-P.x, y:O2.y-P.y};
      const c = (u.x*v.x + u.y*v.y) / (Math.hypot(u.x,u.y) * Math.hypot(v.x,v.y));
      return {p: P, a: Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI};
    }
  }
  return null;
}
const OPABBR = {door:'Đ', door2:'Đ', window:'S', outlet:'Ổ', water:'N', drain:'T', column:'Tr', corner:'TG', free:'TN'};
const opKind = o => isCorner(o) ? 'Trụ góc' : isFree(o) ? 'Trụ giữa' : TYPES[o.type].n;
function opNo(o) { return S.ops.filter(x => opKind(x) === opKind(o)).indexOf(o) + 1; }
function opName(o) { return `${opKind(o)} ${opNo(o)}`; }
function wallName(w) { const LB = labels(), P = wallPoints(w), n = k => (LB.get(k) || {name:'?'}).name; return n(P[0].key) + n(P[P.length-1].key); }
// Trụ góc: hình chữ nhật sát mép ngoài của 2 tường gặp nhau tại góc
function cornerGeo(o) {
  const w1 = wallById(o.wallId); if (!w1) return null;
  const P = o.end ? {x:w1.x2, y:w1.y2} : {x:w1.x1, y:w1.y1}, O = o.end ? {x:w1.x1, y:w1.y1} : {x:w1.x2, y:w1.y2};
  const L1 = Math.hypot(O.x - P.x, O.y - P.y) || 1, u1 = {x:(O.x - P.x)/L1, y:(O.y - P.y)/L1};
  let w2 = null, u2 = null;
  S.walls.forEach(w => {
    if (w === w1 || w2) return;
    const e = Math.hypot(w.x1 - P.x, w.y1 - P.y) < 0.5 ? 0 : Math.hypot(w.x2 - P.x, w.y2 - P.y) < 0.5 ? 1 : -1;
    if (e < 0) return;
    const Q = e ? {x:w.x1, y:w.y1} : {x:w.x2, y:w.y2}, L2 = Math.hypot(Q.x - P.x, Q.y - P.y) || 1;
    w2 = w; u2 = {x:(Q.x - P.x)/L2, y:(Q.y - P.y)/L2};
  });
  if (!u2) u2 = {x:-u1.y, y:u1.x};
  return {P, u1, u2, w1, w2};
}
function items() {
  const LB = labels(), out = [];
  const pname = k => { if (k[0] === 'v') return (LB.get(k) || {name:'?'}).name; const o = S.ops.find(x => 'o' + x.id === k.slice(0, -1)); return o ? opName(o).toLowerCase() : '?'; };
  const lists = new Map();
  S.walls.forEach(w => {
    const outW = []; lists.set(w.id, outW); const out = outW;
    const P = wallPoints(w), a = P[0], b = P[P.length-1], wn = pname(a.key) + pname(b.key);
    for (let i = 1; i < P.length; i++) {
      const p = P[i-1], q = P[i], id = `s|${p.key}|${q.key}`, nom = (q.t - p.t) * wmm(w);
      const ck = [p.key, q.key].find(k => k[0] === 'o' && S.ops.some(x => isCorner(x) && ('o' + x.id + 'a' === k || 'o' + x.id + 'b' === k)));
      const co = ck ? S.ops.find(x => 'o' + x.id === ck.slice(0, -1)) : null, cg = co ? cornerGeo(co) : null;
      const vk = p.key === ck ? q : p;
      if (co && cg && vk.key[0] === 'v' && Math.hypot(vk.x - cg.P.x, vk.y - cg.P.y) < 0.5) {
        out.push({id, seg:[p, q], walls:[w.id], corner:co, atEnd: i === P.length - 1, label:'', nom, tol:10});
        continue;
      }
      const o = p.key.endsWith('a') && q.key === p.key.slice(0, -1) + 'b' ? S.ops.find(x => 'o' + x.id + 'a' === p.key) : null;
      if (o) {
        // Cửa: chỉ đọc chiều ngang, chiều cao, dày khung bao (cửa đi) / cách sàn (cửa sổ)
        const nm = opName(o), W = [w.id], seg = [p, q];
        if (o.type === 'column') {
          // đi dọc tường gặp cạnh nào trước thì đo cạnh đó trước, rồi cạnh trước, rồi cạnh còn lại
          const Lt = {id:`o${o.id}-D`, seg, walls:W, label:`${nm} - cạnh trái`, nom:o.d ?? 200, tol:10};
          const Rt = {id:`o${o.id}-E`, seg, walls:W, label:`${nm} - cạnh phải`, nom:o.e ?? o.d ?? 200, tol:10};
          const F = {id, seg, walls:W, label:`${nm} - cạnh trước`, nom, tol:10};
          if (lowTIsLeft(o)) out.push(Lt, F, Rt); else out.push(Rt, F, Lt);
          continue;
        }
        out.push({id, seg, walls:W, label:`${nm} - chiều ngang`, nom, tol:10});
        out.push({id:`o${o.id}-H`, seg, walls:W, label:`${nm} - chiều cao`, nom:o.h, tol:10});
        if (o.type === 'window') { out.push({id:`o${o.id}-S`, seg, walls:W, label:`${nm} - cách sàn`, nom:o.sill ?? 900, tol:10}); out.push({id:`o${o.id}-R`, seg, walls:W, label:`${nm} - bệ lùi vào`, nom:o.rec ?? 0, tol:10}); }
        else out.push({id:`o${o.id}-T`, seg, walls:W, label:`${nm} - dày khung bao`, nom:w.th || S.wallMM, tol:10});
        continue;
      }
      const both = p.key[0] === 'v' && q.key[0] === 'v';
      if (w.cap) { out.push({id, seg:[p, q], walls:[w.id], label:`Đoạn ${pname(p.key)}${pname(q.key)} - dày tường`, nom, tol:10}); continue; }
      out.push({id, seg:[p, q], walls:[w.id], label: both ? `Đoạn ${pname(p.key)}${pname(q.key)}` : `Từ ${pname(p.key)} tới ${pname(q.key)}`, nom, tol:10});
      const po = q.key.endsWith('c') ? S.ops.find(x => 'o' + x.id + 'c' === q.key) : null;
      if (po && (po.type === 'outlet' || po.type === 'water')) out.push({id:`o${po.id}-H`, pt:q, walls:[w.id], label:`${opName(po)} - cao từ sàn`, nom:po.h, tol:10});
      if (po && po.type === 'drain') out.push({id:`o${po.id}-K`, pt:q, walls:[w.id], label:`${opName(po)} - đường kính`, nom:po.dk ?? 90, tol:10});
    }
    if (P.length > 2) out.push({id:`s|${a.key}|${b.key}`, seg:[a, b], walls:[w.id], whole:true, parts:P.slice(1).map((q, i) => `s|${P[i].key}|${q.key}`), label:`Đoạn ${wn} cả tường`, nom:wmm(w), tol:10});
  });
  // Ghép theo thứ tự đi vòng: tới mặt trụ góc -> mặt trụ vuông góc tường (cạnh 1) -> mặt trụ song song tường (cạnh 2) -> tường kế
  const used = new Set(), cnt = new Map();
  const nameCorner = it => { const n = (cnt.get(it.corner) || 0) + 1; cnt.set(it.corner, n); it.label = `${opName(it.corner)} - cạnh ${n}`; return it; };
  S.walls.forEach(w => {
    const L = lists.get(w.id);
    L.forEach(it => {
      if (used.has(it)) return;
      if (it.corner && !it.atEnd) {
        // đoạn trụ góc ở đầu tường: để tường đi tới góc này đọc (nếu có)
        const other = [...lists.values()].flat().find(x => x !== it && x.corner === it.corner && x.atEnd && !used.has(x));
        if (other) return;
      }
      if (it.corner && it.atEnd) {
        const other = [...lists.values()].flat().find(x => x !== it && x.corner === it.corner && !used.has(x));
        if (other) { used.add(other); out.push(nameCorner(other)); }
        used.add(it); out.push(nameCorner(it)); return;
      }
      used.add(it); out.push(it.corner ? nameCorner(it) : it);
    });
  });
  [...lists.values()].flat().forEach(it => { if (!used.has(it)) { used.add(it); out.push(it.corner ? nameCorner(it) : it); } });
  S.ops.filter(isFree).forEach(o => {
    const nm = opName(o), pt = {x: o.x, y: o.y}, A = wallById(o.wallId), B = wallById(o.wallId2);
    out.push({id:`o${o.id}-W`, pt, walls:[], label:`${nm} - chiều ngang`, nom:o.w, tol:10});
    out.push({id:`o${o.id}-D`, pt, walls:[], label:`${nm} - chiều sâu`, nom:o.d, tol:10});
    if (A) out.push({id:`o${o.id}-X`, pt, walls:[A.id], label:`${nm} - cách tường ${wallName(A)}`, nom:o.dA, tol:10});
    if (B) out.push({id:`o${o.id}-Y`, pt, walls:[B.id], label:`${nm} - cách tường ${wallName(B)}`, nom:o.dB, tol:10});
  });
  if (S.walls.length) out.push({id:'ceil', walls:[], label:'Chiều cao trần', nom:S.ceil, tol:10});
  for (let i = 0; i < S.walls.length; i++) for (let j = i+1; j < S.walls.length; j++) {
    const A = S.walls[i], B = S.walls[j], v = vertex(A, B);
    if (v) out.push({id:`c${A.id}-${B.id}`, walls:[A.id, B.id], pt:v.p, label:`Góc tại ${pname(vkey(v.p.x, v.p.y))}`, nom:v.a, unit:'°', tol:1});
  }
  return out;
}
const curItem = () => selId ? items().find(x => x.id === selId) : null;
function selWalls() { const it = curItem(); return it ? it.walls : []; }

// ---------- Dựng lại bản vẽ theo số đo thực + sai số khép kín ----------
// Nét tay chỉ cho hình dáng. Mỗi số đo nhập vào sẽ chỉnh lại hình theo kích thước thật.
// Đường đo đi lần lượt A→B→C… quanh công trình; điểm cuối so với điểm đầu = sai số khép kín.
const mval = (a, b) => S.meas[`s|${a}|${b}`] ?? S.meas[`s|${b}|${a}`] ?? null;
function angleMeas(wa, wb) {
  const i = S.walls.indexOf(wa), j = S.walls.indexOf(wb), [A, B] = i < j ? [wa, wb] : [wb, wa];
  const v = S.meas[`c${A.id}-${B.id}`]; return v > 0 && v < 360 ? v : null;
}
function effLens(w, P) {
  // Độ dài từng đoạn con: số đo thực nếu có; chưa đo thì giữ độ dài hiện tại (hoặc chia phần còn lại của "cả tường")
  const Lmm = segLen(w) * sc(), c = [], e = [], m = [], unk = []; let known = 0;
  for (let i = 1; i < P.length; i++) {
    const ci = Math.max(0, (P[i].t - P[i-1].t) * Lmm), v = mval(P[i-1].key, P[i].key);
    let adj = 0;
    [[P[i-1], i - 1 > 0], [P[i], i < P.length - 1]].forEach(([pt, mid]) => { if (mid && pt.key[0] === 'v') { const tw = wallAtEnd(w, pt.x, pt.y); if (tw && sideOf(tw) === 0) adj += thMM(tw) / 2; } });
    c.push(ci); if (v > 0) { e.push(v + adj); m.push(true); known += v + adj; } else { e.push(ci); m.push(false); unk.push(i - 1); }
  }
  const M = P.length > 2 ? mval(P[0].key, P[P.length-1].key) : null;
  if (unk.length && M > 0) { const rest = Math.max(0, M - known), cs = unk.reduce((s, i) => s + c[i], 0) || 1; unk.forEach(i => e[i] = rest * c[i] / cs); }
  return {e, m};
}
function solve(over) {
  const nodes = new Map(), edges = [], info = new Map();
  S.walls.forEach(w => {
    const P = wallPoints(w), {e: eff, m: mask} = effLens(w, P), L = segLen(w) || 1, ux = w.ux ?? (w.x2 - w.x1) / L, uy = w.uy ?? (w.y2 - w.y1) / L;
    info.set(w.id, {P, eff});
    let last = 0, acc = 0, unm = [];
    for (let i = 1; i < P.length; i++) {
      acc += eff[i-1]; if (!mask[i-1]) unm.push(i - 1);
      if (P[i].key[0] === 'v') {
        const key = `${w.id}|${P[last].key}|${P[i].key}`, d = over ? (over.get(key) || 0) : 0;
        if (d && unm.length) { const j = unm.reduce((x, y) => eff[y] > eff[x] ? y : x); const nv = Math.max(0, eff[j] + d); acc += nv - eff[j]; eff[j] = nv; }
        edges.push({w, a: P[last].key, b: P[i].key, len: acc, ux, uy, key, adj: unm.length > 0});
        acc = 0; last = i; unm = [];
      }
    }
    P.forEach(p => { if (p.key[0] === 'v' && !nodes.has(p.key)) nodes.set(p.key, {x: p.x, y: p.y}); });
  });
  const adj = new Map();
  edges.forEach(e => [e.a, e.b].forEach(k => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(e); }));
  const pos = new Map(), used = new Set(), gaps = [], par = new Map();
  const visit = (u, inE, inD) => {
    for (const e of adj.get(u) || []) {
      if (used.has(e)) continue; used.add(e);
      const fwd = e.a === u, v = fwd ? e.b : e.a;
      let dx = fwd ? e.ux : -e.ux, dy = fwd ? e.uy : -e.uy;
      if (inE && inE.w !== e.w) {
        const th = angleMeas(inE.w, e.w);
        if (th != null) {
          const ax = -inD.x, ay = -inD.y, sg = (ax * dy - ay * dx) >= 0 ? 1 : -1, r = sg * th * Math.PI / 180;
          dx = ax * Math.cos(r) - ay * Math.sin(r); dy = ax * Math.sin(r) + ay * Math.cos(r);
        }
      }
      const pu = pos.get(u), p = {x: pu.x + dx * e.len / sc(), y: pu.y + dy * e.len / sc()};
      if (!pos.has(v)) { pos.set(v, p); par.set(v, {e, from: u, d: {x: dx, y: dy}}); visit(v, e, {x: dx, y: dy}); }
      else { const q = pos.get(v), gx = (p.x - q.x) * sc(), gy = (p.y - q.y) * sc(); gaps.push({key: v, from: u, e, d0: {x: dx, y: dy}, p, q, d: Math.hypot(gx, gy), gx, gy}); }
    }
  };
  for (const [k, n] of nodes) if (!pos.has(k)) { pos.set(k, {x: n.x, y: n.y}); visit(k, null, null); }
  return {pos, gaps, info, par};
}
const segsMeasured = () => { const segs = items().filter(it => it.id.startsWith('s|') && !it.whole); return segs.length > 0 && segs.every(it => S.meas[it.id] != null); };
const allMeasured = () => segsMeasured() && S.meas.ceil != null;
// Khi chưa đo đủ: cho các đoạn chưa đo trong vòng co giãn để hình luôn khép kín
function closeOpenLoops(r) {
  const over = new Map();
  r.gaps.forEach(g => {
    if (g.d < 0.01) return;
    const anc = new Map(), vs = []; let x = g.key;
    while (true) { anc.set(x, vs.length); const pp = r.par.get(x); if (!pp) break; vs.push(pp); x = pp.from; }
    const us = []; x = g.from;
    while (!anc.has(x)) { const pp = r.par.get(x); if (!pp) break; us.push(pp); x = pp.from; }
    if (!anc.has(x)) return;
    const loop = [...us.map(p => ({e: p.e, d: p.d, s: 1})), {e: g.e, d: g.d0, s: 1}, ...vs.slice(0, anc.get(x)).map(p => ({e: p.e, d: p.d, s: -1}))];
    [['x', g.gx], ['y', g.gy]].forEach(([c, gv]) => {
      if (Math.abs(gv) < 0.01) return;
      const it = loop.find(l => l.e.adj && Math.abs(l.d[c]) > 0.99);
      if (it) over.set(it.e.key, (over.get(it.e.key) || 0) - gv / (it.s * it.d[c]));
    });
  });
  return over.size ? solve(over) : r;
}
function bake() {
  let r = solve(); if (!segsMeasured() && r.gaps.length) r = closeOpenLoops(r);
  const {pos, info} = r, R = v => Math.round(v * 1e4) / 1e4, remap = new Map();
  pos.forEach((p, k) => { p.x = R(p.x); p.y = R(p.y); remap.set(k, vkey(p.x, p.y)); });
  S.ops.forEach(o => {
    const wi = info.get(o.wallId); if (!wi) return;
    const {P, eff} = wi, tot = eff.reduce((a, b) => a + b, 0) || 1; let cum = 0;
    for (let i = 0; i < P.length; i++) {
      if (i > 0) cum += eff[i-1];
      if (P[i].key === 'o' + o.id + 'a') { o.w = eff[i]; o.t = (cum + o.w / 2) / tot; break; }
      if (P[i].key === 'o' + o.id + 'c') { o.t = cum / tot; break; }
    }
    const H = S.meas[`o${o.id}-H`], Sl = S.meas[`o${o.id}-S`], W = S.meas[`o${o.id}-W`];
    const D = S.meas[`o${o.id}-D`], E = S.meas[`o${o.id}-E`];
    if (D > 0) o.d = D; if (E > 0) o.e = E;
    if (isCorner(o)) {
      const g = cornerGeo(o);
      [['a', g && g.w1], ['b', g && g.w2]].forEach(([s2, ww]) => {
        if (!ww) return; const pi = info.get(ww.id); if (!pi) return;
        const idx = pi.P.findIndex(p => p.key === 'o' + o.id + s2); if (idx < 0) return;
        const near0 = Math.hypot(ww.x1 - g.P.x, ww.y1 - g.P.y) < 0.5;
        o[s2] = near0 ? pi.eff.slice(0, idx).reduce((x, y) => x + y, 0) : pi.eff.slice(idx).reduce((x, y) => x + y, 0);
      });
    }
    if (H > 0) o.h = H; if (Sl >= 0 && Sl != null) o.sill = Sl; if (W > 0) o.w = W;
    const Rc = S.meas[`o${o.id}-R`]; if (Rc >= 0 && Rc != null) o.rec = Rc;
    const Kd = S.meas[`o${o.id}-K`]; if (Kd > 0) o.dk = Kd;
  });
  S.walls.forEach(w => {
    const P = info.get(w.id).P, a = pos.get(P[0].key), b = pos.get(P[P.length-1].key);
    if (a && b) { w.x1 = a.x; w.y1 = a.y; w.x2 = b.x; w.y2 = b.y; }
    const d = S.ops.filter(o => o.wallId === w.id && (o.type === 'door' || o.type === 'door2')).map(o => S.meas[`o${o.id}-T`]).filter(v => v > 0);
    if (d.length) w.th = d[d.length - 1]; else delete w.th;
  });
  S.walls.filter(c => c.cap).forEach(c => {
    const P = info.get(c.id).P, v = mval(P[0].key, P[P.length-1].key); if (!(v > 0)) return;
    S.walls.forEach(o => { if (!o.cap && [[c.x1, c.y1], [c.x2, c.y2]].some(([x, y]) => Math.hypot(o.x1 - x, o.y1 - y) < 0.5 || Math.hypot(o.x2 - x, o.y2 - y) < 0.5)) o.th = v; });
  });
  S.ops.filter(isFree).forEach(o => {
    const X = S.meas[`o${o.id}-X`], Y = S.meas[`o${o.id}-Y`]; if (X >= 0 && X != null) o.dA = X; if (Y >= 0 && Y != null) o.dB = Y;
    placeFree(o);
  });
  if (S.meas.ceil > 0) S.ceil = S.meas.ceil;
  syncCutPeaks();
  const rk = k => remap.get(k) || k, rid = id => { if (!id || !id.startsWith('s|')) return id; const [, a, b] = id.split('|'); return `s|${rk(a)}|${rk(b)}`; };
  const nm = {}; Object.entries(S.meas).forEach(([id, v]) => nm[rid(id)] = v);
  S.meas = nm; selId = rid(selId);
}
function closure() {
  const segs = items().filter(it => it.id.startsWith('s|') && !it.whole);
  const done = segs.filter(it => S.meas[it.id] != null).length;
  return {gaps: solve().gaps, final: segs.length > 0 && done === segs.length && S.meas.ceil != null, done, total: segs.length};
}
function closureText(c) {
  if (!c.gaps.length) return null;
  const LB = labels();
  return c.gaps.map(g => {
    const n = (LB.get(g.key) || {name: '?'}).name;
    return {n, d: g.d, gx: g.gx, gy: g.gy, bad: g.d > 10};
  });
}

// ---------- Vẽ ----------
function hatchPattern() {
  // Gạch chéo 45° kiểu ANSI31: bước nét ~45 mm thật, nét mảnh xám đậm, tự co giãn theo zoom
  const dev = Math.max(4, Math.min(96, Math.round(45 / sc() * V.z * dpr)));
  if (!hatchPattern.c || hatchPattern.n !== dev) {
    const c = document.createElement('canvas'); c.width = c.height = dev;
    const g = c.getContext('2d'); g.strokeStyle = '#3f3f46'; g.lineWidth = Math.max(0.8, 0.6 * dpr);
    g.beginPath(); g.moveTo(-1, dev + 1); g.lineTo(dev + 1, -1); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(dev - 1, dev + 1); g.lineTo(dev + 1, dev - 1); g.stroke();
    hatchPattern.c = c; hatchPattern.n = dev; hatchPattern.p = ctx.createPattern(c, 'repeat');
  }
  try { hatchPattern.p.setTransform(new DOMMatrix([1/(V.z*dpr), 0, 0, 1/(V.z*dpr), 0, 0])); } catch (e) {}
  return hatchPattern.p;
}
function drawGrid(W, H) {
  const ppm = V.z / sc();
  const steps = [10, 50, 100, 500, 1000, 5000, 10000, 50000];
  const minor = steps.find(s => s * ppm >= 14) || 50000;
  const major = minor * (String(minor)[0] === '1' ? 5 : 2);
  const x0 = -V.ox / ppm, y0 = -V.oy / ppm, x1 = (W - V.ox) / ppm, y1 = (H - V.oy) / ppm;
  const lines = (step, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath();
    for (let m = Math.floor(x0 / step) * step; m <= x1; m += step) { const x = Math.round(m * ppm + V.ox) + .5; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let m = Math.floor(y0 / step) * step; m <= y1; m += step) { const y = Math.round(m * ppm + V.oy) + .5; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  };
  lines(minor, '#eef1f5'); lines(major, '#d6dbe3');
  const f = v => v >= 1000 ? (v / 1000) + ' m' : v + ' mm';
  $('scale').textContent = `Trần ${Math.round(S.ceil)} mm${S.meas.ceil != null ? ' ✓' : ' (chưa đo)'} · ô nhỏ ${f(minor)} · ô lớn ${f(major)}`;
}
function drawDims(th, k) {
  if (!S.walls.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  S.walls.forEach(w => { x0 = Math.min(x0, w.x1, w.x2); x1 = Math.max(x1, w.x1, w.x2); y0 = Math.min(y0, w.y1, w.y2); y1 = Math.max(y1, w.y1, w.y2); });
  // Mỗi phía lấy các điểm của tường nằm trên cạnh ngoài cùng phía đó (đầu tường, chân tường chữ T, mép cửa)
  const side = (horiz, at) => {
    const v = [];
    S.walls.forEach(w => {
      if (horiz ? (w.y1 === at && w.y2 === at) : (w.x1 === at && w.x2 === at)) wallPoints(w).forEach(p => v.push(horiz ? p.x : p.y));
    });
    return v.sort((p, q) => p - q).filter((x, i, r) => i === 0 || x - r[i-1] > tol(1));
  };
  const g = th + 22 * k;
  ctx.font = `${11 * k}px sans-serif`; ctx.lineWidth = k;
  const chain = (vals, at, horiz, out) => {
    if (vals.length < 2) return;
    ctx.strokeStyle = '#111'; ctx.beginPath();
    if (horiz) { ctx.moveTo(vals[0], at); ctx.lineTo(vals[vals.length-1], at); }
    else { ctx.moveTo(at, vals[0]); ctx.lineTo(at, vals[vals.length-1]); }
    ctx.stroke();
    ctx.strokeStyle = '#dc2626'; ctx.beginPath();
    vals.forEach(v => { const a = 6*k; if (horiz) { ctx.moveTo(v, at - a); ctx.lineTo(v, at + a); } else { ctx.moveTo(at - a, v); ctx.lineTo(at + a, v); } });
    ctx.stroke();
    ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = out < 0 ? 'alphabetic' : 'top';
    for (let i = 1; i < vals.length; i++) {
      const a = vals[i-1], b = vals[i]; if ((b - a) * V.z < 26) continue;
      const txt = String(Math.round((b - a) * sc())), m = (a + b) / 2, d = out * 3 * k;
      if (horiz) ctx.fillText(txt, m, at + d);
      else { ctx.save(); ctx.translate(at + d, m); ctx.rotate(-Math.PI / 2); ctx.textBaseline = out < 0 ? 'alphabetic' : 'top'; ctx.fillText(txt, 0, 0); ctx.restore(); }
    }
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  };
  const T = side(true, y0), Lf = side(false, x0), ends = (a, d) => a.length > 1 ? [a[0], a[a.length-1]] : d;
  // không vẽ lặp: bỏ dòng tổng khi chuỗi chỉ 1 đoạn, bỏ chuỗi phía đối diện khi giống hệt
  const same = (p, q) => p.length === q.length && p.every((v, i) => Math.abs(v - q[i]) < 0.5);
  const B = side(true, y1), R = side(false, x1);
  chain(T, y0 - g, true, -1);  if (T.length > 2) chain(ends(T, [x0, x1]), y0 - g - 22*k, true, -1);
  chain(Lf, x0 - g, false, -1); if (Lf.length > 2) chain(ends(Lf, [y0, y1]), x0 - g - 22*k, false, -1);
  if (!same(B, T)) chain(B, y1 + g, true, 1);
  if (!same(R, Lf)) chain(R, x1 + g, false, 1);
}
// Ký hiệu theo quy cách bản vẽ kiến trúc (hệ trục cục bộ: tường nằm theo trục x, dày th)
function leaf(hx, face, r, dirX, sy, k) {
  // Cánh cửa: tấm mỏng 40 mm vuông góc tường, cung mở nét liền mảnh bán kính = bề rộng cánh
  const lt = Math.max(40 / sc(), 2*k), y0 = face, y1 = face + sy * r;
  ctx.fillStyle = '#fff'; ctx.lineWidth = k;
  ctx.beginPath(); ctx.rect(dirX > 0 ? hx : hx - lt, Math.min(y0, y1), lt, Math.abs(r)); ctx.fill(); ctx.stroke();
  const aLeaf = sy > 0 ? Math.PI/2 : -Math.PI/2, aWall = dirX > 0 ? 0 : Math.PI;
  let d = aLeaf - aWall; while (d > Math.PI) d -= 2*Math.PI; while (d < -Math.PI) d += 2*Math.PI;
  ctx.lineWidth = 0.7 * k; ctx.beginPath(); ctx.arc(hx, face, r, aWall, aWall + d, d < 0); ctx.stroke();
}
function freeRef(o, w) {
  const L = segLen(w) || 1, nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L;
  return {nx, ny, half: (Math.abs(nx) > Math.abs(ny) ? o.w : o.d) / 2, th: sideOf(w) === 0 ? thMM(w) / 2 : 0};
}
function placeFree(o) {
  const rows = [];
  [[wallById(o.wallId), o.sa, o.dA], [wallById(o.wallId2), o.sb, o.dB]].forEach(([w, sg, dist]) => {
    if (!w) return; const r = freeRef(o, w);
    rows.push([r.nx, r.ny, r.nx * w.x1 + r.ny * w.y1 + sg * (r.th + dist + r.half) / sc()]);
  });
  if (rows.length === 2) { const [[a, b, c], [d, e, f]] = rows, det = a * e - b * d; if (Math.abs(det) > 1e-6) { o.x = (c * e - b * f) / det; o.y = (a * f - c * d) / det; } }
}
function makeFree(p) {
  // Tham chiếu: tường ngang gần nhất và tường dọc gần nhất
  const T = TYPES.column, o = {id: S.nid++, type: 'column', at: 'free', x: p.x, y: p.y, w: T.w, d: T.d, h: 0};
  let ha = null, hd = Infinity, va = null, vd = Infinity;
  S.walls.forEach(w => {
    const L = segLen(w) || 1, d = pdist(p, {x: w.x1, y: w.y1}, {x: w.x2, y: w.y2});
    if (Math.abs(w.x2 - w.x1) / L > 0.7) { if (d < hd) { hd = d; ha = w; } } else if (d < vd) { vd = d; va = w; }
  });
  const ref = (w) => { const r = freeRef(o, w), sd = (p.x - w.x1) * r.nx + (p.y - w.y1) * r.ny; return [sd >= 0 ? 1 : -1, Math.max(0, Math.round(Math.abs(sd) * sc() - r.th - r.half))]; };
  if (ha) { o.wallId = ha.id; [o.sa, o.dA] = ref(ha); }
  if (va) { if (!ha) { o.wallId = va.id; [o.sa, o.dA] = ref(va); } else { o.wallId2 = va.id; [o.sb, o.dB] = ref(va); } }
  if (!o.wallId) return null;
  placeFree(o); return o;
}
// Đa giác tường: tường ngoài dày ra phía ngoài từ nét (mặt trong); nối góc lồi bằng cách kéo dài đầu tường
// Bề dày từng khúc tường (mm): trụ có cạnh trái/phải khác nhau làm khúc tường bên lồi nhiều mỏng đi
// Trái/phải theo người đứng trong phòng nhìn vào trụ. Trả về bề dày khúc tường phía t nhỏ (L) và t lớn (R)
function lowTIsLeft(o) {
  const w = wallById(o.wallId), L = segLen(w) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, nx = -uy, ny = ux;
  const sd = sideOf(w), out = sd !== 0 ? sd : -(o.fy || 1), fx = nx * out, fy = ny * out;
  return (ux * fy - uy * fx) < 0;
}
function colThick(o, base) {
  const pl = o.d ?? 200, pr = o.e ?? o.d ?? 200, m = Math.min(pl, pr), left = lowTIsLeft(o);
  const pLow = left ? pl : pr, pHigh = left ? pr : pl;
  return {L: base - (pLow - m), R: base - (pHigh - m)};
}
function wallPolys(w, th, sides) {
  if (w.cap) return [];
  const full = wallPoly(w, th, sides); if (!full) return [];
  const base = thMM(w), cols = S.ops.filter(o => o.wallId === w.id && o.type === 'column' && !o.at && (o.d ?? 200) !== (o.e ?? o.d ?? 200)).sort((a, b) => a.t - b.t);
  if (!cols.length) { full.ta = 0; full.tb = 1; return [full]; }
  // chia tường thành các khúc tại tâm trụ; khúc nào mỏng thì mặt trong lùi ra, mặt ngoài giữ thẳng
  const cuts = [0, ...cols.map(o => o.t), 1], thk = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const v = [];
    if (i > 0) v.push(colThick(cols[i-1], base).R);
    if (i < cols.length) v.push(colThick(cols[i], base).L);
    thk.push(Math.max(20, Math.min(...v)));
  }
  const [p0, p1, p2, p3] = full, lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const L = segLen(w), sd = sides.get(w.id) || 0;
  // tham số dọc đa giác (có phần kéo dài đầu tường) ứng với vị trí t trên tường
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  const s0 = ((w.x1 - p0[0]) * ux + (w.y1 - p0[1]) * uy);
  const tp = t => i => i === 0 ? 0 : i === cuts.length - 1 ? 1 : (s0 + cuts[i] * L) / len;
  const at = tp();
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = at(i), b = at(i + 1), f = Math.min(1, thk[i] / base);
    let A0 = lerp(p0, p1, a), B0 = lerp(p0, p1, b), B1 = lerp(p3, p2, b), A1 = lerp(p3, p2, a);
    // p0-p1 và p3-p2 là 2 mặt tường; mặt ngoài giữ nguyên, mặt trong dời theo tỉ lệ bề dày
    const outerIsP0 = sd < 0 || (sd === 0 && false);
    if (sd === 0) { const c0 = lerp(A0, A1, .5), c1 = lerp(B0, B1, .5); A0 = lerp(c0, A0, f); A1 = lerp(c0, A1, f); B0 = lerp(c1, B0, f); B1 = lerp(c1, B1, f); }
    else if (outerIsP0) { A1 = lerp(A0, A1, f); B1 = lerp(B0, B1, f); }
    else { A0 = lerp(A1, A0, f); B0 = lerp(B1, B0, f); }
    const qd = [A0, B0, B1, A1]; qd.ta = cuts[i]; qd.tb = cuts[i + 1]; out.push(qd);
  }
  return out;
}
function wallPoly(w, th, sides) {
  const L = segLen(w); if (!L) return null;
  const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, nx = -uy, ny = ux, sd = sides.get(w.id) || 0;
  const o0 = sd === 0 ? -th / 2 : (sd > 0 ? 0 : -th), o1 = sd === 0 ? th / 2 : (sd > 0 ? th : 0);
  const ext = (x, y, sgn) => {
    const ow = wallAtEnd(w, x, y); if (!ow) return 0;
    const onEnd = Math.hypot(ow.x1 - x, ow.y1 - y) < 0.5 || Math.hypot(ow.x2 - x, ow.y2 - y) < 0.5; if (!onEnd) return 0;
    const os = sides.get(ow.id) || 0, oth = thMM(ow) / sc() * (th / (thMM(w) / sc()));  // lấp góc đúng bằng bề dày tường kia
    if (sd === 0) return os === 0 ? th / 2 : 0;
    const Lo = segLen(ow) || 1, far = Math.hypot(ow.x1 - x, ow.y1 - y) < 0.5 ? {x: ow.x2, y: ow.y2} : {x: ow.x1, y: ow.y1};
    const u2x = (far.x - x) / Lo, u2y = (far.y - y) / Lo;
    return (u2x * nx + u2y * ny) * sd < -0.5 ? oth : 0;  // góc lồi: kéo dài để lấp góc ngoài
  };
  const e0 = ext(w.x1, w.y1), e1 = ext(w.x2, w.y2);
  const A = {x: w.x1 - ux * e0, y: w.y1 - uy * e0}, B = {x: w.x2 + ux * e1, y: w.y2 + uy * e1};
  return [[A.x + nx * o0, A.y + ny * o0], [B.x + nx * o0, B.y + ny * o0], [B.x + nx * o1, B.y + ny * o1], [A.x + nx * o1, A.y + ny * o1]];
}
function drawCorner(o, th, k) {
  const g = cornerGeo(o); if (!g) return;
  const a = (o.a || 300) / sc(), b = (o.b || 300) / sc(), {P, u1, u2} = g;
  const t1 = Math.max(thMM(g.w1) / sc(), th), t2 = g.w2 ? Math.max(thMM(g.w2) / sc(), th) : t1;
  // u2 hướng vào trong so với tường 1, nên phía ngoài tường 1 là -u2 (và ngược lại)
  const pts = [{x: P.x - u2.x * t1 - u1.x * t2, y: P.y - u2.y * t1 - u1.y * t2}, {x: P.x + u1.x * a - u2.x * t1, y: P.y + u1.y * a - u2.y * t1},
    {x: P.x + u1.x * a + u2.x * b, y: P.y + u1.y * a + u2.y * b}, {x: P.x + u2.x * b - u1.x * t2, y: P.y + u2.y * b - u1.y * t2}];
  ctx.fillStyle = '#3f3f46'; ctx.strokeStyle = '#111'; ctx.lineWidth = k;
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawOp(o, th, k, sides) {
  if (isCorner(o)) return drawCorner(o, th, k);
  if (isFree(o)) {
    const a = o.w / sc(), b = o.d / sc();
    ctx.fillStyle = '#3f3f46'; ctx.strokeStyle = '#111'; ctx.lineWidth = k;
    ctx.fillRect(o.x - a/2, o.y - b/2, a, b); ctx.strokeRect(o.x - a/2, o.y - b/2, a, b); return;
  }
  const q = opPos(o), w = q.w, ang = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
  const sd = sides ? (sides.get(w.id) || 0) : sideOf(w);
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(ang); ctx.translate(0, sd * th / 2);
  ctx.strokeStyle = '#111'; ctx.lineWidth = k;
  const fx = o.fx || 1, fy = o.fy || -1;
  if (isOpening(o)) {
    const hw = (o.w / sc()) / 2, e = th/2 + k;
    ctx.fillStyle = '#fff'; ctx.fillRect(-hw, -e, 2*hw, 2*e);
    ctx.beginPath(); ctx.moveTo(-hw, -th/2); ctx.lineTo(-hw, th/2); ctx.moveTo(hw, -th/2); ctx.lineTo(hw, th/2); ctx.stroke();
    if (o.type === 'window') {
      // Cửa sổ: 2 nét mặt tường + 2 nét khung kính ở giữa
      ctx.beginPath();
      [-th/2, th/2].forEach(y => { ctx.moveTo(-hw, y); ctx.lineTo(hw, y); });
      ctx.stroke(); ctx.lineWidth = 0.7 * k; ctx.beginPath();
      [-th*0.12, th*0.12].forEach(y => { ctx.moveTo(-hw, y); ctx.lineTo(hw, y); });
      ctx.stroke();
    } else {
      // Ngưỡng cửa: nét mảnh nối 2 mép tường phía cánh mở
      ctx.lineWidth = 0.5 * k; ctx.beginPath(); ctx.moveTo(-hw, fy * th/2); ctx.lineTo(hw, fy * th/2); ctx.stroke();
      if (o.type === 'door') leaf(-hw * fx, fy * th/2, 2*hw, fx, fy, k);
      else { leaf(-hw, fy * th/2, hw, 1, fy, k); leaf(hw, fy * th/2, hw, -1, fy, k); }
    }
  } else if (o.type === 'column') {
    // trụ phủ hết bề dày tường + lồi vào trong phòng: cạnh trái / phải có thể khác nhau
    const hw = (o.w / sc()) / 2, inn = sd !== 0 ? -sd : fy, D = th + Math.min(o.d ?? 200, o.e ?? o.d ?? 200) / sc();
    const yo = -inn * th / 2, P4 = [[-hw, yo], [hw, yo], [hw, yo + inn * D], [-hw, yo + inn * D]];
    ctx.fillStyle = '#3f3f46'; ctx.beginPath(); P4.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    const r = 7*k; ctx.translate(0, fy * (th/2 + r + 2*k));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    if (o.type === 'outlet') { ctx.moveTo(-2.5*k, -3*k); ctx.lineTo(-2.5*k, 3*k); ctx.moveTo(2.5*k, -3*k); ctx.lineTo(2.5*k, 3*k); }
    if (o.type === 'drain') { ctx.moveTo(-4*k, -4*k); ctx.lineTo(4*k, 4*k); ctx.moveTo(4*k, -4*k); ctx.lineTo(-4*k, 4*k); }
    if (o.type === 'water') { ctx.moveTo(0, -4*k); ctx.lineTo(0, 4*k); ctx.moveTo(-4*k, 0); ctx.lineTo(4*k, 0); }
    ctx.stroke();
  }
  ctx.restore();
}
function drawLabels(k, it, skip) {
  const LB = labels(), hot = new Set();
  if (skip) skip.forEach(key => LB.delete(key));
  if (it && it.seg) it.seg.forEach(p => hot.add(vkey(p.x, p.y)));
  if (it && it.pt) hot.add(vkey(it.pt.x, it.pt.y));
  ctx.font = `bold ${10*k}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  LB.forEach(p => {
    const on = hot.has(vkey(p.x, p.y)), r = (p.name.length > 1 ? 10 : 8) * k;
    ctx.fillStyle = on ? '#dc2626' : '#fff'; ctx.strokeStyle = on ? '#dc2626' : '#2563eb'; ctx.lineWidth = 1.2 * k;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : '#1d4ed8'; ctx.fillText(p.name, p.x, p.y + 0.5*k);
  });
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}
function drawSelection(k, it) {
  if (!it || !it.seg) return;
  const [a, b] = it.seg;
  ctx.strokeStyle = 'rgba(220,38,38,.75)'; ctx.lineWidth = 5*k; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}
function draw() {
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W*dpr) || cv.height !== Math.round(H*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  drawGrid(W, H);

  ctx.setTransform(dpr*V.z, 0, 0, dpr*V.z, dpr*V.ox, dpr*V.oy);
  const k = 1 / V.z, th = Math.max(S.wallMM / sc(), 6*k), it = curItem(), sel = it ? it.walls : [];
  const meas = mode === 'measure' || mode === 'angle';
  const wline = (w, lw, st) => { ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.lineCap = 'square'; ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); };
  const thw = w => Math.max((w.th || S.wallMM) / sc(), 7*k);
  const sides = new Map(S.walls.map(w => [w.id, sideOf(w)]));
  const GAPS = segsMeasured() ? solve().gaps.filter(g => g.d >= 0.5) : [], realWalls = S.walls;
  if (GAPS.length) {
    // bản sao để vẽ: đầu tường cuối đặt tại A' (đúng số đo), để hở chỗ lệch
    S.walls = realWalls.map(w => {
      const g = GAPS.find(x => x.e.w === w); if (!g) return w;
      const c = Object.assign({}, w);
      if (Math.hypot(c.x1 - g.q.x, c.y1 - g.q.y) < 0.5) { c.x1 = g.p.x; c.y1 = g.p.y; } else { c.x2 = g.p.x; c.y2 = g.p.y; }
      return c;
    });
  }
  const polys = S.walls.flatMap(w => wallPolys(w, thw(w), sides));
  const path = P => { ctx.beginPath(); P.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); };
  ctx.lineJoin = 'miter'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2 * k;
  polys.forEach(P => { if (P) { path(P); ctx.stroke(); } });
  ctx.fillStyle = '#fff'; polys.forEach(P => { if (P) { path(P); ctx.fill(); } });
  const sp = Math.max(45 / sc(), 4.5 * k);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 0.7 * k; ctx.lineCap = 'butt';
  polys.forEach(P => {
    if (!P) return;
    ctx.save(); path(P); ctx.clip();
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    ctx.beginPath();
    for (let c = Math.floor((x0 + y0) / sp) * sp; c <= x1 + y1; c += sp) { ctx.moveTo(c - y1, y1); ctx.lineTo(c - y0, y0); }
    ctx.stroke(); ctx.restore();
  });
  S.ops.forEach(o => drawOp(o, thw(wallById(o.wallId)), k, sides));
  S.walls = realWalls;
  const LBg = GAPS.length ? labels() : null;
  const drawGapMarks = () => GAPS.forEach(g => {
    const bad = g.d > 10, red = '#dc2626', col = bad ? red : '#16a34a', nm = (LBg.get(g.key) || {name: 'A'}).name;
    const tag = (txt, x, y, fg, bg) => { ctx.font = `${11*k}px sans-serif`; const wdt = ctx.measureText(txt).width + 10*k; ctx.fillStyle = bg; ctx.fillRect(x, y - 9*k, wdt, 16*k); ctx.fillStyle = fg; ctx.fillText(txt, x + 5*k, y + 3*k); };
    // nét đứt: lệch ngang rồi lệch dọc, mũi tên thẳng từ A tới A'
    const c = {x: g.p.x, y: g.q.y};
    ctx.strokeStyle = col; ctx.lineWidth = 1.5*k; ctx.setLineDash([4*k, 3*k]);
    ctx.beginPath(); ctx.moveTo(g.q.x, g.q.y); ctx.lineTo(c.x, c.y); ctx.lineTo(g.p.x, g.p.y); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(g.p.y - g.q.y, g.p.x - g.q.x), L = Math.hypot(g.p.x - g.q.x, g.p.y - g.q.y), hl = Math.min(8*k, L * 0.4);
    ctx.lineWidth = 2*k; ctx.beginPath(); ctx.moveTo(g.q.x, g.q.y); ctx.lineTo(g.p.x, g.p.y);
    ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(g.p.x - hl * Math.cos(ang - .5), g.p.y - hl * Math.sin(ang - .5));
    ctx.moveTo(g.p.x, g.p.y); ctx.lineTo(g.p.x - hl * Math.cos(ang + .5), g.p.y - hl * Math.sin(ang + .5)); ctx.stroke();
    // điểm đầu A (xanh) và điểm cuối A' (đỏ)
    ctx.font = `bold ${10*k}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3B6D11'; ctx.beginPath(); ctx.arc(g.q.x, g.q.y, 8*k, 0, Math.PI*2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(nm, g.q.x, g.q.y + 0.5*k);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = col; ctx.lineWidth = 2*k; ctx.beginPath(); ctx.arc(g.p.x, g.p.y, 8*k, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.fillText(nm + "'", g.p.x, g.p.y + 0.5*k); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    const bg = bad ? '#FCEBEB' : '#EAF3DE', fg = bad ? '#791F1F' : '#27500A';
    // nhãn ngang nằm phía đối diện nét dọc; nhãn dọc nằm phía xa điểm A
    ctx.font = `${11*k}px sans-serif`;
    const tx = `ngang ${Math.round(Math.abs(g.gx))} mm`, ty = `dọc ${Math.round(Math.abs(g.gy))} mm`;
    const wx = ctx.measureText(tx).width + 10*k, wy = ctx.measureText(ty).width + 10*k, up = g.p.y < g.q.y;
    if (Math.abs(g.gx) >= 0.5) tag(tx, (g.q.x + c.x) / 2 - wx / 2, g.q.y + (up ? 20*k : -16*k), fg, bg);
    if (Math.abs(g.gy) >= 0.5) tag(ty, g.p.x < g.q.x ? c.x - wy - 12*k : c.x + 12*k, (c.y + g.p.y) / 2, fg, bg);
  });
  drawDims(th, k);
  if (meas) {
    drawSelection(k, it); drawLabels(k, it, new Set(GAPS.map(g => g.key)));
    ctx.font = `bold ${10*k}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    S.ops.forEach(o => {
      const q = opPos(o), on = it && it.id.includes('o' + o.id), t = OPABBR[isCorner(o) ? 'corner' : isFree(o) ? 'free' : o.type] + opNo(o), wdt = (t.length * 6 + 8) * k;
      ctx.fillStyle = on ? '#dc2626' : '#f59e0b'; ctx.fillRect(q.x - wdt/2, q.y - 7*k, wdt, 14*k);
      ctx.fillStyle = '#fff'; ctx.fillText(t, q.x, q.y + 0.5*k);
    });
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  drawGapMarks();
  if (mode === 'elev' && elevWall) { const w = wallById(elevWall); if (w) { ctx.strokeStyle = 'rgba(245,158,11,.85)'; ctx.lineWidth = 6 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); } }
  if (stroke && stroke.length > 1) {
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2*k; ctx.lineCap = 'round'; ctx.setLineDash([6*k, 4*k]);
    ctx.beginPath(); stroke.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke(); ctx.setLineDash([]);
  }
}

