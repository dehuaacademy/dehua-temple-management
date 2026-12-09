// ===== v7.8 出勤紀錄、補登、過去的班表、在廟人員追溯 =====
// 組員／組長：班表頁「出勤」；管理者、秘書、執行長、財務、前賢：更多 → 出勤紀錄
// 看得到全組時間：組長、管理者（秘書）、執行長、財務；其他人只看自己的時間＋大家的排班
// 匯出（CSV，Excel 可開）：管理者、秘書、財務
var ATT = null, ATT_HOST = '', attMon = '', attOpenDay = '', attDates = [], attKind = '補出勤', attForm = false;

function attOpen(host) { ATT_HOST = host; attRender(); attLoad(); }
function attLoad() {
  var who = CODE;
  return apiPost({ action: 'att', op: 'month', u: CODE, month: attMon }).then(function (r) {
    if (CODE !== who) return;
    ATT = r; attMon = r.month; attRender();
  }).catch(function (e) { toast('⚠️ ' + e.message); });
}
function attShift(n) {
  var y = +attMon.slice(0, 4), m = +attMon.slice(5, 7) + n;
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  attMon = y + '-' + ('0' + m).slice(-2); ATT = null; attOpenDay = ''; attRender(); attLoad();
}
function attKeep() {
  ['afWho', 'afTime', 'afLeave', 'afReason', 'afDate'].forEach(function (id) { if ($(id)) attDraft[id] = $(id).value; });
}
var attDraft = {};
function wd(ds) { return '日一二三四五六'.charAt(new Date(ds + 'T12:00:00+08:00').getDay()); }
function attRender() {
  var el = $(ATT_HOST); if (!el) return;
  attKeep();
  var h = attMon ? '<div class="card attnav"><button class="sb" onclick="attShift(-1)">‹ 上個月</button><b>' + attMon.slice(0, 4) + ' 年 ' + (+attMon.slice(5)) + ' 月</b><button class="sb" onclick="attShift(1)">下個月 ›</button></div>' : '';
  if (!ATT) { el.innerHTML = h + '<div class="card"><div class="empty">載入中…</div></div>'; return; }
  var A = ATT, me = A.me.name;
  // 待核准的補登申請
  var wait = A.fixes.filter(function (f) { return f.canOk; });
  if (wait.length) h += '<div class="card hero"><div class="hh"><b>補登申請待核准</b><i>' + wait.length + ' 筆</i></div>' + wait.map(fixRow).join('') + '</div>';
  if (A.canExport) h += '<div class="card"><h3 class="ah">匯出 ' + (+attMon.slice(5)) + ' 月資料（Excel 可開）</h3><div class="pb">'
    + '<button class="sb" onclick="attCsv(\'rec\')">出勤明細</button><button class="sb" onclick="attCsv(\'sum\')">月統計</button><button class="sb" onclick="attCsv(\'stay\')">在廟人員</button><button class="sb" onclick="attCsv(\'fix\')">補登紀錄</button></div></div>';
  // 月合計
  h += '<div class="card"><h3 class="ah">' + (A.full ? '本月出勤統計' : '我的本月出勤') + '</h3><div class="atab"><div class="atr ath"><span>姓名</span><span>排班</span><span>出勤</span><span>時數</span><span>缺簽退</span><span>未到</span><span>補登</span></div>'
    + A.sums.map(function (c) { return '<div class="atr"><span>' + esc(c.name) + '</span><span>' + c.shift + '</span><span><b>' + c.att + '</b></span><span>' + c.hours + '</span><span' + (c.miss ? ' class="bad"' : '') + '>' + c.miss + '</span><span' + (c.absent ? ' class="bad"' : '') + '>' + c.absent + '</span><span>' + c.fix + '</span></div>'; }).join('')
    + '</div><small>出勤＝有簽到或補出勤的天數；時數只算有簽到也有簽退的天；「補出勤」只算天數。未到＝有排班、沒有任何出勤紀錄</small></div>';
  // 補登表單
  var canFix = ['組員', '組長', '管理者'].indexOf(A.me.role) >= 0;
  if (canFix) h += attFormHtml();
  // 每日明細（過去的班表＋出勤）
  h += '<div class="card"><h3 class="ah">每日班表與出勤</h3>' + attDaysHtml() + '</div>';
  // 在廟人員追溯
  h += '<div class="card"><h3 class="ah">在廟人員（誰登記的）</h3>' + attStaysHtml() + '</div>';
  // 補登紀錄
  var fx = A.fixes.filter(function (f) { return !f.canOk; });
  h += '<div class="card"><h3 class="ah">補登紀錄</h3>' + (fx.length ? fx.map(fixRow).join('') : '<div class="empty">這個月沒有補登</div>') + '</div>';
  el.innerHTML = h;
}
function attFormHtml() {
  var A = ATT, d = attDraft, approver = A.approver;
  if (!attForm) return '<div class="card"><button class="big" onclick="attForm=true;attRender()">＋ ' + (approver ? '補登／更正' : '申請補登／更正') + '（忘了簽、整天沒簽，或時間不對）</button></div>';
  var kinds = [['補出勤', '補出勤（只算天數）'], ['補簽到', '補簽到'], ['補簽退', '補簽退'], ['更正簽到', '改簽到時間'], ['更正簽退', '改簽退時間']];
  var h = '<div class="card sform"><h3 class="ah">' + (approver ? '補登' : '申請補登（組長核准後才算）') + '</h3>';
  if (approver) h += '<label>補給誰</label><select id="afWho">' + A.staff.map(function (n) { return '<option' + ((d.afWho || A.me.name) === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>';
  h += '<label>種類</label><div class="seg">' + kinds.map(function (k) { return '<button class="' + (attKind === k[0] ? 'on' : '') + '" onclick="attKind=\'' + k[0] + '\';attRender()">' + k[1] + '</button>'; }).join('') + '</div>'
    + '<label>日期（可以加好幾天）</label><div class="srow2"><input id="afDate" type="date" max="' + A.today + '" value="' + esc(d.afDate || '') + '"><button class="sb" onclick="attAddDate()">加入</button></div>'
    + '<div class="chips">' + (attDates.length ? attDates.map(function (x, i) { return '<span class="chip">' + x.slice(5).replace('-', '/') + '（' + wd(x) + '）<a onclick="attDates.splice(' + i + ',1);attRender()">×</a></span>'; }).join('') : '<small>還沒選日期</small>') + '</div>'
    + (attKind === '補出勤'
        ? '<label>幾點來、幾點走（可空白，只做紀錄、不算時數）</label><div class="srow2"><input id="afTime" type="time" value="' + esc(d.afTime || '') + '"><input id="afLeave" type="time" value="' + esc(d.afLeave || '') + '"></div>'
        : '<label>' + (/^更正/.test(attKind) ? '正確的' : '') + (/簽到$/.test(attKind) ? '簽到' : '簽退') + '時間</label><input id="afTime" type="time" value="' + esc(d.afTime || (/簽到$/.test(attKind) ? '09:00' : '17:00')) + '">'
          + (/^更正/.test(attKind) ? '<small>原本那筆會標「已更正」留著（不刪），統計改用新的時間；撤銷時會還原</small>' : ''))
    + '<input id="afReason" maxlength="200" placeholder="原因（必填，例如：忘記簽、手機沒電、外出採購）" value="' + esc(d.afReason || '') + '">'
    + '<button class="big send" id="afBtn" onclick="attFix()">' + (approver ? '補登' : '送出申請') + '</button> <button class="sb" onclick="attForm=false;attDates=[];attRender()">取消</button>'
    + '<small>補登的紀錄會標「補」；補錯可以由組長或管理者撤銷（不會刪除，會留紀錄）</small></div>';
  return h;
}
function attAddDate() {
  var v = $('afDate').value;
  if (!v) { toast('⚠️ 請先選日期'); return; }
  if (v > ATT.today) { toast('⚠️ 不能補未來的日期'); return; }
  if (attDates.indexOf(v) < 0) attDates.push(v);
  attDates.sort(); attDraft.afDate = ''; if ($('afDate')) $('afDate').value = ''; attRender();
}
function attFix() {
  if ($('afDate') && $('afDate').value && attDates.indexOf($('afDate').value) < 0) attDates.push($('afDate').value);
  var x = { op: 'fix', who: $('afWho') ? $('afWho').value : ATT.me.name, kind: attKind, dates: attDates.slice().sort(), time: $('afTime') ? $('afTime').value : '', leave: $('afLeave') ? $('afLeave').value : '', reason: $('afReason').value.trim() };
  if (!x.dates.length) { toast('⚠️ 請選日期'); return; }
  if (x.kind !== '補出勤' && !x.time) { toast('⚠️ 請填時間'); return; }
  if (!x.reason) { toast('⚠️ 請填原因'); return; }
  $('afBtn').disabled = true;
  apiPost(Object.assign({ action: 'att', u: CODE }, x)).then(function (r) {
    toast(r.status === '已核准' ? '已補登 ' + r.n + ' 筆' : '已送出，等組長核准');
    attDates = []; attDraft = {}; attForm = false; attLoad();
  }).catch(function (e) { if ($('afBtn')) $('afBtn').disabled = false; toast('⚠️ ' + e.message); });
}
var FIX_TAG = { '待核准': 'mid', '已核准': 'ok', '退回': 'bad', '撤回': 'dim', '已撤銷': 'bad' };
function fixRow(f) {
  var ds = f.dates.map(function (d) { return d.slice(5).replace('-', '/'); }).join('、');
  var h = '<div class="rep"><div><b>' + esc(f.who) + '</b> ' + esc(f.kind) + ' <span class="' + (FIX_TAG[f.status] || 'mid') + '">' + esc(f.status) + '</span></div>'
    + '<small class="cmeta">' + ds + (f.time ? '・' + esc(f.time) + (f.leave ? '–' + esc(f.leave) : '') : '') + '・' + (f.by === f.who ? '本人申請' : esc(f.by) + ' 補登') + (f.apprBy && f.by !== f.apprBy ? '・' + esc(f.apprBy) + ' 核准' : '') + '</small>'
    + '<p>原因：' + esc(f.reason) + '</p>' + (f.note ? '<p class="crem">' + esc(f.note) + '</p>' : '');
  var btn = [];
  if (f.canOk) { btn.push('<button class="sb pri" onclick="attAct(\'fixok\',\'' + f.id + '\')">核准</button>'); btn.push('<button class="sb" onclick="attAct(\'fixno\',\'' + f.id + '\')">退回</button>'); }
  if (f.canUndo) btn.push('<button class="sb" onclick="attAct(\'fixundo\',\'' + f.id + '\')">撤銷</button>');
  if (f.canCancel) btn.push('<button class="sb" onclick="attAct(\'fixcancel\',\'' + f.id + '\')">撤回申請</button>');
  return h + (btn.length ? '<div class="pb">' + btn.join('') + '</div>' : '') + '</div>';
}
function attAct(op, id) {
  var note = '';
  if (op === 'fixno' || op === 'fixundo') { note = prompt(op === 'fixno' ? '退回原因' : '撤銷原因（例如：補錯日期）'); if (note === null) return; if (!note.trim()) { toast('⚠️ 請填原因'); return; } }
  if (op === 'fixcancel' && !confirm('撤回這筆補登申請？')) return;
  apiPost({ action: 'att', op: op, u: CODE, id: id, note: note }).then(function (r) { toast('已' + (r.status === '已撤銷' ? '撤銷' : r.status)); attLoad(); })
    .catch(function (e) { toast('⚠️ ' + e.message); });
}
function attDaysHtml() {
  var A = ATT, me = A.me.name, last = new Date(+A.month.slice(0, 4), +A.month.slice(5), 0).getDate(), h = '';
  for (var i = last; i >= 1; i--) {
    var ds = A.month + '-' + ('0' + i).slice(-2);
    var sh = A.shifts.filter(function (s) { return s.date === ds; }), rec = A.rec.filter(function (r) { return r.date === ds; });
    if (!sh.length && !rec.length) continue;
    var future = ds > A.today;
    h += '<div class="aday' + (ds === A.today ? ' today' : '') + '"><div class="adh"><b>' + ds.slice(5).replace('-', '/') + '（' + wd(ds) + '）</b>'
      + '<span>排班：' + (sh.length ? sh.map(function (s) { return esc(s.name) + (s.start ? ' ' + esc(s.start) + '–' + esc(s.end) : ''); }).join('、') : '—') + '</span></div>';
    if (!future) rec.forEach(function (r) {
      if (!A.full && r.name !== me) return;
      var t = r.absent ? '<span class="bad">有排班，沒有出勤紀錄</span>'
        : (r.day && !r.in ? '補出勤' + (r.dayIn || r.dayOut ? '（' + esc(r.dayIn) + '–' + esc(r.dayOut) + '，不算時數）' : '')
          : (r.in || '—') + ' → ' + (r.out || (ds === A.today ? '（還沒簽退）' : '<span class="bad">沒簽退</span>')) + (r.hours ? '・' + r.hours + ' 小時' : ''));
      h += '<div class="arow"><span>' + esc(r.name) + (r.shift ? '' : '<small>（沒排班）</small>') + '</span><span>' + t
        + (r.fix ? ' <span class="tagfix" title="' + esc(r.reasons || '') + '">補</span>' : '') + (r.outside ? ' <span class="bad">範圍外</span>' : '') + '</span></div>';
    });
    h += '</div>';
  }
  return h || '<div class="empty">這個月沒有排班或出勤紀錄</div>';
}
function attStaysHtml() {
  var A = ATT, h = '', cur = '';
  if (!A.stays.length) return '<div class="empty">這個月沒有在廟人員紀錄</div>';
  A.stays.slice().sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); }).forEach(function (s) {
    if (s.date !== cur) { cur = s.date; h += '<div class="mon">' + s.date.slice(5).replace('-', '/') + '（' + wd(s.date) + '）</div>'; }
    h += '<div class="lrow"><span>' + esc(s.area) + '</span><span>' + esc(s.name) + (s.duty ? '・' + esc(s.duty) : '') + '</span><small>' + esc(s.by) + ' ' + esc(s.time) + ' 登記</small></div>';
  });
  return h;
}
// 匯出 CSV（加 BOM，Excel 開中文不會亂碼）
function attCsv(kind) {
  var A = ATT, rows, name;
  if (kind === 'rec') {
    name = '出勤明細';
    rows = [['日期', '星期', '姓名', '有排班', '簽到', '簽退', '時數', '補出勤', '補出勤來', '補出勤走', '補登', '範圍外', '未到', '補登原因']].concat(A.rec.map(function (r) {
      return [r.date, wd(r.date), r.name, r.shift ? '是' : '', r.in || '', r.out || '', r.hours || '', r.day ? '是' : '', r.dayIn || '', r.dayOut || '', r.fix ? '是' : '', r.outside ? '是' : '', r.absent ? '是' : '', r.reasons || ''];
    }));
  } else if (kind === 'sum') {
    name = '月統計';
    rows = [['月份', '姓名', '排班天數', '出勤天數', '時數', '缺簽退天數', '有排班未到', '補登天數']].concat(A.sums.map(function (c) { return [A.month, c.name, c.shift, c.att, c.hours, c.miss, c.absent, c.fix]; }));
  } else if (kind === 'stay') {
    name = '在廟人員';
    rows = [['日期', '登記時間', '區域', '姓名', '要務', '登記人']].concat(A.stays.map(function (s) { return [s.date, s.time, s.area, s.name, s.duty, s.by]; }));
  } else {
    name = '補登紀錄';
    rows = [['編號', '申請時間', '申請人', '對象', '種類', '日期', '時間', '離開時間', '原因', '狀態', '核准人', '核准時間', '備註']].concat(A.fixes.map(function (f) {
      return [f.id, f.created, f.by, f.who, f.kind, f.dates.join(' '), f.time, f.leave, f.reason, f.status, f.apprBy, f.apprAt, f.note];
    }));
  }
  var csv = '\ufeff' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
  var fn = '德化廟務_' + name + '_' + A.month + '.csv';
  try {
    var file = new File([csv], fn, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: fn }).catch(function () {}); return; }
  } catch (e) {}
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = fn; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('已匯出 ' + fn);
}
