// ===== v7.0 來訪登記 =====
// 組員、組長、管理者、住廟輪值：登記、按「已離開」；所有角色都能看（財務、執行長、前賢也可以）
// 組員／組長／住廟輪值從首頁「來訪登記」進來（#visit 分頁）；管理者和唯讀角色從「更多 → 來訪紀錄」
var VIS = null, VIS_HOST = '', visPh = [], visDraft = {};

function visitOpen(host) { VIS_HOST = host; visitRender(); visitLoad(); }
function visitLoad() {
  var who = CODE;
  return apiPost({ action: 'visit', op: 'list', u: CODE }).then(function (r) {
    if (CODE !== who) return;
    VIS = r; visitRender();
  }).catch(function (e) { toast('⚠️ ' + e.message); });
}
function visKeep() {
  ['vName', 'vOrg', 'vCount', 'vReason', 'vHost', 'vNote'].forEach(function (id) { if ($(id)) visDraft[id] = $(id).value; });
  ['vMeal', 'vStay'].forEach(function (id) { if ($(id)) visDraft[id] = $(id).checked; });
}
function visitRender() {
  var el = $(VIS_HOST); if (!el) return;
  if (!VIS) { el.innerHTML = '<div class="card"><div class="empty">載入中…</div></div>'; return; }
  visKeep();
  var d = visDraft, h = '';
  if (VIS.canAdd) {
    var host = d.vHost !== undefined ? d.vHost : (VIS.me || (typeof HELPER !== 'undefined' ? HELPER : ''));
    h += '<div class="card"><h3 class="ah">來訪登記</h3>'
      + '<div class="srow2"><input id="vName" placeholder="來訪者姓名" maxlength="40" value="' + esc(d.vName || '') + '">'
      + '<input id="vOrg" placeholder="單位／團體" maxlength="40" value="' + esc(d.vOrg || '') + '"></div>'
      + '<div class="srow2"><select id="vReason"><option value="">事由</option>' + (VIS.reasons || []).map(function (x) {
          return '<option' + (d.vReason === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'
      + '<input id="vCount" type="number" inputmode="numeric" min="1" max="999" placeholder="人數" value="' + esc(d.vCount || '1') + '"></div>'
      + '<input id="vHost" placeholder="接待人" maxlength="30" value="' + esc(host) + '">'
      + '<div class="vchk"><label><input type="checkbox" id="vMeal"' + (d.vMeal ? ' checked' : '') + '> 用餐</label><label><input type="checkbox" id="vStay"' + (d.vStay ? ' checked' : '') + '> 住宿</label></div>'
      + '<textarea id="vNote" placeholder="備註（例如：來意、聯絡電話、送了什麼東西）" maxlength="500">' + esc(d.vNote || '') + '</textarea>'
      + '<label>照片（名片、送貨單等，最多 5 張，可不附）</label><div class="photos" id="vPhotos"></div>'
      + '<input type="file" id="vPick" accept="image/*" multiple class="hide">'
      + '<button class="big send" id="btnVisit" onclick="visitAdd()">登記</button></div>';
  }
  var today = (VIS.rows || []).filter(function (x) { return x.date === VIS.today; });
  var people = today.reduce(function (a, x) { return a + (x.count || 1); }, 0);
  h += '<div class="card"><h3 class="ah">今天的來訪（' + today.length + ' 筆・' + people + ' 人）</h3>' + (today.length ? today.map(visRow).join('') : '<div class="empty">今天還沒有來訪紀錄</div>') + '</div>';
  var old = (VIS.rows || []).filter(function (x) { return x.date !== VIS.today; }).slice(0, 60), cur = '';
  h += '<div class="card"><h3 class="ah">最近的來訪</h3>' + (old.length ? '' : '<div class="empty">沒有資料</div>');
  old.forEach(function (x) {
    if (x.date !== cur) { cur = x.date; h += '<div class="mon">' + (typeof dlabel === 'function' ? dlabel(x.date) : x.date) + '</div>'; }
    h += visRow(x);
  });
  el.innerHTML = h + '</div>';
  renderVisPh();
  if (typeof loadThumbs === 'function') loadThumbs();
}
function visRow(x) {
  var tags = [x.reason, (x.count || 1) + ' 人'].concat(x.meal ? ['用餐'] : []).concat(x.stay ? ['住宿'] : []);
  return '<div class="rep vis"><div><b>' + esc(x.name || x.org) + '</b>' + (x.name && x.org ? ' <small>' + esc(x.org) + '</small>' : '')
    + '<small>' + esc(x.time) + (x.out ? '～' + esc(x.out) : '') + '</small></div>'
    + '<div class="vtags">' + tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>'
    + (x.host ? '<small>接待：' + esc(x.host) + '</small>' : '') + (x.note ? '<p>' + esc(x.note) + '</p>' : '')
    + (x.photos && x.photos.length && typeof thumbHtml === 'function' ? '<div class="pl">' + x.photos.map(thumbHtml).join('') + '</div>' : '')
    + '<small class="vby">登記：' + esc(x.by) + '</small>'
    + (VIS.canAdd && x.date === VIS.today && !x.out ? '<button class="sb" onclick="visitOut(\'' + esc(x.id) + '\',this)">已離開</button>' : '') + '</div>';
}
function renderVisPh() {
  if (!$('vPhotos')) return;
  var html = visPh.map(function (p, i) { return '<div class="ph"><img src="' + p + '"><button onclick="visPh.splice(' + i + ',1);renderVisPh()">×</button></div>'; }).join('');
  if (visPh.length < MAX_PHOTOS) html += phAdd('vPick');
  $('vPhotos').innerHTML = html;
}
document.addEventListener('change', function (e) {
  if (!pickIs(e, 'vPick')) return;
  var files = Array.prototype.slice.call(e.target.files, 0, MAX_PHOTOS - visPh.length);
  e.target.value = '';
  toast('處理照片中…');
  Promise.all(files.map(compress)).then(function (list) { visPh = visPh.concat(list); renderVisPh(); })
    .catch(function (err) { toast('⚠️ ' + err.message); });
});
function visitAdd() {
  if (typeof helperNeed === 'function' && !helperNeed()) return;
  var x = { name: $('vName').value.trim(), org: $('vOrg').value.trim(), count: Number($('vCount').value) || 1, reason: $('vReason').value,
            host: $('vHost').value.trim(), meal: $('vMeal').checked, stay: $('vStay').checked, note: $('vNote').value.trim(), photos: visPh };
  if (!x.name && !x.org) { toast('⚠️ 請填來訪者姓名或單位'); return; }
  if (!x.reason) { toast('⚠️ 請選事由'); return; }
  $('btnVisit').disabled = true; toast(visPh.length ? '上傳中…' : '登記中…');
  apiPost(Object.assign({ action: 'visit', op: 'add', u: CODE }, x)).then(function (r) {
    visPh = [];
    ['vName', 'vOrg', 'vNote', 'vReason'].forEach(function (id) { if ($(id)) $(id).value = ''; });
    if ($('vCount')) $('vCount').value = '1';
    ['vMeal', 'vStay'].forEach(function (id) { if ($(id)) $(id).checked = false; });
    if ($('btnVisit')) $('btnVisit').disabled = false;
    toast('已登記 ' + r.time + '：' + (x.name || x.org));
    return visitLoad();
  }).catch(function (e) { if ($('btnVisit')) $('btnVisit').disabled = false; toast('⚠️ ' + e.message); });
}
function visitOut(id, btn) {
  btn.disabled = true;
  apiPost({ action: 'visit', op: 'out', u: CODE, id: id }).then(function (r) { toast('已記錄離開 ' + r.out); visitLoad(); })
    .catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
}
