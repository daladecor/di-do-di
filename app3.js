async function onlineUrl(text) {
  const key = (VS.engine || 'device') + '|' + (VS.fptVoice || '') + '|' + text;
  if (ttsCache.has(key)) return ttsCache.get(key);
  let url;
  if (VS.engine === 'google') {
    url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + encodeURIComponent(text);
  } else if (VS.engine === 'fpt' || VS.engine === 'bank') {
    if (!VS.fptKey) throw new Error('no key');
    url = URL.createObjectURL(new Blob([await fptFetch(text, VS.fptKey, VS.fptVoice)], {type: 'audio/mpeg'}));
  } else throw new Error('device');
  ttsCache.set(key, url); return url;
}
async function sayOnline(text) {
  const url = await onlineUrl(text);
  audioEl.pause(); audioEl.src = url; audioEl.playbackRate = VS.rate || 1;
  await audioEl.play();
  await new Promise(res => { const fin = () => { audioEl.onended = audioEl.onerror = null; res(); }; audioEl.onended = fin; audioEl.onerror = fin; setTimeout(fin, 3000 + text.length * 150); });
}
async function say(text) {
  if (VS.engine === 'bank') {
    try { try { speechSynthesis.cancel(); } catch (e) {} await sayBank(text); return; }
    catch (e) { if (!(VS.fptKey && navigator.onLine !== false)) return sayDevice(text); }
  }
  if (VS.engine && VS.engine !== 'device' && navigator.onLine !== false) {
    try { try { speechSynthesis.cancel(); } catch (e) {} await sayOnline(text); return; }
    catch (e) { if (!say.warned) { say.warned = true; msg('Giọng online không dùng được, chuyển sang giọng máy'); } }
  }
  return sayDevice(text);
}
function sayDevice(text) {
  return new Promise(res => {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'vi-VN'; if (viVoice) u.voice = viVoice; u.rate = VS.rate || 1; u.pitch = VS.pitch || 1;
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      u.onend = fin; u.onerror = fin; setTimeout(fin, 1500 + text.length * 120);
      speechSynthesis.speak(u);
    } catch (e) { res(); }
  });
}
let rec = null;
function stopVoice() { stopBank(); try { audioEl.pause(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} try { rec && rec.abort(); } catch (e) {} rec = null; }
function parseNumber(t) {
  const s = t.replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2'), m = s.match(/\d+(?:[.,]\d+)?/);
  if (!m) return null;
  let v = Number(m[0].replace(',', '.'));
  if (/mét/.test(t) && !/mi\s?li|mm/.test(t) && v < 100) v *= 1000;
  return v;
}
function parseSegment(t) {
  const i = t.indexOf('đoạn'); if (i < 0) return null;
  const toks = t.slice(i + 4).trim().split(/\s+/), out = [];
  for (const tok of toks) {
    const w = tok.replace(/[.,?!]/g, '');
    if (REV[w]) out.push(REV[w]);
    else if (/^[a-z]{1,3}$/.test(w)) out.push(...w.toUpperCase());
    else if (out.length) break;
    if (out.length >= 2) break;
  }
  return out.length >= 2 ? out.join('') : null;
}
function handleSpeech(t) {
  if ($('elev').classList.contains('show') && elMode === 'measure') {
    const tl = t.toLowerCase(); msg('🎤 ' + tl);
    if (/tiếp|bỏ qua/.test(tl)) return elFocus('step+', true);
    if (/lại|nhắc/.test(tl)) return elFocus(null, true);
    const v = parseNumber(tl);
    if (v != null) { const it = elevItems().find(x => x.id === elSel); if (it) { elApply(it, v); elevRefresh(); } return elFocus('next', true); }
    return;
  }
  t = t.toLowerCase().trim(); msg('🎤 ' + t);
  const seg = parseSegment(t);
  if (seg) {
    const rv = seg[1] + seg[0];
    const it = items().find(x => x.seg && (x.label.startsWith('Đoạn ' + seg) || x.label.startsWith('Đoạn ' + rv)));
    if (it) { focusItem(it, true); return; }
    say('Không có đoạn ' + spoken(seg)); return;
  }
  if (/tiếp|bỏ qua|kế/.test(t)) { step(1); return; }
  if (/lại|nhắc/.test(t)) { const it = curItem(); if (it) focusItem(it, true); return; }
  if (/dừng|thôi/.test(t)) { guide = false; renderSheet(); stopVoice(); return; }
  const v = parseNumber(t), it = curItem();
  if (v != null && it) { typed = String(v); enterValue(); return; }
  msg('Không hiểu: ' + t + '. Nói "đoạn A B" hoặc đọc số đo.');
}
function listen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { msg('Máy không hỗ trợ nhận giọng nói. Nhập số rồi bấm Enter.'); return; }
  try {
    stopVoice();
    rec = new SR(); rec.lang = 'vi-VN'; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = e => handleSpeech(e.results[0][0].transcript);
    rec.onerror = e => msg(e.error === 'no-speech' ? 'Không nghe thấy. Bấm 🎤 hoặc nhập số.' : 'Không dùng được micro (cần mạng và quyền micro). Nhập số rồi bấm Enter.');
    rec.onend = () => { rec = null; $('voice').classList.remove('rec'); };
    rec.start(); $('voice').classList.add('rec'); msg('🎤 Đang nghe… đọc số đo hoặc "đoạn A B"');
  } catch (e) { msg('Không dùng được micro ở đây. Nhập số rồi bấm Enter.'); }
}
$('voice').onclick = () => { if (mode !== 'measure' && mode !== 'angle') setMode('measure'); listen(); };

// ---------- Nét tường trên mặt dựng (mặt cắt): tường / mái / trần xéo có bề dày + hatch ----------
// Quy tắc: điểm cao nhất của trần luôn bằng chiều cao trần
const cutPeakIdx = it => { const m = Math.max(...it.pts.map(p => p.y)); return it.pts.map((p, i) => Math.abs(p.y - m) < 0.5 ? i : -1).filter(i => i >= 0); };
// Nét trần luôn vừa mặt dựng: 2 đầu sát 2 tường, không lố ra ngoài, không quá sàn/trần; đỉnh cao nhất = cao trần
function syncCutPeaks() {
  const H = S.ceil || 2700;
  Object.entries(S.elev || {}).forEach(([wid, arr]) => {
    const w = wallById(Number(wid)); if (!w || !arr) return; const L = wmm(w);
    arr.forEach(it => {
      if (it.type !== 'cut' || !it.pts.length) return;
      const P = it.pts, n = P.length, closed = n > 2 && Math.hypot(P[0].x - P[n-1].x, P[0].y - P[n-1].y) < 1;
      P.forEach(p => { p.x = Math.max(0, Math.min(L, p.x)); p.y = Math.max(0, Math.min(H, p.y)); });
      if (!closed && n >= 2) { const ltr = P[0].x <= P[n-1].x; P[0].x = ltr ? 0 : L; P[n-1].x = ltr ? L : 0; }
      for (let i = P.length - 1; i > 0; i--) if (Math.hypot(P[i].x - P[i-1].x, P[i].y - P[i-1].y) < 1) P.splice(i, 1);
      if (P.length) cutPeakIdx(it).forEach(i => P[i].y = H);
    });
  });
}
const cutEndIdx = it => { const n = it.pts.length, closed = n > 2 && Math.hypot(it.pts[0].x - it.pts[n-1].x, it.pts[0].y - it.pts[n-1].y) < 1; return closed ? [] : [0, n - 1]; };
// Cao độ mặt dưới nét tường tại x (mm); null nếu không có nét nào phủ x. Bỏ qua đoạn đứng.
function cutTopAt(items, x) {
  let best = null;
  items.forEach(it => {
    if (it.type !== 'cut') return;
    for (let i = 0; i < it.pts.length - 1; i++) {
      const a = it.pts[i], b = it.pts[i + 1]; if (Math.abs(b.x - a.x) < 1) continue;
      const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x), first = i === 0 || i === it.pts.length - 2, mg = first ? 600 : 0.5;
      if (x < lo - mg || x > hi + mg) continue;
      const xc = Math.max(lo, Math.min(hi, x));   // mép ngoài tường hai bên lấy cao độ chân mái
      const z = a.y + (b.y - a.y) * (xc - a.x) / (b.x - a.x); best = best == null ? z : Math.max(best, z);
    }
  });
  return best;
}
function extendCut(it, xa, xb) {
  const P = it.pts.map(p => ({x: p.x, y: p.y})), n = P.length; if (n < 2 || Math.hypot(P[0].x - P[n-1].x, P[0].y - P[n-1].y) < 1) return it;
  const ext = (a, b, xt) => { const dx = b.x - a.x; if (Math.abs(dx) < 1) return null; return {x: xt, y: a.y + (b.y - a.y) * (xt - a.x) / dx}; };
  const ltr = P[0].x <= P[n-1].x, e0 = ext(P[0], P[1], ltr ? xa : xb), e1 = ext(P[n-1], P[n-2], ltr ? xb : xa);
  if (e0) P.unshift(e0); if (e1) P.push(e1);
  return Object.assign({}, it, {pts: P});
}
// Đa giác dải nét tường: đường vẽ là mặt trong, dày ra phía xa tâm phòng
function cutBand(it, cx, cz) {
  const P = it.pts, n = P.length, t = it.t ?? 110; if (n < 2) return null;
  const N = []; let sum = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = P[i+1].x - P[i].x, dy = P[i+1].y - P[i].y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    N.push({x: nx, y: ny}); sum += nx * ((P[i].x + P[i+1].x) / 2 - cx) + ny * ((P[i].y + P[i+1].y) / 2 - cz);
  }
  const s = sum >= 0 ? 1 : -1, off = [];
  for (let i = 0; i < n; i++) {
    const a = N[Math.max(0, i - 1)], b = N[Math.min(n - 2, i)];
    let mx = a.x + b.x, my = a.y + b.y; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    const k = Math.min(3, 1 / Math.max(0.33, mx * b.x + my * b.y));   // nối góc kiểu miter
    off.push({x: P[i].x + s * mx * t * k, y: P[i].y + s * my * t * k});
  }
  return [...P, ...off.reverse()];
}
// Mái / trần xéo trong 3D: vùng phủ và cao độ mặt dưới tại 1 điểm mặt bằng
function roofList() {
  const R = [];
  Object.entries(S.elev || {}).forEach(([wid, arr]) => {
    const w = wallById(Number(wid)); if (!w || !arr || !arr.some(it => it.type === 'cut')) return;
    const F = elevFrame(w), S2 = sc(), p0 = F.at(0), p1 = F.at(F.L), ax = (p1.x - p0.x) / (F.L / S2), ay = (p1.y - p0.y) / (F.L / S2);
    const m = F.at(F.L / 2), off = F.face / S2, dist = rayDist({x: m.x + F.ix * (off + 1 / S2), y: m.y + F.iy * (off + 1 / S2)}, F.ix, F.iy, w);
    R.push({w, F, arr, depth: isFinite(dist) ? dist * S2 : 4000, back: thMM(w) + 5,
      xOf: P => ((P.x - p0.x) * ax + (P.y - p0.y) * ay) * S2 / ((ax * ax + ay * ay) || 1),
      dOf: P => ((P.x - p0.x) * F.ix + (P.y - p0.y) * F.iy) * S2 - F.face});
  });
  return R;
}
function ceilAtPlan(R, P, H) {
  let best = null;
  R.forEach(r => { const d = r.dOf(P); if (d < -r.back - 1 || d > r.depth + 1) return; const z = cutTopAt(r.arr, r.xOf(P)); if (z != null) best = best == null ? z : Math.max(best, z); });
  return best ?? H;
}

// ---------- Dựng 3D: xem trong app + xuất .dae (COLLADA) cho SketchUp ----------
// Mỗi khối là lăng trụ đứng: đa giác mặt bằng (mm) + cao độ z0..z1 (mm)
function build3D() {
  const S2 = sc(), H = S.ceil || 2700, LB = labels(), blocks = [], RF = roofList(), topAt = P => ceilAtPlan(RF, P, H);
  const mm = p => [p[0] * S2, -p[1] * S2];   // y mặt bằng hướng xuống -> lật cho đúng chiều 3D
  const sides = new Map(S.walls.map(w => [w.id, sideOf(w)]));
  const addHex = (name, mat, poly, z0s, z1s) => blocks.push({name, mat, poly: poly.map(mm), z0s, z1s, z0: Math.min(...z0s), z1: Math.max(...z1s)});
  const add = (name, mat, poly, z0, z1) => { if (z1 - z0 > 0.5 && poly.length >= 3) blocks.push({name, mat, poly: poly.map(mm), z0, z1}); };
  const nm = k => (LB.get(k) || {name: '?'}).name;
  S.walls.forEach(w => {
    if (w.cap) return;
    const P = wallPoints(w), wn = 'Tuong ' + nm(P[0].key) + nm(P[P.length-1].key);
    const L = segLen(w), Lmm = L * S2, quads = wallPolys(w, thMM(w) / S2, sides);
    const ops = S.ops.filter(o => o.wallId === w.id && isOpening(o)).map(o => ({o, a: o.t - o.w / 2 / Lmm, b: o.t + o.w / 2 / Lmm}));
    // hộc/kệ âm vào tường (vẽ ở mặt dựng): khoét mặt trong tường sâu d
    const FE = (S.elev && S.elev[w.id] || []).some(it => it.type === 'shape' && it.closed) ? elevFrame(w) : null;
    (S.elev && S.elev[w.id] || []).forEach(it => {
      if (it.type !== 'shape' || !it.closed || it.pts.length < 3) return;
      const xs = it.pts.map(p => p.x), zs = it.pts.map(p => p.y), tOf = p => ((p.x - w.x1) * (w.x2 - w.x1) + (p.y - w.y1) * (w.y2 - w.y1)) / (L * L);
      const t0 = tOf(FE.at(Math.min(...xs))), t1 = tOf(FE.at(Math.max(...xs)));
      ops.push({niche: it, a: Math.min(t0, t1), b: Math.max(t0, t1), z0: Math.max(0, Math.min(...zs)), z1: Math.min(H, Math.max(...zs)), d: it.d ?? 300, F: FE});
    });
    ops.sort((x, y) => x.a - y.a);
    quads.forEach(q => {
      const ta = q.ta ?? 0, tb = q.tb ?? 1, [p0, p1, p2, p3] = q;
      const ex = p1[0] - p0[0], ey = p1[1] - p0[1], E2 = ex * ex + ey * ey || 1;
      const fr = t => {
        if (t <= ta + 1e-9) return 0; if (t >= tb - 1e-9) return 1;
        const wx = w.x1 + (w.x2 - w.x1) * t, wy = w.y1 + (w.y2 - w.y1) * t;
        return Math.max(0, Math.min(1, ((wx - p0[0]) * ex + (wy - p0[1]) * ey) / E2));
      };
      const lp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const sub = (u, v) => { const fu = fr(u), fv = fr(v); return [lp(p0, p1, fu), lp(p0, p1, fv), lp(p3, p2, fv), lp(p3, p2, fu)]; };
      // các vị trí t trên tường ứng với đỉnh nét mái -> chia khúc để đỉnh tường gãy đúng chỗ
      const brk = []; RF.forEach(r => { const x0 = r.xOf({x: w.x1, y: w.y1}), x1 = r.xOf({x: w.x2, y: w.y2}); if (Math.abs(x1 - x0) < 1) return; r.arr.forEach(it => it.type === 'cut' && it.pts.forEach(p => brk.push((p.x - x0) / (x1 - x0)))); });
      const solid = (nmS, u, v, z0, fixedTop) => {
        const ts = [u, ...brk.filter(t => t > u + 1e-6 && t < v - 1e-6).sort((a, b) => a - b), v];
        for (let i = 0; i < ts.length - 1; i++) {
          const q4 = sub(ts[i], ts[i + 1]);
          const tops = q4.map(c => fixedTop ?? topAt({x: c[0], y: c[1]}));
          if (tops.every(z => z - z0 > 0.5)) addHex(nmS, 'tuong', q4, [z0, z0, z0, z0], tops);
        }
      };
      let cur = ta;
      ops.forEach(({o, a, b, niche, z0, z1, d, F}) => {
        const u = Math.max(a, ta), v = Math.min(b, tb); if (v <= u) return;
        if (u > cur) solid(wn, cur, u, 0);
        if (niche) {
          const nmN = 'Hoc ' + ((S.elev[w.id] || []).filter(x => x.type === 'shape').indexOf(niche) + 1);
          if (z0 > 0.5) solid(wn + ' - duoi ' + nmN, u, v, 0, z0);
          solid(wn + ' - tren ' + nmN, u, v, z1);
          const q4 = sub(u, v), thW = thMM(w);
          // mặt nào của tường quay vào phòng đang vẽ mặt dựng
          const p3In = ((q4[3][0] - q4[0][0]) * F.ix + (q4[3][1] - q4[0][1]) * F.iy) > 0;
          if (d < thW - 0.5) {
            const f = d / thW, lp2 = (a2, b2) => [a2[0] + (b2[0] - a2[0]) * f, a2[1] + (b2[1] - a2[1]) * f];
            const back = p3In ? [q4[0], q4[1], lp2(q4[2], q4[1]), lp2(q4[3], q4[0])] : [lp2(q4[0], q4[3]), lp2(q4[1], q4[2]), q4[2], q4[3]];
            addHex(wn + ' - lung ' + nmN, 'tuong', back, [z0, z0, z0, z0], [z1, z1, z1, z1]);
          } else {
            // hộc sâu hơn tường: thêm hộp phía sau tường
            const off = F.face / S2, P = (x, dd) => { const p = F.at(x); return [p.x + F.ix * (off - dd / S2), p.y + F.iy * (off - dd / S2)]; };
            const xs = niche.pts.map(p => p.x), xa = Math.min(...xs), xb = Math.max(...xs), tk = 20;
            add(nmN + ' - lung', 'hop', [P(xa - tk, d), P(xb + tk, d), P(xb + tk, d + tk), P(xa - tk, d + tk)], z0 - tk, z1 + tk);
            add(nmN + ' - hong trai', 'hop', [P(xa - tk, thW), P(xa, thW), P(xa, d), P(xa - tk, d)], z0 - tk, z1 + tk);
            add(nmN + ' - hong phai', 'hop', [P(xb, thW), P(xb + tk, thW), P(xb + tk, d), P(xb, d)], z0 - tk, z1 + tk);
            add(nmN + ' - day', 'hop', [P(xa, thW), P(xb, thW), P(xb, d), P(xa, d)], z0 - tk, z0);
            add(nmN + ' - nap', 'hop', [P(xa, thW), P(xb, thW), P(xb, d), P(xa, d)], z1, z1 + tk);
          }
          cur = v; return;
        }
        const poly = sub(u, v), nmO = opName(o);
        if (o.type === 'window') { const sl = o.sill ?? 900; add(wn + ' - duoi ' + nmO, 'tuong', poly, 0, sl); solid(wn + ' - tren ' + nmO, u, v, sl + o.h); }
        else solid(wn + ' - tren ' + nmO, u, v, o.h);
        cur = v;
      });
      if (cur < tb) solid(wn, cur, tb, 0);
    });
  });
  // Trụ
  S.ops.filter(o => o.type === 'column').forEach(o => {
    const name = opName(o);
    if (isFree(o)) { const a = o.w / S2 / 2, b = o.d / S2 / 2; add(name, 'tru', [[o.x - a, o.y - b], [o.x + a, o.y - b], [o.x + a, o.y + b], [o.x - a, o.y + b]], 0, topAt({x: o.x, y: o.y})); return; }
    if (isCorner(o)) {
      const g = cornerGeo(o); if (!g) return;
      const a = (o.a || 300) / S2, b = (o.b || 300) / S2, {P, u1, u2} = g, t1 = thMM(g.w1) / S2, t2 = g.w2 ? thMM(g.w2) / S2 : t1;
      add(name, 'tru', [[P.x - u2.x * t1 - u1.x * t2, P.y - u2.y * t1 - u1.y * t2], [P.x + u1.x * a - u2.x * t1, P.y + u1.y * a - u2.y * t1],
        [P.x + u1.x * a + u2.x * b, P.y + u1.y * a + u2.y * b], [P.x + u2.x * b - u1.x * t2, P.y + u2.y * b - u1.y * t2]], 0, topAt(P));
      return;
    }
    const q = opPos(o), w = q.w, ang = Math.atan2(w.y2 - w.y1, w.x2 - w.x1), c = Math.cos(ang), s = Math.sin(ang);
    const sd = sides.get(w.id) || 0, th = thMM(w) / S2, inn = sd !== 0 ? -sd : (o.fy || -1);
    const hw = o.w / S2 / 2, D = th + Math.min(o.d ?? 200, o.e ?? o.d ?? 200) / S2, yo = -inn * th / 2;
    const toW = ([lx, ly]) => { const y = ly + sd * th / 2; return [q.x + c * lx - s * y, q.y + s * lx + c * y]; };
    add(name, 'tru', [[-hw, yo], [hw, yo], [hw, yo + inn * D], [-hw, yo + inn * D]].map(toW), 0, topAt({x: q.x, y: q.y}));
  });
  const ptBlock = (...a) => ptBlockTo(blocks, ...a);
  // Ổ điện / cấp nước / thoát nước đặt từ mặt bằng
  S.ops.filter(o => ['outlet', 'water', 'drain'].includes(o.type)).forEach(o => {
    const w = wallById(o.wallId); if (!w) return;
    const F = elevFrame(w), off = F.face / S2, E = elevData(w), P = E.points.find(p => p.o === o); if (!P) return;
    const pt = (x, d) => { const p = F.at(x); return [p.x + F.ix * (off + d / S2), p.y + F.iy * (off + d / S2)]; };
    ptBlock(opName(o), o.type, P.x, P.z, o.dk, pt);
  });
  // Chi tiết vẽ trên mặt dựng
  Object.entries(S.elev || {}).forEach(([wid, arr]) => {
    const w = wallById(Number(wid)); if (!w || !arr || !arr.length) return;
    const F = elevFrame(w), off = F.face / S2;
    const pt = (x, d) => { const p = F.at(x); return [p.x + F.ix * (off + d / S2), p.y + F.iy * (off + d / S2)]; };
    const strip = (x0, x1, d0, d1) => [pt(x0, d0), pt(x1, d0), pt(x1, d1), pt(x0, d1)];
    arr.forEach((it, idx) => {
      const nmI = `${EL_N[it.type]} ${arr.filter(x => x.type === it.type).indexOf(it) + 1} (${wallName(w)})`;
      if (it.type === 'cut') {
        const B = cutBand(it, F.L / 2, Math.min(H, 1200)); if (!B) return;
        const r = RF.find(x => x.w === w), depth = r ? r.depth : 3000, back = -thMM(w);
        const fr2 = B.map(p => [...mm(pt(p.x, back)), p.y]), bk2 = B.map(p => [...mm(pt(p.x, depth)), p.y]), tris = [];
        earClip(B.map(p => [p.x, p.y])).forEach(([a, b, c]) => { tris.push([fr2[a], fr2[c], fr2[b]]); tris.push([bk2[a], bk2[b], bk2[c]]); });
        for (let i = 0; i < fr2.length; i++) { const j = (i + 1) % fr2.length; tris.push([fr2[i], fr2[j], bk2[j]]); tris.push([fr2[i], bk2[j], bk2[i]]); }
        blocks.push({name: nmI, mat: 'mai', tris}); return;
      }
      if (it.type === 'dam') {
        const m = F.at((it.x0 + it.x1) / 2), dist = rayDist({x: m.x + F.ix * (off + 1 / S2), y: m.y + F.iy * (off + 1 / S2)}, F.ix, F.iy, w);
        const len = isFinite(dist) ? dist * S2 : 3000;
        add(nmI, 'dam', strip(it.x0, it.x1, 0, len), H - it.h, H);
      } else if (it.type === 'tran') add(nmI, 'tran', strip(it.x0, it.x1, 0, it.d ?? 600), H - it.h, H);
      else if (it.type === 'shape') {
        if (it.closed) return;   // hộc kín: đã khoét vào tường ở phần dựng tường
        if (it.pts.length < 3) return;
        const d = it.d ?? 600, tris = [], fr = it.pts.map(p => [...mm(pt(p.x, 0)), p.y]), bk = it.pts.map(p => [...mm(pt(p.x, d)), p.y]);
        earClip(it.pts.map(p => [p.x, p.y])).forEach(([a, b, c]) => { tris.push([fr[a], fr[c], fr[b]]); tris.push([bk[a], bk[b], bk[c]]); });
        for (let i = 0; i < fr.length; i++) { const j = (i + 1) % fr.length; tris.push([fr[i], fr[j], bk[j]]); tris.push([fr[i], bk[j], bk[i]]); }
        blocks.push({name: nmI, mat: 'hop', tris});
      } else ptBlock(nmI, it.type, it.x, it.z, it.dk, pt);
    });
  });
  // Sàn: khung bao toàn bộ
  if (blocks.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    blocks.forEach(b => b.poly && b.poly.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
    blocks.push({name: 'San', mat: 'san', poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0: -100, z1: 0});
  }
  return blocks;
}
// Khối 3D cho ổ điện (hộp 70x120 nổi 10) và ống tròn (cấp nước Ø50 nổi 50, thoát nước Ø tuỳ, mỏng 5)
function ptBlockTo(blocks, name, type, x, z, dk, pt) {
  const S2 = sc(), mm = p => [p[0] * S2, -p[1] * S2];
  if (type === 'socket' || type === 'switch' || type === 'outlet') {
    blocks.push({name, mat: 'diem', poly: [pt(x - OD.w / 2, 0), pt(x + OD.w / 2, 0), pt(x + OD.w / 2, OD.n), pt(x - OD.w / 2, OD.n)].map(mm), z0: z - OD.h / 2, z1: z + OD.h / 2});
    return;
  }
  const r = type === 'drain' ? (dk ?? 90) / 2 : CN.d / 2, len = type === 'drain' ? 5 : CN.n, N = 16, tris = [];
  const ring = d => Array.from({length: N}, (_, i) => { const a = i / N * Math.PI * 2, p = pt(x + r * Math.cos(a), d); return [...mm(p), z + r * Math.sin(a)]; });
  const A = ring(0), B = ring(len), cA = [...mm(pt(x, 0)), z], cB = [...mm(pt(x, len)), z];
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; tris.push([A[i], A[j], B[j]], [A[i], B[j], B[i]], [cB, B[i], B[j]], [cA, A[j], A[i]]); }
  blocks.push({name, mat: type === 'drain' ? 'thoat' : 'ong', tris});
}
// Tam giác của một lăng trụ (mặt hướng ra ngoài)
// Chia đa giác (có thể lõm) thành tam giác
function earClip(P) {
  const idx = P.map((_, i) => i), out = []; let A = 0;
  for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; A += x1 * y2 - x2 * y1; }
  if (A < 0) idx.reverse();
  const cross = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 500) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 0) continue;
      if (idx.some(p => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      out.push([a, b, c]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx.slice());
  return out;
}
function prismTris(b) {
  if (b.tris) return b.tris;
  let P = b.poly.slice(); let A = 0;
  for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; A += x1 * y2 - x2 * y1; }
  const zb = b.z0s ? b.z0s.slice() : P.map(() => b.z0), zt = b.z1s ? b.z1s.slice() : P.map(() => b.z1);
  if (A < 0) { P.reverse(); zb.reverse(); zt.reverse(); }
  if (b.z0s) {
    const T = [], V = (i, z) => [P[i][0], P[i][1], z];
    for (let i = 1; i < P.length - 1; i++) { T.push([V(0, zt[0]), V(i, zt[i]), V(i+1, zt[i+1])]); T.push([V(0, zb[0]), V(i+1, zb[i+1]), V(i, zb[i])]); }
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; T.push([V(i, zb[i]), V(j, zb[j]), V(j, zt[j])]); T.push([V(i, zb[i]), V(j, zt[j]), V(i, zt[i])]); }
    return T;
  }
  const T = [], v = (p, z) => [p[0], p[1], z];
  for (let i = 1; i < P.length - 1; i++) { T.push([v(P[0], b.z1), v(P[i], b.z1), v(P[i+1], b.z1)]); T.push([v(P[0], b.z0), v(P[i+1], b.z0), v(P[i], b.z0)]); }
  for (let i = 0; i < P.length; i++) {
    const a = P[i], c = P[(i + 1) % P.length];
    T.push([v(a, b.z0), v(c, b.z0), v(c, b.z1)]); T.push([v(a, b.z0), v(c, b.z1), v(a, b.z1)]);
  }
  return T;
}
const MAT3D = {mai: [0.80, 0.55, 0.45], tuong: [0.93, 0.92, 0.89], tru: [0.62, 0.62, 0.64], san: [0.78, 0.74, 0.68], dam: [0.70, 0.71, 0.74], tran: [0.97, 0.97, 0.96], hop: [0.85, 0.72, 0.52], diem: [0.88, 0.88, 0.86], ong: [0.55, 0.70, 0.90], thoat: [0.30, 0.30, 0.33]};
function toDAE(blocks) {
  const esc = t => String(t).replace(/[<>&"]/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;'}[c]));
  const f = n => (Math.round(n * 10) / 10).toString();
  let geo = '', nodes = '';
  blocks.forEach((b, i) => {
    const T = prismTris(b), pos = T.flat().flat().map(f), n = pos.length;
    geo += `<geometry id="g${i}" name="${esc(b.name)}"><mesh><source id="g${i}-p"><float_array id="g${i}-a" count="${n}">${pos.join(' ')}</float_array>` +
      `<technique_common><accessor source="#g${i}-a" count="${n / 3}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>` +
      `<vertices id="g${i}-v"><input semantic="POSITION" source="#g${i}-p"/></vertices><triangles material="m" count="${T.length}"><input semantic="VERTEX" source="#g${i}-v" offset="0"/><p>${[...Array(n / 3).keys()].join(' ')}</p></triangles></mesh></geometry>`;
    nodes += `<node id="n${i}" name="${esc(b.name)}"><instance_geometry url="#g${i}"><bind_material><technique_common><instance_material symbol="m" target="#m-${b.mat}"/></technique_common></bind_material></instance_geometry></node>`;
  });
  const eff = Object.entries(MAT3D).map(([k, c]) => `<effect id="e-${k}"><profile_COMMON><technique sid="t"><lambert><diffuse><color>${c.join(' ')} 1</color></diffuse></lambert></technique></profile_COMMON></effect>`).join('');
  const mats = Object.keys(MAT3D).map(k => `<material id="m-${k}" name="${k}"><instance_effect url="#e-${k}"/></material>`).join('');
  return `<?xml version="1.0" encoding="utf-8"?>\n<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">` +
    `<asset><contributor><authoring_tool>Do dac cong trinh</authoring_tool></contributor><unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>` +
    `<library_effects>${eff}</library_effects><library_materials>${mats}</library_materials><library_geometries>${geo}</library_geometries>` +
    `<library_visual_scenes><visual_scene id="s" name="DoDac"><node id="root" name="Mat bang do dac">${nodes}</node></visual_scene></library_visual_scenes>` +
    `<scene><instance_visual_scene url="#s"/></scene></COLLADA>`;
}
// Xem 3D (three.js tải lúc mở lần đầu; có mạng 1 lần là app lưu lại dùng offline)
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
let v3d = null;
async function open3D() {
  if (!S.walls.length) { msg('Chưa có bản vẽ'); return; }
  const o = $('v3d'); o.classList.add('show');
  o.querySelector('.hd span').textContent = '3D · trần ' + Math.round(S.ceil || 2700) + ' mm';
  try {
    if (!window.THREE) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js');
    if (!THREE.OrbitControls) await loadScript('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js');
  } catch (e) { $('v3dmsg').textContent = 'Cần mạng ở lần mở 3D đầu tiên để tải bộ hiển thị 3D. Bạn vẫn xuất được file SketchUp.'; return; }
  $('v3dmsg').textContent = '';
  const box = $('v3dc'), W = box.clientWidth, Hh = box.clientHeight;
  if (!v3d) {
    const r = new THREE.WebGLRenderer({antialias: true}); r.setPixelRatio(Math.min(2, devicePixelRatio)); box.appendChild(r.domElement);
    const cam = new THREE.PerspectiveCamera(45, W / Hh, 10, 200000); cam.up.set(0, 0, 1);
    const sc3 = new THREE.Scene(); sc3.background = new THREE.Color(0xf1f5f9);
    sc3.add(new THREE.HemisphereLight(0xffffff, 0x9ca3af, 0.85)); const dl = new THREE.DirectionalLight(0xffffff, 0.55); dl.position.set(-0.6, -1, 1.4); sc3.add(dl);
    const ctl = new THREE.OrbitControls(cam, r.domElement); ctl.enableDamping = true;
    v3d = {r, cam, sc3, ctl, grp: null};
    const loop = () => { if ($('v3d').classList.contains('show')) { ctl.update(); r.render(sc3, cam); } requestAnimationFrame(loop); }; loop();
  }
  v3d.r.setSize(W, Hh); v3d.cam.aspect = W / Hh; v3d.cam.updateProjectionMatrix();
  if (v3d.grp) v3d.sc3.remove(v3d.grp);
  const grp = new THREE.Group(), blocks = build3D();
  const mats = Object.fromEntries(Object.entries(MAT3D).map(([k, c]) => [k, new THREE.MeshLambertMaterial({color: new THREE.Color(...c), side: THREE.DoubleSide})]));
  const edgeM = new THREE.LineBasicMaterial({color: 0x334155});
  blocks.forEach(b => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(prismTris(b).flat().flat(), 3)); g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, mats[b.mat])); grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), edgeM));
  });
  v3d.sc3.add(grp); v3d.grp = grp;
  const bb = new THREE.Box3().setFromObject(grp), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), R = Math.max(sz.x, sz.y, sz.z);
  v3d.ctl.target.copy(c); v3d.cam.position.set(c.x - R * 0.8, c.y - R * 1.5, c.z + R * 1.3); v3d.ctl.update();
}
function exportDAE() {
  const txt = toDAE(build3D()), name = `do-dac-${new Date().toISOString().slice(0, 10)}.dae`;
  try {
    const url = URL.createObjectURL(new Blob([txt], {type: 'model/vnd.collada+xml'}));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    msg('Đã xuất ' + name + ' · SketchUp: File › Import');
  } catch (e) { msg('Không tải file được ở đây'); }
}

// ---------- Mặt dựng: chọn tường -> vẽ mặt đứng nhìn từ trong phòng ----------
let elevWall = null;
function elevTap(p) {
  const w = nearWall(p, tol(30));
  if (!w || w.cap) { elevWall = null; $('elevBtn').style.display = 'none'; msg('Chạm vào bức tường cần vẽ mặt dựng'); draw(); return; }
  elevWall = w.id; $('elevBtn').style.display = 'none'; draw(); openElev();   // chạm tường là mở mặt dựng luôn
}
// Khung mặt dựng của 1 tường: x (mm, từ trái người nhìn) -> điểm trên mặt trong tường; hướng vào phòng
function elevFrame(w) {
  const L = wmm(w), Lw = segLen(w) || 1, ux = (w.x2 - w.x1) / Lw, uy = (w.y2 - w.y1) / Lw;
  const sd = sideOf(w), out = sd !== 0 ? sd : 1, fx = -uy * out, fy = ux * out, flip = (ux * fy - uy * fx) < 0;
  const at = x => { const t = flip ? x / L : 1 - x / L; return {x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t}; };
  return {L, at, ix: -fx, iy: -fy, face: sd === 0 ? thMM(w) / 2 : 0};
}
// Khoảng cách (px mặt bằng) từ p theo hướng d tới bức tường gần nhất
function rayDist(p, dx, dy, skip) {
  let best = Infinity;
  S.walls.forEach(w => {
    if (w === skip || w.cap) return;
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return;
    const qx = w.x1 - p.x, qy = w.y1 - p.y, t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
    if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, t);
  });
  return best;
}
// Dữ liệu mặt dựng (mm): x từ trái sang phải theo người đứng trong phòng nhìn vào tường
function elevData(w) {
  const L = wmm(w), H = S.ceil || 2700, Lw = segLen(w) || 1, ux = (w.x2 - w.x1) / Lw, uy = (w.y2 - w.y1) / Lw;
  const sd = sideOf(w), out = sd !== 0 ? sd : 1, fx = -uy * out, fy = ux * out;   // hướng nhìn = ra phía ngoài tường
  const flip = (ux * fy - uy * fx) < 0;   // true: t tăng là bên phải người nhìn
  const X = t => (flip ? t : 1 - t) * L, span = (a, b) => { const x1 = X(a), x2 = X(b); return [Math.min(x1, x2), Math.max(x1, x2)]; };
  const E = {L, H, name: wallName(w), opens: [], cols: [], parts: [], points: [], endT: [0, 0]};
  S.ops.filter(o => o.wallId === w.id && !o.at).forEach(o => {
    if (isOpening(o)) {
      const [x0, x1] = span(o.t - o.w / 2 / L, o.t + o.w / 2 / L), hingeLowT = (o.fx || 1) > 0;
      E.opens.push({o, x0, x1, z0: o.type === 'window' ? (o.sill ?? 900) : 0, z1: (o.type === 'window' ? (o.sill ?? 900) : 0) + o.h, hingeLeft: flip ? hingeLowT : !hingeLowT});
    } else if (o.type === 'column') { const [x0, x1] = span(o.t - o.w / 2 / L, o.t + o.w / 2 / L); E.cols.push({o, x0, x1}); }
    else E.points.push({o, x: X(o.t), z: o.type === 'drain' ? (o.dk ?? 90) / 2 : o.h});
  });
  S.ops.filter(isCorner).forEach(o => {
    const g = cornerGeo(o); if (!g || (g.w1 !== w && g.w2 !== w)) return;
    const ext = (g.w1 === w ? (o.a || 300) : (o.b || 300)) / L, atStart = Math.hypot(w.x1 - g.P.x, w.y1 - g.P.y) < 0.5;
    const [x0, x1] = atStart ? span(0, ext) : span(1 - ext, 1); E.cols.push({o, x0, x1});
  });
  wallPoints(w).forEach((p, i, P) => {
    if (i === 0 || i === P.length - 1 || p.key[0] !== 'v') return;
    const tw = wallAtEnd(w, p.x, p.y); if (!tw) return;
    const hw = thMM(tw) / 2 / L; const [x0, x1] = span(p.t - hw, p.t + hw); E.parts.push({x0, x1, name: wallName(tw)});
  });
  [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y], i) => { const ow = wallAtEnd(w, x, y); E.endT[flip ? i : 1 - i] = ow && !ow.cap ? thMM(ow) : 0; });
  return E;
}
let EV = null;   // {E, z, ox, oy}
function openElev() {
  const w = wallById(elevWall); if (!w) return; $('msg').style.display = 'none';
  const E = elevData(w); $('elev').classList.add('show');
  $('elevT').textContent = 'Mặt dựng tường ' + E.name;
  EV = {E, z: 1, ox: 0, oy: 0}; elSel = null; elTyped = ''; setElMode('draw'); fitElev(); drawElev();
}
function fitElev() {
  const c = $('elc'), W = c.clientWidth, H = c.clientHeight, E = EV.E, pad = 70;
  // chừa chỗ: 2 chuỗi kích thước bên phải (~70 px) và bên dưới (~60 px)
  const topZ = Math.max(E.H, ...((S.elev[elevWall] || []).filter(x => x.type === 'cut').flatMap(x => x.pts.map(p => p.y + (x.t ?? 110))))), hh0 = topZ;
  const ww = E.L + E.endT[0] + E.endT[1] + 800, hh = hh0 + 600;
  EV.z = Math.min((W - 90) / ww, (H - 140) / hh);
  EV.ox = (W - 70 - ww * EV.z) / 2 + (E.endT[0] + 400) * EV.z; EV.oy = (H - 60 + hh * EV.z) / 2 - 300 * EV.z;
}
function drawElev() {
  const c = $('elc'), W = c.clientWidth, H = c.clientHeight, d = devicePixelRatio || 1;
  if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
  const g = c.getContext('2d'), {E, z} = EV, k = 1 / z;
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  // hệ toạ độ mm, z hướng lên
  g.setTransform(d * z, 0, 0, -d * z, d * EV.ox, d * EV.oy);
  const rect = (x0, y0, x1, y1, fill, lw = 1) => { if (fill) { g.fillStyle = fill; g.fillRect(x0, y0, x1 - x0, y1 - y0); } g.lineWidth = lw * k; g.strokeStyle = '#111'; g.strokeRect(x0, y0, x1 - x0, y1 - y0); };
  const hatch = (x0, y0, x1, y1) => {
    g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.strokeStyle = '#444'; g.lineWidth = 0.7 * k; g.beginPath();
    const sp = Math.max(45, 5 * k); for (let s = Math.floor((x0 - y1) / sp) * sp; s <= x1 - y0; s += sp) { g.moveTo(s + y0, y0); g.lineTo(s + y1, y1); } g.stroke(); g.restore();
    rect(x0, y0, x1, y1, null, 1.4);
  };
  const tL = E.endT[0], tR = E.endT[1], slab = 120;
  // cắt sàn, trần, tường hai đầu
  const selIt = elMode === 'measure' ? (elevItems().find(x => x.id === elSel) || {}).it : null;
  const CA = S.elev[elevWall] || [], hasCut = CA.some(it => it.type === 'cut'), topAt = x => cutTopAt(CA, x) ?? E.H;
  hatch(-tL, -slab, E.L + tR, 0);   // sàn bằng mép ngoài tường hai bên, không dư
  if (!hasCut) hatch(-tL, E.H, E.L + tR, E.H + slab);
  // tường hai bên cao tới mặt dưới mái (mép ngoài lấy theo đường mái kéo dài)
  const sideWall = (x0, x1, top0, top1) => { g.save(); g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0); g.lineTo(x1, top1); g.lineTo(x0, top0); g.closePath(); g.clip();
    g.strokeStyle = '#444'; g.lineWidth = 0.7 * k; g.beginPath(); const sp = Math.max(45, 5 * k), y1 = Math.max(top0, top1); for (let s2 = Math.floor((x0 - y1) / sp) * sp; s2 <= x1; s2 += sp) { g.moveTo(s2, 0); g.lineTo(s2 + y1, y1); } g.stroke(); g.restore();
    g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0, top0); g.lineTo(x1, top1); g.lineTo(x1, 0); g.lineWidth = 1.4 * k; g.strokeStyle = '#111'; g.stroke(); };
  const extTop = x => { let best = null; CA.forEach(it => { if (it.type !== 'cut') return; const z = cutTopAt([extendCut(it, -tL, E.L + tR)], x); if (z != null) best = best == null ? z : Math.max(best, z); }); return best ?? E.H; };
  if (tL) { if (hasCut) sideWall(-tL, 0, extTop(-tL), topAt(0)); else hatch(-tL, 0, 0, E.H); }
  if (tR) { if (hasCut) sideWall(E.L, E.L + tR, topAt(E.L), extTop(E.L + tR)); else hatch(E.L, 0, E.L + tR, E.H); }
  if (!hasCut) rect(0, 0, E.L, E.H, '#fafafa', 1.6);
  else {
    // mặt tường = phần dưới đường mái / trần xéo
    const xsP = [0, E.L]; CA.forEach(it => it.type === 'cut' && it.pts.forEach(p => { if (p.x > 0 && p.x < E.L) xsP.push(p.x); }));
    const X = [...new Set(xsP)].sort((a, b) => a - b);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(E.L, 0); [...X].reverse().forEach(x => g.lineTo(x, topAt(x))); g.closePath();
    g.fillStyle = '#fafafa'; g.fill(); g.lineWidth = 1.6 * k; g.strokeStyle = '#111'; g.stroke();
  }
  CA.forEach(it => {
    if (it.type !== 'cut') return; const ex = 4 * (it.t ?? 110) + 200, itE = extendCut(it, -tL - ex, E.L + tR + ex), B = cutBand(itE, E.L / 2, Math.min(E.H, 1200)); if (!B) return;
    g.save(); g.beginPath(); g.rect(-tL, -1e5, E.L + tL + tR, 2e5); g.clip();   // mái cắt bằng mép ngoài tường hai bên
    g.save(); g.beginPath(); B.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.clip(); g.strokeStyle = '#444'; g.lineWidth = 0.7 * k;
    const n2 = itE.pts.length, sp = Math.max(45, 5 * k);
    for (let i = 0; i < n2 - 1; i++) {
      const a = itE.pts[i], b = itE.pts[i + 1], oa = B[2 * n2 - 1 - i], ob = B[2 * n2 - 2 - i], Q = [a, b, ob, oa];
      const rising = (b.x - a.x) * (b.y - a.y) > 0, xs2 = Q.map(p => p.x), ys2 = Q.map(p => p.y);
      const x0 = Math.min(...xs2) - 5, x1 = Math.max(...xs2) + 5, y0 = Math.min(...ys2) - 5, y1 = Math.max(...ys2) + 5;
      g.save(); g.beginPath(); Q.forEach((p, j) => j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.clip(); g.beginPath();
      if (!rising) for (let s2 = Math.floor((x0 - y1) / sp) * sp; s2 <= x1 - y0; s2 += sp) { g.moveTo(s2 + y0, y0); g.lineTo(s2 + y1, y1); }
      else for (let s2 = Math.floor((x0 + y0) / sp) * sp; s2 <= x1 + y1; s2 += sp) { g.moveTo(s2 - y0, y0); g.lineTo(s2 - y1, y1); }
      g.stroke(); g.restore();
    }
    g.restore();
    g.beginPath(); B.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.lineWidth = (it === selIt ? 2.4 : 1.4) * k; g.strokeStyle = it === selIt ? '#dc2626' : '#111'; g.stroke();
    g.restore();
    // mép cắt đứng ở 2 đầu
    [[-tL], [E.L + tR]].forEach(([x]) => { const zi = cutTopAt([itE], x); if (zi == null) return; let zo = null;
      for (let i = 0; i < B.length; i++) { const a = B[i], b = B[(i + 1) % B.length]; if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) { const y = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); if (Math.abs(y - zi) > 1) zo = zo == null ? y : (Math.abs(y - zi) > Math.abs(zo - zi) ? y : zo); } }
      if (zo != null) { g.beginPath(); g.moveTo(x, zi); g.lineTo(x, zo); g.lineWidth = 1.4 * k; g.strokeStyle = '#111'; g.stroke(); } });
  });
  E.parts.forEach(p => hatch(p.x0, 0, p.x1, E.H));
  E.cols.forEach(p => { rect(p.x0, 0, p.x1, E.H, '#d4d4d8', 1.2); g.beginPath(); g.moveTo(p.x0, 0); g.lineTo(p.x1, E.H); g.moveTo(p.x1, 0); g.lineTo(p.x0, E.H); g.lineWidth = 0.5 * k; g.stroke(); });
  E.opens.forEach(p => {
    const fr = 50;
    rect(p.x0, p.z0, p.x1, p.z1, '#fff', 1.4);
    if (p.o.type === 'window') {
      rect(p.x0 + fr, p.z0 + fr, p.x1 - fr, p.z1 - fr, '#eef6fc', 0.8);
      const mx = (p.x0 + p.x1) / 2; g.beginPath(); g.moveTo(mx, p.z0 + fr); g.lineTo(mx, p.z1 - fr); g.lineWidth = 0.8 * k; g.stroke();
    } else {
      rect(p.x0 + fr, p.z0, p.x1 - fr, p.z1 - fr, '#fbf7f0', 0.8);
      // nét đứt chỉ phía bản lề (quy ước mặt đứng cửa)
      const leaves = p.o.type === 'door2' ? [[p.x0 + fr, (p.x0 + p.x1) / 2, true], [(p.x0 + p.x1) / 2, p.x1 - fr, false]] : [[p.x0 + fr, p.x1 - fr, p.hingeLeft]];
      g.setLineDash([60, 40]); g.lineWidth = 0.7 * k; g.beginPath();
      leaves.forEach(([a, b, hl]) => { const hx = hl ? a : b, lx = hl ? b : a, mz = (p.z0 + p.z1 - fr) / 2; g.moveTo(lx, p.z0); g.lineTo(hx, mz); g.lineTo(lx, p.z1 - fr); });
      g.stroke(); g.setLineDash([]);
    }
  });
  // ổ điện / cấp nước / thoát nước (vẽ trên mặt dựng hoặc đặt từ mặt bằng)
  const drawPt = (t, x, z, dk) => {
    g.lineWidth = k; g.strokeStyle = '#111';
    if (t === 'socket' || t === 'switch' || t === 'outlet') {
      g.fillStyle = '#fff'; g.fillRect(x - OD.w / 2, z - OD.h / 2, OD.w, OD.h); g.strokeRect(x - OD.w / 2, z - OD.h / 2, OD.w, OD.h);
      g.beginPath(); [z - 28, z + 28].forEach(zz => { g.moveTo(x - 10, zz - 9); g.lineTo(x - 10, zz + 9); g.moveTo(x + 10, zz - 9); g.lineTo(x + 10, zz + 9); }); g.stroke();
    } else if (t === 'pipe' || t === 'water') {
      g.beginPath(); g.arc(x, z, CN.d / 2, 0, Math.PI * 2); g.fillStyle = '#dbeafe'; g.fill(); g.stroke();
    } else { g.beginPath(); g.arc(x, z, (dk ?? 90) / 2, 0, Math.PI * 2); g.lineWidth = 1.4 * k; g.stroke(); }
  };
  E.points.forEach(p => drawPt(p.o.type, p.x, p.z, p.o.dk));
  // chi tiết vẽ trên mặt dựng
  const A = S.elev[elevWall] || [];
  A.forEach(it => {
    if (it.type === 'cut') return;
    const hot = it === selIt; g.strokeStyle = hot ? '#dc2626' : '#111';
    if (it.type === 'dam' || it.type === 'tran') {
      g.fillStyle = it.type === 'dam' ? '#e5e7eb' : '#f5f5f4'; g.fillRect(it.x0, E.H - it.h, it.x1 - it.x0, it.h);
      if (it.type === 'tran') g.setLineDash([80, 50]); g.lineWidth = (hot ? 2.4 : 1.4) * k; g.strokeRect(it.x0, E.H - it.h, it.x1 - it.x0, it.h); g.setLineDash([]);
    } else if (it.type === 'shape') {
      g.beginPath(); it.pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); if (it.closed) { g.closePath(); g.fillStyle = 'rgba(254,243,199,.7)'; g.fill(); }
      g.lineWidth = (hot ? 2.4 : 1.4) * k; g.stroke();
    } else {
      g.lineWidth = (hot ? 2 : 1) * k; g.fillStyle = '#fff';
      drawPt(it.type, it.x, it.z, it.dk);
    }
  });
  if (elStroke && elStroke.length > 1) { g.strokeStyle = '#2563eb'; g.lineWidth = 2 * k; g.setLineDash([6 * k, 4 * k]); g.beginPath(); elStroke.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.setLineDash([]); }
  // ---- kích thước (vẽ trong toạ độ màn hình cho chữ đứng thẳng)
  g.setTransform(d, 0, 0, d, 0, 0);
  const sx = x => EV.ox + x * z, sy = y => EV.oy - y * z;
  g.font = '11px sans-serif'; g.lineWidth = 1;
  const chainH = (vals, yPx) => {
    vals = [...new Set(vals.map(v => Math.round(v)))].sort((a, b) => a - b);
    g.strokeStyle = '#111'; g.beginPath(); g.moveTo(sx(vals[0]), yPx); g.lineTo(sx(vals[vals.length - 1]), yPx); g.stroke();
    g.strokeStyle = '#dc2626'; g.beginPath(); vals.forEach(v => { g.moveTo(sx(v), yPx - 6); g.lineTo(sx(v), yPx + 6); }); g.stroke();
    g.fillStyle = '#111'; g.textAlign = 'center';
    for (let i = 1; i < vals.length; i++) { const a = vals[i - 1], b = vals[i]; if ((b - a) * z >= 24) g.fillText(String(b - a), sx((a + b) / 2), yPx - 4); }
  };
  const chainV = (vals, xPx) => {
    vals = [...new Set(vals.map(v => Math.round(v)))].sort((a, b) => a - b);
    g.strokeStyle = '#111'; g.beginPath(); g.moveTo(xPx, sy(vals[0])); g.lineTo(xPx, sy(vals[vals.length - 1])); g.stroke();
    g.strokeStyle = '#dc2626'; g.beginPath(); vals.forEach(v => { g.moveTo(xPx - 6, sy(v)); g.lineTo(xPx + 6, sy(v)); }); g.stroke();
    g.fillStyle = '#111';
    for (let i = 1; i < vals.length; i++) { const a = vals[i - 1], b = vals[i]; if ((b - a) * z < 18) continue; g.save(); g.translate(xPx + 4, sy((a + b) / 2)); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(String(b - a), 0, 10); g.restore(); }
  };
  const xs = [0, E.L]; E.opens.forEach(p => xs.push(p.x0, p.x1)); E.cols.forEach(p => xs.push(p.x0, p.x1)); E.parts.forEach(p => xs.push(p.x0, p.x1)); E.points.forEach(p => xs.push(p.x));
  const zx = [];
  A.forEach(it => { if (it.x0 != null) { xs.push(it.x0, it.x1); zx.push(E.H - it.h); } else if (it.pts) it.pts.forEach(p => { xs.push(p.x); zx.push(p.y); }); else { xs.push(it.x); zx.push(it.z); } });
  const yB = sy(-slab) + 22, nX = new Set(xs.filter(v => v >= 0 && v <= E.L).map(Math.round)).size; chainH(xs, yB); if (nX > 2) chainH([0, E.L], yB + 22);
  const zs = [0, ...(A.some(x => x.type === 'cut') ? [] : [E.H]), ...zx.filter(v => v >= 0)]; E.opens.forEach(p => zs.push(p.z0, p.z1)); E.points.forEach(p => zs.push(p.z));
  const xR = sx(E.L + tR) + 26, nZ = new Set(zs.filter(v => v >= 0 && v <= E.H).concat([E.H]).map(Math.round)).size; chainV(zs, xR); if (nZ > 2) chainV([0, E.H], xR + 24);
  // điểm đo: số thứ tự đỉnh nét tường / hình, và đường kích thước đỏ của hạng mục đang đo
  if (elMode === 'measure') {
    A.forEach(it => {
      if (it.type !== 'cut' && it.type !== 'shape') return;
      g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      it.pts.forEach((p, i) => { if (it.type === 'cut' && i === it.pts.length - 1 && Math.hypot(p.x - it.pts[0].x, p.y - it.pts[0].y) < 1) return;
        g.fillStyle = '#fff'; g.strokeStyle = '#2563eb'; g.lineWidth = 1.2; g.beginPath(); g.arc(sx(p.x), sy(p.y), 8, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#1d4ed8'; g.fillText(String(i + 1), sx(p.x), sy(p.y) + 0.5); });
      g.textBaseline = 'alphabetic';
    });
    const cur = elevItems().find(x => x.id === elSel), mk = cur && elMark(cur);
    if (mk) {
      g.strokeStyle = '#dc2626'; g.fillStyle = '#dc2626'; g.lineWidth = 2.5;
      if (mk.box) { const [x0, z0, x1, z1] = mk.box; g.strokeRect(sx(x0), sy(z1), (x1 - x0) * z, (z1 - z0) * z); }
      if (mk.pts) { g.beginPath(); mk.pts.forEach((p, i) => i ? g.lineTo(sx(p.x), sy(p.y)) : g.moveTo(sx(p.x), sy(p.y))); g.stroke(); }
      if (mk.a) {
        const ax = sx(mk.a.x), ay = sy(mk.a.y), bx = sx(mk.b.x), by = sy(mk.b.y), an = Math.atan2(by - ay, bx - ax);
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        [[ax, ay, an + Math.PI], [bx, by, an]].forEach(([x, y, q]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9 * Math.cos(q - .45), y - 9 * Math.sin(q - .45)); g.moveTo(x, y); g.lineTo(x - 9 * Math.cos(q + .45), y - 9 * Math.sin(q + .45)); g.stroke(); });
        const val = Math.round(Math.hypot(mk.b.x - mk.a.x, mk.b.y - mk.a.y)), tx = (ax + bx) / 2, ty = (ay + by) / 2;
        g.font = 'bold 12px sans-serif'; const tw = g.measureText(val).width + 10; g.fillStyle = '#dc2626'; g.fillRect(tx - tw / 2, ty - 9, tw, 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(val, tx, ty + 4);
      }
      if (mk.pt) { g.fillStyle = '#dc2626'; g.beginPath(); g.arc(sx(mk.pt.x), sy(mk.pt.y), 9, 0, Math.PI * 2); g.fill(); }
    }
  }
  // tên các phần
  g.fillStyle = '#334155'; g.font = '11px sans-serif'; g.textAlign = 'center';
  E.opens.forEach(p => { g.fillText(opName(p.o), sx((p.x0 + p.x1) / 2), sy(p.z1) - 6); if (p.o.type === 'window' && p.o.rec) g.fillText('bệ lùi ' + Math.round(p.o.rec), sx((p.x0 + p.x1) / 2), sy(p.z0) + 14); });
  A.forEach(it => { const cx = it.x0 != null ? (it.x0 + it.x1) / 2 : it.pts ? it.pts.reduce((s, p) => s + p.x, 0) / it.pts.length : it.x, cz = it.x0 != null ? E.H - it.h / 2 : it.pts ? Math.max(...it.pts.map(p => p.y)) + (it.type === 'cut' ? -400 : 60) : it.z + 110; g.fillText(elName(it), sx(cx), sy(cz) + 4); });
  E.points.forEach(p => g.fillText(opName(p.o), sx(p.x), sy(p.z + 90) - 2));
  E.cols.forEach(p => g.fillText(opName(p.o), sx((p.x0 + p.x1) / 2), sy(E.H) - 6));
  g.textAlign = 'start';
}
function saveElevPNG() {
  try { const a = document.createElement('a'); a.href = $('elc').toDataURL('image/png'); a.download = `mat-dung-${EV.E.name}.png`; document.body.appendChild(a); a.click(); a.remove(); msg('Đã lưu ảnh mặt dựng'); }
  catch (e) { msg('Không lưu ảnh được ở đây'); }
}
// ---------- Mặt dựng: vẽ chi tiết + đo lần lượt có giọng đọc ----------
const EL_N = {dam:'Dầm', tran:'Trần giật cấp', socket:'Ổ điện', switch:'Ổ điện', pipe:'Cấp nước', drain:'Thoát nước', shape:'Hình', cut:'Nét tường'};
// Kích thước chuẩn: ổ điện 70 x 120 nổi 10; cấp nước Ø50 nổi 50; thoát nước hỏi đường kính
const OD = {w: 70, h: 120, n: 10}, CN = {d: 50, n: 50};
let elMode = 'view', elStroke = null, elSel = null, elTyped = '';
const elArr = () => (S.elev[elevWall] = S.elev[elevWall] || []);
const elName = it => it.type === 'shape' && it.closed ? `Hộc ${elArr().filter(x => x.type === 'shape' && x.closed).indexOf(it) + 1}` : `${EL_N[it.type]} ${elArr().filter(x => x.type === it.type).indexOf(it) + 1}`;
const toMM = (px, py) => ({x: (px - EV.ox) / EV.z, y: (EV.oy - py) / EV.z});
function elevItems() {
  const w = wallById(elevWall); if (!w) return [];
  const E = EV ? EV.E : elevData(w), out = [];
  E.opens.forEach(p => {
    const o = p.o, nm = opName(o);
    if (o.type === 'window') {
      out.push({id:`o${o.id}-S`, label:`${nm} - cách sàn`, nom:o.sill ?? 900, link:true});
      out.push({id:`o${o.id}-H`, label:`${nm} - chiều cao`, nom:o.h, link:true});
      out.push({id:`o${o.id}-R`, label:`${nm} - bệ lùi vào`, nom:o.rec ?? 0, link:true});
    } else out.push({id:`o${o.id}-H`, label:`${nm} - chiều cao`, nom:o.h, link:true});
  });
  elArr().forEach(it => {
    const nm = elName(it), k = `e${w.id}:${it.id}:`;
    if (it.type === 'dam' || it.type === 'tran') {
      out.push({id:k + 'x', it, f:'x', label:`${nm} - cách tường trái`, nom:it.x0});
      out.push({id:k + 'w', it, f:'w', label:`${nm} - rộng`, nom:it.x1 - it.x0});
      out.push({id:k + 'h', it, f:'h', label:`${nm} - cao`, nom:it.h});
      if (it.type === 'tran') out.push({id:k + 'd', it, f:'d', label:`${nm} - sâu`, nom:it.d ?? 600});
    } else if (it.type === 'cut') {
      const pk = cutPeakIdx(it);
      it.pts.forEach((p, i) => {
        if (!cutEndIdx(it).includes(i)) out.push({id:k + 'vx' + i, it, f:'vx' + i, label:`${nm} - đỉnh ${i + 1} cách tường trái`, nom:p.x});   // 2 đầu luôn sát tường
        if (!pk.includes(i)) out.push({id:k + 'vz' + i, it, f:'vz' + i, label:`${nm} - đỉnh ${i + 1} cao`, nom:p.y});   // đỉnh cao nhất = cao trần
      });
      out.push({id:k + 't', it, f:'t', label:`${nm} - dày`, nom:it.t ?? 110});
    } else if (it.type === 'shape') {
      out.push({id:k + 'x', it, f:'x', label:`${nm} - cạnh trái cách tường trái`, nom:Math.min(...it.pts.map(p => p.x))});
      out.push({id:k + 'z', it, f:'z', label:`${nm} - cạnh dưới cách sàn`, nom:Math.min(...it.pts.map(p => p.y))});
      const n = it.closed ? it.pts.length : it.pts.length - 1;
      for (let i = 0; i < n; i++) { const a = it.pts[i], b = it.pts[(i + 1) % it.pts.length]; out.push({id:k + 'e' + i, it, f:'e' + i, label:`${nm} - cạnh ${i + 1}`, nom:Math.hypot(b.x - a.x, b.y - a.y)}); }
      if (it.closed) out.push({id:k + 'd', it, f:'d', label:`${nm} - sâu vào tường`, nom:it.d ?? 300});
    } else {
      out.push({id:k + 'x', it, f:'x', label:`${nm} - cách tường trái`, nom:it.x});
      out.push({id:k + 'z', it, f:'z', label:`${nm} - cao từ sàn`, nom:it.z});
      if (it.type === 'drain') out.push({id:k + 'k', it, f:'k', label:`${nm} - đường kính`, nom:it.dk ?? 90});
    }
  });
  out.push({id:'ceil', label:'Chiều cao trần', nom:S.ceil, link:true});
  return out;
}
function elApply(m, v) {
  if (m.link) { setMeas(m.id, v); return; }
  pushUndo(); S.meas[m.id] = v; const it = m.it;
  if (m.f === 'd') { it.d = v; commit(); return; }
  if (it.type === 'cut') { if (m.f === 't') it.t = v; else { const i = Number(m.f.slice(2)); if (m.f[1] === 'x') it.pts[i].x = v; else it.pts[i].y = Math.min(v, S.ceil || 2700); } syncCutPeaks(); commit(); return; }
  if (it.type === 'dam' || it.type === 'tran') {
    if (m.f === 'x') { const wd = it.x1 - it.x0; it.x0 = v; it.x1 = v + wd; } else if (m.f === 'w') it.x1 = it.x0 + v; else it.h = v;
  } else if (it.type === 'shape') {
    if (m.f === 'x' || m.f === 'z') { const d = m.f === 'x' ? v - Math.min(...it.pts.map(p => p.x)) : v - Math.min(...it.pts.map(p => p.y)); it.pts.forEach(p => { if (m.f === 'x') p.x += d; else p.y += d; }); }
    else {
      // dựng lại từ đỉnh đầu theo hướng từng cạnh, cạnh vừa đo lấy đúng số đo
      const i = Number(m.f.slice(1)), P = it.pts, n = P.length, dirs = [], lens = [];
      for (let j = 0; j < n - (it.closed ? 0 : 1); j++) { const a = P[j], b = P[(j + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; dirs.push({x: (b.x - a.x) / L, y: (b.y - a.y) / L}); lens.push(j === i ? v : L); }
      for (let j = 1; j < n; j++) { P[j].x = P[j-1].x + dirs[j-1].x * lens[j-1]; P[j].y = P[j-1].y + dirs[j-1].y * lens[j-1]; }
    }
  } else { if (m.f === 'x') it.x = v; else if (m.f === 'k') it.dk = v; else it.z = v; }
  commit();
}
function elevRefresh() { if (!$('elev').classList.contains('show')) return; const w = wallById(elevWall); if (!w) return; EV.E = elevData(w); drawElev(); renderElevSheet(); }
let elGuide = false, elList = false;
// Đường kích thước của hạng mục đang đo (mm, toạ độ mặt dựng)
function elMark(m) {
  const E = EV.E, it = m.it, f = m.f;
  if (!it) {
    const o = m.id.startsWith('o') ? S.ops.find(x => 'o' + x.id === m.id.split('-')[0]) : null, op = o && E.opens.find(p => p.o === o);
    if (m.id === 'ceil') return {a: {x: E.L / 2, y: 0}, b: {x: E.L / 2, y: E.H}};
    if (!op) return null; const cx = (op.x0 + op.x1) / 2;
    if (m.id.endsWith('-S')) return {a: {x: cx, y: 0}, b: {x: cx, y: op.z0}};
    if (m.id.endsWith('-H')) return {a: {x: op.x1 + 60, y: op.z0}, b: {x: op.x1 + 60, y: op.z1}};
    return {box: [op.x0, op.z0, op.x1, op.z1]};
  }
  if (it.type === 'cut') {
    if (f === 't') return {pts: it.pts};
    const p = it.pts[Number(f.slice(2))];
    return f[1] === 'x' ? {a: {x: 0, y: p.y}, b: {x: p.x, y: p.y}, pt: p} : {a: {x: p.x, y: 0}, b: {x: p.x, y: p.y}, pt: p};
  }
  if (it.type === 'dam' || it.type === 'tran') {
    const zb = E.H - it.h;
    if (f === 'x') return {a: {x: 0, y: zb}, b: {x: it.x0, y: zb}};
    if (f === 'w') return {a: {x: it.x0, y: zb - 60}, b: {x: it.x1, y: zb - 60}};
    if (f === 'h') return {a: {x: it.x1 + 60, y: zb}, b: {x: it.x1 + 60, y: E.H}};
    return {box: [it.x0, zb, it.x1, E.H]};
  }
  if (it.type === 'shape') {
    const xL = Math.min(...it.pts.map(p => p.x)), zB = Math.min(...it.pts.map(p => p.y)), xs2 = it.pts.map(p => p.x), cx2 = (xL + Math.max(...xs2)) / 2;
    if (f === 'x') { const zm = (zB + Math.max(...it.pts.map(p => p.y))) / 2; return {a: {x: 0, y: zm}, b: {x: xL, y: zm}}; }
    if (f === 'z') return {a: {x: cx2, y: 0}, b: {x: cx2, y: zB}};
    if (f[0] === 'e') { const i = Number(f.slice(1)); return {a: it.pts[i], b: it.pts[(i + 1) % it.pts.length]}; }
    return {pts: it.pts};
  }
  if (f === 'k') { const r = (it.dk ?? 90) / 2; return {a: {x: it.x - r, y: it.z}, b: {x: it.x + r, y: it.z}}; }
  return f === 'x' ? {a: {x: 0, y: it.z}, b: {x: it.x, y: it.z}} : {a: {x: it.x, y: 0}, b: {x: it.x, y: it.z}};
}
