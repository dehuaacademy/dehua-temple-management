// ===== 財務：請購｜記帳｜月報 =====
// 組員：回報 →「財務」；組長：管理 →「財務」；管理者、前賢、執行長、財務：上方「財務」分頁
var CASH = null, CASH_HOST = '', cashWho = '', cashArm = '', cashType = '', cashMonth = '', cashSeg = 'book';
var cashPr = '', prRepair = null, prSign = null;     // 記帳時預選的請購單；開請購單時對應的報修單 {id, loc}；v7.6 依簽呈開請購 {id, subject, est, ent}
var cashPh = [], qPh = [], clPh = [], cpPh = [], crPh = [], csPh = [], inPh = [], dpPh = [];   // v7.7 請款單據、匯款單、補收據；v7.9 補匯款單、收入照片、存款單
var clMethod = '', clFinal = true, clFrom = true;
var cashEnt = '';                     // 月報篩選主體（空白＝全部）            // 收據照片、報價照片（已壓縮的 dataURL）

function cashOpen(host) { CASH_HOST = host; cashRender(); cashLoad(); }
function cashLoad() {
  var who = CODE;
  if (CASH && cashWho !== who) CASH = null;
  return apiPost({ action: 'cash', op: 'list', u: CODE }).then(function (r) {
    if (CODE !== who) return;
    var same = CASH && JSON.stringify(CASH) === JSON.stringify(r);
    if (!CASH && !prRepair && !prSign) {   // 第一次打開：依角色決定先看哪一頁
      var k = r.caps;
      cashSeg = (typeof cashWant !== 'undefined' && cashWant) || (k.approve ? 'preq' : (k.spend || k.advance || k.direct || k.fund) ? 'book' : 'month');
      if (typeof cashWant !== 'undefined') cashWant = '';
    }
    CASH = r; cashWho = who;
    if (!same) cashRender();
  }).catch(function (e) { toast('⚠️ ' + (e.message === 'Failed to fetch' ? '網路異常' : e.message)); });
}
// 目前畫面是不是財務頁（同一個 adBody／leadBody 也用來顯示其他分頁）
function cashActive() {
  if (!CASH_HOST || !$(CASH_HOST)) return false;
  if (CASH_HOST === 'rCashBody') return $('rCash').style.display !== 'none';
  return typeof adTab !== 'undefined' && adTab === 'cash' && (CASH_HOST !== 'leadBody' || ROLE === 'leader');
}
function cashVisible() { return cashActive() && $(CASH_HOST).offsetParent !== null; }
function cashRender() {
  if (!cashActive()) return;
  $(CASH_HOST).innerHTML = cashHtml();
  entLock();
  renderCashPh();
  if (typeof loadThumbs === 'function') loadThumbs();
}
// 正在填表時不要自動重畫
function cashTyping() {
  return cashPh.length || qPh.length || clPh.length || cpPh.length || crPh.length || csPh.length || inPh.length || dpPh.length || ['cxAmt', 'cxNote', 'cfAmt', 'cfNote', 'caNote', 'pqItem', 'pqEst', 'pqNote', 'pqReason', 'clAmt', 'clNote', 'pmAmt', 'pmNote', 'cpNote', 'inAmt', 'inDonor', 'inContact', 'inNote', 'irNo', 'itAmt', 'itNote', 'dpNote'].some(function (id) { return $(id) && $(id).value; });
}

function nt(n) { return 'NT$ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function nn(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
var CASH_TAG = { '待核准': 'mid', '已核准': 'mid', '待核對': 'mid', '待還款': 'mid', '待付款': 'mid', '待收據': 'mid', '轉請款': 'mid', '已核對': 'ok', '已入帳': 'ok', '已付款': 'ok', '已採購': 'ok', '已轉請款': 'dim', '退回': 'bad', '作廢': 'bad', '待補件': 'bad' };
var TYPE_LABEL = { '支出': '零用金支出', '代墊': '代墊', '直付': '財務直付', '撥入': '撥入', '繳回': '繳回' };
function cashSpent(e) {
  if (e.type === '支出') return ['已核准', '待核對', '待補件', '已核對'].indexOf(e.status) >= 0;
  if (e.type === '代墊') return ['待還款', '待核對', '待補件', '已核對'].indexOf(e.status) >= 0;
  if (e.type === '直付') return ['已付款', '待收據', '待核對', '待補件', '已核對'].indexOf(e.status) >= 0;   // 待付款還沒付，不算
  return false;
}
function cashBig(amount, cat) { return amount > CASH.limit && CASH.exempt.indexOf(cat) < 0; }
function prById(id) { return (CASH.preqs || []).filter(function (p) { return p.id === id; })[0]; }
function entOfCat(cat) { var m = CASH.entCats || {}; return (CASH.ents || []).filter(function (k) { return (m[k] || []).indexOf(cat) >= 0; })[0] || ''; }
function entOpts(sel, blank) { return (blank ? '<option value="">' + blank + '</option>' : '') + (CASH.ents || []).map(function (k) { return '<option' + (k === sel ? ' selected' : '') + '>' + k + '</option>'; }).join(''); }
// 選科目時自動帶主體（交通、雜支等沒有預設的要自己選）
function entAuto(catId, entId) { if ($(entId)) $(entId).value = entOfCat($(catId).value); entLock(); }
// 有預設主體的科目：非財務鎖住主體（後台也會擋）
function entLock() {
  ['cx', 'pq'].forEach(function (x) {
    var c = $(x + 'Cat'), e = $(x + 'Ent'); if (!c || !e) return;
    var d = entOfCat(c.value);
    if (d && !CASH.caps.fin) { e.value = d; e.disabled = true; } else e.disabled = false;
  });
}
// 主體和科目預設不同（財務改過）
function entOff(x) { var d = entOfCat(x.cat); return !!(d && x.ent && x.ent !== d); }
function entOffTag(x) { return entOff(x) ? '<span class="warn">⚠️ 主體與科目預設不同</span>' : ''; }
function catOpts(sel) { return '<option value="">科目</option>' + CASH.cats.map(function (c) { return '<option' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join(''); }

function cashHtml() {
  if (!CASH) return '<div class="card"><div class="empty">載入中…</div></div>';
  var C = CASH, k = C.caps, me = C.me.name, h = '';

  // 1. 餘額
  if (C.bal) {
    h += '<div class="cbal2">' + C.ents.map(function (k) {
      var cash = C.bal[k] || 0, q = C.quota[k] || 0, low = cash < C.low;
      return '<div class="card cbal' + (low ? ' low' : '') + '"><small>' + k + '零用金</small><b>' + nt(cash) + '</b>'
        + '<small>額度 ' + nn(q) + '・待補憑證 ' + nn(q - cash) + (C.pend[k] ? '（待核對 ' + nn(C.pend[k]) + '）' : '') + '</small>'
        + (low ? '<span class="bad">低於 ' + nn(C.low) + '，請財務撥補</span>' : '') + '</div>';
    }).join('') + '</div>';
    if (C.bal['未指定']) h += '<small class="mid">有舊紀錄沒有主體（' + nt(C.bal['未指定']) + '），請財務在月報改主體</small>';
  }

  // 2. 待處理（只列我能處理的）
  var ptodo = C.preqs.filter(function (p) {
    return (k.approve && (p.status === '待核准' || (p.status === '已核准' && (p.more || {}).status === '待核准'))) || (p.status === '已核准' && (p.by === me || k.spend));
  });
  var todo = C.rows.filter(function (e) {
    return (k.check && e.status === '待核對' && e.by !== me && e.payBy !== me) || (k.repay && e.type === '代墊' && e.status === '待還款') || (k.direct && e.type === '直付' && e.status === '待付款')
      || (e.status === '待收據' && (e.by === me || k.check)) || (e.status === '待補件' && (e.by === me || k.direct || k.repay));
  });
  TODO_IDS = {}; ptodo.concat(todo).forEach(function (x) { TODO_IDS[x.id] = 1; });   // 已經列在「待處理」的，下面清單不重複放按鈕
  if (ptodo.length || todo.length) {
    h += '<div class="card"><h3 class="ah">待處理（' + (ptodo.length + todo.length) + '）</h3>';
    ptodo.forEach(function (p) { h += preqItem(p, true); });
    todo.forEach(function (e) { h += cashItem(e, true); });
    h += '</div>';
  }

  // 3. 分頁
  var segs = [['preq', '請購'], ['book', '記帳'], ['inc', '收入'], ['month', k.all ? '月報' : '我的紀錄']];
  if (!k.request && !k.approve && !k.all) segs = segs.filter(function (x) { return x[0] !== 'preq'; });
  if (!C.inc || !(C.inc.can.add || k.all)) segs = segs.filter(function (x) { return x[0] !== 'inc'; });
  h += '<div class="seg">' + segs.map(function (x) {
    return '<button class="' + (x[0] === cashSeg ? 'on' : '') + '" onclick="cashSeg=\'' + x[0] + '\';cashArm=\'\';cashRender()">' + x[1] + '</button>'; }).join('') + '</div>';
  if (cashSeg === 'preq') h += preqHtml();
  else if (cashSeg === 'inc') h += incHtml();
  else if (cashSeg === 'month') h += monthHtml();
  else h += bookHtml();
  return h;
}

// ---- 請購 ----
function preqHtml() {
  var C = CASH, k = C.caps, h = '';
  if (k.request) {
    h += '<div class="card"><h3 class="ah">開請購單</h3>'
       + (prRepair ? '<div class="clink">🔧 對應報修：' + esc(prRepair.loc) + ' <a onclick="prRepair=null;cashRender()">取消對應</a></div>' : '')
       + (prSign ? '<div class="clink">🗂 依簽呈 ' + esc(prSign.id) + '：' + esc(prSign.subject) + ' <a onclick="prSign=null;cashRender()">取消對應</a></div>' : '')
       + '<input id="pqItem" maxlength="60" placeholder="品項：要買什麼、修什麼"' + (prSign ? ' value="' + esc(prSign.subject.slice(0, 60)) + '"' : '') + '>'
       + '<div class="srow2"><select id="pqCat" onchange="entAuto(\'pqCat\',\'pqEnt\')">' + catOpts() + '</select><select id="pqEnt">' + entOpts(prSign ? prSign.ent : '', '主體') + '</select></div>'
       + '<input id="pqEst" type="number" inputmode="numeric" placeholder="預估金額（元）"' + (prSign && prSign.est ? ' value="' + prSign.est + '"' : '') + '>'
       + '<input id="pqNote" maxlength="300" placeholder="用途、說明（可空白）">'
       + '<label>報價照片（預估 ' + nn(C.quoteMin || 5000) + ' 元以上要 2～3 家，最多 5 張）</label><div class="photos" id="pqPhotos"></div>'
       + '<input type="file" id="pqPick" accept="image/*" multiple class="hide">'
       + '<input id="pqReason" maxlength="200" placeholder="' + nn(C.quoteMin || 5000) + ' 元以上只有 1 家或沒有報價，請寫原因（例如原廠維修）">'
       + '<button class="big send" onclick="preqAdd()">送出請購（執行長核准）</button>'
       + '<small>核准後就可以採購。付款後記帳時選這張請購單；超過 ' + nt(C.limit) + '（' + esc(C.exempt.join('、') || '無') + '除外）的支出一定要有核准的請購單</small></div>';
  }
  h += '<div class="card"><h3 class="ah">' + (k.all ? '最近的請購' : '我的請購') + '</h3>';
  h += C.preqs.length ? C.preqs.slice(0, 50).map(function (p) { return preqItem(p, false); }).join('') : '<div class="empty">還沒有請購單</div>';
  return h + '</div>';
}
var TODO_IDS = {};
function preqItem(p, act) {
  var k = CASH.caps, me = CASH.me.name, id = p.id, h = '<div class="rep citem">';
  var appr = p.appr || p.est, mo = p.more || {}, claimed = p.claimed || 0, draft = prDraft(p.id);
  h += '<div><b>' + esc(p.item) + '</b> <span class="' + (CASH_TAG[p.status] || 'mid') + '">請購・' + esc(p.status) + '</span><span class="camt">' + nn(appr) + '</span></div>'
     + '<small class="cmeta">' + esc(p.created.slice(5, 10).replace('-', '/')) + '・' + esc(p.by) + '・' + esc(p.ent || '未指定') + '・' + esc(p.cat) + '・報價 ' + p.quotes.length + ' 家'
     + (p.apprBy ? '・' + (p.status === '退回' ? '退回' : '核准') + '：' + esc(p.apprBy) : '') + '</small>' + entOffTag(p);
  if (p.note) h += '<p>' + esc(p.note) + '</p>';
  if (p.reason) h += '<p class="crem">單一報價理由：' + esc(p.reason) + '</p>';
  if (p.remark) h += '<p class="crem">備註：' + esc(p.remark) + '</p>';
  if (p.status === '已核准' || p.status === '已採購') h += '<div class="cprog"><span>核准 <b>' + nn(appr) + '</b>' + (appr !== p.est ? '（原報價 ' + nn(p.est) + '）' : '') + '</span><span>已請款 <b>' + nn(claimed) + '</b></span>'
     + (p.status === '已核准' ? '<span>剩 <b>' + nn(appr - claimed) + '</b></span>' : '') + '</div>';
  if (mo.status === '待核准') h += '<p class="warn">追加核准中：改為 ' + nn(mo.amt) + ' 元（' + esc(mo.note) + '）</p>';
  else if (mo.status === '退回') h += '<p class="crem">追加 ' + nn(mo.amt) + ' 元被退回：' + esc(mo.note) + '</p>';
  else if (mo.status === '已核准') h += '<p class="crem">已追加核准 ' + nn(mo.amt) + ' 元（' + esc(mo.note) + '）</p>';
  if (draft && p.status === '已核准') h += '<p class="warn">有一筆請款等你選付款方式：' + nn(draft.est) + ' 元，收據 ' + draft.quotes.length + ' 張（原 ' + esc(draft.id) + '）</p>';
  if (p.status === '轉請款') h += '<p class="crem">這張是請款（收據），已轉到對應的請購單處理</p>';
  if (p.repair) h += '<small class="cmeta">🔧 報修單 ' + esc(p.repair) + '</small>';
  if (p.quotes.length) h += '<div class="pl">' + p.quotes.map(thumbHtml).join('') + '</div>';
  var btn = [];
  if (act && k.approve && p.status === '待核准') {
    btn.push('<button class="sb pri" onclick="cashOp(\'papprove\',\'' + id + '\')">核准</button>');
    btn.push('<button class="sb" onclick="cashAsk(\'preject\',\'' + id + '\')">退回</button>');
  }
  if (act && k.approve && mo.status === '待核准') {
    btn.push('<button class="sb pri" onclick="cashOp(\'pmok\',\'' + id + '\')">同意追加到 ' + nn(mo.amt) + '</button>');
    btn.push('<button class="sb" onclick="cashAsk(\'pmno\',\'' + id + '\')">退回追加</button>');
  }
  var canClaim = p.status === '已核准' && (k.spend || k.advance || k.request || k.direct) && mo.status !== '待核准';
  if (canClaim && (p.by === me || k.spend || k.check)) btn.push('<button class="sb pri" onclick="clOpen(\'' + id + '\')">請款／記帳</button>');
  if (p.status === '已核准' && mo.status !== '待核准' && (p.by === me || k.repay || k.check)) btn.push('<button class="sb" onclick="cashAsk(\'pmore\',\'' + id + '\')">追加核准</button>');
  if (((p.by === me && ['待核准', '已核准'].indexOf(p.status) >= 0) || (CASH.me.role === '管理者' && ['已採購', '作廢'].indexOf(p.status) < 0)))
    btn.push('<button class="sb" onclick="cashAsk(\'pvoid\',\'' + id + '\')">作廢</button>');
  if (!act && TODO_IDS[id]) return h + '<small class="cmeta">↑ 在上方「待處理」</small></div>';
  if (btn.length) h += '<div class="pb">' + btn.join('') + '</div>';
  h += reasonBox(id) + claimBox(p) + moreBox(p);
  return h + '</div>';
}
// v7.7 轉請款：把當成請購開的請款（附收據），掛在對應的請購單上
function prDraft(id) { return (CASH.preqs || []).filter(function (x) { return x.status === '轉請款' && String(x.remark || '').indexOf(id) >= 0; })[0]; }
function clOpen(id) { cashArm = cashArm === 'claim:' + id ? '' : 'claim:' + id; clPh = []; clMethod = ''; clFinal = true; clFrom = true; cashRender(); }
function clMethods() { var k = CASH.caps; return (k.spend ? ['零用金'] : []).concat(k.advance ? ['代墊'] : []).concat(k.request || k.direct ? ['財務直付'] : []); }
function claimBox(p) {
  if (cashArm !== 'claim:' + p.id) return '';
  var appr = p.appr || p.est, left = appr - (p.claimed || 0), draft = prDraft(p.id), ms = clMethods();
  var tip = { '零用金': '組長用零用金付', '代墊': '我先付，組長之後還', '財務直付': '請財務匯款給廠商' };
  var amt = $('clAmt') ? $('clAmt').value : (draft && clFrom ? draft.est : '');
  var h = '<div class="sform clform"><b>請款／記帳</b><small>核准 ' + nn(appr) + '，已請款 ' + nn(p.claimed || 0) + '，還可以請 ' + nn(left) + '</small>'
    + '<label>付款方式</label><div class="seg">' + ms.map(function (m) { return '<button class="' + (clMethod === m ? 'on' : '') + '" onclick="clMethod=\'' + m + '\';cashRender()">' + m + '</button>'; }).join('') + '</div>'
    + (clMethod ? '<small>' + tip[clMethod] + '</small>' : '<small>請先選付款方式</small>')
    + '<input id="clAmt" type="number" inputmode="numeric" min="1" placeholder="實際金額（元）" value="' + esc(String(amt)) + '" oninput="clHint(' + left + ')">'
    + '<div id="clHint" class="chint"></div>'
    + (clMethod && clMethod !== '財務直付' ? '<input id="clDate" type="date" value="' + CASH.today + '" max="' + CASH.today + '">' : '')
    + '<input id="clNote" maxlength="200" placeholder="說明（可空白，預設用品項）">';
  if (draft) h += '<label class="vchk"><input type="checkbox" id="clFrom"' + (clFrom ? ' checked' : '') + ' onchange="clFrom=this.checked;cashRender()"> 用 ' + esc(draft.id) + ' 的收據（' + draft.quotes.length + ' 張）</label>';
  if (!draft || !clFrom) h += '<label>發票、收據、請款單（可以之後再補）</label><div class="photos" id="clPhotos"></div><input type="file" id="clPick" accept="image/*" multiple class="hide">';
  h += '<label class="vchk"><input type="checkbox" id="clAcc"> <b>已驗收</b>（貨品數量、品質或工程確認無誤）</label>'
    + '<label class="vchk"><input type="checkbox" id="clFinal"' + (clFinal ? ' checked' : '') + ' onchange="clFinal=this.checked"> 這是最後一筆（請購結案）</label>'
    + '<button class="big send" id="clBtn" onclick="clSend(\'' + p.id + '\',' + left + ')">' + (clMethod === '財務直付' ? '送出請款（通知財務付款）' : '送出') + '</button>'
    + '<button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
  return h;
}
function clHint(left) {
  if (!$('clAmt')) return;
  var a = Number($('clAmt').value), el = $('clHint');
  if (!(a > 0)) { el.textContent = ''; el.className = 'chint'; return; }
  if (a > left) { el.textContent = '超過核准 ' + nn(a - left) + ' 元，請先按「追加核准」'; el.className = 'chint bad'; }
  else { el.textContent = a < left ? '比可請款金額少 ' + nn(left - a) + ' ✓' : '剛好用完核准金額 ✓'; el.className = 'chint ok'; }
  if ($('clBtn')) $('clBtn').disabled = a > left;
}
function clSend(id, left) {
  var draft = prDraft(id), x = { op: 'claim', pr: id, method: clMethod, amount: Number($('clAmt').value), note: $('clNote').value.trim(),
    date: $('clDate') ? $('clDate').value : '', final: $('clFinal').checked, photos: draft && clFrom ? [] : clPh, from: draft && clFrom ? draft.id : '', accepted: $('clAcc').checked };
  if (!x.method) { toast('⚠️ 請選付款方式'); return; }
  if (!x.accepted) { toast('⚠️ 請先確認已驗收'); return; }
  if (!(x.amount > 0)) { toast('⚠️ 請填實際金額'); return; }
  if (x.amount > left) { toast('⚠️ 超過核准金額，請先追加核准'); return; }
  if (!x.photos.length && !x.from && !confirm('還沒有收據，之後可以在這筆按「補收據」。確定送出？')) return;
  cashSend(x, function (r) { return r.status === '待付款' ? '已請款，已通知財務付款' : '已登記（' + r.status + '）'; })
    .then(function () { clPh = []; cashArm = ''; cashRender(); }).catch(function () {});
}
function moreBox(p) {
  if (cashArm !== 'pmore:' + p.id) return '';
  var appr = p.appr || p.est;
  return '<div class="sform"><b>追加核准</b><small>目前核准 ' + nn(appr) + ' 元；填追加後的總金額，執行長同意後才能請款</small>'
    + '<input id="pmAmt" type="number" inputmode="numeric" min="' + (appr + 1) + '" placeholder="追加後總金額（元）">'
    + '<input id="pmNote" maxlength="200" placeholder="為什麼要多花（例如多一個零件、運費）">'
    + '<button class="sb pri" onclick="pmSend(\'' + p.id + '\',' + appr + ')">送出追加</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
}
function pmSend(id, appr) {
  var a = Number($('pmAmt').value), n = $('pmNote').value.trim();
  if (!(a > appr)) { toast('⚠️ 追加後總金額要大於 ' + nn(appr)); return; }
  if (!n) { toast('⚠️ 請填原因'); return; }
  cashSend({ op: 'pmore', id: id, amount: a, note: n }, '已送執行長核准追加').catch(function () {});
}
function cashUsePr(id) { cashPr = id; cashSeg = 'book'; var p = prById(id); if (p && cashType !== '直付') cashType = CASH.caps.spend ? '支出' : '代墊'; cashRender(); }
// 從報修單開請購（repair.js 呼叫）
function preqFromRepair(id, loc) { prRepair = { id: id, loc: loc }; cashSeg = 'preq'; }

// ---- 記帳 ----
function bookHtml() {
  var C = CASH, k = C.caps, h = '';
  var types = (k.spend ? ['支出'] : []).concat(k.advance ? ['代墊'] : []).concat(k.direct ? ['直付'] : []);
  if (types.length) {
    if (types.indexOf(cashType) < 0) cashType = types[0];
    var label = { '支出': '用零用金付', '代墊': '自己先付', '直付': '財務直付' };
    var prs = C.preqs.filter(function (p) { return p.status === '已核准' && (p.more || {}).status !== '待核准'; });
    var sel = prById(cashPr);
    h += '<div class="card"><h3 class="ah">記一筆</h3>';
    if (types.length > 1) h += '<div class="seg">' + types.map(function (t) {
      return '<button class="' + (t === cashType ? 'on' : '') + '" onclick="cashType=\'' + t + '\';cashRender()">' + label[t] + '</button>'; }).join('') + '</div>';
    else h += '<small>' + (cashType === '代墊' ? '自己先付的錢，組長之後用零用金還你' : '') + '</small>';
    h += '<select id="cxPr" onchange="cashPr=this.value;cashRender()"><option value="">不對應請購單（小額支出）</option>' + prs.map(function (p) {
           return '<option value="' + p.id + '"' + (p.id === cashPr ? ' selected' : '') + '>請購：' + esc(p.item) + '（還可請 ' + nn((p.appr || p.est) - (p.claimed || 0)) + '）</option>'; }).join('') + '</select>'
       + '<div class="srow2"><select id="cxCat" onchange="entAuto(\'cxCat\',\'cxEnt\');cashHint()">' + catOpts(sel ? sel.cat : '') + '</select><select id="cxEnt">' + entOpts(sel ? sel.ent : '', '主體') + '</select></div>'
       + '<input id="cxDate" type="date" value="' + C.today + '" max="' + C.today + '">'
       + '<input id="cxAmt" type="number" inputmode="numeric" min="1" placeholder="實際金額（元）" oninput="cashHint()">'
       + '<input id="cxNote" maxlength="200" placeholder="說明：買了什麼、在哪裡買" value="' + (sel ? esc(sel.item) : '') + '">'
       + '<label>' + (cashType === '直付' ? '發票、匯款單照片' : '收據照片') + '（最多 5 張）</label><div class="photos" id="cxPhotos"></div>'
       + '<input type="file" id="cxPick" accept="image/*" multiple class="hide">'
       + '<div id="cxHint" class="chint"></div>'
       + '<button class="big send" id="cxBtn" onclick="cashAdd()">送出</button>'
       + '<small>主體依科目自動帶（德化宮：' + esc((C.entCats['德化宮'] || []).join('、')) + '；其他科目多為基金會，交通、雜支請自己選；有預設的只有財務能改）。付現金時從該主體的信封拿，收據放回同一個信封。'
       + (cashType === '直付' ? '財務直付不扣組長的零用金，但會算進月報' : '超過 ' + nt(C.limit) + '（' + esc(C.exempt.join('、') || '無') + '除外）要先開請購單，核准後在上面選那張請購單') + '</small></div>';
  }
  if (k.fund) {
    h += '<div class="card"><h3 class="ah">零用金撥款／繳回</h3>'
       + '<div class="srow2"><select id="cfType"><option value="撥入">撥款／撥補給組長</option><option value="繳回">組長繳回</option></select><select id="cfEnt">' + entOpts('', '哪一個零用金') + '</select></div>'
       + '<input id="cfDate" type="date" value="' + C.today + '" max="' + C.today + '">'
       + '<input id="cfAmt" type="number" inputmode="numeric" min="1" placeholder="金額（元）">'
       + '<input id="cfNote" maxlength="200" placeholder="備註（可空白）">'
       + '<button class="big in" onclick="cashFund()">登記</button>'
       + '<small>定額制：核對憑證後，撥補已花掉的金額，讓現金回到額度（德化宮 ' + nn(C.quota['德化宮']) + '、基金會 ' + nn(C.quota['基金會']) + '）</small></div>';
  }
  if (!types.length && !k.fund) h += '<div class="card"><div class="empty">你的角色只能看帳，可以看「月報」</div></div>';
  return h;
}

// ---- 月報 ----
function monthHtml() {
  var C = CASH, k = C.caps, h = '';
  var months = [];
  C.rows.forEach(function (e) { var m = (e.date || '').slice(0, 7); if (m && months.indexOf(m) < 0) months.push(m); });
  months.sort().reverse();
  if (!cashMonth || months.indexOf(cashMonth) < 0) cashMonth = months[0] || C.today.slice(0, 7);
  var list = C.rows.filter(function (e) { return (e.date || '').slice(0, 7) === cashMonth && (!cashEnt || (e.ent || '未指定') === cashEnt); });
  h += '<div class="card"><h3 class="ah">' + (k.all ? '月報' : '我的紀錄') + '</h3>';
  if (months.length > 1) h += '<select onchange="cashMonth=this.value;cashRender()">' + months.map(function (m) {
    return '<option' + (m === cashMonth ? ' selected' : '') + ' value="' + m + '">' + m.replace('-', ' 年 ') + ' 月</option>'; }).join('') + '</select>';
  h += '<div class="seg">' + [['', '全部']].concat(C.ents.map(function (k) { return [k, k]; })).map(function (x) {
    return '<button class="' + (x[0] === cashEnt ? 'on' : '') + '" onclick="cashEnt=\'' + x[0] + '\';cashRender()">' + x[1] + '</button>'; }).join('') + '</div>';
  if (k.all) {
    var by = {}, petty = 0, direct = 0, fin = 0, ret = 0;
    list.forEach(function (e) {
      if (e.type === '撥入' && e.status === '已入帳') fin += e.amount;
      else if (e.type === '繳回' && e.status === '已入帳') ret += e.amount;
      else if (cashSpent(e)) { by[e.cat] = (by[e.cat] || 0) + e.amount; if (e.type === '直付') direct += e.amount; else petty += e.amount; }
    });
    h += '<div class="csum"><div><small>零用金撥入</small><b>' + nt(fin) + '</b></div><div><small>零用金支出</small><b>' + nt(petty) + '</b></div><div><small>財務直付</small><b>' + nt(direct) + '</b></div></div>';
    if (ret) h += '<small>本月繳回 ' + nt(ret) + '</small>';
    var cats = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; });
    if (cats.length) h += cats.map(function (c) { return '<div class="lrow"><span>' + esc(c) + '</span><b>' + nt(by[c]) + '</b></div>'; }).join('')
      + '<div class="lrow"><span><b>合計</b></span><b>' + nt(petty + direct) + '</b></div>';
    h += '<small>只算已經花出去的（零用金支出、代墊、財務直付），不含作廢' + (cashEnt ? '；只看' + cashEnt : '；德化宮、基金會合計，交帳請分開看') + '</small>';
  }
  h += '<div class="clist">' + (list.length ? list.map(function (e) { return cashItem(e, false); }).join('') : '<div class="empty">這個月沒有紀錄</div>') + '</div></div>';
  return h;
}

// 一筆帳；act=true 時顯示可以處理的按鈕
function cashItem(e, act) {
  var k = CASH.caps, me = CASH.me.name, id = e.id, h = '<div class="rep citem">';
  var sign = e.type === '撥入' ? '＋' : '－', pr = e.pr ? prById(e.pr) : null;
  h += '<div><b>' + esc(e.type === '撥入' || e.type === '繳回' ? e.type : e.cat) + '</b> <span class="' + (CASH_TAG[e.status] || 'mid') + '">' + esc(e.status) + '</span>'
     + '<span class="camt' + (e.type === '撥入' ? ' plus' : '') + '">' + sign + nn(e.amount) + '</span></div>'
     + '<small class="cmeta"><span class="cent">' + esc(e.ent || '未指定') + '</span>' + esc(e.date.slice(5).replace('-', '/')) + '・' + esc(e.by) + '・' + esc(TYPE_LABEL[e.type] || e.type)
     + (e.checkBy ? '・核對：' + esc(e.checkBy) : '') + (e.repaidAt ? '・已還款' : '') + '</small>' + entOffTag(e);
  if (e.note) h += '<p>' + esc(e.note) + '</p>';
  if (e.pr) h += '<small class="cmeta">📝 請購 ' + (pr ? esc(pr.item) + '（核准 ' + nn(pr.appr || pr.est) + '）' : esc(e.pr)) + (e.final ? '・最後一筆' : '') + '</small>';
  if (e.remark) h += '<p class="crem">備註：' + esc(e.remark) + '</p>';
  if (e.type === '直付' && e.status === '待付款') h += '<small class="cmeta">📅 預定付款日 ' + payDay() + '（出納可以馬上付）</small>';
  if (e.accepted) h += '<small class="cmeta">✅ ' + esc(e.accepted) + '</small>';
  if (e.status === '待補件' && e.ask) h += '<p class="warn">📎 請補件：' + esc(e.ask) + '</p>';
  if (e.payBy) h += '<small class="cmeta">🏦 ' + esc(e.payBy) + ' 已付款 ' + esc(String(e.payAt).slice(5, 16).replace('-', '/')) + (e.payPhotos && e.payPhotos.length ? '' : '・<span class="bad">沒有匯款單</span>') + '</small>';
  if (e.payPhotos && e.payPhotos.length) h += '<small class="cmeta">匯款單</small><div class="pl">' + e.payPhotos.map(thumbHtml).join('') + '</div>';
  if (e.photos.length) h += '<div class="pl">' + e.photos.map(thumbHtml).join('') + '</div>';
  else if (['支出', '代墊', '直付'].indexOf(e.type) >= 0 && e.status !== '作廢') h += '<small class="mid">沒有收據照片</small>';

  var btn = [];
  if (act) {
    if (k.check && e.status === '待核對') {
      var miss = cashMissing(e), self = e.by === me || e.payBy === me;
      if (self) btn.push('<small class="cmeta">你經手的，要由另一個人核對</small>');
      else if (miss) btn.push('<small class="bad">' + miss + '，不能核對</small>');
      else btn.push('<select id="ce' + id + '" class="csel">' + entOpts(e.ent, e.ent ? '' : '主體') + '</select><button class="sb pri" onclick="cashCheck(\'' + id + '\')">核對無誤</button>');
      if (!self) btn.push('<button class="sb" onclick="cashAsk(\'cask\',\'' + id + '\')">退回補件</button>');
      if (e.ent && C_ENTID(e.ent)) btn.push('<small class="cmeta">發票抬頭：' + esc(e.ent) + '・統編 ' + C_ENTID(e.ent) + '</small>');
    }
    if (k.repay && e.type === '代墊' && e.status === '待還款') btn.push('<button class="sb pri" onclick="cashConfirm(\'repay\',\'' + id + '\',this)">已還 ' + esc(e.by) + ' ' + nn(e.amount) + ' 元</button>');
    if (k.direct && e.type === '直付' && e.status === '待付款') btn.push('<button class="sb pri" onclick="cpOpen(\'' + id + '\')">已付款</button>');
  }
  if (e.status === '待補件' && (e.by === me || k.direct || k.repay)) btn.push('<button class="sb" onclick="cashOp(\'cdone\',\'' + id + '\')">補好了，送回核對</button>');
  if (k.direct && e.type === '直付' && e.payBy && e.status !== '作廢' && (e.payPhotos || []).length < MAX_PHOTOS) btn.push('<button class="sb" onclick="csOpen(\'' + id + '\')">補匯款單</button>');
  {
    var canVoid = (e.by === me && ['待核准', '已核准', '待核對', '待還款', '已入帳', '已付款', '待付款', '待收據', '待補件'].indexOf(e.status) >= 0) || (CASH.me.role === '管理者' && ['已核對', '作廢'].indexOf(e.status) < 0);
    if (canVoid) btn.push('<button class="sb" onclick="cashAsk(\'void\',\'' + id + '\')">作廢</button>');
    if (!act && k.check && e.status !== '作廢') CASH.ents.forEach(function (x) { if (x !== e.ent) btn.push('<button class="sb" onclick="cashEntSet(\'' + id + '\',\'' + x + '\')">改為' + x + '</button>'); });
  }
  if (['支出', '代墊', '直付'].indexOf(e.type) >= 0 && e.status !== '作廢' && e.photos.length < MAX_PHOTOS && (e.by === me || k.repay || k.check))
    btn.push('<button class="sb" onclick="crOpen(\'' + id + '\')">補收據</button>');
  if (!act && TODO_IDS[id]) return h + '<small class="cmeta">↑ 在上方「待處理」</small></div>';
  if (btn.length) h += '<div class="pb">' + btn.join('') + '</div>';
  h += reasonBox(id) + payBox(e) + rcptBox(e) + slipBox(e);
  return h + '</div>';
}
// v7.7 財務付款、補收據
function cpOpen(id) { cashArm = cashArm === 'cpay:' + id ? '' : 'cpay:' + id; cpPh = []; cashRender(); }
function crOpen(id) { cashArm = cashArm === 'crc:' + id ? '' : 'crc:' + id; crPh = []; cashRender(); }
function payBox(e) {
  if (cashArm !== 'cpay:' + e.id) return '';
  return '<div class="sform"><b>已付款 ' + nn(e.amount) + ' 元</b><small>金額照請款，不能改；實際匯款不一樣（例如匯費）請寫在說明</small>'
    + '<label>匯款單（可以之後補；沒有匯款單會計不能核對）</label><div class="photos" id="cpPhotos"></div><input type="file" id="cpPick" accept="image/*" multiple class="hide">'
    + '<input id="cpNote" maxlength="200" placeholder="說明（可空白）">'
    + '<button class="sb pri" onclick="cpSend(\'' + e.id + '\')">確定已付款</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
}
function cpSend(id) { cashSend({ op: 'cpay', id: id, photos: cpPh, note: $('cpNote').value.trim() }, function (r) { return '已付款（' + r.status + '）'; }).then(function () { cpPh = []; }).catch(function () {}); }
function rcptBox(e) {
  if (cashArm !== 'crc:' + e.id) return '';
  return '<div class="sform"><b>補收據</b><small>已經有 ' + e.photos.length + ' 張，最多 ' + MAX_PHOTOS + ' 張</small>'
    + '<div class="photos" id="crPhotos"></div><input type="file" id="crPick" accept="image/*" multiple class="hide">'
    + '<button class="sb pri" onclick="crSend(\'' + e.id + '\')">上傳</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
}
// v7.9 補匯款單、預定付款日、缺什麼憑證
function csOpen(id) { cashArm = cashArm === 'csl:' + id ? '' : 'csl:' + id; csPh = []; cashRender(); }
function slipBox(e) {
  if (cashArm !== 'csl:' + e.id) return '';
  return '<div class="sform"><b>補匯款單</b><div class="photos" id="csPhotos"></div><input type="file" id="csPick" accept="image/*" multiple class="hide">'
    + '<button class="sb pri" onclick="csSend(\'' + e.id + '\')">上傳</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
}
function csSend(id) { if (!csPh.length) { toast('⚠️ 請拍匯款單'); return; } cashSend({ op: 'cslip', id: id, photos: csPh }, '已補匯款單').then(function () { csPh = []; }).catch(function () {}); }
function C_ENTID(ent) { return (CASH.entIds || {})[ent] || ''; }
function cashMissing(e) {
  if (['撥入', '繳回'].indexOf(e.type) >= 0) return '';
  var m = [];
  if (!e.photos.length) m.push('缺收據／發票');
  if (e.type === '直付' && e.payBy && !(e.payPhotos || []).length) m.push('缺匯款單');
  return m.join('、');
}
function payDay() {
  var ds = (CASH.payDays || []).slice().sort(function (a, b) { return a - b; }); if (!ds.length) return '—';
  var t = CASH.today, m = +t.slice(5, 7), d = +t.slice(8, 10), hit = ds.filter(function (x) { return x >= d; })[0];
  if (!hit) { hit = ds[0]; m = m % 12 + 1; }
  return m + '/' + hit;
}
function crSend(id) { if (!crPh.length) { toast('⚠️ 請拍收據'); return; } cashSend({ op: 'creceipt', id: id, photos: crPh }, '已補收據').then(function () { crPh = []; }).catch(function () {}); }
// 退回、作廢要填原因
function reasonBox(id) {
  var m = cashArm.match(/^(void|preject|pvoid|pmno|cask|ivoid|itno):(.+)$/);
  if (!m || m[2] !== id) return '';
  var op = m[1], word = op === 'cask' ? '退回補件' : op === 'itno' ? '不同意' : op === 'preject' || op === 'pmno' ? '退回' : '作廢';
  return '<div class="sform"><input id="caNote" maxlength="200" placeholder="' + (op === 'cask' ? '缺什麼（例如：缺匯款單、發票抬頭統編不對）' : word + '原因') + '">'
       + '<button class="sb warn" onclick="cashOp(\'' + op + '\',\'' + id + '\')">確定' + word + '</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
}

function cashHint() {
  if (!$('cxAmt')) return;
  var a = Number($('cxAmt').value), big = a > 0 && cashType !== '直付' && !cashPr && cashBig(a, $('cxCat').value);
  $('cxHint').textContent = big ? '超過 ' + nt(CASH.limit) + '：要先開請購單，執行長核准後在上面選那張請購單' : '';
}
function cashAsk(op, id) { cashArm = cashArm === op + ':' + id ? '' : op + ':' + id; cashRender(); if ($('caNote')) $('caNote').focus(); }
var cashConfirmArm = '';
function cashConfirm(op, id, btn) {
  if (cashConfirmArm !== op + id) { cashConfirmArm = op + id; btn.textContent = '確定已還款？'; btn.classList.add('warn'); return; }
  cashConfirmArm = ''; cashOp(op, id);
}

function cashSend(body, okText) {
  if (isBusy()) return Promise.reject(new Error('busy'));
  busy = true; busySince = Date.now(); toast('處理中…');
  body.action = 'cash'; body.u = CODE;
  return apiPost(body).then(function (r) {
    busy = false; toast(typeof okText === 'function' ? okText(r) : okText);
    cashArm = ''; return cashLoad().then(function () { return r; });
  }).catch(function (e) { busy = false; if (e.message !== 'busy') toast('⚠️ ' + (e.message === 'Failed to fetch' ? '網路異常，請再試一次' : e.message)); throw e; });
}
function cashOp(op, id) {
  var note = $('caNote') ? $('caNote').value.trim() : '';
  if (['preject', 'void', 'pvoid', 'pmno', 'cask', 'ivoid', 'itno'].indexOf(op) >= 0 && !note) { toast('⚠️ 請填' + (op === 'cask' ? '缺什麼' : '原因')); return; }
  var ok = { papprove: '請購已核准', preject: '請購已退回', pvoid: '請購已作廢', check: '已核對', repay: '已登記還款', void: '已作廢', pmok: '已同意追加', pmno: '已退回追加',
             cask: '已退回補件，已通知', cdone: '已送回核對', iwit: '已見證', icol: '已點收', ichk: '收入已核對', ivoid: '收入已作廢', itno: '已退回轉入', itok: '已同意' }[op];
  cashSend({ op: op, id: id, note: note }, ok).catch(function () {});
}
function cashCheck(id) {
  var ent = $('ce' + id) ? $('ce' + id).value : '';
  if (!ent) { toast('⚠️ 請先選主體'); return; }
  cashSend({ op: 'check', id: id, ent: ent }, '已核對（' + ent + '）').catch(function () {});
}
function cashEntSet(id, ent) {
  if (!confirm('這筆改成「' + ent + '」？兩個零用金的待補金額會跟著調整')) return;
  cashSend({ op: 'ent', id: id, ent: ent }, '已改為' + ent).catch(function () {});
}
function preqAdd() {
  var x = { op: 'padd', item: $('pqItem').value.trim(), cat: $('pqCat').value, est: Number($('pqEst').value), note: $('pqNote').value.trim(),
            reason: $('pqReason').value.trim(), quotes: qPh, repair: prRepair ? prRepair.id : '', sign: prSign ? prSign.id : '', ent: $('pqEnt').value };
  if (!x.item) { toast('⚠️ 請填品項'); return; }
  if (!x.cat) { toast('⚠️ 請選擇科目'); return; }
  if (!x.ent) { toast('⚠️ 請選主體（德化宮或基金會）'); return; }
  if (!(x.est > 0)) { toast('⚠️ 請填預估金額'); return; }
  if (x.est >= (CASH.quoteMin || 5000) && qPh.length < 2 && !x.reason) { toast('⚠️ ' + nn(CASH.quoteMin || 5000) + ' 元以上請附 2～3 家報價，或填只有 1 家的原因'); $('pqReason').focus(); return; }
  cashSend(x, '請購已送出，等執行長核准').then(function () {
    qPh = []; prRepair = null; prSign = null; ['pqItem', 'pqEst', 'pqNote', 'pqReason'].forEach(function (i) { if ($(i)) $(i).value = ''; }); cashRender();
  }).catch(function () {});
}
function cashAdd() {
  var x = { op: 'add', type: cashType, date: $('cxDate').value, cat: $('cxCat').value, amount: Number($('cxAmt').value), note: $('cxNote').value.trim(), photos: cashPh, pr: cashPr, ent: $('cxEnt').value };
  if (!x.cat) { toast('⚠️ 請選擇科目'); return; }
  if (!x.ent) { toast('⚠️ 請選主體（德化宮或基金會）'); return; }
  if (!(x.amount > 0)) { toast('⚠️ 請填金額'); return; }
  if (!x.note) { toast('⚠️ 請填說明'); return; }
  if (x.type !== '直付' && !cashPr && cashBig(x.amount, x.cat)) { toast('⚠️ 超過 ' + nt(CASH.limit) + '，請先開請購單'); return; }
  if (!cashPh.length && !confirm('沒有拍收據，確定送出？')) return;
  cashSend(x, function (r) { return '已登記（' + r.status + '）'; })
    .then(function () { cashPh = []; cashPr = ''; ['cxAmt', 'cxNote'].forEach(function (i) { if ($(i)) $(i).value = ''; }); cashRender(); }).catch(function () {});
}
function cashFund() {
  var x = { op: 'add', type: $('cfType').value, date: $('cfDate').value, amount: Number($('cfAmt').value), note: $('cfNote').value.trim(), ent: $('cfEnt').value };
  if (!x.ent) { toast('⚠️ 請選哪一個零用金'); return; }
  if (!(x.amount > 0)) { toast('⚠️ 請填金額'); return; }
  cashSend(x, (x.type === '撥入' ? '已登記撥款：' : '已登記繳回：') + x.ent).then(function () { $('cfAmt').value = ''; $('cfNote').value = ''; cashRender(); }).catch(function () {});
}

// 照片：沿用回報的壓縮方式
var PH_BOX = { cxPhotos: ['cxPick', '拍收據'], pqPhotos: ['pqPick', '拍報價'], clPhotos: ['clPick', '拍收據'], cpPhotos: ['cpPick', '拍匯款單'], crPhotos: ['crPick', '拍收據'],
               csPhotos: ['csPick', '拍匯款單'], inPhotos: ['inPick', '拍照'], dpPhotos: ['dpPick', '拍存款單'] };
var PH_ARR = { cxPhotos: function () { return cashPh; }, pqPhotos: function () { return qPh; }, clPhotos: function () { return clPh; }, cpPhotos: function () { return cpPh; }, crPhotos: function () { return crPh; },
               csPhotos: function () { return csPh; }, inPhotos: function () { return inPh; }, dpPhotos: function () { return dpPh; } };
function phArr(box) { return PH_ARR[box](); }
function renderCashPh() {
  Object.keys(PH_BOX).forEach(function (box) {
    if (!$(box)) return;
    var arr = phArr(box);
    var html = arr.map(function (p, i) { return '<div class="ph"><img src="' + p + '"><button onclick="cashPhDel(\'' + box + '\',' + i + ')">×</button></div>'; }).join('');
    if (arr.length < MAX_PHOTOS) html += phAdd(PH_BOX[box][0]);
    $(box).innerHTML = html;
  });
}
function cashPhDel(box, i) { phArr(box).splice(i, 1); renderCashPh(); }
document.addEventListener('change', function (e) {
  var box = Object.keys(PH_BOX).filter(function (b) { return pickIs(e, PH_BOX[b][0]); })[0] || '';
  if (!box) return;
  var arr = phArr(box), files = Array.prototype.slice.call(e.target.files, 0, MAX_PHOTOS - arr.length);
  e.target.value = '';
  toast('處理照片中…');
  Promise.all(files.map(compress)).then(function (list) { list.forEach(function (p) { arr.push(p); }); renderCashPh(); })
    .catch(function (err) { toast('⚠️ ' + err.message); });
});
