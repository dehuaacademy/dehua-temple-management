// ===== v6.8 首頁：每個角色一打開先看到「我現在要做什麼」=====
// 組員／組長：簽到退分頁改成「首頁」（大按鈕、檢核進度、要處理的事、功能格）
// 管理者：「今日」最上面加數字和「卡住的事」；執行長、財務、前賢：新的「首頁」分頁
// 底部分頁列（圖示＋文字＋紅點）；管理者和唯讀角色不常用的分頁收進「更多」

var IC = {
  home: '<path d="M3 11l9-7 9 7v9H3z"/>',
  check: '<path d="M9 4h6l1 2h3v14H5V6h3zM9 13l2 2 4-4"/>',
  report: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  cash: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 14.5c3 0 6 1.5 6 4.5"/>',
  mega: '<path d="M3 11v2l13 5V6L3 11zM16 9h2a3 3 0 0 1 0 6h-2M7 15l1 5h3l-1-4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  stay: '<path d="M3 20V9l9-5 9 5v11M9 20v-6h6v6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  doc: '<path d="M9 4h6l1 2h3v14H5V6h3zM9 12h6M9 16h4"/>',
  lead: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  visit: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 8v6M14 11h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  sign: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17l2 1 2-3 2 2"/>'
};
function svg(n, s) {
  return '<svg width="' + (s || 24) + '" height="' + (s || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>';
}
// 底部分頁按鈕：圖示＋文字＋紅點
function navSet(id, label, badge) {
  var b = $(id); if (!b) return;
  if (label) b.setAttribute('data-label', label);
  b.innerHTML = svg(b.getAttribute('data-ic')) + '<span>' + esc(b.getAttribute('data-label') || '') + '</span>' + (badge ? '<i class="nb">' + (badge > 99 ? '99+' : badge) + '</i>' : '');
}
function navInit() {
  var bs = document.querySelectorAll('nav button[data-ic]');
  for (var i = 0; i < bs.length; i++) { if (!bs[i].getAttribute('data-label')) bs[i].setAttribute('data-label', bs[i].textContent.trim()); navSet(bs[i].id); }
}
function tile(icon, label, go, badge, cls) {
  return '<button class="tile' + (cls ? ' ' + cls : '') + '" onclick="' + go + '">' + svg(icon, 28) + '<span>' + label + '</span>' + (badge ? '<i class="tb">' + badge + '</i>' : '') + '</button>';
}
function todoRow(label, n, go, sub) {
  return '<button class="trow" onclick="' + go + '"><span>' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><b>' + n + '</b></button>';
}
function nn0(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// ---- 導向：從首頁跳到各功能 ----
var cashWant = '';
function goCash(segName) {
  cashWant = segName || ''; if (segName) cashSeg = segName;
  if (ROLE === 'leader') { tab('lead'); leadGo('cash'); } else adTabGo('cash');
}
function goRepair() { if (ROLE === 'leader') { tab('lead'); leadGo('repair'); } else adTabGo('repair'); }
function goCal() {
  if (ROLE === 'staff' || ROLE === 'leader') { tab('schedule'); schedSeg('cal'); return; }
  adSchedMode = 'cal'; adTabGo('sched');
}
function goReport(s) { tab('report'); seg(s); }
function goLead(t) { tab('lead'); leadGo(t); }
function goVisit() { if (ROLE === 'admin' || ROLE === 'viewer') adTabGo('visit'); else tab('visit'); }
// v7.6：首頁直接進請購、代墊、簽呈
function goPreq() { if (ROLE === 'staff') { cashWant = 'preq'; cashSeg = 'preq'; goReport('cash'); } else goCash('preq'); }
function goBook() { if (ROLE === 'staff') { cashWant = 'book'; cashSeg = 'book'; goReport('cash'); } else goCash('book'); }
function goInc() { if (ROLE === 'staff') { cashWant = 'inc'; cashSeg = 'inc'; goReport('cash'); } else goCash('inc'); }
function incRows(ti, show) {
  ti = ti || {}; var r = '';
  if (ti.wit) r += todoRow('收入要你見證', ti.wit, 'goInc()');
  if (show && ti.rc) r += todoRow('收入待開收據號碼', ti.rc, 'goInc()');
  if (show && ti.col) r += todoRow('收入待點收', ti.col, 'goInc()');
  if (show && ti.dep) r += todoRow('收入待存銀行', ti.dep, 'goInc()', nn0(ti.depAmt) + ' 元');
  if (show && ti.chk) r += todoRow('收入待核對', ti.chk, 'goInc()');
  if (ti.tr) r += todoRow('收入轉入零用金待你同意', ti.tr, 'goInc()');
  return r;
}
function goSign() { if (ROLE === 'admin' || ROLE === 'viewer') adTabGo('sign'); else tab('sign'); }
function signRows(sg, mine) {
  sg = sg || {}; var r = '';
  if (sg.cosign) r += todoRow('簽呈待你會簽', sg.cosign, 'goSign()');
  if (sg.decide) r += todoRow('簽呈待你核示', sg.decide, 'goSign()');
  if (mine && sg.mine) r += todoRow('你的簽呈進行中', sg.mine, 'goSign()');
  return r;
}

// ===== 組員、組長：首頁（原「簽到退」分頁）=====
var TODO = null;
function homeStaff(r) {
  TODO = r.todo || TODO || {};
  if (r.hq) HQ = r.hq;
  clockBtns();
  var t = TODO, h = '';
  stayTodayForm(r.stayToday);
  if (ROLE === 'helper') { homeHelper(r); staffBadges(); return; }
  if (ROLE === 'leader') {
    var rows = '', rp = t.repair || {}, c = t.cash || {};
    if (rp.open) rows += todoRow('報修待處理', rp.open, "goLead('repair')", rp.urgent ? rp.urgent + ' 件緊急' : '');
    if (c.adv) rows += todoRow('代墊待還款', c.adv, "goLead('cash')", nn0(c.advAmt) + ' 元');
    if (c.preq) rows += todoRow('請購等執行長核准', c.preq, "goPreq()");
    if (c.ask) rows += todoRow('帳目要補件', c.ask, "goCash('month')");
    rows += signRows(t.sign, true) + incRows(t.inc, false);
    h += '<div class="card todo"><h3>要處理的事</h3>' + (rows || '<div class="tnone">目前沒有待處理的事 ✓</div>') + '</div>';
  } else if ((t.cash && (t.cash.adv || t.cash.preq || t.cash.norc || t.cash.ask)) || (t.sign && t.sign.mine) || (t.inc && t.inc.wit)) {
    h += '<div class="card todo"><h3>你的財務與簽呈</h3>'
       + (t.cash && t.cash.adv ? todoRow('代墊等組長還款', t.cash.adv, 'goBook()', nn0(t.cash.advAmt) + ' 元') : '')
       + (t.cash && t.cash.preq ? todoRow('請購等核准', t.cash.preq, 'goPreq()') : '') + (t.cash && t.cash.norc ? todoRow('要補收據', t.cash.norc, 'goBook()') : '') + (t.cash && t.cash.ask ? todoRow('帳目要補件', t.cash.ask, 'goBook()') : '') + signRows(t.sign, true) + incRows(t.inc, false) + '</div>';
  }
  $('homeTodo').innerHTML = h;
  $('homeStay').innerHTML = stayCard(r.stayToday);
  var g = ROLE === 'leader'
    ? tile('report', '事務回報', "goReport('work')") + tile('stay', '在廟人員', "goReport('stay')") + tile('visit', '來訪登記', 'goVisit()')
      + tile('tool', '報修', "goLead('repair')", (t.repair || {}).open) + tile('doc', '請購', 'goPreq()', (t.cash || {}).preq) + tile('sign', '簽呈', 'goSign()', (t.sign || {}).cosign)
      + tile('cash', '零用金', "goCash('book')") + tile('cal', '排班', "goLead('sched')") + tile('plus', '收入登記', 'goInc()', (t.inc || {}).wit)
    : tile('report', '事務回報', "goReport('work')") + tile('stay', '在廟人員', "goReport('stay')") + tile('visit', '來訪登記', 'goVisit()')
      + tile('tool', '報修', "goReport('repair')") + tile('doc', '請購', 'goPreq()') + tile('sign', '簽呈', 'goSign()')
      + tile('cash', '代墊', 'goBook()') + tile('plus', '收入登記', 'goInc()', (t.inc || {}).wit) + tile('chart', '紀錄', "goReport('log')");
  $('homeTiles').innerHTML = '<div class="tiles t3">' + g + '</div>';
  staffBadges();
}
// ===== v7.0 住廟輪值（共用帳號）首頁：簽到＝登記今日在廟；勾檢核；來訪登記 =====
var HELPER_ST = null;
function homeHelper(r) {
  HELPER_ST = r;
  var mine = (r.stayToday || []).filter(function (x) { return HELPER && x.name === HELPER && /^住廟輪值/.test(x.by); })[0];
  var h = '<div class="card hero"><div class="hh"><b class="gold">' + (dutyArea() ? '本週輪值：' + esc(dutyArea()) : '住廟輪值') + '</b></div>'
    + '<div class="big2">' + (HELPER ? esc(HELPER) + ' 您好' : '請先填名字') + '</div>'
    + (mine ? '<div class="hl"><span>✓ 今天 ' + esc(mine.time) + ' 已簽到（登記在廟）</span></div>'
            : '<button class="hb" onclick="helperSign(this)">簽到（登記今日在廟）</button>')
    + '<button class="hb ghost" onclick="helperNeed(true);homeStaff(HELPER_ST)">不是 ' + (HELPER ? esc(HELPER) : '我') + '？換人</button>'
    + (HQ.length ? '<button class="hb ghost" onclick="qrShow()">📱 給其他輪值前賢掃 QR Code</button>' : '') + '</div>';
  var st = r.stayToday || [];
  h += '<div class="card"><h3 class="ah">今日在廟人員（' + st.length + ' 位）</h3>' + (st.length ? st.map(function (x) {
    return '<div class="lrow"><span>' + esc(x.area) + '</span><span>' + esc(x.name) + (x.duty ? '・' + esc(x.duty) : '') + '</span><small>' + esc(x.time) + '</small></div>'; }).join('') : '<div class="empty">還沒有人登記</div>') + '</div>';
  $('homeTodo').innerHTML = h;
  $('homeStay').innerHTML = '';
  $('homeTiles').innerHTML = '<div class="tiles t2">' + tile('check', '今日檢核', "tab('check')") + tile('visit', '來訪登記', 'goVisit()')
    + tile('cal', '行事曆', 'goCal()') + tile('bell', '公告', "tab('news')") + '</div>';
}
function helperSign(btn) {
  if (!helperNeed()) return;
  btn.disabled = true;
  apiPost({ action: 'stay', u: CODE, rows: [{ area: dutyArea() }] }).then(function (r) {
    toast('已簽到 ' + r.time + '，登記為今日在廟'); load();
  }).catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
}
// 簽到前只顯示「簽到」，簽到後只顯示「簽退」
function clockBtns() {
  var inn = $('sIn').textContent !== '—';
  $('btnIn').classList.toggle('hide', inn);
  $('btnOut').classList.toggle('hide', !inn);
  $('btnOut').textContent = $('sOut').textContent !== '—' ? '再次簽退（以最後一次為準）' : '簽退';
}
function staffBadges() {
  var t = TODO || {}, left = 0;
  if (typeof CHK !== 'undefined' && CHK && typeof chkCount === 'function') { var cc = chkCount(); left = cc.total - cc.done; }
  else if (t.chk) left = t.chk.total - t.chk.done;
  if (ROLE === 'helper') { navSet('tab-check', '', left > 0 ? left : 0); return; }
  navSet('tab-check', '', left > 0 ? left : 0);
  if (ROLE === 'leader') navSet('tab-lead', '', ((t.repair || {}).open || 0) + ((t.cash || {}).adv || 0));
}

// ===== 管理者、唯讀角色：分頁列與首頁 =====
var TITLE = '', FIN_DUTY = '';   // v7.9 財務職務：出納／會計（空白＝沒分）
var NAV_BY = {
  admin: ['today', 'check', 'sched', 'cash', 'more'],
  '前賢': ['home', 'sched', 'news', 'more'],
  '執行長': ['home', 'cash', 'sched', 'news', 'more'],
  '財務': ['home', 'cash', 'sched', 'news', 'more']
};
function navList() { return ROLE === 'viewer' ? (NAV_BY[TITLE] || NAV_BY['前賢']) : NAV_BY.admin; }
function moreList() {
  if (ROLE !== 'viewer') return [['sign', '簽呈', 'sign'], ['att', '出勤紀錄（補登）', 'cal'], ['people', '人員', 'people'], ['log', '紀錄與補登', 'doc'], ['visit', '來訪紀錄', 'visit'], ['news', '公告', 'mega'], ['repair', '報修', 'tool'], ['settings', '設定', 'gear']];
  var l = [['sign', '簽呈', 'sign'], ['att', '出勤紀錄', 'cal'], ['log', '回報', 'doc'], ['visit', '來訪紀錄', 'visit'], ['repair', '報修', 'tool']];
  if (navList().indexOf('cash') < 0) l.push(['cash', '財務（唯讀）', 'cash']);
  return l;
}
function adNavApply() {
  if (AD && AD.hq) HQ = AD.hq;
  var show = navList();
  AD_TABS.forEach(function (x) {
    var b = $('at-' + x); if (!b) return;
    b.classList.toggle('hide', show.indexOf(x) < 0);
    b.classList.toggle('on', x === adTab || (x === 'more' && show.indexOf(adTab) < 0));
  });
  var t = (AD && AD.todo) || {};
  if (ROLE === 'viewer') navSet('at-cash', '', TITLE === '執行長' ? (t.cash || {}).preq : TITLE === '財務' ? (t.cash || {}).check : 0);
  else { navSet('at-cash', '', (t.cash || {}).check); navSet('at-more', '', (t.repair || {}).open); }
}
function adMore() {
  return '<div class="card"><h3 class="ah">更多</h3><div class="mlist">' + moreList().map(function (x) {
    return '<button onclick="adTabGo(\'' + x[0] + '\')">' + svg(x[2]) + '<span>' + x[1] + '</span><b>›</b></button>';
  }).join('') + '</div></div>';
}

// 管理者「今日」最上面
function adHomeTop() {
  var t = AD.todo || {}, rp = t.repair || {}, c = t.cash || {};
  var h = '<div class="stats"><div><small>在廟簽到</small><b>' + (t.clockIn || 0) + ' 人</b></div><div><small>今日回報</small><b>' + (t.reportsToday || 0) + ' 則</b></div>'
        + '<div><small>本週輪值</small><b>' + esc(dutyArea() || '—') + '</b></div></div>';
  var rows = '';
  if (rp.open) rows += todoRow('報修待處理', rp.open, 'goRepair()', rp.urgent ? rp.urgent + ' 件緊急' : '');
  if (c.check) rows += todoRow('帳目待財務核對', c.check, "goCash('month')");
  if (c.preq) rows += todoRow('請購待執行長核准', c.preq, "goCash('preq')");
  if ((t.sign || {}).open) rows += todoRow('簽呈進行中', t.sign.open, 'goSign()');
  if (c.adv) rows += todoRow('代墊待組長還款', c.adv, "goCash('month')", nn0(c.advAmt) + ' 元');
  if (c.ask) rows += todoRow('帳目待補件', c.ask, "goCash('month')");
  rows += incRows(t.inc, true);
  h += '<div class="card todo"><h3>卡住的事</h3>' + (rows || '<div class="tnone">目前沒有卡住的事 ✓</div>') + '</div>';
  h += '<div class="tiles t3">' + tile('doc', '請購', "goCash('preq')", c.preq) + tile('sign', '簽呈', 'goSign()', (t.sign || {}).open) + tile('tool', '報修', "adTabGo('repair')", rp.open)
     + tile('people', '人員', "adTabGo('people')") + tile('chart', '紀錄', "adTabGo('log')") + tile('mega', '發公告', "adTabGo('news')")
     + tile('visit', '來訪紀錄', 'goVisit()') + tile('gear', '設定', "adTabGo('settings')") + '</div>';
  return h;
}

// 執行長、財務、前賢的首頁
var homeSub = '';
function adHome() {
  var t = AD.todo || {}, c = t.cash || {}, rp = t.repair || {}, h = '';
  FEST = AD.fest || []; DUTY = AD.duty || null;
  if (homeSub === 'contacts') return contactsHtml(t.regions || {});
  if (TITLE === '執行長') {
    var sg = t.sign || {}, nd = (c.preq || 0) + (sg.decide || 0);
    h += '<div class="card hero"><div class="hh"><b>待我核准</b><i>' + nd + ' 張</i></div>'
       + ((c.preqList || []).map(function (p) { return '<div class="hl"><span>請購｜' + esc(p.item) + '（' + esc(p.ent) + '）</span><b>' + nn0(p.est) + '</b></div>'; }).join(''))
       + ((sg.list || []).map(function (p) { return '<div class="hl"><span>簽呈｜' + esc(p.subject) + '（' + esc(p.by) + '）</span><b>' + (p.est ? nn0(p.est) : '') + '</b></div>'; }).join(''))
       + (nd ? '' : '<div class="hl"><span>目前沒有要核准的請購、簽呈 ✓</span></div>')
       + (sg.open && !sg.decide ? '<div class="hl dim"><span>另有 ' + sg.open + ' 張簽呈還在會簽中</span></div>' : '')
       + ((t.inc || {}).tr ? '<div class="hl"><span>收入轉入零用金待你同意</span><b>' + t.inc.tr + '</b></div><div class="hbs"><button class="hb" onclick="goInc()">看收入轉入</button></div>' : '')
       + (c.preq || sg.decide ? '<div class="hbs">' + (c.preq ? '<button class="hb" onclick="goCash(\'preq\')">核准請購（' + c.preq + '）</button>' : '')
          + (sg.decide ? '<button class="hb" onclick="goSign()">核示簽呈（' + sg.decide + '）</button>' : '') + '</div>' : '') + '</div>'
       + '<div class="tiles t2">' + tile('doc', '請購', "goCash('preq')") + tile('sign', '簽呈', 'goSign()') + tile('chart', '財務月報', "goCash('month')") + tile('tool', '報修', "adTabGo('repair')", rp.urgent ? rp.urgent + ' 緊急' : '', rp.urgent ? 'urg' : '')
       + tile('cal', '行事曆', 'goCal()') + tile('mega', '公告', "adTabGo('news')") + '</div>';
  } else if (TITLE === '財務') {
    var bal = c.bal || {}, q = c.quota || {};
    h += '<div class="bals">' + ['德化宮', '基金會'].map(function (k) {
      return '<div class="card"><small>' + k + '零用金</small><b>' + nn0(bal[k]) + '</b><small>額度 ' + nn0(q[k]) + '</small></div>'; }).join('') + '</div>';
    var ce = c.checkEnt || {}, ti = t.inc || {};
    if (FIN_DUTY !== '出納') h += '<div class="card hero"><div class="hh"><b>' + (FIN_DUTY ? '會計｜' : '') + '待核對帳目</b><i>' + (c.check || 0) + ' 筆</i></div>'
       + (c.check ? '<div class="hl"><span>德化宮 ' + (ce['德化宮'] || 0) + ' 筆・基金會 ' + (ce['基金會'] || 0) + ' 筆</span></div>' : '<div class="hl"><span>目前沒有待核對的帳 ✓</span></div>')
       + (c.off ? '<div class="hl gold"><span>' + c.off + ' 筆主體與科目預設不同</span></div>' : '')
       + (c.check ? '<button class="hb" onclick="goCash(\'month\')">開始核對</button>' : '') + '</div>';
    else h += '<div class="card hero"><div class="hh"><b>出納｜待付款</b><i>' + (c.pay || 0) + ' 筆</i></div>'
       + (c.pay ? '<div class="hl"><span>合計 ' + nn0(c.payAmt) + ' 元</span></div><button class="hb" onclick="goCash(\'book\')">去付款</button>' : '<div class="hl"><span>目前沒有待付款 ✓</span></div>') + '</div>';
    var sr = (c.pay && FIN_DUTY !== '出納' ? todoRow('待付款（財務直付）', c.pay, "goCash('book')", nn0(c.payAmt) + ' 元') : '') + (c.norc ? todoRow('付款了、還沒收據', c.norc, "goCash('month')") : '')
       + (c.ask ? todoRow('待補件', c.ask, "goCash('month')") : '') + incRows(ti, true) + signRows(t.sign, false);
    if (sr) h += '<div class="card todo"><h3>要處理的事</h3>' + sr + '</div>';
    h += '<div class="tiles t2">' + tile('doc', '請購', "goCash('preq')") + tile('sign', '簽呈', 'goSign()', (t.sign || {}).cosign)
       + tile('plus', '撥入／直付', "goCash('book')") + tile('chart', '月報', "goCash('month')") + tile('cash', '收入', 'goInc()', (ti.rc || 0) + (ti.col || 0) + (ti.dep || 0) + (ti.chk || 0) || '') + tile('cal', '出勤紀錄', "adTabGo('att')") + '</div>';
    var note = '';
    if (c.adv) note += '<div>代墊待還款 ' + c.adv + ' 筆・' + nn0(c.advAmt) + ' 元</div>';
    if (c.noPhoto) note += '<div>待核對中沒有收據照片 ' + c.noPhoto + ' 筆</div>';
    if (note) h += '<div class="card soft"><small>也要注意</small>' + note + '</div>';
  } else {
    var d = DUTY && DUTY.cur, n = DUTY && DUTY.next;
    h += '<div class="card hero"><div class="hh"><b class="gold">本週輪值</b></div>'
       + (d ? '<div class="big2">' + esc(d.area) + '</div>' + (d.lead ? '<div class="hl"><span>負責前賢：' + esc(d.lead) + '</span></div>' : '') + (d.svc ? '<div class="hl"><span>服務：' + esc(d.svc) + '</span></div>' : '')
            : '<div class="hl"><span>目前沒有輪值資料</span></div>')
       + (n ? '<div class="hl dim"><span>' + (d && d.end === AD.today ? '今晚換：' : '下一區：') + esc(n.area) + '（' + md(n.start) + ' 晚上交接）</span></div>' : '')
       + (HQ.length ? '<button class="hb ghost" onclick="qrShow()">📱 住廟輪值 QR Code</button>' : '') + '</div>'
       + '<div class="tiles t2">' + tile('cal', '行事曆', 'goCal()') + tile('mega', '公告', "adTabGo('news')")
       + tile('people', '各區聯絡', "homeSub='contacts';adRender()") + tile('tool', '我要報修', "adTabGo('repair')")
       + tile('doc', '請購', "goCash('preq')") + tile('sign', '簽呈', 'goSign()') + '</div>';
  }
  if (TITLE === '執行長' || TITLE === '財務') h += qrBtn();
  return h + stayCard(AD.stayToday) + festCard(FEST, AD.today);
}
function contactsHtml(rg) {
  var ks = Object.keys(rg);
  var h = '<button class="sb" onclick="homeSub=\'\';adRender()">‹ 回首頁</button><div class="card" style="margin-top:12px"><h3 class="ah">各區聯絡</h3>';
  if (!ks.length) h += '<div class="empty">還沒有資料</div>';
  ks.forEach(function (k) {
    var x = rg[k], cur = dutyArea() === k;
    h += '<div class="rg' + (cur ? ' cur' : '') + '"><b>' + esc(k) + (cur ? ' <i>本週輪值</i>' : '') + '</b>'
       + (x.lead ? '<small>負責前賢：' + esc(x.lead) + '</small>' : '') + (x.svc ? '<small>服務：' + esc(x.svc) + '</small>' : '')
       + (x.phone ? '<a href="tel:' + esc(x.phone.replace(/[^\d+]/g, '')) + '">📞 ' + esc(x.phone) + '</a>' : '') + '</div>';
  });
  return h + '</div>';
}

// ===== v7.0：組員也看得到最近的事務回報、在廟人員紀錄（回報分頁「紀錄」）=====
function feedLoad() {
  var who = CODE;
  if (!$('rLogBody').innerHTML) $('rLogBody').innerHTML = '<div class="card"><div class="empty">載入中…</div></div>';
  apiPost({ action: 'admin', op: 'feed', u: CODE }).then(function (d) {
    if (CODE !== who) return;
    $('rLogBody').innerHTML = feedHtml(d);
    if (typeof loadThumbs === 'function') loadThumbs();
  }).catch(function (e) { $('rLogBody').innerHTML = '<div class="card"><div class="empty">' + esc(e.message) + '</div></div>'; });
}
function feedHtml(d) {
  var h = '<div class="card"><h3 class="ah">最近的事務回報</h3>' + ((d.reports || []).length ? '' : '<div class="empty">還沒有回報</div>');
  (d.reports || []).forEach(function (r) {
    h += '<div class="rep"><div><b>' + esc(r.name) + '</b> <span class="kind' + (r.kind === '異常回報' ? ' bad' : '') + '">' + esc(r.kind) + '</span><small>' + esc(r.date) + ' ' + esc(r.time) + '</small></div>'
       + '<p>' + esc(r.text) + '</p>' + (r.photos.length ? '<div class="pl">' + r.photos.map(thumbHtml).join('') + '</div>' : '') + '</div>';
  });
  h += '</div><div class="card"><h3 class="ah">最近的在廟人員紀錄</h3>' + ((d.stays || []).length ? '' : '<div class="empty">還沒有在廟人員紀錄</div>');
  var cur = '';
  (d.stays || []).forEach(function (s) {
    if (s.date !== cur) { cur = s.date; h += '<div class="mon">' + dlabel(s.date) + '</div>'; }
    h += '<div class="lrow"><span>' + esc(s.area) + '</span><span>' + esc(s.name) + (s.duty ? '・' + esc(s.duty) : '') + '</span><small>' + esc(s.by) + '</small></div>';
  });
  return h + '</div>';
}

// ===== v7.0 字體大小：iPhone／iPad 跟著系統「文字大小」；再乘上 App 內的設定（存在這支手機）=====
// Android 的 App 由 Chrome 依手機字型大小縮放，這裡不重複處理
var FS_LEVELS = [['小', 0.9], ['標準', 1], ['大', 1.15], ['特大', 1.3]];
function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function sysScale() {
  try {
    if (!isIOS() || !(window.CSS && CSS.supports && CSS.supports('font', '-apple-system-body'))) return 1;
    var p = document.createElement('span');
    p.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; p.textContent = 'x';
    document.body.appendChild(p);
    var px = parseFloat(getComputedStyle(p).fontSize) || 17; p.parentNode.removeChild(p);
    return Math.max(0.85, Math.min(2.2, px / 17));
  } catch (e) { return 1; }
}
function fsUser() { var v = Number(store('dh_fs')); return v > 0 ? v : 1; }
function fsApply() {
  var z = Math.round(sysScale() * fsUser() * 100) / 100;
  document.body.style.zoom = String(z);
  // v7.6：字調小時輸入框不低於 16px（iPhone 輸入框字太小會自動放大畫面）
  document.documentElement.style.setProperty('--inz', z < 1 ? Math.ceil(16 / z) + 'px' : '16px');
}
function fsPick() {
  var cur = fsUser(), i = 0;
  FS_LEVELS.forEach(function (x, k) { if (Math.abs(x[1] - cur) < 0.01) i = k; });
  var nx = FS_LEVELS[(i + 1) % FS_LEVELS.length];
  store('dh_fs', String(nx[1])); fsApply();
  toast('字體：' + nx[0] + (sysScale() !== 1 ? '（已配合手機的文字大小）' : '') + '，再按一次換下一級');
}
document.addEventListener('DOMContentLoaded', fsApply);
window.addEventListener('pageshow', fsApply);
document.addEventListener('visibilitychange', function () { if (!document.hidden) fsApply(); });

// ===== v7.3 住廟輪值 QR Code：所有人都看得到（輪值卡片上的按鈕），彈出視窗給別人掃 =====
var HQ = [];
function qrReady(cb) {
  if (typeof qrcode !== 'undefined') return true;
  if (!document.getElementById('qrLib')) { var sc = document.createElement('script'); sc.id = 'qrLib'; sc.src = 'qr.js?v=1'; document.head.appendChild(sc); }
  $('qrLib').addEventListener('load', cb);
  return false;
}
function qrSvg(u) {
  var url = location.origin + location.pathname + '#login=' + encodeURIComponent(btoa(unescape(encodeURIComponent(u.name + '|' + u.pin))));
  var q = qrcode(0, 'M'); q.addData(url); q.make();
  return '<div class="qr">' + q.createSvgTag({ cellSize: 6, margin: 4, scalable: true }) + '</div>';
}
function qrBtn() { return HQ.length ? '<button class="sb qrb" onclick="qrShow()">📱 住廟輪值 QR Code</button>' : ''; }
function qrShow() {
  if (!HQ.length) { toast('還沒有住廟輪值帳號'); return; }
  if (!qrReady(qrShow)) { toast('載入中…'); return; }
  var box = $('qrBox');
  if (!box) { box = document.createElement('div'); box.id = 'qrBox'; box.onclick = function (e) { if (e.target === box) box.remove(); }; document.body.appendChild(box); }
  box.innerHTML = '<div class="card">' + HQ.map(function (u) { return '<h3 class="ah">' + esc(u.name) + ' QR Code</h3>' + qrSvg(u); }).join('')
    + '<small>請輪值前賢用手機相機掃描，直接登入（不用裝 App、不用 PIN），第一次會問名字</small>'
    + '<button class="big out" onclick="$(\'qrBox\').remove()">關閉</button></div>';
}

// ===== v7.5 今日在廟人員：每個角色首頁一張卡片；在廟人員填寫頁上方列出已登記的人 =====
function stayCard(list) {
  list = list || [];
  return '<div class="card"><h3 class="ah">今日在廟人員（' + list.length + ' 位）</h3>' + (list.length ? list.map(function (x) {
    return '<div class="lrow"><span>' + esc(x.area) + '</span><span>' + esc(x.name) + (x.duty ? '・' + esc(x.duty) : '') + '</span><small>' + esc(x.time) + '</small></div>'; }).join('')
    : '<div class="empty">今天還沒有人登記</div>') + '</div>';
}
function stayTodayForm(list) {
  if (!$('stayToday')) return;
  list = list || [];
  $('stayToday').innerHTML = list.length ? '<div class="sttd"><b>今天已登記（' + list.length + ' 位，不用再填）</b>' + list.map(function (x) { return esc(x.name); }).join('、') + '</div>' : '';
}
