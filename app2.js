// ---------- Nhập số đo: bàn phím số nằm ngang + Enter, đọc tiếp ngay ----------
let guide = false, typed = '', showList = false;
function fmt(v, u) { return u === '°' ? (Math.round(v * 10) / 10) + '' : Math.round(v) + ''; }
function listFor() { return items().filter(it => mode === 'angle' ? it.unit === '°' : it.unit !== '°'); }
function nextUnmeasured(fromId) {
  const list = listFor(), n = list.length, i = list.findIndex(x => x.id === fromId);
  for (let k = 1; k <= n; k++) { const c = list[(i + k + n) % n]; if (S.meas[c.id] == null && !c.whole) return c; }
  return null;
}
function renderSheet() {
  const show = mode === 'measure' || mode === 'angle';
  $('sheet').classList.toggle('show', show);
  if (!show) return;
  const list = listFor();
  if (!list.some(x => x.id === selId)) { const f = nextUnmeasured(null) || list[0]; selId = f ? f.id : null; typed = ''; }
  const it = curItem(), c = closure(), ct = closureText(c);
  let h = '';
  if (ct && c.final) h += ct.map((g, gi) => {
    const pct = Math.min(100, g.d / 20 * 100), dx = Math.round(g.gx), dy = Math.round(g.gy);
    const hx = dx ? `${Math.abs(dx)} mm sang ${dx > 0 ? 'phải' : 'trái'}` : '0', hy = dy ? `${Math.abs(dy)} mm ${dy > 0 ? 'xuống' : 'lên'}` : '0';
    return `<div class="res ${g.bad ? 'bad' : 'good'}"><div class="rh"><span class="ri">${g.bad ? '✕' : '✓'}</span><div><b>${g.bad ? 'Chưa đạt' : 'Đạt'} · lệch ${Math.round(g.d)} mm</b>
      <small>Sai số khép kín tại ${g.n} · cho phép tối đa 10 mm</small></div></div>
      <div class="gauge"><i style="left:calc(${pct}% - 2px)"></i></div><div class="gl"><span>0</span><span>10 mm</span><span>20 mm</span></div>
      <div class="rr"><span>→ Lệch ngang</span><span>${hx}</span></div><div class="rr"><span>↓ Lệch dọc</span><span>${hy}</span></div>
      <div class="rb"><button data-k="gap" data-g="${gi}">Xem chỗ lệch</button><button data-k="redo" data-g="${gi}">Đo lại đoạn cuối</button></div></div>`;
  }).join('');
  if (false) h += ct.map(g => `<div class="clo ${c.final ? (g.bad ? 'bad' : 'good') : ''}">${c.final ? 'Sai số khép kín' : 'Khép kín (tạm tính)'} tại ${g.n}: <b>${Math.round(g.d)} mm</b>
      <small>(ngang ${Math.round(g.gx)}, dọc ${Math.round(g.gy)})</small>${c.final ? (g.bad ? ' ⚠ vượt 10 mm' : ' ✓ đạt') : ''}</div>`).join('');
  if (it) {
    const a = S.meas[it.id], u = it.unit || 'mm';
    h += `<div class="cur"><div class="lab">${it.label}</div>
      <div class="val">${typed ? typed : `<span class="ph">${a != null ? fmt(a, u) : ''}</span>`}<i class="caret"></i><small>${u === '°' ? 'độ' : 'mm'}</small></div>
      <div class="hint">${a != null ? 'Đã đo' : 'Bản vẽ ~' + fmt(it.nom, u)} · ${c.done}/${c.total} đoạn</div></div>`;
  } else h += '<div class="cur"><div class="lab">Chưa có hạng mục. Vẽ tường trước.</div></div>';
  h += laserBox();
  h += '<div class="keys">' + '1234567890'.split('').map(d => `<button data-k="${d}">${d}</button>`).join('') + '</div>';
  h += `<div class="keys k2"><button data-k="prev" aria-label="Trước">◀</button><button data-k="say" aria-label="Đọc lại">🔊</button>
    <button data-k="mic" class="${guide ? 'on' : ''}" aria-label="Nói số đo">🎤</button><button data-k="dot">.</button>
    <button data-k="del" aria-label="Xóa số">⌫</button><button data-k="enter" class="ent">ENTER</button>
    <button data-k="next" aria-label="Tiếp">▶</button><button data-k="list" class="${showList ? 'on' : ''}" aria-label="Danh sách">☰</button></div>`;
  if (showList) {
    h += '<table>' + list.map(x => `<tr data-id="${x.id}" class="${x.id === selId ? 'sel' : ''}"><td>${x.label}</td>
      <td class="${S.meas[x.id] != null ? '' : 'est'}">${S.meas[x.id] != null ? fmt(S.meas[x.id], x.unit) : '~' + fmt(x.nom, x.unit)}</td></tr>`).join('') + '</table>';
  }
  $('sheet').innerHTML = h;
  const row = $('sheet').querySelector('tr.sel'); if (row) row.scrollIntoView({block: 'nearest'});
}
function closureSpeech() {
  const ct = closureText(closure());
  if (!ct) return 'Đã đo đủ các đoạn';
  return ct.map(g => g.bad ? `Sai số khép kín tại ${spoken(g.n)} là ${Math.round(g.d)} mi li mét, vượt mức cho phép`
    : `Khép kín tại ${spoken(g.n)}, lệch ${Math.round(g.d)} mi li mét, đạt`).join('. ');
}
// Lưu số đo, dựng lại bản vẽ; trả về true nếu vừa đo đủ (đã đọc kết quả khép kín)
function rescaleKey(id, f) {
  if (!id || !id.startsWith('s|')) return id;
  return 's|' + id.split('|').slice(1).map(k => {
    if (k[0] !== 'v') return k;
    const [x, y] = k.slice(1).split(',').map(Number); return vkey(x / 100 * f, y / 100 * f);
  }).join('|');
}
function setMeas(id, v) {
  const before = closure().final;
  pushUndo();
  if (!S.scaled && v > 0 && id.startsWith('s|')) {
    // Đoạn đo đầu tiên: phóng/thu cả hình phác theo tỉ lệ thật, giữ nguyên hình dáng
    const it = items().find(x => x.id === id);
    if (it && !it.label.includes('chiều ngang') && it.nom > 1) {
      const f = v / it.nom;
      S.walls.forEach(w => { w.x1 *= f; w.y1 *= f; w.x2 *= f; w.y2 *= f; });
      S.ops.filter(isFree).forEach(o => { o.dA = Math.round(o.dA * f); o.dB = Math.round((o.dB || 0) * f); });
      const m2 = {}; Object.entries(S.meas).forEach(([k, x]) => m2[rescaleKey(k, f)] = x); S.meas = m2;
      id = rescaleKey(id, f); selId = rescaleKey(selId || '', f) || selId;
      S.scaled = true; V.z /= f; saveView();
    }
  }
  if (v === null || isNaN(v)) delete S.meas[id]; else S.meas[id] = v;
  bake(); commit();
  if (closure().final && !before) { const t = closureSpeech(); msg(t); say(t); return true; }
  return false;
}
function enterValue() {
  const it = curItem(); if (!it) return;
  const v = typed === '' ? null : Number(typed); typed = '';
  let fin = false;
  if (v != null && !isNaN(v)) fin = setMeas(it.id, v);
  if (fin) { renderSheet(); return; }
  const n = nextUnmeasured(selId);
  if (n) focusItem(n, true);
  else { renderSheet(); const t = 'Đã đo xong. ' + closureSpeech(); msg(t); say(t); }
}
function focusItem(it, speakIt) {
  if (!it) return;
  if ((it.unit === '°') !== (mode === 'angle')) { mode = it.unit === '°' ? 'angle' : 'measure'; syncModeUI(); }
  selId = it.id; typed = ''; ensureVisible(it); renderSheet(); draw();
  if (speakIt) say(spoken(it.label)).then(() => { if (guide && selId === it.id) listen(); });
}
function step(dir) {
  const list = listFor(); if (!list.length) return;
  const i = list.findIndex(x => x.id === selId);
  focusItem(list[i < 0 ? 0 : (i + dir + list.length) % list.length], true);
}
function ensureVisible(it) {
  const p = it.seg ? {x:(it.seg[0].x + it.seg[1].x)/2, y:(it.seg[0].y + it.seg[1].y)/2} : it.pt;
  if (!p) return;
  const sx = p.x * V.z + V.ox, sy = p.y * V.z + V.oy, W = cv.clientWidth, H = cv.clientHeight - ($('sheet').offsetHeight || 200);
  if (sx < 30 || sx > W - 60 || sy < 30 || sy > H - 20) { V.ox = W/2 - p.x * V.z; V.oy = Math.max(60, H/2) - p.y * V.z; saveView(); }
}
function gapAction(k, gi) {
  const g = solve().gaps.filter(x => x.d >= 0.5)[gi] || closure().gaps[gi]; if (!g) return;
  if (k === 'gap') {
    // phóng to sao cho khoảng hở rộng ~120 px, đặt ở phần bản vẽ còn thấy
    const dW = Math.max(Math.hypot(g.p.x - g.q.x, g.p.y - g.q.y), 0.5 / sc());
    V.z = Math.max(0.05, Math.min(80, 120 / dW));
    const H = cv.clientHeight - ($('sheet').offsetHeight || 0), mx = (g.p.x + g.q.x) / 2, my = (g.p.y + g.q.y) / 2;
    V.ox = cv.clientWidth / 2 - mx * V.z; V.oy = Math.max(80, H / 2) - my * V.z; saveView(); draw();
  } else {
    const it = items().find(x => x.seg && x.walls.includes(g.e.w.id) && x.seg.some(p => Math.hypot(p.x - g.q.x, p.y - g.q.y) < 0.5) && !x.whole);
    if (it) focusItem(it, true);
  }
}
function press(k, b) {
  if (k === 'gap' || k === 'redo') return gapAction(k, Number(b && b.dataset.g || 0));
  if (/^\d$/.test(k)) { if (typed.length < 7) typed += k; }
  else if (k === 'dot') { if (!typed.includes('.')) typed += typed ? '.' : '0.'; }
  else if (k === 'del') typed = typed.slice(0, -1);
  else if (k === 'enter') return enterValue();
  else if (k === 'prev') return step(-1);
  else if (k === 'next') return step(1);
  else if (k === 'say') { const it = curItem(); if (it) say(spoken(it.label)); return; }
  else if (k === 'list') showList = !showList;
  else if (k === 'mic') { guide = !guide; if (guide) listen(); else stopVoice(); }
  renderSheet();
}
$('sheet').addEventListener('click', e => {
  const b = e.target.closest('[data-k]'); if (b) return press(b.dataset.k, b);
  const tr = e.target.closest('tr[data-id]');
  if (tr) focusItem(items().find(x => x.id === tr.dataset.id), true);
});
let kbBuf = '', kbT = 0;
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,.ov')) return;
  const elevOn = $('elev').classList.contains('show') && elMode === 'measure';
  if (!elevOn && !$('sheet').classList.contains('show')) return;
  // máy đo laser chế độ bàn phím gõ cả chuỗi rất nhanh rồi Enter/Tab
  if (/^[\d.,]$/.test(e.key)) { kbBuf = (performance.now() - kbT > 1500 ? '' : kbBuf) + e.key.replace(',', '.'); kbT = performance.now(); msg('📡 nhận: ' + kbBuf); }
  if ((e.key === 'Enter' || e.key === 'Tab') && kbBuf.includes('.') && performance.now() - kbT < 1500) {
    e.preventDefault(); const v = Number(kbBuf); kbBuf = '';
    if (!isNaN(v)) { laserValue(v < 50 ? v * 1000 : v); return; }
  }
  if (e.key === 'Enter' || e.key === 'Tab') kbBuf = '';
  if (elevOn) {
    const map = {Backspace: 'del', Enter: 'enter', Tab: 'enter', '.': 'dot', ',': 'dot'}, k = /^\d$/.test(e.key) ? e.key : map[e.key];
    if (k) { e.preventDefault(); const b = document.querySelector(`#elSheet [data-e="${k}"]`); if (b) b.click(); }
    return;
  }
  if (e.key === 'Tab') { e.preventDefault(); return press('enter'); }
  if (/^\d$/.test(e.key)) press(e.key);
  else if (e.key === '.' || e.key === ',') press('dot');
  else if (e.key === 'Backspace') press('del');
  else if (e.key === 'Enter') { e.preventDefault(); press('enter'); }
});

// ---------- OneDrive (Microsoft Graph, đăng nhập PKCE, không cần thư viện) ----------
const ODV = {
  cid: () => sget('dodac-od-cid') || '',
  dir: 'App đo đạt',
  redirect: () => location.origin + location.pathname.replace(/index\.html$/, ''),
  tok: () => JSON.parse(sget('dodac-od-tok') || 'null'),
  state: '', busy: false, err: '', user: sget('dodac-od-user') || '', timer: 0
};
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function odLogin() {
  if (!ODV.cid()) return msg('Chưa có Client ID OneDrive');
  const ver = b64u(crypto.getRandomValues(new Uint8Array(48))), st = b64u(crypto.getRandomValues(new Uint8Array(12)));
  const ch = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
  sset('dodac-od-pkce', JSON.stringify({ver, st}));
  const q = new URLSearchParams({client_id: ODV.cid(), response_type: 'code', redirect_uri: ODV.redirect(), response_mode: 'query',
    scope: 'Files.ReadWrite User.Read offline_access', code_challenge: ch, code_challenge_method: 'S256', state: st, prompt: 'select_account'});
  location.href = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize?' + q;
}
async function odTokenReq(body) {
  const r = await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(Object.assign({client_id: ODV.cid(), redirect_uri: ODV.redirect()}, body))});
  const j = await r.json(); if (!r.ok) throw new Error(j.error_description || j.error || r.status);
  sset('dodac-od-tok', JSON.stringify({at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in - 120) * 1000}));
}
async function odHandleRedirect() {
  const q = new URLSearchParams(location.search); if (!q.get('code') && !q.get('error')) return;
  const pk = JSON.parse(sget('dodac-od-pkce') || 'null'); history.replaceState(null, '', ODV.redirect());
  if (q.get('error')) { ODV.err = q.get('error_description') || q.get('error'); return msg('OneDrive: ' + ODV.err); }
  if (!pk || pk.st !== q.get('state')) return;
  try {
    await odTokenReq({grant_type: 'authorization_code', code: q.get('code'), code_verifier: pk.ver});
    const me = await odApi('GET', '/me?$select=displayName,userPrincipalName'); ODV.user = (me.userPrincipalName || me.displayName || ''); sset('dodac-od-user', ODV.user);
    msg('Đã kết nối OneDrive ' + ODV.user); odSync();
  } catch (e) { ODV.err = String(e.message || e); msg('Không đăng nhập được OneDrive: ' + ODV.err); }
}
async function odAccess() {
  const t = ODV.tok(); if (!t) return null;
  if (Date.now() < t.exp) return t.at;
  try { await odTokenReq({grant_type: 'refresh_token', refresh_token: t.rt, scope: 'Files.ReadWrite User.Read offline_access'}); return ODV.tok().at; }
  catch (e) { sset('dodac-od-tok', 'null'); ODV.err = 'Phiên đăng nhập hết hạn — bấm Đăng nhập OneDrive lại'; return null; }
}
async function odApi(method, path, body, raw) {
  const at = await odAccess(); if (!at) throw new Error('Chưa đăng nhập OneDrive');
  const r = await fetch('https://graph.microsoft.com/v1.0' + path, {method, headers: Object.assign({Authorization: 'Bearer ' + at}, body != null ? {'Content-Type': 'application/json'} : {}), body: body != null ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined});
  if (r.status === 404 && raw === 'list') return {value: []};
  if (!r.ok && r.status !== 204) throw new Error('OneDrive ' + r.status);
  return r.status === 204 ? null : raw === 'text' ? r.text() : r.json();
}
const odFile = p => (p.name || 'Cong trinh').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) + '__' + p.id + '.json';
const odPath = f => '/me/drive/root:/' + encodeURIComponent(ODV.dir) + '/' + encodeURIComponent(f);
function odSoon() { clearTimeout(ODV.timer); ODV.timer = setTimeout(() => odSync(), 4000); }
async function odSync(force) {
  if (ODV.busy || !ODV.tok() || !navigator.onLine) return; ODV.busy = true; ODV.err = ''; projUI();
  try {
    // xóa trên OneDrive các công trình đã xóa ở máy
    for (const d of PJ.del || []) { try { await odApi('DELETE', '/me/drive/items/' + d); } catch (e) {} }
    PJ.del = []; savePJ();
    const R = (await odApi('GET', '/me/drive/root:/' + encodeURIComponent(ODV.dir) + ':/children?$select=id,name,lastModifiedDateTime&$top=999', null, 'list')).value || [];
    const byId = new Map(R.map(f => { const m = f.name.match(/__([a-z0-9]+)\.json$/); return [m ? m[1] : f.name, f]; }));
    // tải lên công trình đã sửa trên máy
    for (const p of PJ.list) {
      const f = byId.get(p.id), remoteNewer = f && p.rmod && new Date(f.lastModifiedDateTime) > new Date(p.rmod);
      if (p.dirty && !(remoteNewer && !force)) {
        const body = JSON.stringify({app: 'dodac', ver: 1, id: p.id, name: p.name, upd: p.upd, project: JSON.parse(sget('dodac-p:' + p.id) || 'null')});
        if (f && f.name !== odFile(p)) { try { await odApi('PATCH', '/me/drive/items/' + f.id, {name: odFile(p)}); } catch (e) {} }
        const it = await odApi('PUT', odPath(odFile(p)) + ':/content', body);
        p.rid = it.id; p.rmod = it.lastModifiedDateTime; p.dirty = false; savePJ();
      }
    }
    // tải về công trình mới / mới hơn trên OneDrive
    for (const [id, f] of byId) {
      let p = PJ.list.find(x => x.id === id);
      if (p && p.rmod && new Date(f.lastModifiedDateTime) <= new Date(p.rmod)) continue;
      if (p && p.dirty) continue;   // đang có sửa trên máy chưa gửi — giữ bản trên máy
      const d = JSON.parse(await odApi('GET', '/me/drive/items/' + f.id + '/content', null, 'text'));
      if (!d || d.app !== 'dodac') continue;
      if (!p) { p = {id, name: d.name, upd: d.upd || Date.now()}; PJ.list.push(p); }
      p.name = d.name; p.upd = d.upd || p.upd; p.rid = f.id; p.rmod = f.lastModifiedDateTime; p.dirty = false;
      sset('dodac-p:' + id, JSON.stringify(d.project)); savePJ();
      if (id === PJ.cur) { S = migrate(d.project); undo = []; redo = []; draw(); renderSheet(); }
    }
    ODV.last = Date.now();
  } catch (e) { ODV.err = String(e.message || e); }
  ODV.busy = false; projUI();
}
addEventListener('online', () => odSync());
function openProject(id) {
  PJ.cur = id; savePJ(); S = migrate(JSON.parse(sget('dodac-p:' + id) || 'null'));
  undo = []; redo = []; selId = null; selDoor = null; sset('dodac3', JSON.stringify(S));
  $('elev').classList.remove('show');
  fitView(); draw(); renderSheet(); msg('Đã mở: ' + curPJ().name);
}
let projOv = null;
function projUI() {
  if (!projOv) return; const o = projOv, cid = ODV.cid(), tk = ODV.tok();
  const st = !cid ? 'Chưa cài OneDrive' : !tk ? (ODV.err ? '⚠️ ' + ODV.err : 'Chưa đăng nhập OneDrive') : ODV.busy ? '⏳ Đang đồng bộ…' : ODV.err ? '⚠️ ' + ODV.err : '☁️ ' + (ODV.user || 'OneDrive') + (ODV.last ? ' · đồng bộ ' + new Date(ODV.last).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'}) : '');
  const L = PJ.list.slice().sort((a, b) => b.upd - a.upd);
  o.querySelector('.pjst').textContent = st;
  o.querySelector('.pjod').innerHTML = !cid ? '<button data-p="setup" class="pri">Cài đặt OneDrive</button>' : !tk ? '<button data-p="login" class="pri">Đăng nhập OneDrive</button><button data-p="setup">Client ID</button>' : '<button data-p="sync" class="pri">Đồng bộ ngay</button><button data-p="logout">Đăng xuất</button>';
  o.querySelector('.pjl').innerHTML = L.map(p => `<div class="pjr${p.id === PJ.cur ? ' cur' : ''}" data-id="${p.id}"><div class="pjn"><b></b><small>${new Date(p.upd).toLocaleString('vi-VN', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'})} · ${!tk ? '📱 trên máy' : p.dirty ? '⏳ chờ gửi' : '☁️ đã lưu OneDrive'}</small></div><button data-p="ren" title="Đổi tên">✎</button><button data-p="del" title="Xóa">🗑</button></div>`).join('');
  o.querySelectorAll('.pjr').forEach((r, i) => r.querySelector('b').textContent = L[i].name);
}
function projectsDialog() {
  const o = document.createElement('div'); o.className = 'ov'; projOv = o;
  o.innerHTML = `<div class="box pjbox"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">Công trình</b><button data-p="close">✕</button></div>
    <div class="pjst" style="font-size:13px;color:#475569;margin:6px 0"></div><div class="pjod btns" style="justify-content:flex-start;margin:0 0 8px"></div>
    <button data-p="new" class="pri" style="width:100%;margin-bottom:8px">+ Công trình mới</button><div class="pjl"></div></div>`;
  document.body.appendChild(o); projUI(); odSync();
  o.onclick = async e => {
    if (e.target === o) { o.remove(); projOv = null; return; }
    const b = e.target.closest('[data-p]'), row = e.target.closest('.pjr'), k = b && b.dataset.p;
    if (!k && row) { openProject(row.dataset.id); o.remove(); projOv = null; return; }
    if (!k) return;
    if (k === 'close') { o.remove(); projOv = null; }
    else if (k === 'new') {
      const name = await askText('Tên công trình mới', 'Công trình ' + (PJ.list.length + 1)); if (!name) return;
      const id = newId(); sset('dodac-p:' + id, JSON.stringify(blank())); PJ.list.push({id, name, upd: Date.now(), dirty: true}); savePJ();
      openProject(id); o.remove(); projOv = null; odSoon();
    } else if (k === 'ren') {
      const p = PJ.list.find(x => x.id === row.dataset.id), name = await askText('Đổi tên công trình', p.name); if (!name) return;
      p.name = name; p.dirty = true; p.upd = Date.now(); savePJ(); projUI(); odSoon();
    } else if (k === 'del') {
      const p = PJ.list.find(x => x.id === row.dataset.id);
      if (PJ.list.length < 2) return msg('Phải còn ít nhất 1 công trình');
      if (!await confirmBox(`Xóa công trình "${p.name}"? Trên OneDrive file sẽ vào Thùng rác.`)) return;
      PJ.list = PJ.list.filter(x => x !== p); if (p.rid) (PJ.del = PJ.del || []).push(p.rid);
      try { localStorage.removeItem('dodac-p:' + p.id); } catch (er) {}
      savePJ(); if (PJ.cur === p.id) openProject(PJ.list[0].id); projUI(); odSoon();
    } else if (k === 'setup') {
      showText('Dán Application (client) ID của app đã đăng ký trên Microsoft Entra.\nRedirect URI (loại Single-page application) phải là:\n' + ODV.redirect(), ODV.cid(), {apply: v => { sset('dodac-od-cid', v.trim()); projUI(); }});
    } else if (k === 'login') odLogin();
    else if (k === 'logout') { sset('dodac-od-tok', 'null'); sset('dodac-od-user', ''); ODV.user = ''; projUI(); }
    else if (k === 'sync') odSync(true);
  };
}
function askText(label, def) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'ov'; o.style.zIndex = 12;
    o.innerHTML = '<div class="box"><p></p><input type="text" style="width:100%;font-size:16px;padding:8px"><div class="btns"><button data-k="no">Hủy</button><button data-k="ok" class="pri">OK</button></div></div>';
    o.querySelector('p').textContent = label; const inp = o.querySelector('input'); inp.value = def;
    document.body.appendChild(o); inp.focus(); inp.select();
    const done = v => { o.remove(); res(v && v.trim()); };
    inp.onkeydown = e => { if (e.key === 'Enter') done(inp.value); };
    o.onclick = e => { const k = e.target.dataset.k; if (k) done(k === 'ok' ? inp.value : null); };
  });
}
setTimeout(() => { odHandleRedirect().then(() => odSync()); }, 50);

// ---------- Máy đo laser ----------
// iPhone chỉ gửi phím từ máy đo (chế độ bàn phím) vào ô đang được chọn → có ô nhận số riêng, không bật bàn phím ảo
const laserBox = () => '<input class="lzin" inputmode="none" autocomplete="off" placeholder="📡 Chạm vào đây rồi bấm đo trên máy laser" style="display:block;width:calc(100% - 16px);margin:4px 8px;padding:8px;border:1px dashed #94a3b8;border-radius:8px;font-size:13px;background:#f8fafc">';
let lzT = 0;
function lzTake(el) {
  const raw = el.value.trim().replace(',', '.'); el.value = '';
  const m = raw.match(/\d+(\.\d+)?/); if (!m) return;
  const v = Number(m[0]), unitM = /m(?!m)/i.test(raw) && !/mm/i.test(raw);
  laserValue(m[0].includes('.') && (v < 50 || unitM) ? v * 1000 : v);
  const n = document.querySelector('.lzin'); if (n) n.focus();   // giữ ô được chọn cho lần đo sau (gọi ngay, iPhone mới cho)
  setTimeout(() => { const n2 = document.querySelector('.lzin'); if (n2 && document.activeElement !== n2) n2.focus(); }, 50);
}
document.addEventListener('keydown', e => {
  const el = e.target.closest && e.target.closest('.lzin'); if (!el) return;
  if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); lzTake(el); }
}, true);
document.addEventListener('input', e => {
  const el = e.target.closest && e.target.closest('.lzin'); if (!el) return;
  msg('📡 nhận: ' + el.value); clearTimeout(lzT); lzT = setTimeout(() => lzTake(el), 700);   // máy không gửi Enter thì tự lấy sau 0,7 giây
});

// Nhận số đo (mm) từ máy đo: điền vào hạng mục đang đo rồi tự chuyển sang hạng mục kế tiếp
function laserValue(mm) {
  mm = Math.round(mm);
  if ($('elev').classList.contains('show') && elMode === 'measure') {
    const it = elevItems().find(x => x.id === elSel); if (!it) return;
    elApply(it, mm); elevRefresh(); msg('📡 ' + mm + ' mm'); return elFocus('next', true);
  }
  if (!$('sheet').classList.contains('show')) { msg('📡 ' + mm + ' mm — bấm Đo để nhận số'); return; }
  if (!curItem()) return;
  typed = String(mm); msg('📡 ' + mm + ' mm'); enterValue();
}
const LASER = {
  leica: {svc: '3ab10100-f831-4395-b29d-570977d5bf94', chr: '3ab10101-f831-4395-b29d-570977d5bf94'},
  bosch: {svc: '02a6c0d0-0451-4000-b000-fb3210111989', chr: '02a6c0d1-0451-4000-b000-fb3210111989'},
  dev: null, name: '', last: 0, log: [], buf: []
};
const hex = dv => Array.from(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)).map(x => x.toString(16).padStart(2, '0')).join(' ');
function lzLog(t) { LASER.log.push(new Date().toLocaleTimeString('vi-VN') + '  ' + t); if (LASER.log.length > 60) LASER.log.shift(); }
// Bosch GLM: gói C0 55 10 06 …, khoảng cách (mét, float32 LE) ở byte 7–10. Gói có thể bị chia nhỏ → gom vào bộ đệm
function laserParse(kind, dv) {
  if (kind === 'leica') return dv.byteLength >= 4 ? dv.getFloat32(0, true) * 1000 : null;
  const B = LASER.buf; for (let i = 0; i < dv.byteLength; i++) B.push(dv.getUint8(i)); if (B.length > 128) B.splice(0, B.length - 128);
  for (let i = 0; i + 11 <= B.length; i++) {
    if (B[i] === 0xC0 && B[i + 1] === 0x55 && B[i + 2] === 0x10 && B[i + 3] === 0x06) {
      const v = new DataView(new Uint8Array(B.slice(i + 7, i + 11)).buffer).getFloat32(0, true) * 1000;
      B.splice(0, i + 11); return v;
    }
  }
  return null;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function laserConnect() {
  LASER.log = []; LASER.buf = [];
  lzLog('Mở danh sách thiết bị Bluetooth…');
  const dev = await navigator.bluetooth.requestDevice({acceptAllDevices: true, optionalServices: [LASER.leica.svc, LASER.bosch.svc]});
  lzLog('Đã chọn: ' + (dev.name || '(không tên)')); msg('📡 Đang kết nối ' + (dev.name || 'máy đo') + '…');
  const srv = await dev.gatt.connect(); lzLog('Đã kết nối GATT');
  let kind = null, ch = null;
  for (const k of ['bosch', 'leica']) {
    try { const sv = await srv.getPrimaryService(LASER[k].svc); ch = await sv.getCharacteristic(LASER[k].chr); kind = k; lzLog('Tìm thấy dịch vụ ' + k); break; }
    catch (e) { lzLog('Không có dịch vụ ' + k + ': ' + (e.message || e)); }
  }
  if (!ch) {
    try { const all = await srv.getPrimaryServices(); lzLog('Dịch vụ của máy: ' + all.map(x => x.uuid).join(', ')); } catch (e) {}
    dev.gatt.disconnect(); throw new Error('Không thấy dịch vụ Bosch GLM / Leica DISTO trên thiết bị này.\n\n' + LASER.log.join('\n'));
  }
  lzLog('Thuộc tính: notify=' + ch.properties.notify + ' indicate=' + ch.properties.indicate + ' write=' + ch.properties.write);
  ch.addEventListener('characteristicvaluechanged', e => {
    const dv = e.target.value; lzLog('Nhận: ' + hex(dv));
    const v = laserParse(kind, dv); if (v == null) return;
    lzLog('→ ' + Math.round(v) + ' mm');
    if (!(v > 0) || v > 300000) return;
    const now = performance.now(); if (now - LASER.last < 400) return; LASER.last = now;
    laserValue(v);
  });
  await ch.startNotifications(); lzLog('Đã bật nhận thông báo');
  if (kind === 'bosch') {
    await sleep(500);
    const cmd = new Uint8Array([0xC0, 0x55, 0x02, 0x01, 0x00, 0x1A]);
    try { await (ch.writeValueWithResponse ? ch.writeValueWithResponse(cmd) : ch.writeValue(cmd)); lzLog('Đã gửi lệnh bật tự gửi số đo'); }
    catch (e) { lzLog('Lỗi gửi lệnh: ' + (e.message || e)); try { await ch.writeValueWithoutResponse(cmd); lzLog('Đã gửi lệnh (không phản hồi)'); } catch (e2) {} }
  }
  dev.addEventListener('gattserverdisconnected', () => { lzLog('Mất kết nối'); LASER.dev = null; laserUI(); msg('📡 Máy đo đã ngắt kết nối'); });
  LASER.dev = dev; LASER.name = dev.name || (kind === 'leica' ? 'Leica DISTO' : 'Bosch GLM'); laserUI();
  msg('📡 Đã kết nối ' + LASER.name + '. Bấm đo trên máy, số tự điền vào app');
}
function laserUI() { const b = $('laserMenu'); if (b) b.textContent = LASER.dev ? '📡 Máy đo: ' + LASER.name + ' (bấm để ngắt)' : '📡 Kết nối máy đo laser…'; }
async function laserDialog() {
  if (LASER.dev) {
    showText('Máy đo: ' + LASER.name + ' — nhật ký kết nối (bấm Áp dụng để ngắt kết nối)', LASER.log.join('\n') || '(chưa có dữ liệu)', {apply: () => { LASER.dev.gatt.disconnect(); LASER.dev = null; laserUI(); }});
    return;
  }
  if (navigator.bluetooth) {
    try { await laserConnect(); }
    catch (e) { lzLog('Lỗi: ' + (e.name || '') + ' ' + (e.message || e)); if (e.name !== 'NotFoundError' || LASER.log.length > 2) showText('Không kết nối được máy đo — chụp màn hình gửi Claude', LASER.log.join('\n')); }
    return;
  }
  showText('Kết nối máy đo laser',
`Trình duyệt này (Safari / iPhone) chưa cho trang web dùng Bluetooth. Có 2 cách:

1) CHẾ ĐỘ BÀN PHÍM (không cần cài thêm gì)
Máy đo có chế độ "Keyboard" / "HID" (vd. Leica DISTO D2, D5, X3, X4, D510, D810):
 • Bật chế độ bàn phím trên máy đo
 • Vào Cài đặt iPhone > Bluetooth, ghép đôi với máy đo
 • Mở app, bấm Đo. Bấm đo trên máy là số tự điền và chuyển sang đoạn tiếp theo

2) TRÌNH DUYỆT BLUEFY (miễn phí trên App Store)
Mở app đo đạc trong Bluefy, vào ☰ > Kết nối máy đo laser. Hỗ trợ Leica DISTO và Bosch GLM có Bluetooth.

Trên điện thoại/tablet Android: mở bằng Chrome là kết nối trực tiếp được.`);
}

// ---------- Thao tác ----------
async function finishStroke(s) {
  const pts = cleanStroke(dp(s, tol(12)).map(p => ({x: p.x, y: p.y})));
  const segs = [];
  for (let i = 0; i < pts.length-1; i++) {
    const a = pts[i], b = pts[i+1];
    if (Math.hypot(b.x-a.x, b.y-a.y) > tol(20)) segs.push({x1:a.x, y1:a.y, x2:b.x, y2:b.y});
  }
  if (!segs.length) { draw(); return; }
  pushUndo();
  segs.forEach(sg => { const L = segLen(sg); sg.id = S.nid++; sg.ux = (sg.x2 - sg.x1) / L; sg.uy = (sg.y2 - sg.y1) / L; S.walls.push(sg); });
  trimStubs(); ensureCaps(); commit();
}
let selDoor = null;
function doorBarUI() {
  const o = S.ops.find(x => x.id === selDoor), bar = $('doorBar');
  if (!o || mode !== 'place') { selDoor = null; bar.style.display = 'none'; return; }
  bar.style.display = 'flex'; const pr = $('palette').getBoundingClientRect(); bar.style.bottom = (innerHeight - pr.top + 10) + 'px';
  bar.querySelector('[data-d=hinge]').style.display = o.type === 'door' ? '' : 'none';
}
$('doorBar').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return; const o = S.ops.find(x => x.id === selDoor); if (!o) return doorBarUI();
  const k = b.dataset.d; if (k === 'x') { selDoor = null; doorBarUI(); draw(); return; }
  pushUndo();
  if (k === 'rot') {   // xoay vòng 4 hướng: bản lề trái/phải × mở vào/ra (cửa 2 cánh: chỉ vào/ra)
    if (o.type === 'door2') o.fy = -(o.fy || -1);
    else { const st = [[1,-1],[-1,-1],[-1,1],[1,1]], i = st.findIndex(([a,c]) => a === (o.fx||1) && c === (o.fy||-1)); [o.fx, o.fy] = st[(i + 1) % 4]; }
  } else if (k === 'hinge') o.fx = -(o.fx || 1);
  else o.fy = -(o.fy || -1);
  commit(); msg(k === 'rot' ? 'Đã xoay cửa' : k === 'hinge' ? 'Đã đổi bên bản lề' : 'Đã đổi hướng mở');
});
function placeAt(p) {
  const hit = nearOp(p, tol(22));
  if (hit && (hit.type === 'door' || hit.type === 'door2' || ['outlet','water','drain'].includes(hit.type))) {
    // Chạm vào cửa: chọn cửa, hiện thanh Xoay / Bản lề / Mở vào-ra
    if (hit.type === 'door' || hit.type === 'door2') { selDoor = hit.id; doorBarUI(); draw(); return; }
    const st = [[1,-1],[-1,-1],[-1,1],[1,1]], i = st.findIndex(([a,b]) => a === (hit.fx||1) && b === (hit.fy||-1));
    pushUndo(); [hit.fx, hit.fy] = st[(i + 1) % 4]; commit(); msg('Đã đổi hướng'); return;
  }
  if (hit && hit.type === 'column' && !hit.at) { pushUndo(); hit.fy = -(hit.fy || 1); commit(); msg('Đã đổi phía lồi của trụ'); return; }
  if (ptype === 'column') {
    let cw = null, ce = 0, bd = tol(24);
    S.walls.forEach(w => [[w.x1, w.y1, 0], [w.x2, w.y2, 1]].forEach(([x, y, e]) => { const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; cw = w; ce = e; } }));
    if (cw) { pushUndo(); S.ops.push({id: S.nid++, type: 'column', at: 'corner', wallId: cw.id, end: ce, a: 300, b: 300, w: 0, h: 0}); commit(); msg('Đã đặt trụ góc'); return; }
  }
  const w = nearWall(p, tol(30));
  if (!w && ptype === 'column') { const o = makeFree(p); if (o) { pushUndo(); S.ops.push(o); commit(); msg('Đã đặt trụ giữa nhà'); } return; }
  if (!w) { msg('Chạm sát tường để đặt ' + TYPES[ptype].n.toLowerCase()); return; }
  const T = TYPES[ptype], Lm = wmm(w);
  let t = projT(p, w);
  t = Math.max(T.w/2/Lm, Math.min(1 - T.w/2/Lm, t));
  pushUndo();
  const o = {id: S.nid++, type: ptype, wallId: w.id, t, w: T.w, h: T.h, fx: 1, fy: -1};
  if (ptype === 'window') o.sill = 900;
  if (ptype === 'column') {
    // lồi về phía trong nhà (phía trọng tâm mặt bằng), mặt kia sát mép ngoài tường
    let cx = 0, cy = 0; S.walls.forEach(x => { cx += x.x1 + x.x2; cy += x.y1 + x.y2; }); cx /= 2 * S.walls.length; cy /= 2 * S.walls.length;
    const L = segLen(w), nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L, q = {x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t};
    o.fy = ((cx - q.x) * nx + (cy - q.y) * ny) >= 0 ? 1 : -1; o.d = T.d;
  }
  S.ops.push(o); commit();
  if (o.type === 'door' || o.type === 'door2') { selDoor = o.id; doorBarUI(); draw(); msg('Bấm ↻ Xoay để đổi hướng cửa'); } else if (ptype === 'column') msg('Trụ: chạm góc = trụ góc · chạm tường = trụ giữa tường · chạm giữa phòng = trụ giữa nhà');
}
function eraseAt(p) {
  const o = nearOp(p, tol(20));
  if (o) { pushUndo(); S.ops = S.ops.filter(x => x !== o); commit(); msg('Đã xóa ' + TYPES[o.type].n.toLowerCase()); return; }
  const w = nearWall(p, tol(20));
  if (w) { pushUndo(); S.walls = S.walls.filter(x => x !== w); S.ops = S.ops.filter(x => x.wallId !== w.id && x.wallId2 !== w.id); ensureCaps(); commit(); msg('Đã xóa tường'); return; }
  msg('Chạm vào tường hoặc model để xóa');
}
function measureTap(p) {
  const LB = labels(); let pk = null, bd = tol(14);
  LB.forEach((v, key) => { const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; pk = key; } });
  const all = items();
  if (pk && mode === 'angle') { const it = all.find(x => x.unit === '°' && vkey(x.pt.x, x.pt.y) === pk); if (it) return focusItem(it, true); }
  if (mode === 'angle') { msg('Chạm vào điểm góc (chữ cái)'); return; }
  const o = nearOp(p, tol(16));
  if (o) { const it = all.find(x => x.id === `s|o${o.id}a|o${o.id}b`) || all.find(x => x.id.startsWith(`o${o.id}-`)); if (it) return focusItem(it, true); }
  const w = nearWall(p, tol(30)); if (!w) return;
  const P = wallPoints(w), t = projT(p, w);
  for (let i = 1; i < P.length; i++) if (t >= P[i-1].t && t <= P[i].t) {
    const it = all.find(x => x.id === `s|${P[i-1].key}|${P[i].key}`); if (it) return focusItem(it, true);
  }
}
const vertexTap = measureTap;

// ---------- Cử chỉ: 1 ngón vẽ / kéo, 2 ngón zoom ----------
const ptrs = new Map(); let pinch = null, drag = null;
const spos = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
const toW = p => ({x: (p.x - V.ox) / V.z, y: (p.y - V.oy) / V.z});
function zoomAt(p, f) {
  const z = Math.max(0.05, Math.min(80, V.z * f)), wx = (p.x - V.ox) / V.z, wy = (p.y - V.oy) / V.z;
  V.z = z; V.ox = p.x - wx * z; V.oy = p.y - wy * z; saveView(); draw();
}
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const p = spos(e); ptrs.set(e.pointerId, p);
  if (ptrs.size === 2) {
    stroke = null; drag = null;
    const [a, b] = [...ptrs.values()];
    pinch = {d: Math.hypot(a.x-b.x, a.y-b.y), m: {x:(a.x+b.x)/2, y:(a.y+b.y)/2}, z: V.z, ox: V.ox, oy: V.oy};
    draw(); return;
  }
  if (ptrs.size > 2) return;
  if (mode === 'draw' && e.button !== 1 && e.button !== 2) stroke = [toW(p)];
  else drag = {p, ox: V.ox, oy: V.oy, moved: false};
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const p = spos(e); ptrs.set(e.pointerId, p);
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x-b.x, a.y-b.y), m = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
    const z = Math.max(0.05, Math.min(80, pinch.z * d / pinch.d));
    const wx = (pinch.m.x - pinch.ox) / pinch.z, wy = (pinch.m.y - pinch.oy) / pinch.z;
    V.z = z; V.ox = m.x - wx * z; V.oy = m.y - wy * z; draw();
  } else if (drag) {
    if (Math.hypot(p.x - drag.p.x, p.y - drag.p.y) > 8) drag.moved = true;
    if (drag.moved) { V.ox = drag.ox + p.x - drag.p.x; V.oy = drag.oy + p.y - drag.p.y; draw(); }
  } else if (stroke) { stroke.push(toW(p)); draw(); }
});
function endPtr(e, cancel) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) { pinch = null; saveView(); } return; }
  if (drag) {
    const d = drag; drag = null;
    if (d.moved) saveView();
    else if (!cancel) {
      const w = toW(d.p);
      if (mode === 'place') placeAt(w); else if (mode === 'measure') measureTap(w);
      else if (mode === 'angle') measureTap(w); else if (mode === 'erase') eraseAt(w); else if (mode === 'elev') elevTap(w);
    }
    return;
  }
  if (stroke) { const s = stroke; stroke = null; if (!cancel && s.length > 1) finishStroke(s); else draw(); }
}
cv.addEventListener('pointerup', e => endPtr(e, false));
cv.addEventListener('pointercancel', e => endPtr(e, true));
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(spos(e), Math.exp(-e.deltaY * 0.0015)); }, {passive: false});
cv.addEventListener('contextmenu', e => e.preventDefault());

function fitView() {
  if (!S.walls.length) { V = {z: 1, ox: 0, oy: 0}; saveView(); draw(); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  S.walls.forEach(w => { x0 = Math.min(x0, w.x1, w.x2); x1 = Math.max(x1, w.x1, w.x2); y0 = Math.min(y0, w.y1, w.y2); y1 = Math.max(y1, w.y1, w.y2); });
  const W = cv.clientWidth, H = cv.clientHeight, padL = 80, padT = 80, padR = 64, padB = 30;
  const z = Math.min((W - padL - padR) / Math.max(1, x1 - x0), (H - padT - padB) / Math.max(1, y1 - y0));
  V.z = Math.max(0.05, Math.min(80, z));
  V.ox = padL + ((W - padL - padR) - (x1 - x0) * V.z) / 2 - x0 * V.z;
  V.oy = padT + ((H - padT - padB) - (y1 - y0) * V.z) / 2 - y0 * V.z;
  saveView(); draw();
}
$('zin').onclick = () => zoomAt({x: cv.clientWidth/2, y: cv.clientHeight/2}, 1.4);
$('zout').onclick = () => zoomAt({x: cv.clientWidth/2, y: cv.clientHeight/2}, 1/1.4);
$('zfit').onclick = fitView;

// ---------- Chế độ & thanh công cụ ----------
const HINT = {
  draw: 'Vẽ phác hình dáng bằng 1 ngón · 2 ngón để zoom/kéo',
  place: 'Chạm tường để đặt · trụ: chạm góc để đặt trụ góc',
  measure: 'Nhập số đo thực, bản vẽ tự chỉnh theo kích thước thật',
  angle: 'Chạm điểm góc (chữ cái) để nhập góc',
  erase: 'Chạm tường hoặc model để xóa',
  elev: 'Chạm vào bức tường để mở mặt dựng'
};
function syncModeUI() {
  if (mode !== 'elev') $('elevBtn').style.display = 'none';
  doorBarUI();
  document.querySelectorAll('#bar [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  $('palette').classList.toggle('show', mode === 'place');
  $('info').textContent = HINT[mode];
}
function setMode(m) {
  if ((m === 'measure' || m === 'angle') && ensureCaps()) commit();
  const was = mode; mode = m; syncModeUI(); renderSheet(); draw();
  // Vào chế độ đo: đọc ngay hạng mục cần đo
  if ((m === 'measure' || m === 'angle') && m !== was) { const it = curItem(); if (it) { ensureVisible(it); draw(); say(spoken(it.label)); } }
}
document.querySelectorAll('#bar [data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.querySelectorAll('#palette [data-type]').forEach(b => b.onclick = () => {
  ptype = b.dataset.type;
  document.querySelectorAll('#palette [data-type]').forEach(x => x.classList.toggle('on', x === b));
});
$('undo').onclick = () => { if (undo.length) { redo.push(JSON.stringify(S)); S = JSON.parse(undo.pop()); commit(); } };
$('redo').onclick = () => { if (redo.length) { undo.push(JSON.stringify(S)); S = JSON.parse(redo.pop()); commit(); } };

$('menuBtn').onclick = e => { e.stopPropagation(); $('menu').classList.toggle('show'); };
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').classList.remove('show'); });
$('menu').onclick = async e => {
  const act = e.target.dataset.act; if (!act) return;
  $('menu').classList.remove('show');
  if (act === 'laser') laserDialog();
  if (act === 'voice') voiceDialog();
  if (act === 'v3d') open3D();
  if (act === 'dae') exportDAE();
  if (act === 'ceil') { const v = await ask('Chiều cao trần (mm):', S.ceil); if (v > 0) { pushUndo(); S.ceil = v; commit(); } }
  if (act === 'thick') { const v = await ask('Bề dày tường (mm):', S.wallMM); if (v > 0) { pushUndo(); S.wallMM = v; commit(); } }
  if (act === 'export') exportJSON();
  if (act === 'import') showText('Dán JSON hoặc chọn file đã xuất', '', {file: true, apply: importJSON});
  if (act === 'projects') projectsDialog();
  if (act === 'clear') { if (await confirmBox('Xóa trắng để bắt đầu bản vẽ mới? (có thể Hoàn tác)')) { pushUndo(); S = blank(); selId = null; commit(); fitView(); } }
};

// ---------- Bộ giọng tải sẵn (offline): ghép các đoạn ghi âm FPT.AI ----------
const BANK = ["ây", "bi", "xi", "đi", "i", "ép", "gi", "ếch", "ai", "giây", "kây", "eo", "em", "en", "âu", "pi", "kiu", "a", "ét", "ti", "diu", "vi", "đắp bờ liu", "ích", "oai", "dét", "không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín", "mười", "mươi", "mốt", "lăm", "trăm", "ngàn", "lẻ", "phẩy", "đoạn", "từ", "tới", "cửa đi", "cửa hai cánh", "cửa sổ", "ổ điện", "cấp nước", "thoát nước", "trụ", "chiều ngang", "chiều cao", "dày khung bao", "cách sàn", "cao từ sàn", "kích thước", "cả tường", "chiều cao trần", "góc tại", "sai số khép kín tại", "khép kín tại", "là", "mi li mét", "độ", "vượt mức cho phép", "lệch", "đạt", "đã đo xong", "đã đo đủ các đoạn", "không có", "trụ góc", "chiều sâu", "cạnh theo tường", "trụ giữa", "cách tường", "cạnh", "cạnh trái", "cạnh trước", "cạnh phải", "dày tường", "dầm", "trần giật cấp", "ổ cắm", "công tắc", "ống nước", "hình", "cách tường trái", "rộng", "cao", "bệ lùi vào", "mặt dựng", "sâu", "nét tường", "đỉnh", "dày", "hộc", "cạnh dưới", "vào tường", "đường kính"];
const BANKSET = new Set(BANK);
let actx = null; const bankBuf = new Map(); let bankSrc = [];
function ac() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
document.addEventListener('pointerdown', () => { try { ac(); } catch (e) {} }, true);
function idb() {
  return idb.p || (idb.p = new Promise((res, rej) => {
    const r = indexedDB.open('dodac-voice', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function clipGet(k) { try { const db = await idb(); return await new Promise(res => { const q = db.transaction('clips').objectStore('clips').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } }
async function clipPut(k, ab) { const db = await idb(); return new Promise(res => { const t = db.transaction('clips', 'readwrite'); t.objectStore('clips').put(ab, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }
const bankKey = (p, v) => (v || VS.fptVoice || 'lannhi') + '|' + p;
async function bankCount(v) { let n = 0; for (const p of BANK) if (await clipGet(bankKey(p, v))) n++; return n; }
function trimBuf(buf) {
  const d = buf.getChannelData(0), th = 0.015; let a = 0, b = d.length - 1;
  while (a < b && Math.abs(d[a]) < th) a++; while (b > a && Math.abs(d[b]) < th) b--;
  const pad = Math.floor(buf.sampleRate * 0.025); a = Math.max(0, a - pad); b = Math.min(d.length - 1, b + pad);
  const out = ac().createBuffer(buf.numberOfChannels, b - a + 1, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, b + 1), c);
  return out;
}
async function clipBuf(p) {
  const k = bankKey(p); if (bankBuf.has(k)) return bankBuf.get(k);
  const ab = await clipGet(k); if (!ab) return null;
  const buf = await new Promise((res, rej) => ac().decodeAudioData(ab.slice(0), res, rej));
  const t = trimBuf(buf); bankBuf.set(k, t); return t;
}
// Đọc số kiểu miền Nam: 2005 = hai ngàn không trăm lẻ năm
const DG = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
function tensVi(n, full) {
  if (n < 10) return (full ? 'lẻ ' : '') + DG[n];
  const c = Math.floor(n / 10), u = n % 10, s = c === 1 ? 'mười' : DG[c] + ' mươi';
  if (u === 0) return s; if (u === 1 && c > 1) return s + ' mốt'; if (u === 5) return s + ' lăm'; return s + ' ' + DG[u];
}
function hundVi(n, full) { const h = Math.floor(n / 100), r = n % 100; if (h === 0 && !full) return tensVi(r, false); const s = DG[h] + ' trăm'; return r ? s + ' ' + tensVi(r, true) : s; }
function intVi(n) { if (n < 1000) return hundVi(n, false); const th = Math.floor(n / 1000), r = n % 1000, s = intVi(th) + ' ngàn'; return r ? s + ' ' + hundVi(r, true) : s; }
function numVi(m) { const [i, d] = m.split(/[.,]/); let s = intVi(Number(i)); if (d) s += ' phẩy ' + [...d].map(c => DG[+c]).join(' '); return s; }
function bankPlan(text) {
  const w = text.toLowerCase().replace(/\d+(?:[.,]\d+)?/g, m => ' ' + numVi(m) + ' ').replace(/[.,;:!?]/g, ' , ').split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < w.length;) {
    if (w[i] === ',') { out.push(','); i++; continue; }
    let f = null;
    for (let n = Math.min(5, w.length - i); n > 0; n--) { const p = w.slice(i, i + n).join(' '); if (BANKSET.has(p)) { f = p; break; } }
    if (!f) return null;
    out.push(f); i += f.split(' ').length;
  }
  return out;
}
async function sayBank(text) {
  const pl = bankPlan(text); if (!pl) throw new Error('thiếu từ');
  const bufs = []; for (const p of pl) { if (p === ',') { bufs.push(null); continue; } const b = await clipBuf(p); if (!b) throw new Error('chưa tải: ' + p); bufs.push(b); }
  stopBank(); const ctx = ac(), r = VS.rate || 1; let t = ctx.currentTime + 0.05;
  bufs.forEach(b => {
    if (!b) { t += 0.16 / r; return; }
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = r; s.connect(ctx.destination); s.start(t);
    bankSrc.push(s); t += b.duration / r + 0.015;
  });
  await wait((t - ctx.currentTime) * 1000 + 50);
}
function stopBank() { bankSrc.forEach(s => { try { s.stop(); } catch (e) {} }); bankSrc = []; }
async function fptFetch(text, key, voice) {
  const r = await fetch('https://api.fpt.ai/hmi/tts/v5', {method: 'POST', headers: {'api-key': key, voice: voice || 'lannhi', speed: '0'}, body: text});
  const j = await r.json(); if (!j.async) throw new Error(j.message || 'FPT từ chối');
  for (let i = 0; i < 25; i++) { const a = await fetch(j.async).catch(() => null); if (a && a.ok) return await a.arrayBuffer(); await wait(400); }
  throw new Error('FPT quá lâu');
}
async function downloadBank(onProg) {
  let ok = 0, fail = 0, lastErr = null;
  for (const p of BANK) {
    if (await clipGet(bankKey(p))) { ok++; onProg(ok, fail); continue; }
    try { await clipPut(bankKey(p), await fptFetch(p, VS.fptKey, VS.fptVoice)); ok++; }
    catch (e) { fail++; lastErr = e; if (ok === 0 && fail >= 2) break; }
    onProg(ok, fail);
  }
  return {ok, fail, err: lastErr};
}
async function importBankFiles(files, v) {
  let n = 0;
  for (const f of files) { const m = f.name.match(/p(\d{3})\.(mp3|wav|m4a)$/i); const p = m && BANK[Number(m[1])]; if (p) { await clipPut(bankKey(p, v), await f.arrayBuffer()); n++; } }
  bankBuf.clear(); return n;
}

// ---------- Giọng nói: đọc tên đoạn (TTS) và nghe lệnh / số đo ----------
const VN = {'A': 'ây', 'B': 'bi', 'C': 'xi', 'D': 'đi', 'E': 'i', 'F': 'ép', 'G': 'gi', 'H': 'ếch', 'I': 'ai', 'J': 'giây', 'K': 'kây', 'L': 'eo', 'M': 'em', 'N': 'en', 'O': 'âu', 'P': 'pi', 'Q': 'kiu', 'R': 'a', 'S': 'ét', 'T': 'ti', 'U': 'diu', 'V': 'vi', 'W': 'đắp bờ liu', 'X': 'ích', 'Y': 'oai', 'Z': 'dét'};
const REV = {};
Object.entries(VN).forEach(([L, s]) => { REV[s] = L; REV[s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')] = L; });
Object.assign(REV, {'bê': 'B', 'xê': 'C', 'dê': 'D', 'giê': 'G', 'hát': 'H', 'ca': 'K', 'lờ': 'L', 'mờ': 'M', 'nờ': 'N', 'pê': 'P', 'quy': 'Q', 'rờ': 'R', 'tê': 'T', 'vê': 'V', 'dét': 'Z', 'ay': 'A', 'ây': 'A', 'bi': 'B', 'si': 'C', 'xi': 'C', 'đi': 'D', 'di': 'D', 'ếch': 'H', 'ech': 'H', 'ai': 'I', 'giây': 'J', 'kây': 'K', 'cây': 'K', 'eo': 'L', 'em': 'M', 'en': 'N', 'âu': 'O', 'pi': 'P', 'kiu': 'Q', 'ti': 'T', 'diu': 'U', 'vi': 'V', 'oai': 'Y', 'goai': 'Y'});
Object.assign(REV, {be:'B', xe:'C', se:'C', 'sê':'C', de:'D', 'đê':'D', ep:'F', gie:'G', hat:'H', ka:'K', lo:'L', mo:'M', no:'N', pe:'P', ro:'R', et:'S', te:'T', ve:'V', ich:'X', det:'Z', 'dét':'Z'});
REV['a'] = 'A'; REV['rờ'] = 'R'; REV['ro'] = 'R';  // nói 'a' thường là chữ A
function spoken(label) {
  return label.split(' ').map(t => /^[A-Z]{1,4}$/.test(t) ? [...t].map(c => VN[c]).join(' ') : t).join(' ').replace(/ - /g, ', ').replace(/[()]/g, '').replace(/→/g, 'tới');
}
let viVoice = null, VS = JSON.parse(sget('dodac-voice') || 'null') || {name: '', rate: 1, pitch: 1};
function pickVoice() { try { const vs = speechSynthesis.getVoices(); viVoice = vs.find(v => v.name === VS.name) || vs.find(v => /^vi/i.test(v.lang)) || null; } catch (e) {} }
function voiceDialog() {
  let vs = []; try { vs = speechSynthesis.getVoices(); } catch (e) {}
  const vi = vs.filter(v => /^vi/i.test(v.lang));
  const o = document.createElement('div'); o.className = 'ov';
  o.innerHTML = `<div class="box"><p><b>Giọng đọc</b></p>
    <p>Nguồn giọng <select id="veng" style="width:100%;padding:9px;font-size:15px">
      <option value="device">Giọng trên máy (chạy offline)</option>
      <option value="google">Google online (miễn phí, cần mạng)</option>
      <option value="bank">Bộ giọng tải sẵn · chạy offline</option>
      <option value="fpt">FPT.AI online (cần mạng mỗi lần đọc)</option></select></p>
    <div id="vfpt"><p>API key FPT.AI <input id="vkey" type="password" autocomplete="off" style="width:100%;padding:9px;font-size:15px;-webkit-user-select:text;user-select:text" placeholder="Lấy tại console.fpt.ai"></p>
    <p><select id="vfv" style="width:100%;padding:9px;font-size:15px">${Object.entries(FPT_VOICES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></p>
    <div id="vbank"><p id="vbst" style="font-size:13px;color:#334155">Đang kiểm tra bộ giọng…</p>
    <div class="btns" style="justify-content:flex-start;margin-top:0"><button data-k="dl">Tải bộ giọng (cần mạng)</button><button data-k="imp">Nhập từ file…</button>
    <input id="vfiles" type="file" accept=".mp3,.wav,.m4a,audio/*" multiple hidden></div></div></div>
    <p id="vdevlab" style="font-size:12px;color:#64748b">Giọng máy (dùng khi offline):</p>
    <p><select id="vsel" style="width:100%;padding:9px;font-size:15px"></select></p>
    <p>Tốc độ <input id="vrate" type="range" min="0.6" max="1.6" step="0.05" style="width:100%"></p>
    <p>Cao độ <input id="vpitch" type="range" min="0.5" max="1.5" step="0.05" style="width:100%"></p>
    <p style="font-size:12px;color:#64748b">${vi.length ? vi.length + ' giọng tiếng Việt có trên máy này.' : 'Máy chưa có giọng tiếng Việt: Android vào Cài đặt › Chuyển văn bản thành giọng nói › Google › tải Tiếng Việt; iPhone vào Trợ năng › Nội dung được đọc › Giọng nói › Tiếng Việt.'}</p>
    <div class="btns"><button data-k="test">Nghe thử</button><button data-k="no">Hủy</button><button data-k="ok" class="pri">Lưu</button></div></div>`;
  document.body.appendChild(o);
  const sel = o.querySelector('#vsel');
  (vi.length ? vi : vs).forEach(v => { const op = document.createElement('option'); op.value = v.name; op.textContent = `${v.name} (${v.lang})${v.localService ? '' : ' · cần mạng'}`; sel.appendChild(op); });
  if (!sel.options.length) sel.innerHTML = '<option value="">Giọng mặc định</option>';
  sel.value = (viVoice && viVoice.name) || VS.name; o.querySelector('#vrate').value = VS.rate; o.querySelector('#vpitch').value = VS.pitch;
  const eng = o.querySelector('#veng'), fp = o.querySelector('#vfpt');
  eng.value = VS.engine || 'device'; o.querySelector('#vkey').value = VS.fptKey || ''; o.querySelector('#vfv').value = VS.fptVoice || 'lannhi';
  const bk = o.querySelector('#vbank'), st = o.querySelector('#vbst');
  const status = async () => { const n = await bankCount(o.querySelector('#vfv').value); st.textContent = `Đã có ${n}/${BANK.length} đoạn cho giọng ${FPT_VOICES[o.querySelector('#vfv').value]}` + (n === BANK.length ? ' ✓ dùng offline được' : ''); };
  const sync = () => { const cu = o.querySelector('#vfv').value === 'custom'; o.querySelector('#vkey').parentElement.style.display = cu ? 'none' : ''; o.querySelector('[data-k=dl]').style.display = cu ? 'none' : ''; fp.style.display = (eng.value === 'fpt' || eng.value === 'bank') ? '' : 'none'; bk.style.display = eng.value === 'bank' ? '' : 'none'; if (eng.value === 'bank') status(); };
  eng.onchange = sync; o.querySelector('#vfv').onchange = sync; sync();
  o.querySelector('#vfiles').onchange = async e => { st.textContent = 'Đang nhập…'; const n = await importBankFiles(e.target.files, o.querySelector('#vfv').value); msg(`Đã nhập ${n} đoạn`); status(); };
  const read = () => ({engine: eng.value, fptKey: o.querySelector('#vkey').value.trim(), fptVoice: o.querySelector('#vfv').value,
    name: sel.value, rate: Number(o.querySelector('#vrate').value), pitch: Number(o.querySelector('#vpitch').value)});
  o.onclick = e => {
    const k = e.target.dataset.k; if (!k) return;
    if (k === 'imp') { o.querySelector('#vfiles').click(); return; }
    if (k === 'dl') {
      const nv = read(); if (nv.fptVoice === 'custom') { msg('Bộ giọng này nhập bằng nút "Nhập từ file"'); return; } if (!nv.fptKey) { msg('Nhập API key FPT.AI trước'); return; }
      const old = VS; VS = nv; e.target.disabled = true;
      downloadBank((ok, fail) => { st.textContent = `Đang tải… ${ok}/${BANK.length}` + (fail ? ` (lỗi ${fail})` : ''); }).then(r => {
        VS = old; e.target.disabled = false;
        if (r.ok === 0) st.textContent = 'Không tải được từ trình duyệt (' + (r.err && r.err.message || 'lỗi') + '). Dùng script tải bằng máy tính rồi bấm "Nhập từ file".';
        else status();
      });
      return;
    }
    if (k === 'test') { const old = VS; VS = read(); pickVoice(); say.warned = false; say('Đoạn a bê. Cửa đi 1, chiều ngang').then(() => { VS = old; pickVoice(); }); return; }
    if (k === 'ok') { VS = read(); sset('dodac-voice', JSON.stringify(VS)); pickVoice(); msg('Đã lưu giọng đọc'); }
    o.remove();
  };
}
try { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
const audioEl = new Audio(); audioEl.preload = 'auto';
const ttsCache = new Map();
const FPT_VOICES = {custom:'Bộ giọng nhập từ file (Edge, tự thu…)', lannhi:'Lan Nhi · nữ miền Nam', linhsan:'Linh San · nữ miền Nam', minhquang:'Minh Quang · nam miền Nam', banmai:'Ban Mai · nữ miền Bắc', leminh:'Lê Minh · nam miền Bắc', myan:'Mỹ An · nữ miền Trung', giahuy:'Gia Huy · nam miền Trung'};
const wait = ms => new Promise(r => setTimeout(r, ms));
