// ===== v7.9 收入（現場）=====
// 財務頁的「收入」分段。資料跟著 cash list 回來（CASH.inc）；操作走 action 'cash'、op 開頭是 i
// 流程：組員／組長登記 →（功德箱等）另一人見證 → 會計填天人橋收據號碼 → 出納點收現金 → 不定期存銀行（多筆一起，附存款單）→ 會計核對
// 匯款：開完收據就等核對。轉入零用金：出納、會計、執行長都同意才寫一筆撥入（只能補到額度）
var incSel = '', incMethod = '現金', incMon = '', incDep = {};
var INC_TAG = { '待見證': 'mid', '待點收': 'mid', '待開收據': 'mid', '轉入核准中': 'mid', '待存入': 'mid', '待核對': 'mid', '已核對': 'ok', '作廢': 'bad' };

function incItemsOf() { return (CASH.inc && CASH.inc.items) || []; }
function incFind(key) { return incItemsOf().filter(function (x) { return x.acct + '|' + x.item === key; })[0]; }
function incHtml() {
  var I = CASH.inc || {}, can = I.can || {}, k = CASH.caps, me = CASH.me.name, h = '';
  if (I.err) return '<div class="card"><div class="empty">收入資料讀取失敗：' + esc(I.err) + '</div></div>';
  // 1. 待我處理
  var mine = (I.rows || []).filter(function (x) { return incAct(x).length; });
  if (mine.length) h += '<div class="card"><h3 class="ah">收入待處理（' + mine.length + '）</h3>' + mine.map(function (x) { return incRow(x, true); }).join('') + '</div>';
  // 2. 存銀行（出納）
  if (can.col) h += incDepHtml();
  // 3. 登記
  if (can.add) h += incFormHtml();
  // 4. 月份明細與合計
  h += incListHtml();
  return h;
}
function incFormHtml() {
  var I = CASH.inc, it = incFind(incSel), groups = {};
  incItemsOf().forEach(function (x) { (groups[x.acct] = groups[x.acct] || []).push(x); });
  var h = '<div class="card"><h3 class="ah">登記收入</h3>'
    + '<select id="inItem" onchange="incSel=this.value;cashRender()"><option value="">收入項目</option>' + Object.keys(groups).map(function (g) {
        return '<optgroup label="' + esc(g) + '">' + groups[g].map(function (x) { var v = x.acct + '|' + x.item; return '<option value="' + esc(v) + '"' + (v === incSel ? ' selected' : '') + '>' + esc(x.item) + '</option>'; }).join('') + '</optgroup>';
      }).join('') + '</select>';
  if (it) {
    h += '<small>' + esc(it.acct) + (it.note ? '・' + esc(it.note) : '') + (it.receipt ? '' : '・<b>不開捐款收據</b>') + (it.witness ? '・<b>要另一個人見證</b>' : '') + '</small>';
    if (it.subs.length) h += '<select id="inSub"><option value="">' + esc(it.item) + '：選一項</option>' + it.subs.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select>';
  }
  h += '<div class="seg">' + ['現金', '匯款'].map(function (m) { return '<button class="' + (incMethod === m ? 'on' : '') + '" onclick="incMethod=\'' + m + '\';cashRender()">' + m + '</button>'; }).join('') + '</div>'
    + '<div class="srow2"><input id="inAmt" type="number" inputmode="numeric" min="1" placeholder="金額（元）"><input id="inDate" type="date" value="' + CASH.today + '" max="' + CASH.today + '"></div>'
    + '<input id="inDonor" maxlength="40" placeholder="' + (it && !it.receipt ? '對象（可空白）' : '捐款人（開收據用；不具名可寫「善心人士」）') + '">'
    + '<div class="srow2"><input id="inContact" maxlength="60" placeholder="聯絡方式（可空白）"><select id="inArea"><option value="">分區（可空白）</option>' + (I.areas || []).map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></div>'
    + '<input id="inNote" maxlength="200" placeholder="' + (it && !it.receipt ? '說明（必填，例如賣了什麼、幾份）' : '說明（可空白）') + '">'
    + '<label>照片（可空白，例如點算單、匯款明細）</label><div class="photos" id="inPhotos"></div><input type="file" id="inPick" accept="image/*" multiple class="hide">'
    + '<button class="big send" onclick="incAdd()">送出</button>'
    + '<small>送出後會計會在天人橋開收據、把號碼填回來（現場可以照號碼寫紙本收據）；現金交給出納點收。收入不能直接拿來花，要用零用金請申請「轉入零用金」</small></div>';
  return h;
}
function incAdd() {
  var it = incFind(incSel);
  if (!it) { toast('⚠️ 請選收入項目'); return; }
  var x = { op: 'iadd', acct: it.acct, item: it.item, sub: $('inSub') ? $('inSub').value : '', amount: Number($('inAmt').value), method: incMethod, date: $('inDate').value,
            donor: $('inDonor').value.trim(), contact: $('inContact').value.trim(), area: $('inArea').value, note: $('inNote').value.trim(), photos: inPh };
  if (it.subs.length && !x.sub) { toast('⚠️ 請選「' + it.item + '」的細項'); return; }
  if (!(x.amount > 0)) { toast('⚠️ 請填金額'); return; }
  if (it.receipt && !x.donor) { toast('⚠️ 請填捐款人（不具名可寫「善心人士」）'); return; }
  if (!it.receipt && !x.note) { toast('⚠️ 請寫說明'); return; }
  cashSend(x, function (r) { return '已登記（' + r.status + '）'; }).then(function () {
    inPh = []; ['inAmt', 'inDonor', 'inContact', 'inNote'].forEach(function (i) { if ($(i)) $(i).value = ''; }); cashRender();
  }).catch(function () {});
}

// 這筆我能做什麼
function incAct(x) {
  var I = CASH.inc, can = I.can || {}, k = CASH.caps, me = CASH.me.name, n = x.need || {}, a = [];
  if (x.status === '作廢' || x.chkBy) return a;
  if (can.add && n.wit && x.by !== me) a.push('wit');
  if (can.rc && n.rc) a.push('rno');
  if (can.col && n.col && !n.wit && x.by !== me) a.push('col');
  if (x.trStatus === '待核准' && incSlot(x)) a.push('tr');
  if (can.chk && x.stage === '待核對' && [x.colBy, x.depBy].indexOf(me) < 0) a.push('chk');
  return a;
}
function incSlot(x) {
  var can = CASH.inc.can || {}, me = CASH.me.name;
  var s = [['出納', x.trCashier, can.col], ['會計', x.trAcct, can.chk], ['執行長', x.trCeo, can.ceo]];
  if (s.some(function (y) { return y[1] && y[1].split('（')[0] === me; })) return '';
  var f = s.filter(function (y) { return y[2] && !y[1]; })[0];
  return f ? f[0] : '';
}
function incRow(x, act) {
  var can = CASH.inc.can || {}, k = CASH.caps, me = CASH.me.name, n = x.need || {}, id = x.id;
  var h = '<div class="rep citem"><div><b>' + esc(x.item) + (x.sub ? '｜' + esc(x.sub) : '') + '</b> <span class="' + (INC_TAG[x.stage] || 'mid') + '">' + esc(x.stage) + '</span><span class="camt plus">＋' + nn(x.amount) + '</span></div>'
    + '<small class="cmeta"><span class="cent">' + esc(x.acct) + '</span>' + esc(x.date.slice(5).replace('-', '/')) + '・' + esc(x.method) + '・' + esc(x.by) + ' 登記'
    + (x.donor ? '・' + esc(x.donor) : '') + (x.area ? '（' + esc(x.area) + '）' : '') + '</small>';
  if (x.contact) h += '<small class="cmeta">📞 ' + esc(x.contact) + '</small>';
  if (x.note) h += '<p>' + esc(x.note) + '</p>';
  var trail = [];
  if (x.witBy) trail.push('見證 ' + esc(x.witBy));
  if (x.rno) trail.push('收據 <b>' + esc(x.rno) + '</b>');
  else if (n.receipt === false) trail.push('不開捐款收據');
  if (x.colBy) trail.push('點收 ' + esc(x.colBy));
  if (x.depBy) trail.push('存入 ' + esc(x.depBy) + ' ' + esc(String(x.depAt).slice(5).replace('-', '/')));
  if (x.chkBy) trail.push('核對 ' + esc(x.chkBy));
  if (trail.length) h += '<small class="cmeta">' + trail.join('・') + '</small>';
  if (x.trStatus) h += '<p class="' + (x.trStatus === '退回' ? 'crem' : 'warn') + '">🔁 轉入零用金 ' + nn(x.trAmt) + ' 元・' + esc(x.trStatus) + '（' + esc(x.trBy) + '）<br>'
    + '出納：' + esc(x.trCashier || '—') + '／會計：' + esc(x.trAcct || '—') + '／執行長：' + esc(x.trCeo || '—') + (x.trCash ? '<br>撥入 ' + esc(x.trCash) : '') + '</p>';
  if (x.remark) h += '<p class="crem">' + esc(x.remark) + '</p>';
  if (x.photos.length) h += '<div class="pl">' + x.photos.map(thumbHtml).join('') + '</div>';
  if (x.depSlip && x.depSlip.length) h += '<small class="cmeta">存款單</small><div class="pl">' + x.depSlip.map(thumbHtml).join('') + '</div>';
  var a = incAct(x), btn = [];
  {
    if (a.indexOf('wit') >= 0) btn.push('<button class="sb pri" onclick="cashOp(\'iwit\',\'' + id + '\')">見證確認（金額無誤）</button>');
    if (a.indexOf('rno') >= 0 || (can.rc && x.rno && !x.chkBy && x.status !== '作廢')) btn.push('<button class="sb' + (x.rno ? '' : ' pri') + '" onclick="incArm(\'irno\',\'' + id + '\')">' + (x.rno ? '改收據號碼' : '填收據號碼') + '</button>');
    if (a.indexOf('col') >= 0) btn.push('<button class="sb pri" onclick="cashOp(\'icol\',\'' + id + '\')">已點收 ' + nn(x.amount) + ' 元</button>');
    if (a.indexOf('tr') >= 0) { btn.push('<button class="sb pri" onclick="cashOp(\'itok\',\'' + id + '\')">同意轉入（' + incSlot(x) + '）</button>'); btn.push('<button class="sb" onclick="cashAsk(\'itno\',\'' + id + '\')">不同意</button>'); }
    if (a.indexOf('chk') >= 0) btn.push('<button class="sb pri" onclick="cashOp(\'ichk\',\'' + id + '\')">核對無誤</button>');
    if ((k.repay || can.col) && x.method === '現金' && x.colBy && !x.depBy && x.trStatus !== '待核准' && x.trStatus !== '已轉入' && x.status !== '作廢' && (CASH.inc.ents || {})[x.acct])
      btn.push('<button class="sb" onclick="incArm(\'itr\',\'' + id + '\')">申請轉入零用金</button>');
    if (x.status !== '作廢' && !x.chkBy && ((x.by === me && !x.colBy && !x.rno) || CASH.me.role === '管理者')) btn.push('<button class="sb" onclick="cashAsk(\'ivoid\',\'' + id + '\')">作廢</button>');
  }
  if (!act && a.length) return h + '<small class="cmeta">↑ 在上方「收入待處理」</small></div>';
  if (btn.length) h += '<div class="pb">' + btn.join('') + '</div>';
  return h + reasonBox(id) + incBox(x) + '</div>';
}
function incArm(op, id) { cashArm = cashArm === op + ':' + id ? '' : op + ':' + id; cashRender(); }
function incBox(x) {
  if (cashArm === 'irno:' + x.id) return '<div class="sform"><b>收據號碼（天人橋）</b><input id="irNo" maxlength="40" placeholder="例如 DH-2026120900001" value="' + esc(x.rno || '') + '">'
    + '<button class="sb pri" onclick="incRno(\'' + x.id + '\')">儲存</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
  if (cashArm === 'itr:' + x.id) {
    var ent = (CASH.inc.ents || {})[x.acct], gap = Math.max(0, ((CASH.quota || {})[ent] || 0) - ((CASH.bal || {})[ent] || 0));
    return '<div class="sform"><b>轉入' + esc(ent) + '零用金</b><small>' + esc(ent) + '零用金現在差 ' + nn(gap) + ' 元到額度，最多轉這麼多；要出納、會計、執行長都同意</small>'
      + '<input id="itAmt" type="number" inputmode="numeric" min="1" max="' + Math.min(gap, x.amount) + '" placeholder="轉入金額（最多 ' + nn(Math.min(gap, x.amount)) + '）">'
      + '<input id="itNote" maxlength="200" placeholder="原因（例如零用金不夠、急用）">'
      + '<button class="sb pri" onclick="incTr(\'' + x.id + '\')">送出申請</button> <button class="sb" onclick="cashArm=\'\';cashRender()">取消</button></div>';
  }
  return '';
}
function incRno(id) { var v = $('irNo').value.trim(); if (!v) { toast('⚠️ 請填收據號碼'); return; } cashSend({ op: 'irno', id: id, rno: v }, '已填收據號碼 ' + v).catch(function () {}); }
function incTr(id) {
  var a = Number($('itAmt').value), n = $('itNote').value.trim();
  if (!(a > 0)) { toast('⚠️ 請填金額'); return; }
  if (!n) { toast('⚠️ 請寫原因'); return; }
  cashSend({ op: 'itr', id: id, amount: a, note: n }, '已送出，等出納、會計、執行長同意').catch(function () {});
}

// 出納：存銀行（勾選多筆，同一個帳戶一起存）
function incDepHtml() {
  var rows = (CASH.inc.rows || []).filter(function (x) { return x.status !== '作廢' && (x.need || {}).dep; });
  if (!rows.length) return '';
  var by = {};
  rows.forEach(function (x) { (by[x.acct] = by[x.acct] || []).push(x); });
  var h = '<div class="card"><h3 class="ah">存銀行</h3><small>勾選要一起存的（德化宮、德筠書院分開存）；附存款單</small>';
  Object.keys(by).forEach(function (acct) {
    var tot = by[acct].reduce(function (a, x) { return a + x.need.left; }, 0);
    h += '<div class="mon">' + esc(acct) + '：待存 ' + nn(tot) + ' 元</div>' + by[acct].map(function (x) {
      return '<label class="vchk"><input type="checkbox"' + (incDep[x.id] ? ' checked' : '') + ' onchange="incDepSet(\'' + x.id + '\',this.checked)"> ' + esc(x.date.slice(5).replace('-', '/')) + ' ' + esc(x.item) + (x.donor ? '・' + esc(x.donor) : '') + '　<b>' + nn(x.need.left) + '</b></label>';
    }).join('');
  });
  var sel = rows.filter(function (x) { return incDep[x.id]; }), sum = sel.reduce(function (a, x) { return a + x.need.left; }, 0);
  h += '<div class="srow2"><input id="dpDate" type="date" value="' + CASH.today + '" max="' + CASH.today + '"><input id="dpNote" maxlength="200" placeholder="備註（可空白）"></div>'
    + '<label>存款單</label><div class="photos" id="dpPhotos"></div><input type="file" id="dpPick" accept="image/*" multiple class="hide">'
    + '<button class="big send" onclick="incDeposit()"' + (sel.length ? '' : ' disabled') + '>登記存入 ' + sel.length + ' 筆・' + nn(sum) + ' 元</button></div>';
  return h;
}
function incDepSet(id, on) { if (on) incDep[id] = 1; else delete incDep[id]; cashRender(); }
function incDeposit() {
  var ids = Object.keys(incDep);
  if (!ids.length) { toast('⚠️ 請勾選要存入的收入'); return; }
  if (!dpPh.length) { toast('⚠️ 請拍存款單'); return; }
  cashSend({ op: 'idep', ids: ids, date: $('dpDate').value, note: $('dpNote').value.trim(), photos: dpPh }, function (r) { return '已登記存入 ' + r.n + ' 筆・' + nn(r.total) + ' 元'; })
    .then(function () { incDep = {}; dpPh = []; }).catch(function () {});
}

// 月份明細、合計、匯出
function incListHtml() {
  var rows = (CASH.inc.rows || []), months = [];
  rows.forEach(function (x) { var m = (x.date || '').slice(0, 7); if (m && months.indexOf(m) < 0) months.push(m); });
  months.sort().reverse();
  if (!incMon || months.indexOf(incMon) < 0) incMon = months[0] || CASH.today.slice(0, 7);
  var list = rows.filter(function (x) { return (x.date || '').slice(0, 7) === incMon; });
  var h = '<div class="card"><h3 class="ah">' + (CASH.caps.all ? '收入明細' : '我登記的收入') + '</h3>';
  if (months.length > 1) h += '<select onchange="incMon=this.value;cashRender()">' + months.map(function (m) { return '<option value="' + m + '"' + (m === incMon ? ' selected' : '') + '>' + m.replace('-', ' 年 ') + ' 月</option>'; }).join('') + '</select>';
  if (CASH.caps.all) {
    var sum = {};
    list.forEach(function (x) { if (x.status === '作廢') return; var k2 = x.acct + '｜' + x.item; sum[k2] = (sum[k2] || 0) + x.amount; });
    var keys = Object.keys(sum).sort();
    ['德化宮', '德筠書院'].forEach(function (acct) {
      var ks = keys.filter(function (k2) { return k2.indexOf(acct + '｜') === 0; }); if (!ks.length) return;
      var tot = ks.reduce(function (a, k2) { return a + sum[k2]; }, 0);
      h += '<div class="mon">' + acct + '　' + nt(tot) + '</div>' + ks.map(function (k2) { return '<div class="lrow"><span>' + esc(k2.split('｜')[1]) + '</span><b>' + nt(sum[k2]) + '</b></div>'; }).join('');
    });
    var norc = list.filter(function (x) { return x.status !== '作廢' && (x.need || {}).rc; }).length;
    if (norc) h += '<small class="bad">' + norc + ' 筆還沒有收據號碼</small>';
    if (CASH.caps.fin) h += '<div class="pb"><button class="sb" onclick="incCsv()">匯出這個月（Excel 可開）</button></div>';
  }
  h += '<div class="clist">' + (list.length ? list.map(function (x) { return incRow(x, false); }).join('') : '<div class="empty">這個月沒有收入紀錄</div>') + '</div></div>';
  return h;
}
function incCsv() {
  var list = (CASH.inc.rows || []).filter(function (x) { return (x.date || '').slice(0, 7) === incMon; });
  var rows = [['編號', '日期', '帳戶', '項目', '細項', '金額', '方式', '捐款人', '聯絡方式', '分區', '說明', '登記人', '狀態', '收據號碼', '見證人', '點收人', '存入人', '存入日期', '核對人', '轉入零用金', '轉入狀態', '撥入編號', '備註']]
    .concat(list.map(function (x) { return [x.id, x.date, x.acct, x.item, x.sub, x.amount, x.method, x.donor, x.contact, x.area, x.note, x.by, x.stage, x.rno, x.witBy, x.colBy, x.depBy, x.depAt, x.chkBy, x.trAmt || '', x.trStatus, x.trCash, x.remark]; }));
  var csv = '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
  var fn = '德化廟務_收入_' + incMon + '.csv';
  try { var file = new File([csv], fn, { type: 'text/csv' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: fn }).catch(function () {}); return; } } catch (e) {}
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = fn; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
