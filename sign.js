// ===== v7.6 簽呈 =====
// 流程：送出 → 組長、財務會簽（順序不拘）→ 執行長核示（核准／退回）
// 組員、組長、管理者（含秘書）可以送；所有角色都看得到（住廟輪值除外）
// 組員／組長從首頁「簽呈」進來（#sign 分頁）；管理者和唯讀角色是「更多 → 簽呈」或首頁格子
var SG = null, SG_HOST = '', sgPh = [], sgDraft = {}, sgFilter = 'todo';
var SG_TAG = { '會簽中': 'mid', '待核示': 'mid', '核准': 'ok', '退回': 'bad', '撤回': 'dim' };

function signOpen(host) { SG_HOST = host; signRender(); signLoad(); }
function signLoad() {
  var who = CODE;
  return apiPost({ action: 'sign', op: 'list', u: CODE }).then(function (r) {
    if (CODE !== who) return;
    var same = SG && JSON.stringify(SG) === JSON.stringify(r);
    SG = r; if (!same) signRender();
  }).catch(function (e) { toast('⚠️ ' + e.message); });
}
function sgKeep() {
  ['sgSubj', 'sgBody', 'sgPlan', 'sgEst', 'sgEnt', 'sgDue'].forEach(function (id) { if ($(id)) sgDraft[id] = $(id).value; });
  var ns = document.querySelectorAll('textarea[data-sgn]');
  for (var i = 0; i < ns.length; i++) sgDraft['n_' + ns[i].getAttribute('data-sgn')] = ns[i].value;
}
function sgMine(x) { return x.slot || (SG.canDecide && x.status === '待核示'); }
function signRender() {
  var el = $(SG_HOST); if (!el) return;
  if (!SG) { el.innerHTML = '<div class="card"><div class="empty">載入中…</div></div>'; return; }
  sgKeep();
  var d = sgDraft, h = '', rows = SG.rows || [];
  var todo = rows.filter(sgMine);
  if (todo.length) h += '<div class="card hero"><div class="hh"><b>待我' + (SG.canDecide ? '核示' : '會簽') + '</b><i>' + todo.length + ' 張</i></div></div>';
  if (SG.canAdd) {
    h += '<details class="card sgnew"' + (d.open || d.sgSubj || d.sgBody ? ' open' : '') + ' ontoggle="sgDraft.open=this.open"><summary class="ah">＋ 寫簽呈</summary>'
      + '<input id="sgSubj" maxlength="60" placeholder="主旨（一句話說要請示什麼）" value="' + esc(d.sgSubj || '') + '">'
      + '<textarea id="sgBody" maxlength="2000" placeholder="說明：事情的來龍去脈、為什麼需要">' + esc(d.sgBody || '') + '</textarea>'
      + '<textarea id="sgPlan" maxlength="1000" placeholder="擬辦：建議怎麼做（可空白）">' + esc(d.sgPlan || '') + '</textarea>'
      + '<div class="srow2"><input id="sgEst" type="number" inputmode="numeric" min="0" placeholder="金額（不花錢免填）" value="' + esc(d.sgEst || '') + '">'
      + '<select id="sgEnt"><option value="">主體（可不選）</option>' + (SG.ents || []).map(function (k) { return '<option' + (d.sgEnt === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>'
      + '<label>希望哪天前回覆（可空白）</label><input id="sgDue" type="date" min="' + esc(SG.today) + '" value="' + esc(d.sgDue || '') + '">'
      + '<label>附件照片（最多 5 張，可不附）</label><div class="photos" id="sgPhotos"></div>'
      + '<input type="file" id="sgPick" accept="image/*" multiple class="hide">'
      + '<button class="big send" id="btnSign" onclick="signAdd()">送出簽呈</button>'
      + '<small>送出後先給組長、財務會簽，兩邊都簽完再給執行長核示；結果會推播通知你</small></details>';
  }
  var segs = [['todo', '待處理'], ['open', '進行中'], ['all', '全部']];
  h += '<div class="seg">' + segs.map(function (x) { return '<button class="' + (sgFilter === x[0] ? 'on' : '') + '" onclick="sgFilter=\'' + x[0] + '\';signRender()">' + x[1] + '</button>'; }).join('') + '</div>';
  var list = sgFilter === 'todo' ? todo.concat(rows.filter(function (x) { return !sgMine(x) && x.by === SG.me.name && (x.status === '會簽中' || x.status === '待核示'); }))
           : sgFilter === 'open' ? rows.filter(function (x) { return x.status === '會簽中' || x.status === '待核示'; }) : rows.slice(0, 80);
  h += '<div class="card">' + (list.length ? list.map(sgRow).join('') : '<div class="empty">' + (sgFilter === 'todo' ? '目前沒有要你處理的簽呈 ✓' : '沒有簽呈') + '</div>') + '</div>';
  el.innerHTML = h;
  renderSgPh();
  if (typeof loadThumbs === 'function') loadThumbs();
}
function sgCo(label, c) {
  if (!c.res) return '<div class="sgco wait"><b>' + label + '</b><span>等待會簽</span></div>';
  return '<div class="sgco ' + (c.res === '有意見' ? 'warn' : 'ok') + '"><b>' + label + '</b><span>' + (c.res === '免' ? '免會簽' : esc(c.by) + '・' + esc(c.res)) + '</span>'
    + (c.note ? '<p>' + esc(c.note) + '</p>' : '') + '</div>';
}
function sgRow(x) {
  var mine = sgMine(x), n = sgDraft['n_' + x.id] || '';
  var h = '<div class="rep citem sg' + (mine ? ' sgme' : '') + '"><div><b>' + esc(x.subject) + '</b> <span class="' + (SG_TAG[x.status] || 'mid') + '">' + esc(x.status) + '</span>'
    + (x.est ? '<span class="camt">' + nn0(x.est) + '</span>' : '') + '</div>'
    + '<small class="cmeta">' + esc(x.id) + '・' + esc(String(x.created).slice(5, 10).replace('-', '/')) + '・' + esc(x.by) + (x.ent ? '・' + esc(x.ent) : '')
    + (x.due ? '・<b>期限 ' + esc(x.due.slice(5).replace('-', '/')) + '</b>' : '') + '</small>';
  h += '<p class="sgb">' + esc(x.body) + '</p>';
  if (x.plan) h += '<p class="sgp"><b>擬辦：</b>' + esc(x.plan) + '</p>';
  if (x.photos && x.photos.length && typeof thumbHtml === 'function') h += '<div class="pl">' + x.photos.map(thumbHtml).join('') + '</div>';
  h += '<div class="sgflow">' + sgCo('組長', x.lead) + sgCo('財務', x.fin)
    + (x.status === '核准' || x.status === '退回'
        ? '<div class="sgco ' + (x.status === '核准' ? 'ok' : 'bad') + '"><b>執行長</b><span>' + esc(x.decBy) + '・' + esc(x.status) + '</span>' + (x.decNote ? '<p>' + esc(x.decNote) + '</p>' : '') + '</div>'
        : x.status === '撤回' ? '<div class="sgco"><b>撤回</b>' + (x.decNote ? '<p>' + esc(x.decNote) + '</p>' : '') + '</div>'
        : '<div class="sgco wait"><b>執行長</b><span>' + (x.status === '待核示' ? '待核示' : '會簽完才核示') + '</span></div>') + '</div>';
  if (x.pr) h += '<small class="cmeta">📝 已開請購單 ' + esc(x.pr) + '</small>';
  var btn = [];
  if (x.slot) {
    h += '<textarea data-sgn="' + esc(x.id) + '" maxlength="500" placeholder="會簽意見（選「有意見」時必填）">' + esc(n) + '</textarea>';
    btn.push('<button class="sb pri" onclick="signAct(\'cosign\',\'' + x.id + '\',\'同意\',this)">同意</button>');
    btn.push('<button class="sb" onclick="signAct(\'cosign\',\'' + x.id + '\',\'有意見\',this)">有意見</button>');
  }
  if (SG.canDecide && x.status === '待核示') {
    h += '<textarea data-sgn="' + esc(x.id) + '" maxlength="500" placeholder="核示意見（退回時必填）">' + esc(n) + '</textarea>';
    btn.push('<button class="sb pri" onclick="signAct(\'decide\',\'' + x.id + '\',\'核准\',this)">核准</button>');
    btn.push('<button class="sb" onclick="signAct(\'decide\',\'' + x.id + '\',\'退回\',this)">退回</button>');
  }
  if (x.status === '核准' && x.est && !x.pr && SG.canPreq && (x.by === SG.me.name || SG.me.role === '組長' || SG.me.role === '管理者'))
    btn.push('<button class="sb pri" onclick="signToPreq(\'' + x.id + '\')">依此簽呈開請購</button>');
  if ((x.status === '會簽中' || x.status === '待核示') && (x.by === SG.me.name || SG.me.role === '管理者'))
    btn.push('<button class="sb" onclick="signAct(\'withdraw\',\'' + x.id + '\',\'\',this)">撤回</button>');
  if (btn.length) h += '<div class="pb">' + btn.join('') + '</div>';
  return h + '</div>';
}
function renderSgPh() {
  if (!$('sgPhotos')) return;
  var html = sgPh.map(function (p, i) { return '<div class="ph"><img src="' + p + '"><button onclick="sgPh.splice(' + i + ',1);renderSgPh()">×</button></div>'; }).join('');
  if (sgPh.length < MAX_PHOTOS) html += phAdd('sgPick');
  $('sgPhotos').innerHTML = html;
}
document.addEventListener('change', function (e) {
  if (!pickIs(e, 'sgPick')) return;
  var files = Array.prototype.slice.call(e.target.files, 0, MAX_PHOTOS - sgPh.length);
  e.target.value = '';
  toast('處理照片中…');
  Promise.all(files.map(compress)).then(function (list) { sgPh = sgPh.concat(list); renderSgPh(); })
    .catch(function (err) { toast('⚠️ ' + err.message); });
});
function signAdd() {
  var x = { subject: $('sgSubj').value.trim(), body: $('sgBody').value.trim(), plan: $('sgPlan').value.trim(), est: $('sgEst').value.trim(),
            ent: $('sgEnt').value, due: $('sgDue').value, photos: sgPh };
  if (!x.subject) { toast('⚠️ 請填主旨'); $('sgSubj').focus(); return; }
  if (!x.body) { toast('⚠️ 請填說明'); $('sgBody').focus(); return; }
  $('btnSign').disabled = true; toast(sgPh.length ? '上傳中…' : '送出中…');
  apiPost(Object.assign({ action: 'sign', op: 'add', u: CODE }, x)).then(function (r) {
    sgPh = []; sgDraft = {}; sgFilter = 'open';
    toast('已送出 ' + r.id + '（' + r.status + '）');
    return signLoad();
  }).catch(function (e) { if ($('btnSign')) $('btnSign').disabled = false; toast('⚠️ ' + e.message); });
}
function signAct(op, id, res, btn) {
  sgKeep();
  var note = (sgDraft['n_' + id] || '').trim();
  if (op === 'cosign' && res === '有意見' && !note) { toast('⚠️ 請先在框裡寫意見'); return; }
  if (op === 'decide' && res === '退回' && !note) { toast('⚠️ 請先在框裡寫退回原因'); return; }
  if (op === 'withdraw') { note = prompt('撤回原因（可空白）') ; if (note === null) return; }
  if (op === 'decide' && !confirm((res === '核准' ? '核准' : '退回') + '這張簽呈？')) return;
  btn.disabled = true;
  apiPost({ action: 'sign', op: op, u: CODE, id: id, res: res, note: note }).then(function (r) {
    delete sgDraft['n_' + id];
    toast(op === 'cosign' ? '已會簽（' + res + '）' + (r.status === '待核示' ? '，已送執行長' : '') : op === 'decide' ? '已' + res : '已撤回');
    signLoad(); if (typeof refresh === 'function') refresh(true);
  }).catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
}
// 核准的簽呈要花錢：跳到請購表單，帶入主旨、金額、主體
function signToPreq(id) {
  var x = (SG.rows || []).filter(function (r) { return r.id === id; })[0]; if (!x) return;
  prSign = { id: x.id, subject: x.subject, est: x.est, ent: x.ent };
  goPreq();
}
