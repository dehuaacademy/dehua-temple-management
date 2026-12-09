/**
 * 德化廟務 App（德化宮 廟務總管小組）｜簽到退＋回報＋自選排班＋管理者／組長／前賢介面＋App 推播與公告 後台（v5.3）
 * 這份程式碼放在公開的 GitHub（dehuaacademy/dehua-temple-management/backend；2026-11-26 前叫 attendance），不可寫入任何密碼或頻道名稱。
 * 更新方式：推到 GitHub 後，由獨立的「德化更新器」自動安裝並更新部署（見維護說明）。
 * 綁定在試算表「德化 廟務紀錄」上（雲端硬碟資料夾「廟務總管｜Temple Managers」），部署成網頁應用程式，只回傳資料（JSON），不負責畫面。
 * 前台網頁放在 GitHub Pages：https://dehuaacademy.github.io/dehua-temple-management/
 *
 * 試算表分頁：
 *   人員     PIN｜姓名｜啟用（是／否）｜角色（組員／組長／前賢／執行長／財務／管理者）（舊資料的「員工」視同組員）
 *            執行長、財務＝唯讀看出勤＋零用金權限（執行長核准大額、財務撥款與核對）
 *            前賢＝唯讀帳號（看回報、排班、公告，收公告與異常回報通知），可多人共用一組 PIN ← App 管理介面或這裡都能改
 *   設定     項目｜值｜說明  ← 區域、定位範圍、可排班天數、推播開關；App 管理介面可改
 *   操作紀錄 管理者在 App 上的每一個操作
 *   排班表   組員在 App 自選日期登記／取消（系統寫入）；管理者也可以直接加列或改狀態
 *   簽到退紀錄 系統自動寫入（v6.5 前叫「打卡紀錄」，第一次讀取時自動改名）
 *   回報     事務回報，系統自動寫入（照片存雲端硬碟，這裡放連結）
 *   住廟回報 每位住廟者一列：送出日期｜回報人｜區域｜姓名（送出日期即住廟日期）
 *   推播裝置 每支開啟通知的手機一列（App 自動登記；失效的會標示，不用手動整理）
 *   公告     管理者在 App 發的公告
 *   零用金   零用金帳本（撥入／繳回／支出／代墊），收據照片存雲端硬碟
 *   統計     每天自動更新（也可從選單「德化廟務 → 更新統計」手動更新），不在 App 顯示
 *
 * 每天早上自動檢查未來 7 天，有哪天沒人排班就推播提醒（觸發器由 setup() 建立）。
 */

var VERSION = '7.9.1';          // 每次更新遞增；更新器用 ?action=ping 確認新版已上線

var CONFIG = {
  TEMPLE_LAT: 23.783748,      // 發一靈隱德化宮
  TEMPLE_LNG: 120.6999639,
  RADIUS_M: 500,              // 允許範圍（公尺）
  TZ: 'Asia/Taipei',
  MAX_PHOTOS: 5,               // v6.9：3 → 5。表單還是 3 個照片欄，第 3 欄放第 3～5 張（換行分隔），讀的時候用 phs_() 拆開
  MAX_PHOTO_CHARS: 4000000,   // 單張 base64 上限（約 3MB），前台已先壓縮到約 300KB
  SCHEDULE_DAYS: 60,          // 可登記、可查看：今天起幾天
  GAP_CHECK_DAYS: 7,          // 每天檢查未來幾天有沒有人排班
  GAP_CHECK_HOUR: 8,          // 每天幾點檢查（台北時間）
  PHOTO_ROOT: '德化 廟務回報照片',
  REPORT_KINDS: ['回報', '日報', '異常回報', '其他'],   // v7.4 起前台只送「回報」；舊類型留著相容舊版前台
  // 推播通知（ntfy）：頻道名稱等同密碼，存在「設定」分頁的「ntfy頻道」列，不寫在程式碼裡
  NOTIFY_REPORT_KINDS: ['異常回報'],  // 哪些回報類型要推播
  AREAS: ['北一區', '北二區', '桃竹苗', '中區', '南區'],   // 住廟回報的區域選項
  STAY_MAX_ROWS: 30,
  // App 推播（Firebase Cloud Messaging）。專案 ID 不是密碼，可以放這裡
  FCM_PROJECT_ID: 'dehua-temple-managers-ap-ab58a',
  APP_URL: 'https://dehuaacademy.github.io/dehua-temple-management/',
  NEWS_DAYS: 60,              // App 顯示幾天內的公告
  NEWS_MAX: 20
};

var SHEETS = {
  users:    { name: '人員',     header: ['PIN', '姓名', '啟用', '角色', '不列入名單'] },
  settings: { name: '設定',     header: ['項目', '值', '說明'] },
  oplog:    { name: '操作紀錄', header: ['時間', '操作者', '動作', '內容'] },
  schedule: { name: '排班表',   header: ['日期', '姓名', '上班', '下班', '備註', '來源', '狀態', '登記時間', '取消時間'] },
  clock:    { name: '簽到退紀錄', old: '打卡紀錄', header: ['日期', '時間', '姓名', '類型', '是否在範圍內', '距離(公尺)', '緯度', '經度', '定位精確度(公尺)', '伺服器時間戳記', '原因', '狀態', '補登編號', '離開時間'] },
  fix:      { name: '補登',     header: ['編號', '建立時間', '申請人', '對象', '種類', '日期', '時間', '離開時間', '原因', '狀態', '核准人', '核准時間', '備註', '筆數'] },
  report:   { name: '回報',     header: ['送出日期', '送出時間', '回報日期', '姓名', '類型', '內容', '照片1', '照片2', '照片3', '伺服器時間戳記'] },
  stay:     { name: '住廟回報', header: ['送出日期', '送出時間', '回報人', '區域', '姓名', '伺服器時間戳記', '事務'] },
  chkItems: { name: '每日檢核', header: ['區塊', '項目', '適用', '類型'] },
  chkLog:   { name: '檢核紀錄', header: ['日期', '區塊', '項目', '值', '人員', '時間'] },
  devices:  { name: '推播裝置', header: ['Token', '姓名', '角色', '裝置', '登記時間', '最後更新', '狀態'] },
  news:     { name: '公告',     header: ['時間', '發布者', '標題', '內容', '送達手機數'] },
  cash:     { name: '零用金',   header: ['編號', '建立時間', '日期', '類型', '金額', '科目', '說明', '經手人', '收據1', '收據2', '收據3', '狀態', '核准金額', '核准人', '核准時間', '核對人', '核對時間', '還款時間', '備註', '請購單號', '主體', '最後一筆', '付款人', '付款時間', '匯款單', '驗收', '補件說明'] },
  inc:      { name: '收入',     header: ['編號', '建立時間', '日期', '帳戶', '項目', '細項', '金額', '方式', '捐款人', '聯絡方式', '分區', '說明', '照片1', '照片2', '照片3', '登記人', '狀態',
                                         '收據號碼', '收據登記人', '收據時間', '見證人', '見證時間', '點收人', '點收時間', '存入人', '存入時間', '存款單', '核對人', '核對時間',
                                         '轉入金額', '轉入狀態', '轉入申請人', '出納同意', '會計同意', '執行長同意', '撥入編號', '備註'] },
  incItems: { name: '收入項目', header: ['帳戶', '項目', '細項', '開收據', '要見證', '啟用', '說明'] },
  preq:     { name: '請購',     header: ['編號', '建立時間', '申請人', '品項', '說明', '預估金額', '科目', '報價1', '報價2', '報價3', '單一報價理由', '報修單號', '狀態', '核准人', '核准時間', '備註', '記帳編號', '主體', '核准金額', '追加金額', '追加原因', '追加狀態', '追加核准人', '追加時間'] },
  locs:     { name: '報修地點', header: ['大項', '小區域'] },
  fest:     { name: '節日',     header: ['日期', '農曆', '節日', '類型', '禮節', '備註'] },
  duty:     { name: '輪值',     header: ['起日', '迄日', '區域', '備註'] },
  regions:  { name: '區域',     header: ['區域', '負責前賢', '服務正', '服務副', '電話', '說明'] },
  hol:      { name: '假日',     header: ['日期', '名稱'] },
  sign:     { name: '簽呈',     header: ['編號', '建立時間', '申請人', '主旨', '說明', '擬辦', '預估金額', '主體', '期限', '附件1', '附件2', '附件3', '狀態',
                                         '組長會簽人', '組長結果', '組長意見', '組長會簽時間', '財務會簽人', '財務結果', '財務意見', '財務會簽時間',
                                         '核示人', '核示時間', '核示意見', '請購單號'] },
  visit:    { name: '來訪',     header: ['編號', '日期', '時間', '來訪者', '單位／團體', '人數', '事由', '接待人', '用餐', '住宿', '離開時間', '備註', '照片1', '照片2', '照片3', '登記人'] },
  repairs:  { name: '報修',     header: ['編號', '建立時間', '回報人', '地點', '狀況', '緊急', '照片1', '照片2', '照片3', '狀態', '處理人', '更新時間', '處理說明', '請購單號'] },
  stats:    { name: '統計',     header: ['月份', '姓名', '排班天數', '出勤天數', '實際出勤時數', '缺簽退天數', '更新時間'] }
};

// ===== 可在 App 管理介面修改的設定（存在「設定」分頁；分頁沒有的項目用這裡的預設值）=====
var SETTINGS = [
  ['住廟區域',       '北一區,北二區,桃竹苗,中區,南區', '用逗號分隔'],
  ['定位範圍(公尺)', '500', '簽到退時離德化宮多遠以內算「範圍內」'],
  ['可排班天數',     '60',  '今天起幾天內可以登記'],
  ['推播：簽到簽退', '是',  '是／否'],
  ['推播：異常回報', '是',  '是／否（v7.4 起：每則回報都推播給所有開通知的人，送出的人自己不收）'],
  ['推播：排班異動', '是',  '是／否'],
  ['推播：缺人檢查', '是',  '是／否（每天 8 點檢查未來 7 天；管理者和同仁都會收到）'],
  ['推播：ntfy',     '是',  '是／否（舊的 ntfy 通知；App 推播穩定後可以關掉）'],
  ['推播：零用金',   '是',  '是／否（請購、支出、撥款、低餘額通知）'],
  ['推播：節日',     '是',  '是／否（每個節日前 3 天、前 1 天各提醒一次（週末假日照推），大型班程另外前 14 天；前 3 天遇到連續 4 天以上的長假，長假前最後一個工作天多提醒一次（工作天＝週一～五、不含「假日」分頁）；推給組員、組長、管理者）'],
  ['來訪事由',       '參訪（需要接待）,參訪團體,洽公（機關／里長／公所）,廠商／送貨,維修／施工,親友探訪,媒體採訪,其他', '來訪登記的事由選項，用逗號分隔'],
  ['推播：輪值',     '是',  '是／否（換區前一天提醒組長和管理者下一區是誰）'],
  ['推播：報修',     '是',  '是／否（新報修通知組長和管理者；緊急的也通知執行長；完成時通知回報人）'],
  ['推播：補登',     '是',  '是／否（組員申請補登通知組長、管理者；核准或退回通知申請人）'],
  ['推播：簽呈',     '是',  '是／否（新簽呈通知組長、財務會簽；會簽完通知執行長；核示結果通知申請人）'],
  ['推播：簽到提醒', '是',  '是／否（有排班的人：開始時間過 30 分鐘還沒簽到、結束時間過 1 小時還沒簽退，推播提醒本人；每天各一次）'],
  ['推播：收入',     '是',  '是／否（現場登記收入通知會計開收據、出納點收；轉入零用金通知出納、會計、執行長核准）'],
  ['固定付款日',     '5,20', '財務直付的預定付款日（每月幾號，用逗號分隔）；出納仍可以馬上付'],
  ['收入分區',       '北一區,北二區,桃竹苗,中區,南區,海外／其他', '收入登記時捐款人的分區選項'],
  ['報價門檻(元)',   '5000', '請購預估金額到這個數字以上，要附 2～3 家報價（只有 1 家要寫原因）'],
  ['零用金科目',     '香燭供品,供果供品,食材,餐點,清潔用品,文具,水電修繕,設備,住宿寢具,佛具,活動班程,印刷文宣,交通,雜支', '用逗號分隔'],
  ['零用金核准門檻(元)', '5000', '支出或代墊超過這個金額，要先開請購單，執行長核准後才能記帳'],
  ['免核准科目',     '供果供品', '這些科目超過門檻也不用核准，用逗號分隔'],
  ['零用金低餘額(元)', '2000', '德化宮或基金會零用金現金低於這個數字時通知組長、財務、管理者'],
  ['零用金額度：德化宮', '20000', '德化宮零用金固定額度（修繕、設備、住宿門禁、小額修繕）'],
  ['零用金額度：基金會', '10000', '基金會零用金固定額度（供品、香、佛具、活動班程、文宣、行政、餐廚、清潔）'],
  ['德化宮科目', '水電修繕,設備,住宿寢具,佛具', '記帳、請購時自動帶「德化宮」的科目，用逗號分隔'],
  ['基金會科目', '香燭供品,供果供品,食材,餐點,清潔用品,文具,活動班程,印刷文宣', '自動帶「基金會」的科目；兩邊都沒列的科目（交通、雜支）要自己選主體']
];
var _cfg = null;

// ===== 角色 =====
var ROLES = ['組員', '組長', '前賢', '執行長', '財務', '管理者', '住廟輪值'];
// v7.0「住廟輪值」：當週輪值前賢共用的帳號（掃 QR Code 登入、不用打 PIN）。能：簽到（＝登記今日在廟）、勾檢核、登記來訪、看班表／行事曆／公告
// 每支手機第一次使用時填自己的名字，紀錄寫「住廟輪值（名字）」
var HELPER_ROLE = '住廟輪值';
var SECRETARY = '秘書';
var FIN_DUTIES = ['出納', '會計'];   // v7.9 財務分職務
// v7.9「不列入名單」（人員 E 欄＝是）：例如測試帳號。權限照舊，但不出現在排班選人、出勤統計、補登選人
function listed_(u) { return u.enabled && !u.hidden; }
function isMainAdmin_(u) { return !!u && u.role === '管理者' && !u.title; }
// v7.3：住廟輪值 QR Code 所有人都看得到（使用者決定）；只有管理者、秘書能「換一組」
function helperQR_() { return users_().filter(function (u) { return u.role === HELPER_ROLE && u.enabled && u.pin; }).map(function (u) { return { name: u.name, pin: u.pin }; }); }
function actor_(me, b) {
  if (me.role !== HELPER_ROLE) return me.name;
  var w = String((b && b.who) || '').replace(/[|｜()（）\n]/g, '').trim().slice(0, 20);
  if (!w) throw new Error('請先填你的名字');
  return me.name + '（' + w + '）';
}
var VIEW_ROLES = ['前賢', '執行長', '財務'];     // 唯讀看出勤（排班、回報、公告）
var PUSH_DESC = { '組員': '回報、公告、節日、缺人提醒和報修結果', '組長': '回報、簽到退、缺人提醒、節日、報修、財務、簽呈會簽和公告', '前賢': '回報和公告',
                  '執行長': '回報、公告、請購核准、簽呈核示和緊急報修', '財務': '回報、公告、財務和簽呈會簽', '管理者': '回報、簽到退、缺人提醒、節日、報修和財務' };

// ===== 快取：讀試算表很慢（每次 0.2–0.5 秒），常用資料放在 Script Cache 最多 10 分鐘 =====
// App 裡任何寫入都會立刻清掉相關快取；直接改試算表會由 onEdit 清掉全部快取
var CACHE_TTL = 600;
var CK = { users: 'c_users', settings: 'c_settings', shifts: 'c_shifts_', news: 'c_news_', clock: 'c_clock_',
           reports: 'c_reports', stays: 'c_stays', dev: 'c_dev', photos: 'c_photos', cash: 'c_cash', preq: 'c_preq', repairs: 'c_repairs', locs: 'c_locs', fest: 'c_fest', duty: 'c_duty', regions: 'c_regions', chkItems: 'c_chkitems', hol: 'c_hol', visit: 'c_visit', sign: 'c_sign', stayT: 'c_stayt_', chk: 'c_chk_', inc: 'c_inc', incItems: 'c_incitems' };   // 結尾是 _ 的會加上今天日期
var _users = null, _bustKeys = [];
// v7.7.1：同一次呼叫裡重複讀同一個快取時，不再每次都去 CacheService（行事曆、首頁的節日提醒會在迴圈裡呼叫幾百次 isWork_）
// 存字串、每次 parse，避免呼叫端改到共用的物件
var _mem = {};
function cache_(key, loader) {
  if (Object.prototype.hasOwnProperty.call(_mem, key)) { try { return JSON.parse(_mem[key]); } catch (e) {} }
  var c = CacheService.getScriptCache(), v = null;
  try { v = c.get(key); } catch (e) {}
  if (v) { try { var o = JSON.parse(v); _mem[key] = v; return o; } catch (e) {} }
  var x = loader(), s = JSON.stringify(x);
  _mem[key] = s;
  try { c.put(key, s, CACHE_TTL); } catch (e) {}
  return x;
}
function bust_(names) {
  var t = day_(0);
  var keys = names.map(function (n) { var k = CK[n]; return /_$/.test(k) ? k + t : k; });
  if (names.indexOf('users') >= 0) _users = null;
  if (names.indexOf('settings') >= 0) _cfg = null;
  if (names.indexOf('hol') >= 0) _hol = null;
  _bustKeys = _bustKeys.concat(keys);
  keys.forEach(function (k) { delete _mem[k]; });
  try { CacheService.getScriptCache().removeAll(keys); } catch (e) {}
}
function bustAll_() { bust_(Object.keys(CK)); }
function onEdit() { bustAll_(); }   // 有人直接改試算表

function settingsRows_() {
  return cache_(CK.settings, function () {
    var sh = sheet_('settings');
    return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues() : [];
  });
}
// 今天的簽到退（依時間順序）
function clockToday_() {
  var today = day_(0);
  return cache_(CK.clock + today, function () {
    var out = [], ck = sheet_('clock'), last = ck.getLastRow();
    if (last < 2) return out;
    var st = Math.max(2, last - 300);
    ck.getRange(st, 1, last - st + 1, 12).getDisplayValues().forEach(function (r) {
      if (normDate_(r[0]) === today && !/^已(撤銷|更正)/.test(r[11])) out.push({ time: hhmm_(r[1]), name: r[2], type: r[3], inRange: r[4], dist: r[5] });
    });
    return out;
  });
}
function splitList_(v) { return String(v || '').split(/[,，、]/).map(function (x) { return x.trim(); }).filter(String); }
function cfg_() {
  if (_cfg) return _cfg;
  var map = {};
  SETTINGS.forEach(function (r) { map[r[0]] = r[1]; });
  settingsRows_().forEach(function (r) {
    if (r[0] && r[1] !== '') map[r[0]] = r[1];
  });
  var areas = String(map['住廟區域']).split(/[,，、]/).map(function (x) { return x.trim(); }).filter(String);
  _cfg = {
    areas: areas.length ? areas : CONFIG.AREAS,
    radius: Number(map['定位範圍(公尺)']) || CONFIG.RADIUS_M,
    days: Math.min(365, Math.max(7, Number(map['可排班天數']) || CONFIG.SCHEDULE_DAYS)),
    nClock: map['推播：簽到簽退'] !== '否',
    nReport: map['推播：異常回報'] !== '否',
    nShift: map['推播：排班異動'] !== '否',
    nGap: map['推播：缺人檢查'] !== '否',
    nNtfy: map['推播：ntfy'] !== '否',
    ntfy: String(map['ntfy頻道'] || '').trim(),
    mailTo: String(map['備援Email'] || '').trim(),
    nCash: map['推播：零用金'] !== '否',
    nRepair: map['推播：報修'] !== '否',
    nFest: map['推播：節日'] !== '否',
    nDuty: map['推播：輪值'] !== '否',
    nSign: map['推播：簽呈'] !== '否',
    nFix: map['推播：補登'] !== '否',
    nInc: map['推播：收入'] !== '否',
    nAtt: map['推播：簽到提醒'] !== '否',
    payDays: splitList_(map['固定付款日']).map(Number).filter(function (x) { return x >= 1 && x <= 31; }),
    incAreas: splitList_(map['收入分區']),
    quoteMin: Number(map['報價門檻(元)']) || 5000,
    cashCats: splitList_(map['零用金科目']),
    cashLimit: Number(map['零用金核准門檻(元)']) || 5000,
    cashExempt: splitList_(map['免核准科目']),
    cashLow: Number(map['零用金低餘額(元)']) || 2000,
    cashQuota: { '德化宮': Number(map['零用金額度：德化宮']) || 20000, '基金會': Number(map['零用金額度：基金會']) || 10000 },
    entCats: { '德化宮': splitList_(map['德化宮科目']), '基金會': splitList_(map['基金會科目']) },
    visitReasons: splitList_(map['來訪事由'])
  };
  return _cfg;
}

// ===== 入口 =====
function doGet(e) {
  return handle_(function () {
    var p = (e && e.parameter) || {};
    if (p.action === 'ping') return { version: VERSION };
    if (p.action === 'status') return status_(p.u);
    throw new Error('未知的操作');
  });
}

function doPost(e) {
  return handle_(function () {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'clock')  return clock_(body);
    if (body.action === 'report') return report_(body);
    if (body.action === 'shift')  return shift_(body);
    if (body.action === 'stay')   return stay_(body);
    if (body.action === 'admin')  return admin_(body);
    if (body.action === 'push')   return push_(body);
    if (body.action === 'photo')  return photo_(body);
    if (body.action === 'thumbs') return thumbs_(body);
    if (body.action === 'cash')   return cash_(body);
    if (body.action === 'repair') return repair_(body);
    if (body.action === 'check')  return check_(body);
    if (body.action === 'me')     return me_(body);
    if (body.action === 'cal')    return cal_(body);
    if (body.action === 'visit')  return visit_(body);
    if (body.action === 'sign')   return sign_(body);
    if (body.action === 'att')    return att_(body);
    throw new Error('未知的操作');
  });
}

// v7.7.1：一開始用一次 getAll 把常用快取一起拿回來（原本每個快取各跑一趟 CacheService）
function warm_() {
  try {
    var t = day_(0), keys = Object.keys(CK).filter(function (n) { return n !== 'photos' && n !== 'dev'; })
      .map(function (n) { var k = CK[n]; return /_$/.test(k) ? k + t : k; });
    var got = CacheService.getScriptCache().getAll(keys);
    for (var k in got) if (got[k]) _mem[k] = got[k];
  } catch (e) {}
}
function handle_(fn) {
  var out;
  _mem = {}; _hol = null;   // 每次呼叫重新開始（Apps Script 本來每次就是新的，這行讓本機測試也一樣）
  warm_();
  // 先強制寫入試算表：寫入被拒（例如資料驗證不符）時會在這裡變成錯誤，不會假裝成功
  try {
    out = fn(); SpreadsheetApp.flush(); out.ok = true;
    // 寫入完成後再清一次快取，避免寫入期間有人讀到舊資料又放回快取
    if (_bustKeys.length) try { CacheService.getScriptCache().removeAll(_bustKeys); } catch (e) {}
  }
  catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ===== 狀態：姓名、今日簽到退、全組班表 =====
function status_(code) {
  var who = auth_(code);
  ensureRemindTrigger_();   // v7.9.1 第一次有人登入時建立每小時的簽到提醒
  var today = fmt_(new Date(), 'yyyy-MM-dd');
  if (who.role === '管理者') return { name: who.name, role: 'admin', title: who.title || '', today: today };
  if (VIEW_ROLES.indexOf(who.role) >= 0) return { name: who.name, role: 'viewer', title: who.role, duty: who.title || '', today: today };
  var name = who.name;
  var res = { name: name, leader: who.role === '組長', helper: who.role === HELPER_ROLE, today: today, clock: { 簽到: null, 簽退: null }, schedule: [] };
  // v7.5：今天已登記的在廟人員，所有人首頁都顯示（住廟輪值也用來判斷簽到過沒有）
  try { res.stayToday = stayToday_(today); } catch (e) { res.stayToday = []; }

  clockToday_().forEach(function (c) {
    if (c.name !== name) return;
    if (c.type === '簽到' && !res.clock['簽到']) res.clock['簽到'] = c.time;   // 第一次簽到
    if (c.type === '簽退') res.clock['簽退'] = c.time;                         // 最後一次簽退
  });

  res.days = cfg_().days;
  res.areas = cfg_().areas;
  res.duty = dutyInfo_(today);
  res.todo = todo_(who, today);
  res.hq = helperQR_();
  res.news = news_(CONFIG.NEWS_MAX);
  res.fest = festSoon_(cfg_().days);
  res.schedule = shifts_(today, day_(cfg_().days - 1)).map(function (s) {
    return { date: s.date, name: s.name, start: s.start, end: s.end, note: s.note };
  });
  return res;
}

// ===== 自選排班：登記／取消（立即生效，沒有取消期限）=====
function shift_(b) {
  var name = user_(b.u);
  var date = normDate_(b.date);
  var today = day_(0), last = day_(cfg_().days - 1);
  if (!date || date < today || date > last) throw new Error('只能登記今天起 ' + cfg_().days + ' 天內的日期');
  if (b.op !== 'add' && b.op !== 'cancel') throw new Error('未知的操作');

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var mine = shifts_(date, date, true).filter(function (s) { return s.name === name; });
    var sh = sheet_('schedule');
    var now = new Date();
    bust_(['shifts']);
    if (b.op === 'add') {
      if (mine.length) throw new Error('你已經登記這天了');
      sh.appendRow(["'" + date, name, '', '', '', '自選', '已登記', now, '']);
    } else {
      if (!mine.length) throw new Error('你沒有登記這天');
      mine.forEach(function (s) { sh.getRange(s.row, 7, 1, 3).setValues([['已取消', s.created, now]]); });
    }
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }

  var label = date.slice(5).replace('-', '/') + '（' + '日一二三四五六'.charAt(dow_(date)) + '）';
  if (!cfg_().nShift) return { date: date, op: b.op };
  if (b.op === 'add') notify_('📅 ' + name + ' 登記 ' + label, '自選排班', 2);
  else notify_('↩️ ' + name + ' 取消 ' + label, shifts_(date, date).length ? '這天還有其他人' : '這天目前沒人排班', 3);
  return { date: date, op: b.op };
}

// 讀排班表中「有效」的班（排除已取消），日期區間含頭尾
function shifts_(from, to, fresh) {
  var today = day_(0);
  if (!fresh && from >= today) {
    return cache_(CK.shifts + today, function () {
      return readShifts_(today, '9999-12-31').map(function (s) { s.created = ''; return s; });
    }).filter(function (s) { return s.date >= from && s.date <= to; });
  }
  return readShifts_(from, to);
}
function readShifts_(from, to) {
  var sh = sheet_('schedule'), out = [];
  var n = sh.getLastRow() - 1;
  if (n < 1) return out;
  var vals = sh.getRange(2, 1, n, 9).getDisplayValues();
  var raw = sh.getRange(2, 8, n, 1).getValues();
  vals.forEach(function (r, i) {
    var d = normDate_(r[0]);
    if (d && r[1] && r[6] !== '已取消' && d >= from && d <= to) {
      out.push({ row: i + 2, date: d, name: r[1], start: r[2], end: r[3], note: r[4], created: raw[i][0] });
    }
  });
  out.sort(function (a, b) { return (a.date + a.start + a.name).localeCompare(b.date + b.start + b.name); });
  return out;
}

// ===== 簽到／簽退 =====
function clock_(b) {
  var name = user_(b.u);
  if (b.type !== '簽到' && b.type !== '簽退') throw new Error('類型錯誤');

  var now = new Date();
  var inRange = '未取得定位', dist = '', lat = '', lng = '', acc = '';
  if (isFinite(b.lat) && isFinite(b.lng) && b.lat !== null && b.lng !== null) {
    lat = Number(b.lat); lng = Number(b.lng);
    acc = isFinite(b.acc) ? Math.round(b.acc) : '';
    dist = Math.round(distanceM_(lat, lng, CONFIG.TEMPLE_LAT, CONFIG.TEMPLE_LNG));
    inRange = dist <= cfg_().radius ? '是' : '否';
  }
  // 日期、時間前加 ' 存成文字，避免試算表自動轉格式
  bust_(['clock']);
  sheet_('clock').appendRow(["'" + fmt_(now, 'yyyy-MM-dd'), "'" + fmt_(now, 'HH:mm:ss'), name, b.type,
                             inRange, dist, lat, lng, acc, now]);

  var ok = inRange === '是';
  if (cfg_().nClock) notify_((ok ? '🟢 ' : '⚠️ ') + name + ' ' + fmt_(now, 'HH:mm') + ' ' + b.type,
          inRange === '是' ? '範圍內（' + dist + ' 公尺）'
          : inRange === '否' ? '範圍外（距離 ' + dist + ' 公尺）'
          : '未取得定位', ok ? 3 : 4);
  // 只回傳時間，不回傳距離／是否在範圍內
  return { time: fmt_(now, 'HH:mm'), type: b.type };
}

// ===== 回報（可附照片）=====
function report_(b) {
  var name = user_(b.u);
  var text = String(b.text || '').trim();
  var photos = Array.isArray(b.photos) ? b.photos : [];
  if (!text && !photos.length) throw new Error('請填寫內容或附上照片');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date))) throw new Error('日期格式錯誤');
  if (CONFIG.REPORT_KINDS.indexOf(b.kind) < 0) throw new Error('回報類型錯誤');
  if (photos.length > CONFIG.MAX_PHOTOS) throw new Error('照片最多 ' + CONFIG.MAX_PHOTOS + ' 張');

  var now = new Date();
  var links = ['', '', ''];
  if (photos.length) {
    var folder = monthFolder_(now);
    var stamp = fmt_(now, 'yyyyMMdd_HHmmss'), all = [];
    photos.forEach(function (p, i) {
      var data = String(p).replace(/^data:image\/\w+;base64,/, '');
      if (data.length > CONFIG.MAX_PHOTO_CHARS) throw new Error('第 ' + (i + 1) + ' 張照片太大');
      var blob = Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', stamp + '_' + name + '_' + (i + 1) + '.jpg');
      all.push(folder.createFile(blob).getUrl());
    });
    links = phPack_(all);
  }
  bust_(['reports', 'photos']);
  sheet_('report').appendRow(["'" + fmt_(now, 'yyyy-MM-dd'), "'" + fmt_(now, 'HH:mm:ss'), "'" + b.date, name, b.kind,
                              text, links[0], links[1], links[2], now]);

  // v7.4：每則回報都推播給所有人（組員、組長、前賢、執行長、財務、管理者、秘書；送出的人自己不推）
  if (cfg_().nReport) {
    try {
      var list = devices_(['組員', '組長', '管理者'].concat(VIEW_ROLES)).filter(function (d) { return d.name !== name; }), seen = {};
      list = list.filter(function (d) { if (seen[d.token]) return false; return (seen[d.token] = true); });
      fcm_(list, (b.kind === '異常回報' ? '🔴 ' : '📝 ') + name + ' 回報', (text ? text.slice(0, 200) : '（無文字）') + (photos.length ? '\n附照片 ' + photos.length + ' 張' : ''), 'report');
    } catch (e) {}
  }
  return { time: fmt_(now, 'HH:mm'), photos: photos.length };
}

// ===== 每日檢核（依廟務經辦 v0.4 第 3 頁「廟務經理快速檢核」）=====
// 「每日檢核」分頁：區塊｜項目｜適用｜類型。適用空白＝每天；「一三五」＝只在星期一、三、五；「每月20」＝每月 20 日
// 類型空白＝打勾；「文字」＝填寫（交接的異常事項、隔日提醒、用餐人數）。管理者可以直接在分頁增刪項目
// 「檢核紀錄」分頁：每打勾／取消／填寫一次寫一列，同一項以最後一列為準
// 晚上 21:00 由觸發器檢查，還有沒完成的就通知組長和管理者
var CHK_SEED = [
  ['交接', '人員簽到', '', ''],   // v6.9 拿掉鑰匙、遙控器
  ['交接', '異常事項', '', '文字'], ['交接', '隔日提醒', '', '文字'], ['交接', '用餐人數', '', '文字'],
  ['早晨', '煮飯分工', '', ''], ['早晨', '打掃分工', '', ''], ['早晨', '庭院打掃', '', ''],
  ['晚間', '收洗敬杯', '', ''], ['晚間', '平爐', '', ''], ['晚間', '擦佛桌', '', ''], ['晚間', '關窗門', '', ''],
  ['餐廚', '冰箱', '', ''], ['餐廚', '食材數量', '', ''], ['餐廚', '米', '', ''], ['餐廚', '瓦斯', '', ''],
  ['餐廚', '爐台', '', ''], ['餐廚', '流理台', '', ''], ['餐廚', '餐具歸位', '', ''], ['餐廚', '廚餘', '', ''],
  ['環境', '佛堂', '', ''], ['環境', '餐廳', '', ''], ['環境', '宿舍', '', ''], ['環境', '廁所', '', ''],
  ['環境', '淋浴間', '', ''], ['環境', '庭院', '', ''], ['環境', '垃圾', '一三五', ''], ['環境', '飲水機廢水桶', '', ''],
  ['門禁', '園區大小門', '', ''], ['門禁', '鐵捲門', '', ''], ['門禁', '餐廳門', '', ''], ['門禁', '彌勒院門', '', ''],
  ['門禁', '祖師祠', '', ''], ['門禁', '瓦斯', '', ''], ['門禁', '電燈', '', ''],
  ['紀錄', '請購', '', ''], ['紀錄', '報修', '', ''], ['紀錄', '設備維修', '', ''], ['紀錄', '異常事件', '', ''],
  ['紀錄', '每週物料庫存', '三', ''], ['紀錄', '基金會月報', '每月20', '']
];
function chkItemsAll_() {
  return cache_(CK.chkItems, function () {
    var sh = sheet_('chkItems');
    if (sh.getLastRow() < 2) sh.getRange(2, 1, CHK_SEED.length, 4).setValues(CHK_SEED);
    return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues()
      .map(function (r) { return { sec: String(r[0]).trim(), item: String(r[1]).trim(), when: String(r[2]).trim(), type: String(r[3]).trim() === '文字' ? 'text' : 'check' }; })
      .filter(function (x) { return x.sec && x.item; });
  });
}
// 今天適用的項目
function chkItemsFor_(date) {
  var p = date.split('-'), wd = '日一二三四五六'.charAt(dow_(date)), dom = +p[2];
  return chkItemsAll_().filter(function (x) {
    if (!x.when) return true;
    var m = x.when.match(/^每月(\d+)$/);
    if (m) return dom === +m[1];
    return x.when.indexOf(wd) >= 0;
  }).concat(festChkItems_(date));
}
// 節日當天（大型班程是前一天）在檢核多一個「節日準備」區塊，準備事項一項一個勾
function festChkItems_(date) {
  var out = [], seen = {}, next = dayAfter_(date, 1);
  try {
    festAll_().forEach(function (x) {
      var parts = [];
      if (x.date === date) x.types.forEach(function (t) { if (FEST_PREP[t]) parts = parts.concat(FEST_PREP[t].split('；')); });
      if (x.date === next && x.types.indexOf('大型班程') >= 0) parts = parts.concat(FEST_PREP_AT['大型班程'][1].split('；'));
      parts.forEach(function (t) {
        t = t.trim(); if (!t || seen[t]) return; seen[t] = 1;
        out.push({ sec: '節日準備', item: t, when: '', type: 'check' });
      });
    });
  } catch (e) {}
  return out;
}
function dayAfter_(date, n) { var d = new Date(date + 'T12:00:00+08:00'); return fmt_(new Date(d.getTime() + n * 86400000), 'yyyy-MM-dd'); }
function chkKey_(sec, item) { return sec + '｜' + item; }
// 某一天的檢核狀態 {key: {v, by, at}}（最後一筆為準）
function chkState_(date) {
  var key = CK.chk + date;
  var load = function () {
    var sh = sheet_('chkLog'), last = sh.getLastRow(), out = {};
    if (last < 2) return out;
    var st = Math.max(2, last - 1500);
    sh.getRange(st, 1, last - st + 1, 6).getDisplayValues().forEach(function (r) {
      if (normDate_(r[0]) !== date) return;
      out[chkKey_(r[1], r[2])] = { v: r[3], by: r[4], at: hhmm_(r[5]) };
    });
    return out;
  };
  return cache_(key, load);
}
function check_(b) {
  var me = auth_(b.u), can = ['組員', '組長', '管理者', HELPER_ROLE].indexOf(me.role) >= 0, today = day_(0);
  if (b.op === 'list') {
    ensureEveningTrigger_();
    var yday = day_(-1), prev = chkState_(yday), handover = {};
    chkItemsAll_().forEach(function (x) { if (x.type === 'text' && prev[chkKey_(x.sec, x.item)] && prev[chkKey_(x.sec, x.item)].v) handover[x.item] = prev[chkKey_(x.sec, x.item)]; });
    return { today: today, canEdit: can, items: chkItemsFor_(today), state: chkState_(today), handover: handover };
  }
  if (b.op === 'set') {
    if (!can) throw new Error('只有組員、組長可以勾檢核');
    var sec = String(b.sec || ''), item = String(b.item || ''), def = chkItemsFor_(today).filter(function (x) { return x.sec === sec && x.item === item; })[0];
    if (!def) throw new Error('找不到這個檢核項目，請重新整理');
    var v = def.type === 'text' ? String(b.v || '').trim().slice(0, 300) : (b.v ? '✓' : ''), key = chkKey_(sec, item);
    // v6.9：好幾支手機同時勾（共用帳號也一樣）——已經有人勾過就不再寫一筆，回傳誰勾的；每次都回傳最新的整份狀態
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      bust_(['chk']);
      var cur = chkState_(today)[key] || {};
      if (def.type !== 'text' && v && cur.v) return { key: key, v: cur.v, by: cur.by, at: cur.at, already: true, state: chkState_(today) };
      if (def.type !== 'text' && !v && !cur.v) return { key: key, v: '', state: chkState_(today) };
      var now = new Date();
      var by = actor_(me, b);
      sheet_('chkLog').appendRow(["'" + today, sec, item, v, by, "'" + fmt_(now, 'HH:mm:ss')]);
      bust_(['chk']);
      return { key: key, v: v, by: by, at: fmt_(now, 'HH:mm'), state: chkState_(today) };
    } finally { lock.releaseLock(); }
  }
  throw new Error('未知的檢核操作');
}
// 21:00 檢查今天還沒完成的項目（文字項目不算）
function eveningCheck() {
  var today = day_(0), st = chkState_(today);
  var left = chkItemsFor_(today).filter(function (x) { return x.type === 'check' && !(st[chkKey_(x.sec, x.item)] || {}).v; });
  if (!left.length) return;
  var by = {};
  left.forEach(function (x) { (by[x.sec] = by[x.sec] || []).push(x.item); });
  notifyTo_(true, '📋 今日檢核還有 ' + left.length + ' 項未完成',
            Object.keys(by).map(function (k) { return k + '：' + by[k].join('、'); }).join('\n').slice(0, 300), ['組長', '管理者']);
}
// 第一次使用檢核時建立 21:00 觸發器（只建一次）
function ensureEveningTrigger_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('EVENING_TRIGGER') === '1') return;
  try {
    var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'eveningCheck'; });
    if (!has) ScriptApp.newTrigger('eveningCheck').timeBased().everyDays(1).atHour(21).inTimezone(CONFIG.TZ).create();
    props.setProperty('EVENING_TRIGGER', '1');
  } catch (e) {}
}

// ===== v7.9.1 簽到／簽退提醒（每小時跑一次）=====
// 有排班的人：開始時間過 30 分鐘還沒簽到 → 提醒簽到；有簽到、結束時間過 1 小時還沒簽退 → 提醒簽退
// 沒填時間的班：當 09:00–17:00。只在 07:00–22:00 推；每人每天各一次（快取記住，6 小時）
function attRemind() {
  if (!cfg_().nAtt) return;
  var now = new Date(), hm = +fmt_(now, 'HH') * 60 + +fmt_(now, 'mm');
  if (hm < 7 * 60 || hm > 22 * 60) return;
  var today = day_(0), cache = CacheService.getScriptCache(), clk = clockToday_(), by = {};
  readShifts_(today, today).forEach(function (s) { (by[s.name] = by[s.name] || []).push(s); });
  var mins = function (t, d) { var x = hhmm_(t); return x ? +x.slice(0, 2) * 60 + +x.slice(3, 5) : d; };
  Object.keys(by).forEach(function (name) {
    var ss = by[name], st = Math.min.apply(null, ss.map(function (s) { return mins(s.start, 540); })), en = Math.max.apply(null, ss.map(function (s) { return mins(s.end, 1020); }));
    var mine = clk.filter(function (x) { return x.name === name; });
    var hasIn = mine.some(function (x) { return x.type === '簽到'; }), hasOut = mine.some(function (x) { return x.type === '簽退'; });
    var when = ss.map(function (s) { return s.start ? s.start + '–' + s.end : '整天'; }).join('、');
    if (!hasIn && hm >= st + 30 && hm < st + 240 && !cache.get('rmi_' + today + name)) {
      notifyTo_(true, '🕘 記得簽到', name + ' 今天有排班（' + when + '），還沒有簽到紀錄', [], [name]);
      cache.put('rmi_' + today + name, '1', 21600);
    }
    if (hasIn && !hasOut && hm >= en + 60 && !cache.get('rmo_' + today + name)) {
      notifyTo_(true, '🕔 記得簽退', name + ' 今天的班（' + when + '）已經結束，還沒有簽退', [], [name]);
      cache.put('rmo_' + today + name, '1', 21600);
    }
  });
}
function ensureRemindTrigger_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('REMIND_TRIGGER') === '1') return;
  try {
    var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'attRemind'; });
    if (!has) ScriptApp.newTrigger('attRemind').timeBased().everyHours(1).create();
    props.setProperty('REMIND_TRIGGER', '1');
  } catch (e) {}
}

// ===== 每天自動執行：檢查未來 7 天有沒有人排班，並更新統計 =====
function dailyCheck() {
  var from = day_(1), to = day_(CONFIG.GAP_CHECK_DAYS);
  var taken = {};
  shifts_(from, to).forEach(function (s) { taken[s.date] = true; });
  var gaps = [];
  for (var i = 1; i <= CONFIG.GAP_CHECK_DAYS; i++) {
    var d = day_(i);
    if (!taken[d]) gaps.push(d.slice(5).replace('-', '/') + '（' + '日一二三四五六'.charAt(dow_(d)) + '）');
  }
  try { festCheck_(); } catch (e) {}
  try { dutyCheck_(); } catch (e) {}
  try { cashMonthly_(); } catch (e) {}
  if (gaps.length && cfg_().nGap) notify_('⚠️ 未來 ' + CONFIG.GAP_CHECK_DAYS + ' 天有 ' + gaps.length + ' 天沒人排班', gaps.join('、') + '\n打開 App「班表」就能登記', 4, 'all');
  updateStats();
}

// ===== 統計：每人每月 排班天數／出勤天數／實際出勤時數／缺簽退天數（只寫在試算表）=====
function updateStats() {
  var agg = {};
  function cell(month, name) {
    var k = month + '|' + name;
    return agg[k] || (agg[k] = { month: month, name: name, shift: {}, att: 0, hours: 0, miss: 0 });
  }
  shifts_('2000-01-01', '2999-12-31').forEach(function (s) { cell(s.date.slice(0, 7), s.name).shift[s.date] = true; });

  var days = attDays_(clockAll_());
  Object.keys(days).forEach(function (k) {
    var x = days[k], c = cell(x.date.slice(0, 7), x.name);
    if (x.in === null && !x.day) return;
    c.att++;   // v7.8：「補出勤」只算天數、不算時數
    if (x.in !== null && x.out !== null && x.out > x.in) c.hours += (x.out - x.in) / 3600; else if (x.in !== null) c.miss++;
  });

  var now = fmt_(new Date(), 'yyyy-MM-dd HH:mm');
  var rows = Object.keys(agg).map(function (k) {
    var c = agg[k];
    return [c.month, c.name, Object.keys(c.shift).length, c.att, Math.round(c.hours * 10) / 10, c.miss, now];
  }).sort(function (a, b) { return a[0] === b[0] ? String(a[1]).localeCompare(b[1]) : (a[0] < b[0] ? 1 : -1); });

  var sh = sheet_('stats');
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 7).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 7).setNumberFormat('@').setValues(rows.map(function (r) {
    return r.map(String);
  }));
}

// 試算表上方選單
function onOpen() {
  SpreadsheetApp.getUi().createMenu('德化廟務')
    .addItem('更新統計', 'updateStats')
    .addItem('立即檢查未來 7 天排班', 'dailyCheck')
    .addToUi();
}

// ===== 住廟回報：一次送出多位（區域＋姓名），日期即送出當天 =====
var STAY_DUTIES = ['常駐', '輪值', '其他'];   // 在廟人員的「要務」選項（v6.9：事務→要務、志工→常駐、拿掉天廚；舊資料照舊顯示）
function stayToday_(today, fresh) {
  var load = function () {
    var sh = sheet_('stay'), last = sh.getLastRow(), out = [];
    if (last < 2) return out;
    var st = Math.max(2, last - 200);
    sh.getRange(st, 1, last - st + 1, 7).getDisplayValues().forEach(function (r) {
      if (normDate_(r[0]) === today) out.push({ time: hhmm_(r[1]), by: r[2], area: r[3], name: r[4], duty: r[6] });
    });
    return out;
  };
  return today === day_(0) && !fresh ? cache_(CK.stayT + today, load) : load();   // 登記時（在鎖裡）比對重複要讀最新的   // v7.7.1：首頁每次都讀，改成快取
}
function stay_(b) {
  var au = auth_(b.u), who;
  if (au.role === HELPER_ROLE) {   // 住廟輪值「簽到」：自己一列，區域＝本週輪值區
    who = actor_(au, b);
    var me1 = String(b.who || '').trim().slice(0, 30), d0 = dutyOn_(day_(0));
    b.rows = [{ area: (b.rows && b.rows[0] && b.rows[0].area) || (d0 && d0.area) || cfg_().areas[0], name: me1, duty: '輪值' }];
    if (stayToday_(day_(0), true).some(function (x) { return x.name === me1; })) throw new Error(me1 + ' 今天已經登記在廟了');
  } else who = user_(b.u);
  var rows = (Array.isArray(b.rows) ? b.rows : []).map(function (r) {
    return { area: String(r && r.area || '').trim(), name: String(r && r.name || '').trim(), duty: String(r && r.duty || '').trim() };
  }).filter(function (r) { return r.name; });
  if (!rows.length) throw new Error('請至少填一位在廟人員');
  if (rows.length > CONFIG.STAY_MAX_ROWS) throw new Error('一次最多 ' + CONFIG.STAY_MAX_ROWS + ' 位');
  rows.forEach(function (r, i) {
    if (cfg_().areas.indexOf(r.area) < 0) throw new Error('第 ' + (i + 1) + ' 位「' + r.name + '」請選擇區域');
    if (r.name.length > 30) throw new Error('姓名太長：' + r.name.slice(0, 10) + '…');
    if (r.duty && STAY_DUTIES.indexOf(r.duty) < 0) throw new Error('要務選項錯誤，請重新整理');
  });
  // v7.5：同一天同一個姓名只登記一次（今天已經有的、這次重複填的都略過）
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var had = {}, skipped = [];
    stayToday_(day_(0), true).forEach(function (x) { had[x.name] = 1; });
    rows = rows.filter(function (r) { if (had[r.name]) { skipped.push(r.name); return false; } had[r.name] = 1; return true; });
    if (!rows.length) throw new Error((skipped.join('、') || '這些人') + ' 今天已經登記過了');
    var now = new Date(), d = "'" + fmt_(now, 'yyyy-MM-dd'), t = "'" + fmt_(now, 'HH:mm:ss');
    var sh = sheet_('stay');
    bust_(['stays', 'stayT']);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 7).setValues(rows.map(function (r) {
      return [d, t, who, r.area, r.name, now, r.duty];
    }));
    return { time: fmt_(now, 'HH:mm'), count: rows.length, skipped: skipped };
  } finally { lock.releaseLock(); }
}

// ===== 管理者介面 =====
function admin_(b) {
  var me = auth_(b.u);
  // v7.0：所有角色都能看最近的事務回報、在廟人員紀錄（組員也可以）
  if (b.op === 'feed') { var ov = overview_(day_(0), 'viewer', null); return { today: ov.today, reports: ov.reports, stays: ov.stays }; }
  var LEADER_OPS = ['overview', 'shift', 'clockFix'];   // 組長可以做的管理操作
  var VIEWER_OPS = ['overview'];                        // 前賢只能看
  var allowed = me.role === '管理者' || (me.role === '組長' && LEADER_OPS.indexOf(b.op) >= 0) || (VIEW_ROLES.indexOf(me.role) >= 0 && VIEWER_OPS.indexOf(b.op) >= 0);
  if (!allowed) throw new Error('沒有管理權限');
  var op = b.op, today = day_(0), r;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (op === 'overview') return overview_(today, me.role === '管理者' ? 'admin' : me.role === '組長' ? 'leader' : 'viewer', me);

    if (op === 'addUser') {
      var name = String(b.name || '').trim();
      if (!name || name.length > 20) throw new Error('請輸入姓名');
      if (/[|｜]/.test(name)) throw new Error('姓名不能有「|」');
      if (users_().some(function (u) { return u.name === name; })) throw new Error('已經有「' + name + '」了');
      var pin = newPin_(b.pin);
      var nrole = [HELPER_ROLE, SECRETARY].concat(VIEW_ROLES, FIN_DUTIES).indexOf(b.role) >= 0 ? b.role : '組員';
      bust_(['users', 'dev']);
      sheet_('users').appendRow(["'" + pin, name, '是', nrole]);
      log_(me.name, '新增人員', name + (nrole !== '組員' ? '（' + nrole + '）' : ''));
      return { name: name, pin: pin, role: nrole };
    }

    var target = null;
    if (b.name) {
      target = users_().filter(function (u) { return u.name === b.name; })[0];
      if (!target && op !== 'shift' && op !== 'clockFix') throw new Error('找不到「' + b.name + '」');
    }

    if ((op === 'setPin' || op === 'setEnabled' || op === 'device' || op === 'setRole') && !target) throw new Error('請選擇人員');
    if (target && isMainAdmin_(target) && !isMainAdmin_(me) && ['setPin', 'setEnabled', 'device', 'setRole'].indexOf(op) >= 0) throw new Error('秘書不能修改管理者帳號');

    if (op === 'setRole') {
      if (isMainAdmin_(target)) throw new Error('管理者帳號不能改角色');
      if (target.name === me.name) throw new Error('不能改自己的角色');
      var role = ['組長', HELPER_ROLE, SECRETARY].concat(VIEW_ROLES, FIN_DUTIES).indexOf(b.role) >= 0 ? b.role : '組員';
      bust_(['users', 'dev']);
      sheet_('users').getRange(target.row, 4).setValue(role);
      log_(me.name, '角色改為' + role, target.name);
      return { name: target.name, role: role };
    }
    if (op === 'adminPin') {
      var np = String(b.pin || '').trim();
      if (!/^\d{6}$/.test(np)) throw new Error('管理者 PIN 要 6 位數字');
      checkPin_(np);
      bust_(['users']);
      sheet_('users').getRange(me.row, 1).setValue("'" + np);
      log_(me.name, '更換管理者 PIN', '');
      return { pin: np, name: me.name };
    }

    if (op === 'setPin') {
      var main = isMainAdmin_(target);
      if (main && !b.pin) throw new Error('管理者 PIN 請自行指定 6 位數');
      if (main && b.pin && !/^\d{6}$/.test(b.pin)) throw new Error('管理者 PIN 要 6 位數');
      var p = main ? String(b.pin || '') : newPin_(b.pin);
      if (main) checkPin_(p);
      bust_(['users']);
      sheet_('users').getRange(target.row, 1).setValue("'" + p);
      log_(me.name, '更換 PIN', target.name);
      return { name: target.name, pin: p };
    }
    if (op === 'setEnabled') {
      if (isMainAdmin_(target)) throw new Error('管理者帳號請到試算表修改');
      if (target.name === me.name) throw new Error('不能停用自己');
      bust_(['users', 'dev']);
      sheet_('users').getRange(target.row, 3).setValue(b.enabled ? '是' : '否');
      log_(me.name, b.enabled ? '啟用' : '停用', target.name);
      return { name: target.name, enabled: !!b.enabled };
    }
    if (op === 'setHidden') {
      if (!target) throw new Error('請選擇人員');
      bust_(['users']);
      ensureHeader_('users').getRange(target.row, 5).setValue(b.hidden ? '是' : '');
      log_(me.name, b.hidden ? '不列入名單' : '列入名單', target.name);
      return { name: target.name, hidden: !!b.hidden };
    }
    if (op === 'device') {
      if (!target || isMainAdmin_(target) || !target.enabled) throw new Error('只能設定已啟用的人員');
      log_(me.name, '設定手機登入', target.name);
      return { name: target.name, pin: target.pin };
    }

    if (op === 'shift') {
      if (!target || (target.role !== '組員' && target.role !== '組長')) throw new Error('請選擇組員');
      var date = normDate_(b.date);
      if (!date || date < today || date > day_(cfg_().days - 1)) throw new Error('日期超出可排班範圍');
      var sh = sheet_('schedule');
      var mine = shifts_(date, date, true).filter(function (s) { return s.name === target.name; });
      bust_(['shifts']);
      var st = hhmmIn_(b.start), en = hhmmIn_(b.end), note = String(b.note || '').slice(0, 50);
      if (b.mode === 'cancel') {
        if (!mine.length) throw new Error(target.name + ' 這天沒有班');
        mine.forEach(function (x) { sh.getRange(x.row, 7, 1, 3).setValues([['已取消', x.created, new Date()]]); });
        log_(me.name, '取消排班', target.name + ' ' + date);
      } else if (mine.length) {
        sh.getRange(mine[0].row, 3, 1, 3).setValues([[st ? "'" + st : '', en ? "'" + en : '', note]]);
        log_(me.name, '修改排班', target.name + ' ' + date + ' ' + st + '-' + en + ' ' + note);
      } else {
        sh.appendRow(["'" + date, target.name, st ? "'" + st : '', en ? "'" + en : '', note, me.role, '已登記', new Date(), '']);
        log_(me.name, '新增排班', target.name + ' ' + date + ' ' + st + '-' + en + ' ' + note);
      }
      SpreadsheetApp.flush();
      return { ok2: true };
    }

    if (op === 'clockFix') {
      if (!target || (target.role !== '組員' && target.role !== '組長')) throw new Error('請選擇組員');
      var d = normDate_(b.date), t = hhmmIn_(b.time);
      if (!d || d > today) throw new Error('日期錯誤');
      if (!t) throw new Error('請輸入時間');
      if (b.type !== '簽到' && b.type !== '簽退') throw new Error('類型錯誤');
      bust_(['clock']);
      ensureHeader_('clock').appendRow(["'" + d, "'" + t + ':00', target.name, b.type, me.role === '管理者' ? (me.title || '管理者') + '補登' : '組長補登', '', '', '', '', new Date(), String(b.reason || '（舊版補登）'), '', '', '']);
      log_(me.name, '補登' + b.type, target.name + ' ' + d + ' ' + t);
      return { ok2: true };
    }

    if (op === 'settings') {
      var v = b.values || {}, sh2 = sheet_('settings');
      bust_(['settings']);
      var rows = SETTINGS.map(function (x) {
        var val = v.hasOwnProperty(x[0]) ? String(v[x[0]]).trim() : null;
        return [x[0], val, x[2]];
      });
      if (v['住廟區域'] !== undefined && !String(v['住廟區域']).replace(/[,，、\s]/g, '')) throw new Error('區域不能空白');
      if (v['定位範圍(公尺)'] !== undefined && !(Number(v['定位範圍(公尺)']) >= 50)) throw new Error('定位範圍至少 50 公尺');
      var cur = {};
      if (sh2.getLastRow() > 1) sh2.getRange(2, 1, sh2.getLastRow() - 1, 2).getDisplayValues().forEach(function (r, i) { cur[r[0]] = i + 2; });
      var changed = [];
      rows.forEach(function (x) {
        if (x[1] === null) return;
        if (cur[x[0]]) sh2.getRange(cur[x[0]], 2).setValue("'" + x[1]);
        else sh2.appendRow([x[0], "'" + x[1], x[2]]);
        changed.push(x[0] + '=' + x[1]);
      });
      _cfg = null;
      log_(me.name, '修改設定', changed.join('；'));
      return { ok2: true };
    }

    if (op === 'notifyTest') return notify_('🔧 德化廟務通知測試', '管理者送出的測試通知', 3);

    if (op === 'announce') {
      var title = String(b.title || '').trim(), body = String(b.body || '').trim();
      if (!title || title.length > 40) throw new Error('標題請填 1–40 字');
      if (body.length > 1000) throw new Error('內容最多 1000 字');
      var res = fcm_(devices_(['組員', '組長'].concat(VIEW_ROLES)), '📢 ' + title, body || title, 'news');
      bust_(['news']);
      sheet_('news').appendRow(["'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), me.name, title, body, res.sent]);
      log_(me.name, '發公告', title + '（送達 ' + res.sent + ' 支手機）');
      return { sent: res.sent, error: res.error || '' };
    }
    throw new Error('未知的管理操作');
  } finally { lock.releaseLock(); }
}

// ===== 節日提醒：「節日」分頁一列一天（同一天多個節日用「、」併在一起）=====
// 類型：初一十五、聖誕成道、老母大典、冬至、中元、班程（班程等臨時活動可以直接在分頁加一列）
// 提前幾天推播（陣列＝推好幾次）；提示＝只顯示不推播
// v7.1：每個節日前 3 天、前 1 天各推一次（日曆天，週末假日照推）；大型班程另外前 14 天（採購）
// 例外：前 3 天落在長假（連續 4 天以上不上班）裡，長假前最後一個工作天多推一次。工作天＝週一～五、不是「假日」分頁裡的日子
var FEST_LEAD = { '初一十五': [2], '聖誕成道': [3], '老母大典': [7], '冬至': [7], '中元': [7], '班程': [7], '大型班程': [14, 1], '打掃': [1], '提示': [] };
function festLeads_(t) { return FEST_LEAD[t] || [3]; }
var FEST_NO_PUSH = ['提示'];
// 「假日」分頁：政府辦公日曆表的放假日（週一～五才需要列；廟裡自己的休息日也可以加）
var HOL_SEED = [
  ['2026-12-25', '行憲紀念日'],
  ['2027-01-01', '開國紀念日'], ['2027-02-04', '小年夜'], ['2027-02-05', '除夕'], ['2027-02-08', '春節（初三）'],
  ['2027-02-09', '春節補假'], ['2027-02-10', '春節補假'], ['2027-03-01', '和平紀念日補假'], ['2027-04-05', '清明節'],
  ['2027-04-06', '兒童節補假'], ['2027-04-30', '勞動節補假'], ['2027-06-09', '端午節'], ['2027-09-15', '中秋節'],
  ['2027-09-28', '教師節'], ['2027-10-11', '國慶日補假'], ['2027-10-25', '光復節'], ['2027-12-24', '行憲紀念日補假'],
  ['2027-12-31', '開國紀念日補假']
];
function holAll_() {
  return cache_(CK.hol, function () {
    var sh = sheet_('hol');
    if (sh.getLastRow() < 2) sh.getRange(2, 1, HOL_SEED.length, 2).setValues(HOL_SEED.map(function (r) { return ["'" + r[0], r[1]]; }));
    var out = {};
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) { var d = normDate_(r[0]); if (d) out[d] = String(r[1]).trim() || '假日'; });
    return out;
  });
}
var _hol = null;
function isWork_(date) { var w = dow_(date); if (w < 1 || w > 5) return false; if (!_hol) _hol = holAll_(); return !_hol[date]; }
// date 之前第 n 個工作天
function prevWork_(date, n) {
  var d = date, k = 0;
  for (var i = 0; i < 60 && k < n; i++) { d = dayAfter_(d, -1); if (isWork_(d)) k++; }
  return d;
}
// 一個節日的提醒日：[{date, at}]；at＝'w3'（前 3 工作天）、'w1'（前 1 工作天）、'd14'（大型班程前 14 天，遇假日往前）
function festRemind_(x) {
  var types = x.types.filter(function (t) { return FEST_NO_PUSH.indexOf(t) < 0; });
  if (!types.length) return [];
  var out = [], seen = {};
  function add(d, at) { if (!seen[d]) { seen[d] = 1; out.push({ date: d, at: at }); } }
  if (types.indexOf('大型班程') >= 0) add(dayAfter_(x.date, -14), 'd14');
  var d3 = dayAfter_(x.date, -3);
  // v7.1：前 3 天的提醒如果落在長假（連續 LONG_OFF 天以上不上班，例如春節、清明連假）裡，長假前最後一個工作天多提醒一次
  var run = offRun_(d3);
  if (run && run.len >= LONG_OFF) add(prevWork_(run.start, 1), 'pre');
  add(d3, 'd3');
  add(dayAfter_(x.date, -1), 'd1');
  return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
}
var LONG_OFF = 4;   // 連續幾天不上班算「長假」（一般三天連假不算）
// date 所在的連續非工作天區段 {start, len}；date 是工作天時回傳 null
function offRun_(date) {
  if (isWork_(date)) return null;
  var s = date, e = date;
  while (!isWork_(dayAfter_(s, -1))) s = dayAfter_(s, -1);
  while (!isWork_(dayAfter_(e, 1))) e = dayAfter_(e, 1);
  return { start: s, len: Math.round((new Date(e + 'T12:00:00+08:00') - new Date(s + 'T12:00:00+08:00')) / 86400000) + 1 };
}
// 大型班程（三天班等）依 v0.7「三天、大型班程支援」：前兩週採購、前一日整理
var FEST_PREP_AT = { '大型班程': {
  14: '水果：廟務經理協助採購；素料：三天輪值地區餐廚；壽桃：廟務經理聯繫吳兄仁福；鮮花：廟務經理協助採購',
  1: '垃圾桶清理（廚房、三樓、二樓兩旁）；垃圾清運，不留垃圾及回收物；香腳收集拿至彌勒院旁菜園焚化；擦佛燈、排供果、打掃、拖地；大把香、大柱香；擦拭乾坤床鋪、擺放枕頭蓋被；與中心餐廚組確認天人橋用餐人數'
} };
var FEST_PREP = {   // 依廟務經辦 v0.7「節日供品準備」
  '初一十五': '供果 56 盤（無極宮15、德化宮15、會議室5、仙德樓11、彌勒院5、祖師祠5）；素料 5 盤（無極宮）由輪值前賢準備；先人 2 大盤綜合果（用先人專用供盤，不用仙佛供盤）',
  '聖誕成道': '確認已有 5 盤供果（供在哪幾殿：待確認），不足要採購；可供水果、餅乾、麵包、糖果或自製餐點；饅頭、包子、水餃、麵線要蒸煮，不可整包生麵線',
  '老母大典': '統一採購聯繫：供果、壽桃、素料、蘭花或百合（供果盤數、壽桃數量：待確認，蘭花仍盛開可不買）；輪值人員準備素料 5 盤（無極宮），先確認有無未拜素料',
  '冬至': '湯圓約 10 斤、砂糖適量（現成或自搓）；分裝 18 碗＋3 小鍋：無極宮 11 碗、祖師祠中間 5 碗＋兩旁先人各 1 小鍋、土地公 1 小鍋、灶君 1 碗、地基主 1 碗；先獻茶與湯圓再燒早香',
  '中元': '二樓德化宮牌樓走廊排桌（對象：好兄弟）；供品：水果、新臉盆、新毛巾、米、醬油、炒菜油、泡麵、米粉、餅乾、飲料等',
  '班程': '',
  '大型班程': '',
  '打掃': '當日中餐由打掃區域協助；協助確認當次負責清掃區域的清掃狀況',
  '提示': ''
};
var DUTY_PREP_TYPES = ['初一十五', '老母大典'];   // 素料由當週輪值區準備，推播和卡片帶出區名
function festAll_() {
  return cache_(CK.fest, function () {
    var sh = sheet_('fest'), n = sh.getLastRow() - 1;
    if (n < 1) return [];
    return sh.getRange(2, 1, n, 6).getDisplayValues().map(function (r) {
      var types = String(r[3]).split(/[、,，]/).map(function (t) { return t.trim(); }).filter(String);
      return { date: normDate_(r[0]), lunar: String(r[1]).trim(), name: String(r[2]).trim(), types: types, rite: String(r[4]).trim(), note: String(r[5]).trim() };
    }).filter(function (x) { return x.date && x.name; });
  });
}
function festPrep_(x, lead) {
  var p = x.types.map(function (t) { return (lead && FEST_PREP_AT[t] && FEST_PREP_AT[t][lead]) || FEST_PREP[t] || ''; }).filter(String);
  if (x.types.some(function (t) { return DUTY_PREP_TYPES.indexOf(t) >= 0; })) {
    var d = dutyOn_(x.date);
    if (d) p.push('素料：' + d.area + '（當週輪值）');
  }
  if (x.note) p.push(x.note);
  return p.join('；');
}
function festLead_(x) { return Math.max.apply(null, [0].concat.apply([0], x.types.map(festLeads_))); }
function festOut_(x) {
  var pre = FEST_PREP_AT['大型班程'], rm = festRemind_(x);
  var lead = rm.length ? Math.round((new Date(x.date + 'T12:00:00+08:00') - new Date(rm[0].date + 'T12:00:00+08:00')) / 86400000) : 0;
  return { date: x.date, lunar: x.lunar, name: x.name, types: x.types, rite: x.rite, lead: lead, remind: rm.map(function (r) { return r.date; }),
           prep: x.types.indexOf('大型班程') >= 0 ? '前兩週：' + pre[14] + '\n前一天：' + pre[1] + (x.note ? '\n' + x.note : '') : festPrep_(x) };
}
// 今天起 days 天內的節日（App 顯示用）
function festSoon_(days) {
  var from = day_(0), to = day_(Math.min(days || 60, 90) - 1);
  return festAll_().filter(function (x) { return x.date >= from && x.date <= to; })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .map(festOut_);
}
// 每天 8 點：今天是某個節日的提醒日 → 推播給組員、組長、管理者；準備事項一項一行
function festCheck_(today) {
  if (!cfg_().nFest) return;
  today = today || day_(0);
  var msgs = [], end = dayAfter_(today, 40);
  festAll_().forEach(function (x) {
    if (x.date <= today || x.date > end) return;
    var hit = festRemind_(x).filter(function (r) { return r.date === today; })[0];
    if (!hit) return;
    var n = Math.round((new Date(x.date + 'T12:00:00+08:00') - new Date(today + 'T12:00:00+08:00')) / 86400000), wd = 0;
    for (var d = dayAfter_(today, 1); d < x.date; d = dayAfter_(d, 1)) if (isWork_(d)) wd++;
    var prep = festPrepFor_(x, hit.at);
    msgs.push(x.date.slice(5).replace('-', '/') + '（' + '日一二三四五六'.charAt(dow_(x.date)) + (x.lunar ? '・' + x.lunar : '') + '）' + x.name
      + '，還有 ' + n + ' 天' + (hit.at === 'd1' ? '（明天就是了，今天要準備好）' : hit.at === 'pre' ? '（接下來是長假，提前提醒）' : hit.at === 'd14' ? '（前兩週採購提醒）' : '')
      + (prep.length ? '\n準備：\n・' + prep.join('\n・') : ''));
  });
  if (!msgs.length) return;
  notifyTo_(true, '🏮 節日提醒' + (msgs.length > 1 ? '（' + msgs.length + ' 項）' : ''), msgs.join('\n\n').slice(0, 900), ['組員', '組長', '管理者']);
  return msgs;
}
// 提醒要帶的準備事項（一項一筆）；大型班程：前 14 天、前 3 工作天＝採購清單，前 1 工作天＝前一天整理
function festPrepFor_(x, at) {
  var s;
  if (x.types.indexOf('大型班程') >= 0) {
    s = FEST_PREP_AT['大型班程'][at === 'd1' ? 1 : 14];
    var other = festPrep_({ date: x.date, types: x.types.filter(function (t) { return t !== '大型班程'; }), note: x.note });
    if (other) s += '；' + other;
  } else s = festPrep_(x);
  return String(s || '').split(/[；\n]/).map(function (t) { return t.trim(); }).filter(String);
}

// ===== 住廟輪值：「輪值」分頁一列一週（起日、迄日都是週日晚上交接），「區域」分頁放各區負責前賢與服務組 =====
function dutyAll_() {
  return cache_(CK.duty, function () {
    var sh = sheet_('duty'), n = sh.getLastRow() - 1;
    if (n < 1) return [];
    return sh.getRange(2, 1, n, 4).getDisplayValues().map(function (r) {
      return { start: normDate_(r[0]), end: normDate_(r[1]), area: String(r[2]).trim(), note: String(r[3]).trim() };
    }).filter(function (x) { return x.start && x.end && x.area; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  });
}
function regionsAll_() {
  return cache_(CK.regions, function () {
    var sh = sheet_('regions'), n = sh.getLastRow() - 1, out = {};
    if (n < 1) return out;
    sh.getRange(2, 1, n, 6).getDisplayValues().forEach(function (r) {
      var k = String(r[0]).trim();
      if (k) out[k] = { lead: String(r[1]).trim(), svc: [r[2], r[3]].map(function (x) { return String(x).trim(); }).filter(String).join('、'), phone: String(r[4]).trim(), note: String(r[5]).trim() };
    });
    return out;
  });
}
// 某一天白天在廟裡的輪值（週日交接當天白天還是上一區，晚上才換）
function dutyOn_(date) { return dutyAll_().filter(function (x) { return x.start < date && date <= x.end; })[0] || null; }
function dutyWith_(x) {
  if (!x) return null;
  var r = regionsAll_()[x.area] || {};
  return { start: x.start, end: x.end, area: x.area, note: x.note, lead: r.lead || '', svc: r.svc || '', phone: r.phone || '' };
}
function dutyInfo_(date) {
  var cur = dutyOn_(date), nxt = dutyAll_().filter(function (x) { return x.start >= date; })[0] || null;
  return { cur: dutyWith_(cur), next: dutyWith_(nxt) };
}
// 換區前一天（週六）8 點提醒
function dutyCheck_() {
  if (!cfg_().nDuty) return;
  var t = day_(1), x = dutyAll_().filter(function (y) { return y.start === t; })[0];
  if (!x) return;
  var d = dutyWith_(x), f = function (s) { return s.slice(5).replace('-', '/'); };
  notifyTo_(true, '🔁 明晚換' + d.area + '輪值',
    f(d.start) + ' 晚上～' + f(d.end) + ' 晚上' + (d.lead ? '\n負責前賢：' + d.lead : '') + (d.svc ? '\n服務：' + d.svc : '') + (d.phone ? '\n電話：' + d.phone : '') + (d.note ? '\n' + d.note : ''),
    ['組長', '管理者']);
}
// 行事曆：今天起一年的節日、班程、打掃、輪值
function cal_(b) {
  auth_(b.u);
  var from = day_(0), to = day_(366);
  var fest = festAll_().filter(function (x) { return x.date >= from && x.date <= to; }).sort(function (a, b2) { return a.date < b2.date ? -1 : 1; }).map(festOut_);
  var duty = dutyAll_().filter(function (x) { return x.end >= from && x.start <= to; }).map(dutyWith_);
  return { today: from, fest: fest, duty: duty };
}

function overview_(today, mode, me) {
  var c = cfg_(), full = mode === 'admin', viewer = mode === 'viewer';
  var users = users_().map(function (u) { return { name: u.name, pin: full && !isMainAdmin_(u) ? u.pin : '', enabled: u.enabled, role: u.title || u.role, hidden: !!u.hidden }; });

  var clock = clockToday_();
  function tail(key, cols, k) {
    var sh = sheet_(key), m = sh.getLastRow() - 1;
    if (m < 1) return [];
    var s0 = Math.max(2, sh.getLastRow() - k + 1);
    return sh.getRange(s0, 1, sh.getLastRow() - s0 + 1, cols).getDisplayValues().reverse();
  }
  var reports = cache_(CK.reports, function () {
    return tail('report', 9, 30).map(function (r) {
      return { date: normDate_(r[0]), time: hhmm_(r[1]), forDate: normDate_(r[2]), name: r[3], kind: r[4], text: r[5], photos: phs_([r[6], r[7], r[8]]) };
    });
  });
  var stays = cache_(CK.stays, function () {
    return tail('stay', 7, 60).map(function (r) { return { date: normDate_(r[0]), by: r[2], area: r[3], name: r[4], duty: r[6] }; });
  });

  var settings = {};
  SETTINGS.forEach(function (x) { settings[x[0]] = { value: x[1], note: x[2] }; });
  settingsRows_().forEach(function (r) {
    if (settings[r[0]] && r[1] !== '') settings[r[0]].value = r[1];
  });

  return {
    today: today, days: c.days, users: viewer ? [] : users, clock: viewer ? [] : clock,
    schedule: shifts_(today, day_(c.days - 1)).map(function (s) { return { date: s.date, name: s.name, start: s.start, end: s.end, note: s.note }; }),
    reports: reports, stays: stays, stayToday: (function () { try { return stayToday_(today); } catch (e) { return []; } })(), settings: full ? settings : {},
    news: news_(CONFIG.NEWS_MAX), devices: viewer ? {} : deviceCount_(), role: mode, fest: festSoon_(c.days), duty: dutyInfo_(today),
    todo: me ? todo_(me, today, { clock: clock, reports: reports }) : null, hq: helperQR_()
  };
}

// v6.8 首頁：各角色「要處理的事」的數字（全部讀快取，不另外打開試算表）
function todo_(me, today, extra) {
  var role = me.role, caps = cashCaps_(me), t = {}, c = cfg_();
  if (role === HELPER_ROLE) {
    try { var st0 = chkState_(today), it0 = chkItemsFor_(today).filter(function (x) { return x.type === 'check'; });
      t.chk = { total: it0.length, done: it0.filter(function (x) { return (st0[chkKey_(x.sec, x.item)] || {}).v; }).length }; } catch (e) {}
    return t;
  }
  try {
    var rep = repairData_().filter(function (x) { return x.status === '待處理' || x.status === '處理中'; });
    t.repair = { open: rep.length, urgent: rep.filter(function (x) { return x.urgent; }).length };
  } catch (e) {}
  try {
    var cd = cashData_(), rows = cd.rows, pr = preqData_();
    var pend = rows.filter(function (e) { return e.status === '待核對'; }), by = {};
    ENTITIES.forEach(function (k) { by[k] = 0; });
    pend.forEach(function (e) { by[e.ent || '未指定'] = (by[e.ent || '未指定'] || 0) + 1; });
    var adv = rows.filter(function (e) { return e.type === '代墊' && e.status === '待還款' && (caps.all || e.by === me.name); });
    var wait = pr.filter(function (p) { return p.status === '待核准' || (p.status === '已核准' && p.more.status === '待核准'); });
    var topay = rows.filter(function (e) { return e.type === '直付' && e.status === '待付款'; });
    var norc = rows.filter(function (e) { return e.status === '待收據' && (caps.all || e.by === me.name); });
    t.cash = {
      check: caps.check || role === '組長' || role === '執行長' ? pend.length : 0, checkEnt: caps.all ? by : {}, ask: rows.filter(function (e) { return e.status === '待補件' && (e.by === me.name || caps.direct || caps.check); }).length,
      off: caps.all ? pend.filter(function (e) { var d = entOfCat_(e.cat); return d && e.ent && e.ent !== d; }).length : 0,
      noPhoto: caps.all ? pend.filter(function (e) { return !e.photos.length; }).length : 0,
      adv: adv.length, advAmt: adv.reduce(function (a, e) { return a + e.amount; }, 0),
      preq: caps.all ? wait.length : wait.filter(function (p) { return p.by === me.name; }).length,
      preqList: caps.approve || role === '管理者' ? wait.slice(-3).reverse().map(function (p) { return { item: (p.status === '已核准' ? '追加｜' : '') + p.item, ent: p.ent, est: p.status === '已核准' ? p.more.amt : p.est }; }) : [],
      pay: caps.direct ? topay.length : 0, payAmt: caps.direct ? topay.reduce(function (a, e) { return a + e.amount; }, 0) : 0,
      norc: norc.length,
      bal: caps.all ? cd.bal : null, quota: caps.all ? c.cashQuota : null
    };
  } catch (e) {}
  try {   // v7.9 收入：會計（開收據、核對）、出納（點收、存入）、轉入零用金待我簽
    var inc = incData_().filter(function (x) { return x.status !== '作廢' && !x.chkBy; }), ti = { rc: 0, col: 0, dep: 0, chk: 0, tr: 0, wit: 0, depAmt: 0 };
    inc.forEach(function (x) {
      var n = incNeed_(x), st = incStage_(x);
      if (caps.check && n.rc) ti.rc++;
      if (caps.check && st === '待核對') ti.chk++;
      if (caps.direct && n.col && !n.wit) ti.col++;
      if (caps.direct && n.dep) { ti.dep++; ti.depAmt += n.left; }
      if (caps.income && n.wit && x.by !== me.name) ti.wit++;
      if (x.trStatus === '待核准' && ((caps.direct && !x.trCashier) || (caps.check && !x.trAcct) || (caps.approve && !x.trCeo))) ti.tr++;
    });
    t.inc = ti;
  } catch (e) {}
  try { t.sign = signTodo_(me); } catch (e) {}
  try {
    var st = chkState_(today), items = chkItemsFor_(today).filter(function (x) { return x.type === 'check'; });
    t.chk = { total: items.length, done: items.filter(function (x) { return (st[chkKey_(x.sec, x.item)] || {}).v; }).length };
  } catch (e) {}
  if (extra) {
    var inn = {};
    (extra.clock || []).forEach(function (x) { if (x.type === '簽到') inn[x.name] = 1; });
    t.clockIn = Object.keys(inn).length;
    t.reportsToday = (extra.reports || []).filter(function (r) { return r.date === today; }).length;
  }
  if (VIEW_ROLES.indexOf(role) >= 0) { try { t.regions = regionsAll_(); } catch (e) {} }
  return t;
}

// 產生或檢查 4 位數 PIN。v6.0 起登入要「姓名＋PIN」，所以 PIN 可以和別人重複（也不能檢查重複，否則等於洩漏別人的 PIN）
function newPin_(want) {
  want = String(want || '').trim();
  if (want) {
    if (!/^\d{4}$/.test(want)) throw new Error('PIN 要 4 位數字');
    return checkPin_(want);
  }
  for (var i = 0; i < 200; i++) {
    var p = ('000' + Math.floor(Math.random() * 10000)).slice(-4);
    if (!weakPin_(p) && new Set(p.split('')).size > 2) return p;
  }
  throw new Error('無法產生 PIN，請手動指定');
}
// 太好猜的 PIN：全部同一個數字、連號（1234、9876、123456…）
function weakPin_(p) { return /^(\d)\1+$/.test(p) || '01234567890'.indexOf(p) >= 0 || '09876543210'.indexOf(p) >= 0; }
function checkPin_(p) { if (weakPin_(p)) throw new Error('這組 PIN 太好猜（同一個數字或連號），請換一組'); return p; }

// 自己改 PIN（前賢是共用帳號，只能由管理者改）
function me_(b) {
  var who = auth_(b.u);
  if (b.op !== 'pin') throw new Error('未知的操作');
  if (who.role === '前賢' || who.role === HELPER_ROLE) throw new Error(who.role + '是共用帳號，請管理者更改 PIN');
  var p = String(b.pin || '').trim(), len = isMainAdmin_(who) ? 6 : 4;
  if (!new RegExp('^\\d{' + len + '}$').test(p)) throw new Error('PIN 要 ' + len + ' 位數字');
  checkPin_(p);
  if (p === who.pin) throw new Error('和原本的 PIN 一樣');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    bust_(['users']);
    sheet_('users').getRange(who.row, 1).setValue("'" + p);
    log_(who.name, '自己更換 PIN', '');
  } finally { lock.releaseLock(); }
  return { name: who.name, pin: p };
}
function hhmmIn_(s) { var m = String(s || '').match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
function log_(who, action, detail) {
  try { sheet_('oplog').appendRow(["'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'), who, action, detail]); } catch (e) {}
}

// ===== 推播通知 =====
// audience：'admin'（預設：管理者＋組長）、'all'（管理者＋組長＋組員）、或角色陣列
// App 推播（FCM）和 ntfy 並行；兩種都沒送到管理者時改寄 Email。通知失敗不影響簽到退
function notify_(title, message, priority, audience) {
  var c = cfg_(), toAdmin = 0, ntfyOk = false, rep = { fcm: '', ntfy: '', mail: '' };
  try {
    var roles = Array.isArray(audience) ? audience : audience === 'all' ? ['管理者', '組長', '組員'] : ['管理者', '組長'];
    var list = devices_(roles);
    var r = fcm_(list, title, message, audience === 'all' ? 'all' : 'admin');
    toAdmin = r.sentAdmin;
    rep.fcm = '裝置 ' + list.length + '、送達 ' + r.sent + (r.error ? '、' + r.error : '');
  } catch (e) { rep.fcm = '錯誤：' + e.message; }
  if (!c.nNtfy) rep.ntfy = '設定為關閉';
  else if (!c.ntfy) rep.ntfy = '設定分頁沒有 ntfy頻道';
  else {
    try {
      var n = UrlFetchApp.fetch('https://ntfy.sh/', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify({ topic: c.ntfy, title: title, message: message, priority: priority || 3 })
      });
      ntfyOk = n.getResponseCode() < 300;
      rep.ntfy = 'HTTP ' + n.getResponseCode() + (ntfyOk ? '' : '：' + n.getContentText().slice(0, 150));
    } catch (e) { rep.ntfy = '錯誤：' + e.message; }
  }
  if (!toAdmin && !ntfyOk) {
    try {
      // 主旨固定，讓 Gmail 歸在同一串，不會一直冒出新信
      MailApp.sendEmail(c.mailTo || Session.getEffectiveUser().getEmail(), '[德化廟務] 推播未送達紀錄',
                        fmt_(new Date(), 'yyyy-MM-dd HH:mm') + '\n' + title + '\n' + message
                        + '\n\n（管理者手機沒有收到 App 推播時，才會寄這封備份）');
      rep.mail = '已寄出';
    } catch (e) { rep.mail = '錯誤：' + e.message; }
  }
  return rep;
}

// 推播裝置：[{row, token, name, role}]，只取狀態「有效」；roles 為 null 時全部
// 角色以「人員」分頁目前的設定為準（指定或取消組長後立即生效），停用的人不推
function devices_(roles) {
  var sh = sheet_('devices'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var cur = {};
  users_().forEach(function (u) { cur[u.name] = u; });
  return sh.getRange(2, 1, n, 7).getDisplayValues().map(function (r, i) {
    var u = cur[r[1]];
    return { row: i + 2, token: r[0], name: r[1], role: u ? u.role : r[2], ok: !!(u && u.enabled), status: r[6] };
  }).filter(function (d) { return d.token && d.ok && d.status === '有效' && (!roles || roles.indexOf(d.role) >= 0); });
}
function deviceCount_() {
  return cache_(CK.dev, function () {
    var out = {};
    devices_(null).forEach(function (d) { out[d.name] = (out[d.name] || 0) + 1; });
    return out;
  });
}

// 送 FCM 推播。回傳 {sent, sentAdmin, error}；失效的 Token 自動標示「已失效」
function fcm_(list, title, body, tag) {
  if (!list.length) return { sent: 0, sentAdmin: 0 };
  var url = 'https://fcm.googleapis.com/v1/projects/' + CONFIG.FCM_PROJECT_ID + '/messages:send';
  var auth = 'Bearer ' + ScriptApp.getOAuthToken();
  var reqs = list.map(function (d) {
    return {
      url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: auth },
      payload: JSON.stringify({ message: {
        token: d.token,
        notification: { title: title, body: body },
        data: { tag: tag || '' },
        webpush: {
          notification: { icon: CONFIG.APP_URL + 'icon-192.png', badge: CONFIG.APP_URL + 'icon-192.png' },
          fcm_options: { link: CONFIG.APP_URL }
        }
      } })
    };
  });
  var res = UrlFetchApp.fetchAll(reqs), sent = 0, sentAdmin = 0, error = '', dead = [];
  res.forEach(function (r, i) {
    var code = r.getResponseCode();
    if (code < 300) { sent++; if (list[i].role === '管理者' || list[i].role === '組長') sentAdmin++; return; }
    var t = r.getContentText();
    if (code === 404 || /UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT.*token|not a valid FCM registration token/i.test(t)) { if (list[i].row) dead.push(list[i].row); }
    else error = 'FCM ' + code + '：' + t.slice(0, 200);
  });
  if (dead.length) {
    bust_(['dev']);
    var sh = sheet_('devices');
    dead.forEach(function (row) { sh.getRange(row, 7).setValue('已失效'); });
  }
  return { sent: sent, sentAdmin: sentAdmin, error: error };
}

// App 登記／移除推播裝置、送測試通知（所有角色都可以）
function push_(b) {
  var who = auth_(b.u), token = String(b.token || '').trim();
  if (!/^[\w:\-]{20,4096}$/.test(token)) throw new Error('推播代碼不正確');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet_('devices'), n = sh.getLastRow() - 1, row = 0, now = "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
    bust_(['dev']);
    if (n > 0) sh.getRange(2, 1, n, 1).getDisplayValues().forEach(function (r, i) { if (r[0] === token) row = i + 2; });
    if (b.op === 'remove') {
      if (row) sh.getRange(row, 7).setValue('已登出');
      return { removed: !!row };
    }
    var dev = String(b.device || '').slice(0, 60);
    if (row) { sh.getRange(row, 2, 1, 3).setValues([[who.name, who.role, dev]]); sh.getRange(row, 6, 1, 2).setValues([[now, '有效']]); }
    else sh.appendRow([token, who.name, who.role, dev, now, now, '有效']);
  } finally { lock.releaseLock(); }
  if (b.op === 'test') {
    var r = fcm_([{ token: token, role: who.role, row: 0 }], '✅ 德化廟務通知已開啟', who.name + '，之後的' + PUSH_DESC[who.role] + '會顯示在這裡', 'test');
    if (!r.sent) throw new Error('已登記，但測試通知沒送出：' + (r.error || '請稍後再試'));
  }
  return { registered: true };
}

// ===== 財務：零用金帳本＋請購＋財務直付 =====
// 帳本類型：撥入（財務→組長，餘額＋）、繳回（組長→財務，餘額－）、支出（組長用零用金付）、代墊（組員先付，組長之後還）、
//           直付（財務直接付給廠商，不經過零用金，不影響組長餘額）
// 請購：花錢前先申請，附至少 2 家報價（只有 1 家要填理由），每張都要執行長核准；核准後記帳時選這張請購單，請購變「已採購」
// 支出／代墊超過門檻（預設 5000，免核准科目除外）一定要選已核准的請購單；直付由財務自己把關，請購單可選可不選
// 帳本狀態：支出 待核對 → 已核對；代墊 待還款 →（組長還款）→ 待核對 → 已核對；直付 已付款；撥入／繳回 已入帳；作廢不計入
// 組長手上餘額 ＝ 撥入 − 繳回 − 支出（待核對／已核對）− 代墊（待核對／已核對，即已還款）
// （v5.9 舊流程的「待核准／已核准」帳本列仍照舊計算，新版不再產生）
var CASH_COLS = 27;
// v6.5 起零用金分「德化宮」「基金會」兩個主體，各自有固定額度；現金＋待補憑證＝額度
// 主體預設依科目帶（設定「德化宮科目」「基金會科目」），交通、雜支等要自己選；有預設的只有財務能改（v6.7）
var ENTITIES = ['德化宮', '基金會'];
var ENT_IDS = { '德化宮': '14537931', '基金會': '60899165' };   // 統編：會計核對發票抬頭用
function entOfCat_(cat) {
  var m = cfg_().entCats;
  return ENTITIES.filter(function (k) { return m[k].indexOf(cat) >= 0; })[0] || '';
}
// v6.7：有預設主體的科目，只有財務（核對權限）可以改成另一個主體；交通、雜支等沒有預設的照選的
function entPick_(want, cat, caps) {
  var def = entOfCat_(cat);
  if (def && !caps.fin) return def;
  return ENTITIES.indexOf(want) >= 0 ? want : def;
}
var CASH_SPENT = { '支出': ['已核准', '待核對', '待補件', '已核對'], '代墊': ['待核對', '待補件', '已核對'] };
// v7.9 財務分職務：出納＝撥款、財務直付付款、收入點收和存銀行；會計＝核對、退回補件、改主體、收據號碼
// 管理者（含秘書）兩種都有，可以當職務代理人；人員分頁寫「財務」（沒分職務）的也兩種都有
function cashCaps_(me) {
  var role = me.role, adm = role === '管理者', fin = role === '財務', duty = fin ? (me.title || '') : '';
  var pay = adm || (fin && duty !== '會計'), acct = adm || (fin && duty !== '出納');
  return {
    spend: adm || role === '組長', advance: adm || role === '組長' || role === '組員', fund: pay,
    direct: pay, request: adm || role === '組長' || role === '組員', fin: adm || fin, duty: duty,
    approve: role === '執行長', check: acct, repay: adm || role === '組長', all: role !== '組員' && role !== HELPER_ROLE,
    income: adm || role === '組長' || role === '組員'
  };
}
// 財務職務的人（推播用）：出納或會計；沒分職務的財務兩邊都收
function finNames_(duty) {
  return users_().filter(function (u) { return u.enabled && u.role === '財務' && (!u.title || u.title === duty); }).map(function (u) { return u.name; });
}
// v7.9 防重複送出：同一個人 2 分鐘內送出一樣的單（網路慢、按了兩次）。建立時間只到分鐘，所以抓 3 分鐘內
function dupCheck_(rows, me, same) {
  var now = Date.now();
  var hit = rows.filter(function (x) {
    var t = new Date(String(x.created || '').replace(/^'/, '').replace(' ', 'T') + ':00+08:00').getTime();
    return x.by === me && now - t < 3 * 60000 && same(x);
  }).pop();
  if (hit) throw new Error('剛剛已經送出一樣的單（' + hit.id + '），不用再送；請重新整理確認');
}
function num_(v) { return Number(String(v).replace(/[^\d.-]/g, '')) || 0; }
function cashRows_() {
  var sh = sheet_('cash'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, CASH_COLS).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], created: r[1], date: normDate_(r[2]), type: r[3], amount: num_(r[4]),
             cat: r[5], note: r[6], by: r[7], photos: phs_([r[8], r[9], r[10]]), status: r[11],
             apprAmt: r[12], apprBy: r[13], apprAt: r[14], checkBy: r[15], checkAt: r[16], repaidAt: r[17], remark: r[18], pr: r[19], ent: r[20] || entOfCat_(r[5]),
             final: r[21] === '是', payBy: r[22], payAt: r[23], payPhotos: phs_([r[24]]), accepted: r[25], ask: r[26] };
  }).filter(function (x) { return x.id; });
}
var PREQ_COLS = 24;
function preqRows_() {
  var sh = sheet_('preq'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, PREQ_COLS).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], created: r[1], by: r[2], item: r[3], note: r[4], est: num_(r[5]), cat: r[6],
             quotes: phs_([r[7], r[8], r[9]]), reason: r[10], repair: r[11], status: r[12],
             apprBy: r[13], apprAt: r[14], remark: r[15], cash: r[16], ent: r[17] || entOfCat_(r[6]),
             appr: num_(r[18]) || num_(r[5]), more: { amt: num_(r[19]), note: r[20], status: r[21], by: r[22], at: r[23] } };
  }).filter(function (x) { return x.id; });
}
function cashDelta_(e) {
  if (e.status === '作廢' || e.status === '退回') return 0;
  if (e.type === '撥入') return e.amount;
  if (e.type === '繳回') return -e.amount;
  return (CASH_SPENT[e.type] || []).indexOf(e.status) >= 0 ? -e.amount : 0;
}
function cashData_() {
  return cache_(CK.cash, function () {
    var all = cashRows_(), s = cashSum_(all), prSum = {};
    all.forEach(function (e) { if (e.pr && e.status !== '作廢' && e.status !== '退回') prSum[e.pr] = (prSum[e.pr] || 0) + e.amount; });
    return { balance: s.total, bal: s.bal, pend: s.pend, prSum: prSum, rows: all.slice(-300) };
  });
}
// 各主體的現金、待核對金額
function cashSum_(all) {
  var bal = {}, pend = {}, total = 0;
  ENTITIES.forEach(function (k) { bal[k] = 0; pend[k] = 0; });
  all.forEach(function (e) {
    var d = cashDelta_(e), k = e.ent || '未指定';
    if (!d) return;
    total += d; bal[k] = (bal[k] || 0) + d;
    if (e.status === '待核對' || e.status === '待補件') pend[k] = (pend[k] || 0) - d;
  });
  return { total: total, bal: bal, pend: pend };
}
// v7.9 核對前要有的憑證：收據（發票）一定要；財務付款的請款還要匯款單
function cashDocsOk_(e, nRc, nSlip) { return nRc > 0 && (!(e.type === '直付' && e.payBy) || nSlip > 0); }
function cashMissing_(e) {
  if (['撥入', '繳回'].indexOf(e.type) >= 0) return '';
  var m = [];
  if (!e.photos.length) m.push('缺收據／發票照片');
  if (e.type === '直付' && e.payBy && !e.payPhotos.length) m.push('缺匯款單');
  return m.join('、');
}
function preqData_() { return cache_(CK.preq, function () { return preqRows_().slice(-200); }); }
function cashBig_(amount, cat) { var c = cfg_(); return amount > c.cashLimit && c.cashExempt.indexOf(cat) < 0; }
// 補上新版加的欄位名稱（舊試算表的標題列比較短）
function ensureHeader_(key) {
  var sh = sheet_(key), h = SHEETS[key].header, cur = sh.getRange(1, 1, 1, h.length).getDisplayValues()[0];
  if (cur[h.length - 1] !== h[h.length - 1]) {
    sh.getRange(1, 1, 1, h.length).setValues([h]);
  }
  return sh;
}
function savePhotos_(photos, name, label) {
  if (!photos.length) return ['', '', ''];
  if (photos.length > CONFIG.MAX_PHOTOS) throw new Error('照片最多 ' + CONFIG.MAX_PHOTOS + ' 張');
  var now = new Date(), folder = monthFolder_(now), stamp = fmt_(now, 'yyyyMMdd_HHmmss'), all = [];
  photos.forEach(function (p, i) {
    var data = String(p).replace(/^data:image\/\w+;base64,/, '');
    if (data.length > CONFIG.MAX_PHOTO_CHARS) throw new Error('第 ' + (i + 1) + ' 張照片太大');
    all.push(folder.createFile(Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', stamp + '_' + label + '_' + name + '_' + (i + 1) + '.jpg')).getUrl());
  });
  return phPack_(all);
}
// 照片連結放進 3 個欄位：第 1、2 張各一欄，第 3～5 張放第 3 欄（換行分隔）
function phPack_(all) { return [all[0] || '', all[1] || '', all.slice(2).join('\n')]; }
// 讀照片欄位：拆開換行、去掉空白
function phs_(cells) {
  var out = [];
  cells.forEach(function (c) { String(c || '').split(/\s*\n\s*/).forEach(function (u) { if (u) out.push(u); }); });
  return out;
}
// 推播給指定角色和指定的人（只走 FCM）。flag＝設定裡的推播開關
function notifyTo_(flag, title, body, roles, names) {
  if (!flag) return;
  try {
    var seen = {}, list = devices_(null).filter(function (d) {
      if (seen[d.token] || (roles.indexOf(d.role) < 0 && (names || []).indexOf(d.name) < 0)) return false;
      return (seen[d.token] = true);
    });
    fcm_(list, title, body, 'cash');
  } catch (e) {}
}
function cashNotify_(title, body, roles, names) { notifyTo_(cfg_().nCash, title, body, roles, names); }
function money_(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function newId_(prefix, rows) {
  var used = {}, id, now = new Date();
  rows.forEach(function (x) { used[x.id] = 1; });
  do { id = prefix + fmt_(now, 'yyMMddHHmmss') + Math.floor(Math.random() * 900 + 100); } while (used[id]);
  return id;
}

function cash_(b) {
  var me = auth_(b.u), caps = cashCaps_(me), c = cfg_(), op = b.op;
  if (op === 'list') {
    var d = cashData_(), rows = d.rows.slice().reverse(), pr = preqData_().slice().reverse();
    if (!caps.all) rows = rows.filter(function (e) { return e.by === me.name; });   // v7.0：請購（含核准結果）大家都看得到，帳本仍只看自己的
    rows.forEach(function (e) { delete e.row; }); pr.forEach(function (e) { delete e.row; e.claimed = d.prSum[e.id] || 0; });
    return { me: { name: me.name, role: me.role }, caps: caps, balance: caps.all ? d.balance : null, low: c.cashLow,
             bal: caps.all ? d.bal : null, pend: caps.all ? d.pend : null, quota: c.cashQuota, ents: ENTITIES, entCats: c.entCats,
             limit: c.cashLimit, exempt: c.cashExempt, cats: c.cashCats, today: day_(0), rows: rows, preqs: pr,
             quoteMin: c.quoteMin, payDays: c.payDays, entIds: ENT_IDS, inc: incList_(me, caps, c) };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var before = cashData_().bal, now = new Date(), stamp = "'" + fmt_(now, 'yyyy-MM-dd HH:mm');
    var res = /^p/.test(op) ? preqWrite_(b, me, caps, c, stamp) : /^i/.test(op) ? incWrite_(b, me, caps, c, stamp) : cashWrite_(b, me, caps, c, ensureHeader_('cash'), now, stamp);
    bust_(['cash', 'preq', 'photos', 'repairs', 'inc']);
    var after = cashSum_(cashRows_());
    ENTITIES.forEach(function (k) {
      if ((before[k] || 0) >= c.cashLow && after.bal[k] < c.cashLow)
        cashNotify_('⚠️ ' + k + '零用金剩 ' + money_(after.bal[k]) + ' 元', '低於 ' + money_(c.cashLow) + ' 元，請財務撥補（額度 ' + money_(c.cashQuota[k]) + ' 元）', ['組長', '財務', '管理者']);
    });
    res.balance = after.total;
    return res;
  } finally { lock.releaseLock(); }
}

// 每月 15 日提醒整理、20 日交帳（零用金憑證與現金餘額交中心財務／會計核對）
function cashMonthly_() {
  var dom = +day_(0).slice(8), c = cfg_();
  if (dom !== 15 && dom !== 20) return;
  var s = cashSum_(cashRows_()), lines = ENTITIES.map(function (k) {
    return k + '：現金 ' + money_(s.bal[k]) + '、待補憑證 ' + money_(c.cashQuota[k] - s.bal[k]) + '（額度 ' + money_(c.cashQuota[k]) + '）';
  });
  cashNotify_(dom === 15 ? '📒 零用金 20 日前交帳，請開始整理' : '📒 今天零用金交帳',
              lines.join('\n') + '\n兩個主體的憑證分開放信封，交中心財務／會計核對', ['組長', '財務', '管理者']);
}

// ---- 請購 ----
function preqWrite_(b, me, caps, c, stamp) {
  var op = b.op, note = String(b.note || '').trim().slice(0, 300), sh = sheet_('preq');
  if (op === 'padd') {
    if (!caps.request) throw new Error('沒有權限開請購單');
    var item = String(b.item || '').trim().slice(0, 60), est = Math.round(Number(b.est)), cat = String(b.cat || '');
    if (!item) throw new Error('請填品項（要買什麼、修什麼）');
    if (!(est > 0 && est <= 10000000)) throw new Error('請填預估金額');
    if (c.cashCats.indexOf(cat) < 0) throw new Error('請選擇科目');
    var ent = entPick_(b.ent, cat, caps);
    if (!ent) throw new Error('請選擇主體（德化宮或基金會）');
    var quotes = Array.isArray(b.quotes) ? b.quotes : [], reason = String(b.reason || '').trim().slice(0, 200);
    // v7.9 依帳務作業：報價門檻（預設 5,000）以上才要 2～3 家報價
    if (est >= c.quoteMin && quotes.length < 2 && !reason) throw new Error(money_(c.quoteMin) + ' 元以上請附 2～3 家報價；只有 1 家或沒有報價，請填原因');
    dupCheck_(preqRows_(), me.name, function (x) { return x.item === item && x.est === est && x.status !== '作廢'; });
    var rep = String(b.repair || ''), repair = null;
    if (rep) { repair = repairRows_().filter(function (x) { return x.id === rep; })[0]; if (!repair) throw new Error('找不到報修單 ' + rep); }
    var sgId = String(b.sign || ''), sg = null;
    if (sgId) { sg = signRows_().filter(function (x) { return x.id === sgId; })[0]; if (!sg || sg.status !== '核准') throw new Error('簽呈 ' + sgId + ' 不存在或還沒核准'); if (sg.pr) throw new Error('這張簽呈已經開過請購單 ' + sg.pr); }
    if (sg && note.indexOf(sgId) < 0) note = ('依簽呈 ' + sgId + '　' + note).slice(0, 300);
    var id = newId_('P', preqRows_()), links = savePhotos_(quotes, me.name, '報價');
    sh = ensureHeader_('preq');
    sh.appendRow([id, stamp, me.name, item, note, est, cat, links[0], links[1], links[2], reason, rep, '待核准', '', '', '', '', ent]);
    if (repair) {
      var rs = sheet_('repairs');
      rs.getRange(repair.row, 14).setValue(id);
      if (repair.status === '待處理') rs.getRange(repair.row, 10, 1, 3).setValues([['處理中', me.name, stamp]]);
    }
    if (sg) { sheet_('sign').getRange(sg.row, 25).setValue(id); bust_(['sign']); }
    log_(me.name, '請購', item + ' ' + money_(est) + ' 元（報價 ' + quotes.length + ' 家）');
    cashNotify_('📝 待核准請購（' + ent + '）：' + me.name + ' ' + item + ' ' + money_(est) + ' 元', '報價 ' + quotes.length + ' 家' + (reason ? '（' + reason + '）' : '') + (note ? '\n' + note : ''), ['執行長', '管理者']);
    return { id: id, status: '待核准' };
  }
  var p = preqRows_().filter(function (x) { return x.id === String(b.id || ''); })[0];
  if (!p) throw new Error('找不到這張請購單，請重新整理');
  if (op === 'papprove' || op === 'preject') {
    if (!caps.approve) throw new Error('只有執行長可以核准');
    if (p.status !== '待核准') throw new Error('這張已經是「' + p.status + '」');
    if (op === 'preject' && !note) throw new Error('請填退回原因');
    var st = op === 'papprove' ? '已核准' : '退回';
    sh.getRange(p.row, 13, 1, 3).setValues([[st, me.name, stamp]]);
    if (st === '已核准') ensureHeader_('preq').getRange(p.row, 19).setValue(p.est);
    if (note) sh.getRange(p.row, 16).setValue(note);
    log_(me.name, st === '已核准' ? '核准請購' : '退回請購', p.by + ' ' + p.item + ' ' + money_(p.est) + (note ? '（' + note + '）' : ''));
    cashNotify_((st === '已核准' ? '✅ 請購已核准：' : '❌ 請購退回：') + p.item + ' ' + money_(p.est) + ' 元',
                st === '已核准' ? '可以採購了；付款或請款時在這張請購單按「請款／記帳」' : '原因：' + note, ['組長', '管理者'], [p.by]);
    return { status: st };
  }
  // v7.7 追加核准：實際金額會超過核准金額時，先申請追加（新的核准總額），執行長同意後才能請款／記帳
  if (op === 'pmore') {
    if (!(p.by === me.name || caps.repay || caps.check)) throw new Error('只有申請人、組長可以申請追加');
    if (p.status !== '已核准') throw new Error('這張請購單是「' + p.status + '」，不能追加');
    if (p.more.status === '待核准') throw new Error('已經在等執行長核准追加了');
    var amt = Math.round(Number(b.amount));
    if (!(amt > p.appr && amt <= 10000000)) throw new Error('追加後的總金額要大於目前核准的 ' + money_(p.appr) + ' 元');
    if (!note) throw new Error('請填追加原因');
    ensureHeader_('preq').getRange(p.row, 20, 1, 5).setValues([[amt, note, '待核准', '', '']]);
    log_(me.name, '申請追加', p.item + ' ' + money_(p.appr) + ' → ' + money_(amt) + '（' + note + '）');
    cashNotify_('📝 追加核准：' + p.item + ' ' + money_(p.appr) + ' → ' + money_(amt) + ' 元', me.name + '：' + note, ['執行長', '管理者']);
    return { status: '待核准' };
  }
  if (op === 'pmok' || op === 'pmno') {
    if (!caps.approve) throw new Error('只有執行長可以核准追加');
    if (p.more.status !== '待核准') throw new Error('這張沒有待核准的追加');
    if (op === 'pmno' && !note) throw new Error('請填退回原因');
    var ok = op === 'pmok', ps2 = ensureHeader_('preq');
    ps2.getRange(p.row, 22, 1, 3).setValues([[ok ? '已核准' : '退回', me.name, stamp]]);
    if (ok) ps2.getRange(p.row, 19).setValue(p.more.amt);
    if (!ok) ps2.getRange(p.row, 21).setValue(p.more.note + '｜退回：' + note);
    log_(me.name, ok ? '核准追加' : '退回追加', p.item + ' ' + money_(p.appr) + ' → ' + money_(p.more.amt) + (note ? '（' + note + '）' : ''));
    cashNotify_((ok ? '✅ 追加已核准：' : '❌ 追加退回：') + p.item, ok ? '核准金額改為 ' + money_(p.more.amt) + ' 元，可以請款／記帳' : '原因：' + note + '；仍以 ' + money_(p.appr) + ' 元為上限', ['組長'], [p.by]);
    return { status: ok ? '已核准' : '退回' };
  }
  if (op === 'pvoid') {
    var mine = p.by === me.name && ['待核准', '已核准'].indexOf(p.status) >= 0;
    var adm = me.role === '管理者' && ['已採購', '作廢'].indexOf(p.status) < 0;
    if (!mine && !adm) throw new Error(p.status === '已採購' ? '已採購的請購單請作廢對應的帳目' : '只有申請人可以作廢');
    if (!note) throw new Error('請填作廢原因');
    sh.getRange(p.row, 13).setValue('作廢');
    sh.getRange(p.row, 16).setValue(note);
    log_(me.name, '作廢請購', p.item + '（' + note + '）');
    return { status: '作廢' };
  }
  throw new Error('未知的請購操作');
}

// ---- 帳本 ----
function cashWrite_(b, me, caps, c, sh, now, stamp) {
  var op = b.op, note = String(b.note || '').trim().slice(0, 200);
  if (op === 'claim') return claimWrite_(b, me, caps, c, sh, stamp, note);
  if (op === 'add') {
    var type = b.type, amount = Math.round(Number(b.amount));
    if (!(amount > 0 && amount <= 10000000)) throw new Error('請填金額');
    var date = normDate_(b.date) || day_(0);
    if (date > day_(0)) throw new Error('日期不能是未來');
    var photos = Array.isArray(b.photos) ? b.photos : [];
    var cat = '', status, prId = String(b.pr || ''), pr = null, ent = ENTITIES.indexOf(b.ent) >= 0 ? b.ent : '';
    if (type === '撥入' || type === '繳回') {
      if (!caps.fund) throw new Error('只有財務可以撥款或登記繳回');
      status = '已入帳'; prId = '';
      if (!ent) throw new Error('請選擇撥給哪一個零用金（德化宮或基金會）');
    } else if (type === '支出' || type === '代墊' || type === '直付') {
      if (type === '支出' && !caps.spend) throw new Error('支出由組長登記；自己先付的請選「代墊」');
      if (type === '代墊' && !caps.advance) throw new Error('沒有權限登記代墊');
      if (type === '直付' && !caps.direct) throw new Error('財務直付只有財務可以登記');
      cat = String(b.cat || '');
      if (c.cashCats.indexOf(cat) < 0) throw new Error('請選擇科目');
      if (!note) throw new Error('請填說明（買了什麼）');
      if (prId) {
        pr = preqRows_().filter(function (x) { return x.id === prId; })[0];
        if (!pr) throw new Error('找不到請購單 ' + prId);
        if (pr.status !== '已核准') throw new Error('請購單「' + pr.item + '」目前是' + pr.status + '，不能記帳');
        prCheck_(pr, amount);
      } else if (type !== '直付' && cashBig_(amount, cat)) {
        throw new Error('超過 ' + money_(c.cashLimit) + ' 元要先開請購單，執行長核准後，記帳時選那張請購單');
      }
      ent = pr && !caps.check ? (pr.ent || entPick_('', cat, caps)) : entPick_(ent || (pr && pr.ent) || '', cat, caps);
      if (!ent) throw new Error('「' + cat + '」要選主體：德化宮或基金會');
      status = type === '支出' ? '待核對' : type === '代墊' ? '待還款' : '已付款';
    } else throw new Error('類型錯誤');
    var crow = cashRows_();
    dupCheck_(crow, me.name, function (x) { return x.type === type && x.amount === amount && x.note === note && x.status !== '作廢'; });
    var links = savePhotos_(photos, me.name, '收據');
    var id = newId_('C', crow);
    sh.appendRow([id, stamp, "'" + date, type, amount, cat, note, me.name, links[0], links[1], links[2], status, '', '', '', '', '', '', '', prId, ent, pr ? '是' : '', '', '', '', '', '']);
    if (pr) prLink_(pr, id, true);
    log_(me.name, '財務' + type, ent + ' ' + money_(amount) + ' ' + cat + ' ' + note + '（' + status + '）' + (prId ? ' 請購 ' + prId : ''));
    var t = money_(amount) + ' 元', over = pr && amount > pr.est ? '\n⚠️ 超過請購預估 ' + money_(pr.est) + ' 元' : '';
    if (type === '撥入') cashNotify_('💰 ' + ent + '零用金撥入 ' + t, me.name + (note ? '：' + note : ''), ['組長', '管理者']);
    else if (type === '繳回') cashNotify_('↩️ ' + ent + '零用金繳回 ' + t, me.name + (note ? '：' + note : ''), ['組長', '財務', '管理者']);
    else if (type === '直付') cashNotify_('🏦 財務直付 ' + t, cat + '・' + note + over, ['管理者'].concat(pr ? ['組長'] : []), (pr ? [pr.by] : []).concat(finNames_('會計')));
    else cashNotify_('🧾 ' + me.name + ' ' + type + ' ' + t + '（' + ent + '）', cat + '・' + note + (links[0] ? '' : '（沒有收據照片）') + over, ['管理者'], finNames_('會計'));
    return { id: id, status: status };
  }

  var e = cashRows_().filter(function (x) { return x.id === String(b.id || ''); })[0];
  if (!e) throw new Error('找不到這筆紀錄，請重新整理');
  var amt = money_(e.amount) + ' 元';
  // v7.7 財務直付的請款：財務付款後按「已付款」，附匯款單
  if (op === 'cpay') {
    if (!caps.direct) throw new Error('只有出納可以登記付款');
    if (e.type !== '直付' || e.status !== '待付款') throw new Error('這筆不是待付款的請款');
    var pl = savePhotos_(Array.isArray(b.photos) ? b.photos : [], me.name, '匯款單').filter(String);
    var st2 = e.photos.length ? '待核對' : '待收據';
    if (st2 === '待核對') cashNotify_('🧾 待核對：' + e.note + ' ' + amt, me.name + ' 已付款' + (pl.length ? '' : '（還沒有匯款單）'), [], finNames_('會計'));
    sh.getRange(e.row, 3).setValue("'" + day_(0));
    sh.getRange(e.row, 12).setValue(st2);
    sh.getRange(e.row, 23, 1, 3).setValues([[me.name, stamp, pl.join('\n')]]);
    if (note) sh.getRange(e.row, 19).setValue(note);
    log_(me.name, '財務付款', e.by + ' ' + amt + ' ' + e.note + (note ? '（' + note + '）' : ''));
    cashNotify_('🏦 財務已付款 ' + amt, e.note + (st2 === '待收據' ? '\n請收到發票／收據後在這筆按「補收據」' : ''), ['組長'], [e.by]);
    return { status: st2 };
  }
  // v7.7 補收據：登記人、組長、財務（管理者）都可以補
  if (op === 'creceipt') {
    if (!(e.by === me.name || caps.repay || caps.check)) throw new Error('只有登記的人、組長、財務可以補收據');
    if (e.status === '作廢') throw new Error('作廢的紀錄不用補收據');
    var add = Array.isArray(b.photos) ? b.photos : [];
    if (!add.length) throw new Error('請拍收據');
    if (e.photos.length + add.length > CONFIG.MAX_PHOTOS) throw new Error('收據最多 ' + CONFIG.MAX_PHOTOS + ' 張（已經有 ' + e.photos.length + ' 張）');
    var nl = savePhotos_(add, me.name, '收據').filter(String).join('\n').split('\n');
    sh.getRange(e.row, 9, 1, 3).setValues([phPack_(e.photos.concat(nl))]);
    var st3 = e.status === '待收據' ? '待核對' : e.status;
    if (st3 !== e.status) sh.getRange(e.row, 12).setValue(st3);
    log_(me.name, '補收據', e.by + ' ' + amt + ' ' + e.note + '（' + add.length + ' 張）');
    if (e.status === '待補件' && cashDocsOk_(e, e.photos.length + add.length, e.payPhotos.length)) { st3 = '待核對'; sh.getRange(e.row, 12).setValue(st3); }
    cashNotify_('🧾 已補收據：' + e.note + ' ' + amt, me.name + ' 補了 ' + add.length + ' 張', [], finNames_('會計'));
    return { status: st3 };
  }
  // v7.9 補匯款單：出納付款後才拿到匯款單，或會計退回補件；已核對的也可以補（不改狀態）
  if (op === 'cslip') {
    if (!caps.direct) throw new Error('只有出納可以補匯款單');
    if (e.type !== '直付' || !e.payBy) throw new Error('這筆不是財務付款的請款');
    var sl = Array.isArray(b.photos) ? b.photos : [];
    if (!sl.length) throw new Error('請拍匯款單');
    if (e.payPhotos.length + sl.length > CONFIG.MAX_PHOTOS) throw new Error('匯款單最多 ' + CONFIG.MAX_PHOTOS + ' 張');
    var sp = savePhotos_(sl, me.name, '匯款單').filter(String).join('\n').split('\n');
    ensureHeader_('cash').getRange(e.row, 25).setValue(e.payPhotos.concat(sp).join('\n'));
    var st4 = e.status;
    if (e.status === '待補件' && cashDocsOk_(e, e.photos.length, e.payPhotos.length + sp.length)) { st4 = '待核對'; sh.getRange(e.row, 12).setValue(st4); }
    log_(me.name, '補匯款單', e.by + ' ' + amt + ' ' + e.note);
    if (st4 === '待核對') cashNotify_('🧾 已補匯款單：' + e.note + ' ' + amt, '可以核對了', [], finNames_('會計'));
    return { status: st4 };
  }
  // v7.9 會計退回補件：缺收據、缺匯款單、抬頭統編不對…寫清楚缺什麼
  if (op === 'cask') {
    if (!caps.check) throw new Error('只有會計可以退回補件');
    if (e.status !== '待核對') throw new Error('這筆是「' + e.status + '」，不能退回補件');
    if (!note) throw new Error('請寫缺什麼（例如：缺匯款單、發票抬頭不對）');
    sh.getRange(e.row, 12).setValue('待補件');
    ensureHeader_('cash').getRange(e.row, 27).setValue(note + '（' + me.name + ' ' + String(stamp).slice(1) + '）');
    log_(me.name, '退回補件', e.by + ' ' + amt + ' ' + e.note + '（' + note + '）');
    var who = [e.by].concat(e.payBy ? finNames_('出納').concat([e.payBy]) : []);
    cashNotify_('📎 請補件：' + e.note + ' ' + amt, me.name + '：' + note, [], who);
    return { status: '待補件' };
  }
  // 補件不是照片的（例如抬頭要重開）：經手人、組長、出納按「補好了」送回核對
  if (op === 'cdone') {
    if (!(e.by === me.name || caps.direct || caps.repay)) throw new Error('只有經手人、組長、出納可以送回核對');
    if (e.status !== '待補件') throw new Error('這筆不是待補件');
    sh.getRange(e.row, 12).setValue('待核對');
    log_(me.name, '補件完成', e.by + ' ' + amt + ' ' + e.note + (note ? '（' + note + '）' : ''));
    cashNotify_('🧾 補件完成，請核對：' + e.note + ' ' + amt, me.name + (note ? '：' + note : ''), [], finNames_('會計'));
    return { status: '待核對' };
  }
  if (op === 'repay') {
    if (!caps.repay) throw new Error('只有組長可以登記還款');
    if (e.type !== '代墊' || e.status !== '待還款') throw new Error('這筆不是待還款的代墊');
    sh.getRange(e.row, 12).setValue('待核對');
    sh.getRange(e.row, 18).setValue(stamp);
    log_(me.name, '還代墊', e.by + ' ' + amt);
    cashNotify_('💵 已還代墊：' + e.by + ' ' + amt, e.cat + '・' + e.note, ['財務', '管理者'], [e.by]);
    return { status: '待核對' };
  }
  if (op === 'check') {
    if (!caps.check) throw new Error('只有會計可以核對');
    if (e.status !== '待核對') throw new Error('這筆已經是「' + e.status + '」');
    // v7.9 職責分離：付款的人、登記的人不能核對同一筆（秘書代理時也一樣）
    if (e.payBy && e.payBy === me.name) throw new Error('這筆是你付款的，要由另一個人（會計或代理人）核對');
    if (e.by === me.name) throw new Error('這筆是你登記的，要由另一個人核對');
    var miss = cashMissing_(e);
    if (miss) throw new Error('還不能核對：' + miss + '；請按「退回補件」');
    sh.getRange(e.row, 12).setValue('已核對');
    sh.getRange(e.row, 16, 1, 2).setValues([[me.name, stamp]]);
    if (ENTITIES.indexOf(b.ent) >= 0 && b.ent !== e.ent) {
      sh.getRange(e.row, 21).setValue(b.ent);
      log_(me.name, '改主體', e.type + ' ' + amt + ' ' + e.note + '：' + (e.ent || '未指定') + ' → ' + b.ent + '（核對時）');
    }
    if (note) sh.getRange(e.row, 19).setValue(note);
    log_(me.name, '核對帳目', e.by + ' ' + amt + ' ' + e.note);
    return { status: '已核對' };
  }
  if (op === 'ent') {
    if (!caps.check) throw new Error('只有會計可以改主體');
    if (ENTITIES.indexOf(b.ent) < 0) throw new Error('主體錯誤');
    if (e.status === '作廢') throw new Error('作廢的紀錄不用改');
    sh.getRange(e.row, 21).setValue(b.ent);
    log_(me.name, '改主體', e.type + ' ' + amt + ' ' + e.note + '：' + (e.ent || '未指定') + ' → ' + b.ent);
    return { status: e.status, ent: b.ent };
  }
  if (op === 'void') {
    var mine = e.by === me.name && ['待核准', '已核准', '待核對', '待還款', '已入帳', '已付款', '待付款', '待收據', '待補件'].indexOf(e.status) >= 0;
    var adm = me.role === '管理者' && ['已核對', '作廢'].indexOf(e.status) < 0;
    if (!mine && !adm) throw new Error(e.status === '已核對' ? '已核對的紀錄不能作廢' : '只有登記的人可以作廢');
    if (!note) throw new Error('請填作廢原因');
    sh.getRange(e.row, 12).setValue('作廢');
    sh.getRange(e.row, 19).setValue(note);
    if (e.pr) {   // 請購單拿掉這筆；是最後一筆（或舊版單筆）的話退回「已核准」，可以重新請款／記帳
      var p2 = preqRows_().filter(function (x) { return x.id === e.pr; })[0];
      if (p2) {
        var ids = String(p2.cash || '').split(/[,，\s]+/).filter(function (x) { return x && x !== e.id; });
        sheet_('preq').getRange(p2.row, 17).setValue(ids.join(','));
        if (p2.status === '已採購' && (e.final || p2.cash === e.id)) sheet_('preq').getRange(p2.row, 13).setValue('已核准');
      }
    }
    log_(me.name, '作廢帳目', e.by + ' ' + e.type + ' ' + amt + '（' + note + '）');
    return { status: '作廢' };
  }
  throw new Error('未知的財務操作');
}

// ===== 報修 =====
// 任何角色都可以報修；組長、管理者處理（開始處理、完成）；回報人可以取消自己還沒處理的
// 要花錢時從報修單開請購單，報修單記下請購單號
var REPAIR_COLS = 14;
function repairRows_() {
  var sh = sheet_('repairs'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, REPAIR_COLS).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], created: r[1], by: r[2], loc: r[3], text: r[4], urgent: r[5] === '緊急',
             photos: phs_([r[6], r[7], r[8]]), status: r[9], handler: r[10], updated: r[11], result: r[12], pr: r[13] };
  }).filter(function (x) { return x.id; });
}
// 報修地點：「報修地點」分頁（大項｜小區域），管理者可以直接在試算表增刪；分頁是空的時候寫入預設清單
var LOC_SEED = [["德化宮", "無極宮3F"], ["德化宮", "頂樓"], ["德化宮", "3F乾道側內廊"], ["德化宮", "3F乾道側外廊"], ["德化宮", "3F坤道側內廊"], ["德化宮", "3F坤道側外廊"], ["德化宮", "3F陽台"], ["德化宮", "坤道前賢休息室3F"], ["德化宮", "張老點傳師休息室3F"], ["德化宮", "乾道前賢休息室3F"], ["德化宮", "2F（整層）"], ["德化宮", "2F乾道側內廊"], ["德化宮", "2F乾道側外廊"], ["德化宮", "2F坤道側內廊"], ["德化宮", "2F坤道側外廊"], ["德化宮", "2F陽台"], ["德化宮", "會議室2F"], ["德化宮", "廚房1F"], ["德化宮", "餐廳1F"], ["德化宮", "電梯"], ["德化宮", "乾道寢室"], ["德化宮", "乾道浴廁"], ["德化宮", "坤道寢室"], ["德化宮", "坤道浴廁"], ["德化宮", "文書室"], ["德化宮", "文書室浴廁"], ["德化宮", "藏經閣"], ["彌勒院", "頂樓"], ["彌勒院", "仙德樓3F"], ["彌勒院", "3F陽台"], ["彌勒院", "3F乾道浴廁"], ["彌勒院", "3F坤道浴廁"], ["彌勒院", "1F（整層）"], ["彌勒院", "1F乾道浴廁"], ["彌勒院", "1F坤道浴廁"], ["彌勒院", "1F外廊"], ["彌勒院", "地下室"], ["彌勒院", "MB01"], ["彌勒院", "MB02"], ["彌勒院", "MB03"], ["彌勒院", "MB04"], ["彌勒院", "WB01"], ["彌勒院", "WB02"], ["彌勒院", "WB03"], ["彌勒院", "WB04"], ["彌勒院", "M503"], ["彌勒院", "M501"], ["彌勒院", "M301"], ["彌勒院", "M203"], ["彌勒院", "M201"], ["彌勒院", "乾道沙發區"], ["彌勒院", "W503"], ["彌勒院", "W502"], ["彌勒院", "W501"], ["彌勒院", "W302"], ["彌勒院", "W301"], ["彌勒院", "W203"], ["彌勒院", "W202"], ["彌勒院", "W201"], ["彌勒院", "坤道木椅區"], ["懷恩祠", "1F主殿"], ["懷恩祠", "1F乾道側區域"], ["懷恩祠", "1F坤道側區域"], ["懷恩祠", "1F後側區域"], ["懷恩祠", "1F乾道側浴廁"], ["懷恩祠", "1F坤道側浴廁"], ["守衛室", "辦公區"], ["守衛室", "住宿區"], ["守衛室", "浴廁區"], ["戶外", "牌樓大門"], ["戶外", "舊大門"], ["戶外", "德化宮乾道側雨棚區"], ["戶外", "德化宮坤道側雨棚區"], ["戶外", "德化宮乾道寢室前花圃"], ["戶外", "德化宮坤道寢室前花圃"], ["戶外", "龍池"], ["戶外", "花園廣場"], ["戶外", "花園步道區"], ["戶外", "德化宮側停車場"], ["戶外", "彌勒院前廣場"], ["戶外", "彌勒院旁器材室"], ["戶外", "彌勒院側停車場"], ["戶外", "守衛室旁停車場"]];
function locsData_() {
  return cache_(CK.locs, function () {
    var sh = sheet_('locs');
    if (sh.getLastRow() < 2) sh.getRange(2, 1, LOC_SEED.length, 2).setValues(LOC_SEED);
    var out = [];
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues().forEach(function (r) {
      var a = String(r[0]).trim(), b = String(r[1]).trim();
      if (!a) return;
      var g = out.filter(function (x) { return x.area === a; })[0];
      if (!g) { g = { area: a, spots: [] }; out.push(g); }
      if (b && g.spots.indexOf(b) < 0) g.spots.push(b);
    });
    return out;
  });
}
function repairData_() { return cache_(CK.repairs, function () { return repairRows_().slice(-200); }); }
function repair_(b) {
  var me = auth_(b.u), op = b.op, handle = me.role === '組長' || me.role === '管理者', c = cfg_();
  if (op === 'list') {
    var rows = repairData_().slice().reverse();
    rows.forEach(function (e) { delete e.row; });
    return { me: { name: me.name, role: me.role }, canHandle: handle, canRequest: cashCaps_(me).request, today: day_(0), rows: rows, locs: locsData_() };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet_('repairs'), stamp = "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), note = String(b.note || '').trim().slice(0, 300), res;
    if (op === 'add') {
      // 地點＝大項／小區域（＋補充）；舊版前台只送 loc
      var area = String(b.area || '').trim(), spot = String(b.spot || '').trim(), more = String(b.more || '').trim().slice(0, 40);
      var loc = area ? area + (spot ? '／' + spot : '') + (more ? '（' + more + '）' : '') : String(b.loc || '').trim().slice(0, 60);
      var text = String(b.text || '').trim().slice(0, 500);
      if (!loc) throw new Error('請選地點（哪裡壞了）');
      if (area === '其他' && !more) throw new Error('選「其他」時請寫地點');
      if (!text) throw new Error('請填狀況');
      var photos = Array.isArray(b.photos) ? b.photos : [], urgent = !!b.urgent, rrows = repairRows_();
      dupCheck_(rrows, me.name, function (x) { return x.loc === loc && x.text === text && x.status !== '取消'; });
      var id = newId_('R', rrows), links = savePhotos_(photos, me.name, '報修');
      sh.appendRow([id, stamp, me.name, loc, text, urgent ? '緊急' : '一般', links[0], links[1], links[2], '待處理', '', stamp, '', '']);
      log_(me.name, '報修', loc + '：' + text.slice(0, 50));
      notifyTo_(c.nRepair, (urgent ? '🚨 緊急報修：' : '🔧 報修：') + loc, me.name + '：' + text.slice(0, 150) + (photos.length ? '\n附照片 ' + photos.length + ' 張' : ''),
                urgent ? ['組長', '管理者', '執行長'] : ['組長', '管理者']);
      res = { id: id, status: '待處理' };
    } else {
      var e = repairRows_().filter(function (x) { return x.id === String(b.id || ''); })[0];
      if (!e) throw new Error('找不到這張報修單，請重新整理');
      if (op === 'start') {
        if (!handle) throw new Error('由組長處理報修');
        if (e.status !== '待處理') throw new Error('這張已經是「' + e.status + '」');
        sh.getRange(e.row, 10, 1, 3).setValues([['處理中', me.name, stamp]]);
        log_(me.name, '開始處理報修', e.loc);
        res = { status: '處理中' };
      } else if (op === 'done') {
        if (!handle) throw new Error('由組長處理報修');
        if (['待處理', '處理中'].indexOf(e.status) < 0) throw new Error('這張已經是「' + e.status + '」');
        if (!note) throw new Error('請填處理結果');
        sh.getRange(e.row, 10, 1, 4).setValues([['已完成', e.handler || me.name, stamp, note]]);
        log_(me.name, '報修完成', e.loc + '：' + note.slice(0, 50));
        notifyTo_(c.nRepair, '✅ 報修已完成：' + e.loc, note.slice(0, 150), [], [e.by]);
        res = { status: '已完成' };
      } else if (op === 'cancel') {
        var ok = (e.by === me.name && e.status === '待處理') || (handle && ['待處理', '處理中'].indexOf(e.status) >= 0);
        if (!ok) throw new Error('只有回報人可以取消還沒處理的報修');
        if (!note) throw new Error('請填取消原因');
        sh.getRange(e.row, 10, 1, 4).setValues([['取消', e.handler, stamp, note]]);
        log_(me.name, '取消報修', e.loc + '（' + note + '）');
        res = { status: '取消' };
      } else throw new Error('未知的報修操作');
    }
    bust_(['repairs', 'photos']);
    return res;
  } finally { lock.releaseLock(); }
}

// 回報照片：在 App 裡直接看（照片仍是私人檔案，只透過後台、憑 PIN 讀取）
// 只能讀「回報」分頁裡出現過的照片，不能拿來讀雲端硬碟其他檔案
function photoIds_() {
  return cache_(CK.photos, function () {
    var sh = sheet_('report'), last = sh.getLastRow(), ids = {};
    var st = Math.max(2, last - 1000);
    if (last >= 2)
    sh.getRange(st, 7, last - st + 1, 3).getDisplayValues().forEach(function (r) {
      r.forEach(function (u) { String(u).replace(/\/d\/([-\w]{20,})/g, function (_, id) { ids[id] = '*'; return _; }); });   // v7.0：回報照片大家都能看
    });
    // 收據、報價：記下經手人，組員只能看自己的；報修照片大家都能看（'*'）
    function add(list, who) { list.forEach(function (u) { var m = String(u).match(/\/d\/([-\w]{20,})/); if (m) ids[m[1]] = who; }); }
    cashData_().rows.forEach(function (e) { add(e.photos, e.by || 1); });
    preqData_().forEach(function (e) { add(e.quotes, '*'); });   // v7.0：請購大家都看得到
    repairData_().forEach(function (e) { add(e.photos, '*'); });
    try { visitRows_().forEach(function (e) { add(e.photos, '*'); }); } catch (e) {}
    try { signRows_().forEach(function (e) { add(e.photos, '*'); }); } catch (e) {}   // v7.6 簽呈附件大家都看得到
    return ids;
  });
}
var PHOTO_ROLES = ['管理者', '組長', '前賢', '執行長', '財務'];
function photo_(b) {
  var who = auth_(b.u);
  var id = String(b.id || ''), own = photoIds_()[id];
  if (!/^[-\w]{20,}$/.test(id) || !own) throw new Error('找不到這張照片');
  if (PHOTO_ROLES.indexOf(who.role) < 0 && own !== who.name && own !== '*') throw new Error('沒有權限看照片');
  var blob = DriveApp.getFileById(id).getBlob();
  var bytes = blob.getBytes();
  if (bytes.length > 4000000) throw new Error('照片太大，請到雲端硬碟查看');
  return { mime: blob.getContentType() || 'image/jpeg', data: Utilities.base64Encode(bytes) };
}

// 縮圖：一次最多 30 張，用 Drive 產生的縮圖（約 320px，每張幾十 KB），快取 6 小時
// 剛上傳的照片 Drive 可能還沒做好縮圖，這時回傳空字串，前台改顯示按鈕，下次再試
function thumbs_(b) {
  var who = auth_(b.u);
  var ok = photoIds_(), all = PHOTO_ROLES.indexOf(who.role) >= 0;
  var ids = (b.ids || []).map(String).filter(function (id) { return /^[-\w]{20,}$/.test(id) && ok[id] && (all || ok[id] === who.name || ok[id] === '*'); }).slice(0, 30);
  if (!all && !ids.length && (b.ids || []).length) throw new Error('沒有權限看照片');
  var map = {}, c = CacheService.getScriptCache(), got = {};
  if (!ids.length) return { map: map };
  try { got = c.getAll(ids.map(function (id) { return 'th_' + id; })) || {}; } catch (e) {}
  var miss = ids.filter(function (id) { if (got['th_' + id]) { map[id] = got['th_' + id]; return false; } return true; });
  if (!miss.length) return { map: map };
  var h = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var meta = UrlFetchApp.fetchAll(miss.map(function (id) {
    return { url: 'https://www.googleapis.com/drive/v3/files/' + id + '?fields=thumbnailLink', headers: h, muteHttpExceptions: true };
  }));
  var links = [], lid = [];
  meta.forEach(function (r, i) {
    var t = ''; try { t = JSON.parse(r.getContentText()).thumbnailLink || ''; } catch (e) {}
    if (t) { links.push({ url: t.replace(/=s\d+$/, '') + '=s320', headers: h, muteHttpExceptions: true }); lid.push(miss[i]); }
    else map[miss[i]] = '';
  });
  var put = {};
  if (links.length) UrlFetchApp.fetchAll(links).forEach(function (r, i) {
    var id = lid[i];
    if (r.getResponseCode() !== 200) { map[id] = ''; return; }
    var bl = r.getBlob(), d = 'data:' + (bl.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(bl.getBytes());
    map[id] = d.length < 90000 ? d : '';
    if (map[id]) put['th_' + id] = d;
  });
  try { if (Object.keys(put).length) c.putAll(put, 21600); } catch (e) {}
  return { map: map };
}

// 最近的公告（新的在前）
function news_(max) {
  return cache_(CK.news + day_(0), function () { return readNews_(max); });
}
function readNews_(max) {
  var sh = sheet_('news'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var s0 = Math.max(2, sh.getLastRow() - max + 1), since = day_(-CONFIG.NEWS_DAYS);
  return sh.getRange(s0, 1, sh.getLastRow() - s0 + 1, 4).getDisplayValues().reverse()
    .filter(function (r) { return r[2] && String(r[0]).slice(0, 10) >= since; })
    .map(function (r) { return { time: String(r[0]).replace(/^'/, ''), by: r[1], title: r[2], body: r[3] }; });
}

// ===== 工具 =====
// 人員分頁：[{row, pin, name, enabled, role}]
function users_() {
  if (_users) return _users;
  _users = cache_(CK.users, readUsers_);
  return _users;
}
function readUsers_() {
  var sh = sheet_('users'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 5).getDisplayValues().map(function (r, i) {
    var raw = String(r[3]).trim(), hidden = String(r[4]).trim() === '是';
    // v7.2「秘書」：權限跟管理者相同（程式裡當成管理者），只是不能動「管理者」本人的帳號；title 用來顯示
    if (raw === SECRETARY) return { row: i + 2, pin: String(r[0]).trim(), name: String(r[1]).trim(), enabled: r[2] !== '否', role: '管理者', title: SECRETARY, hidden: hidden };
    // v7.9「出納」「會計」：程式裡都是財務，title 分職務（出納付錢、會計核對；同一筆不能同一個人）
    if (FIN_DUTIES.indexOf(raw) >= 0) return { row: i + 2, pin: String(r[0]).trim(), name: String(r[1]).trim(), enabled: r[2] !== '否', role: '財務', title: raw, hidden: hidden };
    return { row: i + 2, pin: String(r[0]).trim(), name: String(r[1]).trim(), enabled: r[2] !== '否', role: ROLES.indexOf(raw) >= 0 ? raw : '組員', hidden: hidden };
  }).filter(function (u) { return u.name; });
}
// 登入身分：「姓名|PIN」（v6.0 起）。同一個姓名連續錯 5 次鎖 15 分鐘
// 舊版只有 PIN：已登入的手機打開 App 後會自動換成「姓名|PIN」；PIN 和別人重複時就要重新登入。
// 舊版路徑整體錯 30 次也鎖 15 分鐘，避免被拿來猜 PIN
var AUTH_TRIES = 5, AUTH_LEGACY_TRIES = 30, AUTH_LOCK_SEC = 900;
function auth_(code) {
  code = String(code || '').trim();
  var i = code.lastIndexOf('|'), legacy = i < 0;
  var name = legacy ? '' : code.slice(0, i).trim(), pin = legacy ? code : code.slice(i + 1).trim();
  var c = CacheService.getScriptCache(), key = 'lk_' + (legacy ? '_legacy' : name), n = 0;
  try { n = Number(c.get(key)) || 0; } catch (e) {}
  if (n >= (legacy ? AUTH_LEGACY_TRIES : AUTH_TRIES)) throw new Error('輸入錯誤太多次，請 15 分鐘後再輸入姓名和 PIN');
  if (pin) {
    var m = users_().filter(function (x) { return x.enabled && x.pin === pin && (legacy || x.name === name); });
    if (m.length === 1) { if (n) try { c.remove(key); } catch (e) {} return m[0]; }
  }
  try { c.put(key, String(n + 1), AUTH_LOCK_SEC); } catch (e) {}
  throw new Error(legacy ? 'PIN 錯誤或已停用，請輸入姓名和 PIN 重新登入' : '姓名或 PIN 錯誤，或帳號已停用');
}
// 組員／組長專用功能：管理者和唯讀角色不能簽到、回報、排班
function user_(code) {
  var u = auth_(code);
  if (u.role !== '組員' && u.role !== '組長') throw new Error(u.role + '帳號不能使用這個功能');
  return u.name;
}

function sheet_(key) {
  var def = SHEETS[key];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(def.name);
  if (!sh && def.old) { sh = ss.getSheetByName(def.old); if (sh) sh.setName(def.name); }   // 舊分頁名稱自動改成新的
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.header.length).setValues([def.header])
      .setFontWeight('bold').setBackground('#1C264D').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}

// 照片資料夾：我的雲端硬碟／德化 廟務回報照片／yyyy-MM
function monthFolder_(d) {
  var props = PropertiesService.getScriptProperties();
  var rootId = props.getProperty('PHOTO_ROOT_ID');
  var root = null;
  if (rootId) { try { root = DriveApp.getFolderById(rootId); } catch (e) { root = null; } }
  if (!root) {
    root = DriveApp.createFolder(CONFIG.PHOTO_ROOT);
    props.setProperty('PHOTO_ROOT_ID', root.getId());
  }
  var month = fmt_(d, 'yyyy-MM');
  var it = root.getFoldersByName(month);
  return it.hasNext() ? it.next() : root.createFolder(month);
}

// 接受 2026-12-01、2026/12/01、2026/12/1
function normDate_(s) {
  var m = String(s || '').trim().match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (!m) return '';
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

// 從「8:32:10」「08:32」「上午 8:32:10」取出 HH:mm
function hhmm_(s) {
  var m = String(s || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return '';
  var h = +m[1];
  if (/下午|PM/i.test(s) && h < 12) h += 12;
  if (/上午|AM/i.test(s) && h === 12) h = 0;
  return ('0' + h).slice(-2) + ':' + m[2];
}

function fmt_(d, pattern) { return Utilities.formatDate(d, CONFIG.TZ, pattern); }
function day_(offset) { return fmt_(new Date(Date.now() + offset * 86400000), 'yyyy-MM-dd'); }   // 台北時間今天 + offset 天
function dow_(ds) { var p = ds.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }

function distanceM_(lat1, lng1, lat2, lng2) {
  var R = 6371000, r = Math.PI / 180;
  var dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// 部署前手動執行一次：確認分頁與欄位、建立每日檢查觸發器、觸發授權、發測試推播
function setup() {
  bustAll_();
  Object.keys(SHEETS).forEach(function (k) {
    var sh = sheet_(k), h = SHEETS[k].header;
    var cur = sh.getRange(1, 1, 1, h.length).getDisplayValues()[0];
    h.forEach(function (name, i) { if (!cur[i]) sh.getRange(1, i + 1).setValue(name); });   // 補上缺的欄位名稱
    sh.getRange(1, 1, 1, h.length).setFontWeight('bold').setBackground('#1C264D').setFontColor('#FFFFFF');
  });
  // 人員分頁「角色」欄的下拉選單要包含所有角色，否則寫入組長／前賢會被拒
  var uSh = sheet_('users');
  uSh.getRange(2, 4, Math.max(uSh.getMaxRows() - 1, 1), 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(ROLES.concat(FIN_DUTIES, [HELPER_ROLE, SECRETARY]), true).setAllowInvalid(false).build());
  var ss = sheet_('settings'), have = {};
  if (ss.getLastRow() > 1) ss.getRange(2, 1, ss.getLastRow() - 1, 1).getDisplayValues().forEach(function (r) { have[r[0]] = true; });
  SETTINGS.forEach(function (x) { if (!have[x[0]]) ss.appendRow([x[0], "'" + x[1], x[2]]); });
  monthFolder_(new Date());
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyCheck') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyCheck').timeBased().everyDays(1).atHour(CONFIG.GAP_CHECK_HOUR).inTimezone(CONFIG.TZ).create();
  ensureRemindTrigger_();
  updateStats();
  notify_('✅ 德化廟務通知測試', '收到這則就代表推播設定成功', 3);
}

// ===== v7.0 來訪登記：「來訪」分頁一筆一列 =====
// 組員、組長、管理者、住廟輪值可以登記；所有角色都看得到（財務、執行長、前賢也可以）
var VISIT_ROLES = ['組員', '組長', '管理者', HELPER_ROLE];
function visitRows_() {
  return cache_(CK.visit, function () {
    var sh = sheet_('visit'), n = sh.getLastRow() - 1;
    if (n < 1) return [];
    var st = Math.max(2, sh.getLastRow() - 300);
    return sh.getRange(st, 1, sh.getLastRow() - st + 1, 16).getDisplayValues().map(function (r, i) {
      return { row: st + i, id: r[0], date: normDate_(r[1]), time: hhmm_(r[2]), name: r[3], org: r[4], count: Number(r[5]) || 1, reason: r[6],
               host: r[7], meal: r[8] === '是', stay: r[9] === '是', out: hhmm_(r[10]), note: r[11], photos: phs_([r[12], r[13], r[14]]), by: r[15] };
    }).filter(function (x) { return x.id; });
  });
}
function visit_(b) {
  var me = auth_(b.u), can = VISIT_ROLES.indexOf(me.role) >= 0, today = day_(0), c = cfg_();
  if (b.op === 'list') {
    var rows = visitRows_().slice(-150).reverse().map(function (x) { var y = {}; for (var k in x) if (k !== 'row') y[k] = x[k]; return y; });
    return { today: today, canAdd: can, me: me.role === HELPER_ROLE ? '' : me.name, reasons: c.visitReasons, rows: rows };
  }
  if (!can) throw new Error(me.role + '帳號只能查看來訪紀錄');
  var by = actor_(me, b);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet_('visit');
    bust_(['visit', 'photos']);
    if (b.op === 'add') {
      var name = String(b.name || '').trim().slice(0, 40), org = String(b.org || '').trim().slice(0, 40);
      if (!name && !org) throw new Error('請填來訪者姓名或單位');
      var cnt = Math.round(Number(b.count) || 1);
      if (cnt < 1 || cnt > 999) throw new Error('人數請填 1～999');
      var reason = String(b.reason || '').trim();
      if (c.visitReasons.indexOf(reason) < 0) throw new Error('請選擇事由');
      var host = String(b.host || '').trim().slice(0, 30), note = String(b.note || '').trim().slice(0, 500);
      var photos = Array.isArray(b.photos) ? b.photos : [], links = savePhotos_(photos, by.replace(/[（）]/g, ''), '來訪');
      var now = new Date(), id = 'V' + fmt_(now, 'yyMMddHHmmss') + String(Math.floor(Math.random() * 900) + 100);
      sh.appendRow([id, "'" + today, "'" + fmt_(now, 'HH:mm'), name, org, cnt, reason, host, b.meal ? '是' : '', b.stay ? '是' : '', '', note, links[0], links[1], links[2], by]);
      bust_(['visit', 'photos']);
      return { id: id, time: fmt_(now, 'HH:mm') };
    }
    if (b.op === 'out') {
      var x = visitRows_().filter(function (v) { return v.id === b.id; })[0];
      if (!x) throw new Error('找不到這筆來訪，請重新整理');
      var t = fmt_(new Date(), 'HH:mm');
      sh.getRange(x.row, 11).setValue("'" + t);
      bust_(['visit']);
      return { id: x.id, out: t };
    }
    throw new Error('未知的來訪操作');
  } finally { lock.releaseLock(); }
}


// ===== v7.6 簽呈：送出 → 組長、財務會簽（順序不拘，兩邊都簽完）→ 執行長核示 =====
// 所有角色都看得到（住廟輪值除外）；組員、組長、管理者（含秘書）可以送；會簽「同意」或「有意見」都會送到執行長，由執行長決定
var SIGN_COLS = 25;
var SIGN_ROLES = ['組員', '組長', '管理者'];
var SIGN_OPEN = ['會簽中', '待核示'];
function signRows_() {
  return cache_(CK.sign, function () {
    var sh = sheet_('sign'), n = sh.getLastRow() - 1;
    if (n < 1) return [];
    var st = Math.max(2, sh.getLastRow() - 300);
    return sh.getRange(st, 1, sh.getLastRow() - st + 1, SIGN_COLS).getDisplayValues().map(function (r, i) {
      return { row: st + i, id: r[0], created: r[1], by: r[2], subject: r[3], body: r[4], plan: r[5], est: num_(r[6]), ent: r[7], due: normDate_(r[8]),
               photos: phs_([r[9], r[10], r[11]]), status: r[12],
               lead: { by: r[13], res: r[14], note: r[15], at: r[16] }, fin: { by: r[17], res: r[18], note: r[19], at: r[20] },
               decBy: r[21], decAt: r[22], decNote: r[23], pr: r[24] };
    }).filter(function (x) { return x.id; });
  });
}
function signNotify_(title, body, roles, names, except) {
  if (!cfg_().nSign) return;
  try {
    var seen = {}, list = devices_(null).filter(function (d) {
      if (seen[d.token] || d.name === except || (roles.indexOf(d.role) < 0 && (names || []).indexOf(d.name) < 0)) return false;
      return (seen[d.token] = true);
    });
    fcm_(list, title, body, 'sign');
  } catch (e) {}
}
// 這個人現在能會簽哪一欄：組長 → lead、財務 → fin（自己送的不能自己會簽）
function signSlot_(me, x) {
  if (x.status !== '會簽中' || x.by === me.name) return '';
  if (me.role === '組長' && !x.lead.res) return 'lead';
  if (me.role === '財務' && me.title !== '出納' && !x.fin.res) return 'fin';   // v7.9 財務會簽由會計簽（出納不簽）
  return '';
}
function signTodo_(me) {
  var rows = signRows_(), open = rows.filter(function (x) { return SIGN_OPEN.indexOf(x.status) >= 0; });
  var t = { open: open.length,
            cosign: open.filter(function (x) { return signSlot_(me, x); }).length,
            decide: me.role === '執行長' ? open.filter(function (x) { return x.status === '待核示'; }).length : 0,
            mine: open.filter(function (x) { return x.by === me.name; }).length };
  if (me.role === '執行長') t.list = open.filter(function (x) { return x.status === '待核示'; }).slice(-3).reverse().map(function (x) { return { subject: x.subject, by: x.by, est: x.est }; });
  return t;
}
function sign_(b) {
  var me = auth_(b.u), op = b.op;
  if (me.role === HELPER_ROLE) throw new Error('住廟輪值帳號不能使用簽呈');
  if (op === 'list') {
    var rows = signRows_().slice(-150).reverse().map(function (x) { var y = {}; for (var k in x) if (k !== 'row') y[k] = x[k]; y.slot = signSlot_(me, x); return y; });
    return { me: { name: me.name, role: me.role }, canAdd: SIGN_ROLES.indexOf(me.role) >= 0, canDecide: me.role === '執行長',
             canPreq: cashCaps_(me).request, ents: ENTITIES, today: day_(0), rows: rows };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = ensureHeader_('sign'), stamp = "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), note = String(b.note || '').trim().slice(0, 500);
    bust_(['sign']);
    if (op === 'add') {
      if (SIGN_ROLES.indexOf(me.role) < 0) throw new Error(me.role + '帳號不能送簽呈');
      var subject = String(b.subject || '').trim().slice(0, 60), body = String(b.body || '').trim().slice(0, 2000), plan = String(b.plan || '').trim().slice(0, 1000);
      if (!subject) throw new Error('請填主旨');
      if (!body) throw new Error('請填說明（事由）');
      var est = b.est === '' || b.est == null ? 0 : Math.round(Number(b.est));
      if (!(est >= 0 && est <= 100000000)) throw new Error('預估金額請填數字');
      var ent = ENTITIES.indexOf(b.ent) >= 0 ? b.ent : '';
      var due = normDate_(b.due) || '';
      if (due && due < day_(0)) throw new Error('期限不能是過去的日期');
      var photos = Array.isArray(b.photos) ? b.photos : [], links = savePhotos_(photos, me.name, '簽呈');
      var id = newId_('S', signRows_());
      // 沒有別的組長（或沒有財務）可以會簽時，那一欄直接標「免」
      var us = users_().filter(function (u) { return u.enabled && u.name !== me.name; });
      var noLead = !us.some(function (u) { return u.role === '組長'; }), noFin = !us.some(function (u) { return u.role === '財務' && u.title !== '出納'; });
      var lead = noLead ? ['', '免', me.role === '組長' ? '申請人是組長' : '沒有組長帳號', stamp] : ['', '', '', ''];
      var fin = noFin ? ['', '免', '沒有財務帳號', stamp] : ['', '', '', ''];
      var status = noLead && noFin ? '待核示' : '會簽中';
      sh.appendRow([id, stamp, me.name, subject, body, plan, est || '', ent, due ? "'" + due : '', links[0], links[1], links[2], status]
                   .concat(lead, fin, ['', '', '', '']));
      bust_(['sign', 'photos']);
      log_(me.name, '送簽呈', subject + (est ? ' ' + money_(est) + ' 元' : ''));
      var t1 = '🗂 簽呈：' + me.name + '「' + subject + '」', b1 = body.slice(0, 80) + (est ? '\n預估 ' + money_(est) + ' 元' : '');
      if (status === '會簽中') signNotify_(t1 + ' 請會簽', b1, [noLead ? '' : '組長', noFin ? '' : '財務'], [], me.name);
      else signNotify_(t1 + ' 待核示', b1, ['執行長'], [], me.name);
      return { id: id, status: status };
    }
    var x = signRows_().filter(function (r) { return r.id === String(b.id || ''); })[0];
    if (!x) throw new Error('找不到這張簽呈，請重新整理');
    if (op === 'cosign') {
      var slot = signSlot_(me, x);
      if (!slot) throw new Error(x.status !== '會簽中' ? '這張簽呈已經是「' + x.status + '」' : x.by === me.name ? '自己送的簽呈不能自己會簽' : '這張簽呈不需要你會簽，或已經會簽過了');
      var res = b.res === '有意見' ? '有意見' : '同意';
      if (res === '有意見' && !note) throw new Error('請填意見');
      sh.getRange(x.row, slot === 'lead' ? 14 : 18, 1, 4).setValues([[me.name, res, note, stamp]]);
      var other = slot === 'lead' ? x.fin : x.lead, done = !!other.res;
      if (done) sh.getRange(x.row, 13).setValue('待核示');
      bust_(['sign']);
      log_(me.name, '會簽', x.subject + '：' + res + (note ? '（' + note + '）' : ''));
      if (done) signNotify_('🗂 簽呈待核示：' + x.by + '「' + x.subject + '」', '組長、財務都會簽了' + (x.est ? '\n預估 ' + money_(x.est) + ' 元' : ''), ['執行長'], [], me.name);
      return { status: done ? '待核示' : '會簽中' };
    }
    if (op === 'decide') {
      if (me.role !== '執行長') throw new Error('只有執行長可以核示');
      if (x.status !== '待核示') throw new Error(x.status === '會簽中' ? '還在會簽中，組長、財務都會簽後才能核示' : '這張簽呈已經是「' + x.status + '」');
      var st = b.res === '退回' ? '退回' : '核准';
      if (st === '退回' && !note) throw new Error('請填退回原因');
      sh.getRange(x.row, 13).setValue(st);
      sh.getRange(x.row, 22, 1, 3).setValues([[me.name, stamp, note]]);
      bust_(['sign']);
      log_(me.name, st === '核准' ? '核准簽呈' : '退回簽呈', x.by + '「' + x.subject + '」' + (note ? '（' + note + '）' : ''));
      var cos = [x.lead.by, x.fin.by].filter(String);
      signNotify_((st === '核准' ? '✅ 簽呈核准：' : '❌ 簽呈退回：') + x.subject, (note ? (st === '核准' ? '核示：' : '原因：') + note : '') + (st === '核准' && x.est ? '\n要花錢的話，在簽呈裡按「依此簽呈開請購」' : ''), [], [x.by].concat(cos), me.name);
      return { status: st };
    }
    if (op === 'withdraw') {
      if (SIGN_OPEN.indexOf(x.status) < 0) throw new Error('這張簽呈已經是「' + x.status + '」，不能撤回');
      if (x.by !== me.name && me.role !== '管理者') throw new Error('只有申請人可以撤回');
      sh.getRange(x.row, 13).setValue('撤回');
      if (note) sh.getRange(x.row, 24).setValue(note);
      bust_(['sign']);
      log_(me.name, '撤回簽呈', x.subject + (note ? '（' + note + '）' : ''));
      return { status: '撤回' };
    }
    throw new Error('未知的簽呈操作');
  } finally { lock.releaseLock(); }
}


// ===== v7.7 請款：請購核准後，在請購單按「請款／記帳」 =====
// 付款方式三選一：零用金（組長付，記支出）、代墊（自己先付，記代墊）、財務直付（變「待付款」，財務付款後按「已付款」）
// 累計請款不能超過核准金額（含追加）；超過要先申請追加核准。可以分次請款，勾「最後一筆」請購才結案（已採購）
function prCheck_(pr, amount) {
  if (pr.more.status === '待核准') throw new Error('「' + pr.item + '」的追加核准還在等執行長，核准後再請款');
  var used = cashData_().prSum[pr.id] || 0;
  if (used + amount > pr.appr) throw new Error('超過核准金額：核准 ' + money_(pr.appr) + ' 元，已請款 ' + money_(used) + ' 元，這筆 ' + money_(amount) + ' 元。請先在請購單按「追加核准」');
  return used;
}
function prLink_(pr, id, final) {
  var ps = sheet_('preq'), ids = String(pr.cash || '').split(/[,，\s]+/).filter(String);
  ids.push(id);
  ps.getRange(pr.row, 17).setValue(ids.join(','));
  if (final) ps.getRange(pr.row, 13).setValue('已採購');
}
// v7.9 固定付款日：下一個付款日（今天剛好是付款日就是今天）
function payDay_(days) {
  if (!days || !days.length) return '';
  var t = day_(0), y = +t.slice(0, 4), m = +t.slice(5, 7), d = +t.slice(8, 10), ds = days.slice().sort(function (a, b) { return a - b; });
  var hit = ds.filter(function (x) { return x >= d; })[0];
  if (!hit) { hit = ds[0]; m++; if (m > 12) { m = 1; y++; } }
  return m + '/' + hit;
}
var CLAIM_TYPE = { '零用金': '支出', '代墊': '代墊', '財務直付': '直付' };
function claimWrite_(b, me, caps, c, sh, stamp, note) {
  var pr = preqRows_().filter(function (x) { return x.id === String(b.pr || ''); })[0];
  if (!pr) throw new Error('找不到請購單，請重新整理');
  if (pr.status !== '已核准') throw new Error('請購單是「' + pr.status + '」，不能請款');
  var method = String(b.method || ''), type = CLAIM_TYPE[method];
  if (!type) throw new Error('請選付款方式');
  if (type === '支出' && !caps.spend) throw new Error('零用金由組長付；自己先付的請選「代墊」');
  if (type === '代墊' && !caps.advance) throw new Error('沒有權限登記代墊');
  if (type === '直付' && !(caps.request || caps.direct)) throw new Error('沒有權限請款');
  var amount = Math.round(Number(b.amount));
  if (!(amount > 0 && amount <= 10000000)) throw new Error('請填實際金額');
  var used = prCheck_(pr, amount);
  if (!b.accepted) throw new Error('請先確認已驗收（貨品、工程確認無誤）再請款');
  var date = type === '直付' ? day_(0) : (normDate_(b.date) || day_(0));
  if (date > day_(0)) throw new Error('日期不能是未來');
  // 從「轉請款」的請購單帶收據照片（v7.7 上線時，把當成請購開的請款單轉過來）
  var from = null, links;
  if (b.from) {
    from = preqRows_().filter(function (x) { return x.id === String(b.from); })[0];
    if (!from || from.status !== '轉請款' || String(from.remark).indexOf(pr.id) < 0) throw new Error('找不到要轉過來的請款單');
    links = phPack_(from.quotes);
  } else links = savePhotos_(Array.isArray(b.photos) ? b.photos : [], me.name, '收據');
  var final = !!b.final, status = type === '支出' ? '待核對' : type === '代墊' ? '待還款' : '待付款';
  var crow = cashRows_();
  dupCheck_(crow, me.name, function (x) { return x.pr === pr.id && x.amount === amount && x.status !== '作廢'; });
  var id = newId_('C', crow);
  sh = ensureHeader_('cash');
  sh.appendRow([id, stamp, "'" + date, type, amount, pr.cat, (note || pr.item).slice(0, 200), me.name, links[0], links[1], links[2], status, '', '', '', '', '', '', '', pr.id, pr.ent, final ? '是' : '', '', '', '', '已驗收（' + me.name + '）', '']);
  prLink_(pr, id, final);
  if (from) { var ps = sheet_('preq'); ps.getRange(from.row, 13).setValue('已轉請款'); ps.getRange(from.row, 17).setValue(id); }
  var left = pr.appr - used - amount;
  log_(me.name, '請款', pr.item + ' ' + money_(amount) + ' 元（' + method + (final ? '，最後一筆' : '') + '）請購 ' + pr.id);
  var t = money_(amount) + ' 元', info = '核准 ' + money_(pr.appr) + '、累計請款 ' + money_(used + amount) + (final ? '（結案）' : '');
  if (type === '直付') cashNotify_('💳 待付款：' + pr.item + ' ' + t + '（' + pr.ent + '）', me.name + ' 請款・' + info + '\n預定付款日 ' + payDay_(c.payDays) + '（可以馬上付）' + (links[0] ? '' : '\n還沒有收據'), [], finNames_('出納'));
  else cashNotify_('🧾 ' + me.name + ' ' + type + ' ' + t + '（' + pr.ent + '）', pr.item + '・' + info + (links[0] ? '' : '（沒有收據照片）'), ['管理者'], finNames_('會計'));
  return { id: id, status: status, left: left };
}


// ===== v7.8 出勤紀錄、補登 =====
// 簽到退紀錄第 11–14 欄：原因｜狀態（已撤銷＝不算）｜補登編號｜離開時間（補出勤用）
// 類型「補出勤」：只算出勤天數、不算時數；時間、離開時間只是參考
var FIX_KINDS = ['補簽到', '補簽退', '補出勤', '更正簽到', '更正簽退'];   // v7.9 更正：原本的紀錄標「已更正」（不刪），寫一筆新的時間
var ATT_FULL = ['組長', '管理者', '執行長', '財務'];   // 看得到全組簽到退時間；其他人只看得到自己的時間和大家的排班
function secOf_(t) {
  var m = String(t || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  var hh = +m[1];
  if (/下午|PM/i.test(t) && hh < 12) hh += 12;
  if (/上午|AM/i.test(t) && hh === 12) hh = 0;
  return hh * 3600 + (+m[2]) * 60 + (+(m[3] || 0));
}
function clockAll_(from, to) {
  var ck = sheet_('clock'), n = ck.getLastRow() - 1, out = [];
  if (n < 1) return out;
  ck.getRange(2, 1, n, 14).getDisplayValues().forEach(function (r, i) {
    var d = normDate_(r[0]);
    if (!d || !r[2] || /^已(撤銷|更正)/.test(r[11]) || (from && d < from) || (to && d > to)) return;
    out.push({ row: i + 2, date: d, time: r[1], sec: secOf_(r[1]), name: r[2], type: r[3], mark: r[4], reason: r[10], fixId: r[12], leave: r[13] });
  });
  return out;
}
// 每人每天：in（第一次簽到）、out（最後一次簽退）、day（有補出勤）、fix（有補登）、outside（有範圍外的簽到退）
function attDays_(rows) {
  var days = {};
  rows.forEach(function (r) {
    var k = r.date + '|' + r.name, x = days[k] || (days[k] = { date: r.date, name: r.name, in: null, out: null, day: false, fix: false, outside: false, dayIn: '', dayOut: '', reasons: [] });
    if (/補登/.test(r.mark) || r.fixId) { x.fix = true; if (r.reason && x.reasons.indexOf(r.reason) < 0) x.reasons.push(r.reason); }
    if (r.mark === '否') x.outside = true;
    if (r.type === '補出勤') { x.day = true; x.dayIn = hhmm_(r.time) || ''; x.dayOut = hhmm_(r.leave) || ''; return; }
    if (r.sec === null) return;
    if (r.type === '簽到' && (x.in === null || r.sec < x.in)) x.in = r.sec;
    if (r.type === '簽退' && (x.out === null || r.sec > x.out)) x.out = r.sec;
  });
  return days;
}
function hm_(sec) { if (sec === null) return ''; var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
function fixRows_() {
  var sh = sheet_('fix'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 14).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], created: r[1], by: r[2], who: r[3], kind: r[4], dates: splitList_(r[5]), time: r[6], leave: r[7], reason: r[8], status: r[9], apprBy: r[10], apprAt: r[11], note: r[12], n: r[13] };
  }).filter(function (x) { return x.id; });
}
function fixMark_(me) { return me.role === '管理者' ? (me.title || '管理者') + '補登' : '組長補登'; }
function fixCanApprove_(me, who) { return me.role === '管理者' || (me.role === '組長' && who !== me.name); }
// 檢查這幾天能不能補（同一天已經有同樣的紀錄就擋）
function fixCheck_(who, kind, dates) {
  var have = attDays_(clockAll_(dates[0], dates[dates.length - 1])), bad = [];
  dates.forEach(function (d) {
    var x = have[d + '|' + who];
    if (!x) return;
    if ((kind === '補簽到' && x.in !== null) || (kind === '補簽退' && x.out !== null) || (kind === '補出勤' && (x.in !== null || x.day))) bad.push(d.slice(5).replace('-', '/'));
  });
  if (/^更正/.test(kind)) {   // 更正：那天要本來就有簽到（或簽退）才能改
    var none = dates.filter(function (d) { var x = have[d + '|' + who]; return !x || (kind === '更正簽到' ? x.in === null : x.out === null); });
    if (none.length) throw new Error(who + ' 這幾天沒有' + kind.slice(2) + '紀錄，請用「補' + kind.slice(2) + '」：' + none.map(function (d) { return d.slice(5).replace('-', '/'); }).join('、'));
    return;
  }
  if (bad.length) throw new Error(who + ' 這幾天已經有' + (kind === '補簽退' ? '簽退' : '出勤') + '紀錄：' + bad.join('、') + '（不用再補）');
}
function fixWrite_(f, mark) {
  var sh = ensureHeader_('clock'), now = new Date(), rows = [];
  if (/^更正/.test(f.kind)) {   // 原本那天、同類型的紀錄標「已更正:編號」，撤銷時可以還原
    var t0 = f.kind.slice(2), n0 = sh.getLastRow() - 1;
    if (n0 > 0) sh.getRange(2, 1, n0, 12).getDisplayValues().forEach(function (r, i) {
      if (f.dates.indexOf(normDate_(r[0])) >= 0 && r[2] === f.who && r[3] === t0 && !/^已(撤銷|更正)/.test(r[11])) sh.getRange(i + 2, 12).setValue('已更正:' + f.id);
    });
  }
  f.dates.forEach(function (d) {
    var type = /簽到$/.test(f.kind) ? '簽到' : /簽退$/.test(f.kind) ? '簽退' : '補出勤';
    rows.push(["'" + d, f.time ? "'" + f.time + ':00' : '', f.who, type, mark, '', '', '', '', now, f.reason, '', f.id, f.leave ? "'" + f.leave : '']);
  });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 14).setValues(rows);
  bust_(['clock']);
  return rows.length;
}
function att_(b) {
  var me = auth_(b.u), op = b.op;
  if (me.role === HELPER_ROLE) throw new Error('住廟輪值帳號沒有出勤紀錄');
  var staff = users_().filter(function (u) { return listed_(u) && (u.role === '組員' || u.role === '組長'); }).map(function (u) { return u.name; });
  var full = ATT_FULL.indexOf(me.role) >= 0, approver = me.role === '組長' || me.role === '管理者';
  if (op === 'month') {
    var mon = /^\d{4}-\d{2}$/.test(String(b.month)) ? String(b.month) : day_(0).slice(0, 7);
    var from = mon + '-01', to = mon + '-31', today = day_(0);
    var shifts = readShifts_(from, to), days = attDays_(clockAll_(from, to)), stays = [];
    var ss = sheet_('stay'), ns = ss.getLastRow() - 1;
    if (ns > 0) ss.getRange(2, 1, ns, 7).getDisplayValues().forEach(function (r) {
      var d = normDate_(r[0]);
      if (d && d >= from && d <= to) stays.push({ date: d, time: hhmm_(r[1]), by: r[2], area: r[3], name: r[4], duty: r[6] });
    });
    var people = full ? staff : [me.name], sums = {}, rec = [];
    people.forEach(function (n) { sums[n] = { name: n, shift: 0, att: 0, hours: 0, miss: 0, fix: 0, absent: 0 }; });
    var shiftBy = {};
    shifts.forEach(function (s) { shiftBy[s.date + '|' + s.name] = s; if (sums[s.name]) sums[s.name].shift++; });
    Object.keys(days).forEach(function (k) {
      var x = days[k];
      if (!sums[x.name]) return;
      var c = sums[x.name], h = 0;
      if (x.in !== null || x.day) c.att++;
      if (x.in !== null && x.out !== null && x.out > x.in) { h = (x.out - x.in) / 3600; c.hours += h; } else if (x.in !== null && x.date < today) c.miss++;
      if (x.fix) c.fix++;
      rec.push({ date: x.date, name: x.name, in: hm_(x.in), out: hm_(x.out), hours: Math.round(h * 10) / 10, day: x.day, dayIn: x.dayIn, dayOut: x.dayOut, fix: x.fix, outside: x.outside, reasons: x.reasons.join('；'), shift: !!shiftBy[x.date + '|' + x.name] });
    });
    shifts.forEach(function (s) { if (sums[s.name] && s.date < today && !days[s.date + '|' + s.name]) { sums[s.name].absent++; rec.push({ date: s.date, name: s.name, absent: true, shift: true }); } });
    Object.keys(sums).forEach(function (n) { sums[n].hours = Math.round(sums[n].hours * 10) / 10; });
    var fixes = fixRows_().filter(function (f) { return f.dates.some(function (d) { return d >= from && d <= to; }) || (f.status === '待核准' && approver); })
      .filter(function (f) { return full || f.who === me.name || f.by === me.name; })
      .map(function (f) { var y = {}; for (var k2 in f) if (k2 !== 'row') y[k2] = f[k2]; y.canOk = f.status === '待核准' && fixCanApprove_(me, f.who); y.canUndo = f.status === '已核准' && fixCanApprove_(me, f.who); y.canCancel = f.status === '待核准' && f.by === me.name; return y; }).reverse();
    return { month: mon, today: today, me: { name: me.name, role: me.role }, full: full, approver: approver, canExport: me.role === '管理者' || me.role === '財務',
             staff: approver ? staff : [me.name],
             shifts: shifts.map(function (s) { return { date: s.date, name: s.name, start: s.start, end: s.end }; }),
             rec: rec.sort(function (a, b2) { return (a.date + a.name).localeCompare(b2.date + b2.name); }), sums: people.map(function (n) { return sums[n]; }), stays: stays, fixes: fixes };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = ensureHeader_('fix'), stamp = "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), note = String(b.note || '').trim().slice(0, 200);
    if (op === 'fix') {
      var who = String(b.who || me.name), kind = String(b.kind || '');
      if (staff.indexOf(who) < 0) throw new Error('請選擇組員');
      if (!approver && who !== me.name) throw new Error('只能申請自己的補登');
      if (me.role !== '組員' && me.role !== '組長' && me.role !== '管理者') throw new Error('沒有權限補登');
      if (FIX_KINDS.indexOf(kind) < 0) throw new Error('請選補登種類');
      var dates = (Array.isArray(b.dates) ? b.dates : []).map(normDate_).filter(String).sort();
      dates = dates.filter(function (d, i) { return dates.indexOf(d) === i; });
      if (!dates.length) throw new Error('請選日期');
      if (dates.length > 31) throw new Error('一次最多補 31 天');
      if (dates[dates.length - 1] > day_(0)) throw new Error('不能補未來的日期');
      if (dates[0] < day_(-120)) throw new Error('只能補 120 天內的日期');
      var time = hhmmIn_(b.time) || '', leave = hhmmIn_(b.leave) || '';
      if (kind !== '補出勤' && !time) throw new Error('請填時間');
      var reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason) throw new Error('請填原因');
      fixCheck_(who, kind, dates);
      var direct = fixCanApprove_(me, who);
      var id = newId_('F', fixRows_()), f = { id: id, who: who, kind: kind, dates: dates, time: time, leave: leave, reason: reason };
      var cnt = direct ? fixWrite_(f, fixMark_(me)) : 0;
      sh.appendRow([id, stamp, me.name, who, kind, dates.join(','), time, leave, reason, direct ? '已核准' : '待核准', direct ? me.name : '', direct ? stamp : '', '', cnt || '']);
      log_(me.name, direct ? '補登' : '申請補登', who + ' ' + kind + ' ' + dates.join(',') + (time ? ' ' + time : '') + '（' + reason + '）');
      if (!direct) notifyTo_(cfg_().nFix, '🕘 補登申請：' + who + ' ' + kind + ' ' + dates.length + ' 天', dates.map(function (d) { return d.slice(5).replace('-', '/'); }).join('、') + '\n原因：' + reason,
                             ['管理者'], users_().filter(function (u) { return u.enabled && u.role === '組長' && u.name !== who; }).map(function (u) { return u.name; }));
      return { id: id, status: direct ? '已核准' : '待核准', n: cnt };
    }
    var x = fixRows_().filter(function (r) { return r.id === String(b.id || ''); })[0];
    if (!x) throw new Error('找不到這筆補登，請重新整理');
    if (op === 'fixok' || op === 'fixno') {
      if (x.status !== '待核准') throw new Error('這筆已經是「' + x.status + '」');
      if (!fixCanApprove_(me, x.who)) throw new Error(x.who === me.name ? '自己的補登要由其他組長或管理者核准' : '只有組長、管理者可以核准補登');
      if (op === 'fixno' && !note) throw new Error('請填退回原因');
      var n2 = 0;
      if (op === 'fixok') { fixCheck_(x.who, x.kind, x.dates); n2 = fixWrite_(x, fixMark_(me)); }
      sh.getRange(x.row, 10, 1, 5).setValues([[op === 'fixok' ? '已核准' : '退回', me.name, stamp, note, n2 || '']]);
      log_(me.name, op === 'fixok' ? '核准補登' : '退回補登', x.who + ' ' + x.kind + ' ' + x.dates.join(',') + (note ? '（' + note + '）' : ''));
      notifyTo_(cfg_().nFix, (op === 'fixok' ? '✅ 補登已核准：' : '❌ 補登退回：') + x.kind + ' ' + x.dates.length + ' 天', op === 'fixok' ? '已算進出勤紀錄' : '原因：' + note, [], [x.by, x.who]);
      return { status: op === 'fixok' ? '已核准' : '退回' };
    }
    if (op === 'fixundo') {
      if (x.status !== '已核准') throw new Error('只有已核准的補登可以撤銷');
      if (!fixCanApprove_(me, x.who)) throw new Error('只有組長、管理者可以撤銷補登');
      if (!note) throw new Error('請填撤銷原因');
      var ck = sheet_('clock'), nn = ck.getLastRow() - 1, k = 0;
      if (nn > 0) ck.getRange(2, 12, nn, 2).getDisplayValues().forEach(function (r, i) {
        if (r[1] === x.id) { ck.getRange(i + 2, 12).setValue('已撤銷'); k++; }
        else if (r[0] === '已更正:' + x.id) ck.getRange(i + 2, 12).setValue('');   // v7.9 撤銷更正：原本的時間恢復
      });
      sh.getRange(x.row, 10).setValue('已撤銷');
      sh.getRange(x.row, 13).setValue('撤銷：' + note + '（' + me.name + ' ' + String(stamp).slice(1) + '）');
      bust_(['clock']);
      log_(me.name, '撤銷補登', x.who + ' ' + x.kind + ' ' + x.dates.join(',') + '（' + note + '）');
      return { status: '已撤銷', n: k };
    }
    if (op === 'fixcancel') {
      if (x.status !== '待核准' || x.by !== me.name) throw new Error('只能撤回自己還沒核准的申請');
      sh.getRange(x.row, 10).setValue('撤回');
      log_(me.name, '撤回補登申請', x.kind + ' ' + x.dates.join(','));
      return { status: '撤回' };
    }
    throw new Error('未知的操作');
  } finally { lock.releaseLock(); }
}

// ===== v7.9 收入（現場）=====
// 組員、組長登記現場收到的錢 → 會計在天人橋開收據、把號碼填回來（現場可以照號碼寫紙本收據）
// → 現金由出納點收 → 不定期存銀行（可以多筆一起存，附存款單）→ 會計核對
// 匯款進來的不用點收、存入，開完收據就等會計核對。功德箱等「要見證」的項目，要另一個人按「見證確認」
// 收入轉入零用金：出納、會計、執行長都同意才寫一筆「撥入」；只能補到額度為止，德化宮→德化宮、德筠書院→基金會
var INC_COLS = 37;
var INC_ENT = { '德化宮': '德化宮', '德筠書院': '基金會' };   // 收入帳戶 → 零用金主體
var INC_SEED = [
  ['德化宮', '功德箱', '', '是', '是', '是', '開箱點算，兩人見證'],
  ['德化宮', '德化基金', '', '是', '', '是', '各壇月收'],
  ['德化宮', '生命禮儀', '祖師祠入塔,花圈奠儀', '是', '', '是', '祖師祠、塔位維運、臨終關懷'],
  ['德化宮', '伙食回饋', '', '是', '', '是', '來訪、住宿的用餐回饋'],
  ['德化宮', '其他', '', '否', '', '是', '例如在場賣農產品；說明必填；不開捐款收據'],
  ['德筠書院', '一般／隨喜功德', '', '是', '', '是', '道親隨喜'],
  ['德筠書院', '建廟', '', '是', '', '是', '指定建廟'],
  ['德筠書院', '印善書', '', '是', '', '是', '指定印善書（內部印製）'],
  ['德筠書院', '助班／助道', '', '是', '', '是', '班程期間收的助班費'],
  ['德筠書院', '指定專款', '緬甸道務基金,尼泊爾道務基金,金門道務基金,社育基金', '是', '', '是', '指定助辦']
];
function incItems_() {
  return cache_(CK.incItems, function () {
    var sh = sheet_('incItems');
    if (sh.getLastRow() < 2) sh.getRange(2, 1, INC_SEED.length, 7).setValues(INC_SEED);
    return sh.getRange(2, 1, sh.getLastRow() - 1, 7).getDisplayValues().filter(function (r) { return r[0] && r[1] && r[5] !== '否'; }).map(function (r) {
      return { acct: r[0].trim(), item: r[1].trim(), subs: splitList_(r[2]), receipt: r[3] !== '否', witness: r[4] === '是', note: r[6] };
    });
  });
}
function incItemOf_(acct, item) { return incItems_().filter(function (x) { return x.acct === acct && x.item === item; })[0]; }
function incRows_() {
  var sh = sheet_('inc'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, INC_COLS).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], created: r[1], date: normDate_(r[2]), acct: r[3], item: r[4], sub: r[5], amount: num_(r[6]), method: r[7],
             donor: r[8], contact: r[9], area: r[10], note: r[11], photos: phs_([r[12], r[13], r[14]]), by: r[15], status: r[16],
             rno: r[17], rnoBy: r[18], rnoAt: r[19], witBy: r[20], witAt: r[21], colBy: r[22], colAt: r[23], depBy: r[24], depAt: r[25], depSlip: phs_([r[26]]),
             chkBy: r[27], chkAt: r[28], trAmt: num_(r[29]), trStatus: r[30], trBy: r[31], trCashier: r[32], trAcct: r[33], trCeo: r[34], trCash: r[35], remark: r[36] };
  }).filter(function (x) { return x.id; });
}
function incData_() { return cache_(CK.inc, function () { return incRows_().slice(-400); }); }
// 這筆還缺什麼（依序）：見證 → 收據號碼 → 點收 → 存入 → 核對
function incNeed_(x) {
  var it = incItemOf_(x.acct, x.item) || { receipt: true, witness: false }, cash = x.method !== '匯款', left = x.amount - (x.trStatus === '已轉入' ? x.trAmt : 0);
  return {
    wit: it.witness && !x.witBy, rc: it.receipt && !x.rno, col: cash && !x.colBy,
    dep: cash && !!x.colBy && !x.depBy && left > 0 && x.trStatus !== '待核准', left: left, receipt: it.receipt
  };
}
function incStage_(x) {
  if (x.status === '作廢') return '作廢';
  if (x.chkBy) return '已核對';
  var n = incNeed_(x);
  if (n.wit) return '待見證';
  if (n.col) return '待點收';
  if (n.rc) return '待開收據';
  if (x.trStatus === '待核准') return '轉入核准中';
  if (n.dep) return '待存入';
  return '待核對';
}
function incSetStage_(x) { sheet_('inc').getRange(x.row, 17).setValue(incStage_(x)); }
function incList_(me, caps, c) {
  try {
    var rows = incData_().slice().reverse();
    if (!caps.all) rows = rows.filter(function (x) { return x.by === me.name || (x.status !== '作廢' && incNeed_(x).wit); });   // 組員也看得到要見證的
    return { items: incItems_(), areas: c.incAreas, ents: INC_ENT, can: { add: caps.income, rc: caps.check, col: caps.direct, chk: caps.check, ceo: caps.approve },
             rows: rows.map(function (x) { var y = {}; for (var k in x) if (k !== 'row') y[k] = x[k]; y.need = incNeed_(x); y.stage = incStage_(x); return y; }) };
  } catch (e) { return { items: [], areas: [], rows: [], can: {}, err: e.message }; }
}
function incNotify_(title, body, names, roles) { notifyTo_(cfg_().nInc, title, body, roles || [], names); }
function incWrite_(b, me, caps, c, stamp) {
  var op = b.op, note = String(b.note || '').trim().slice(0, 200), sh = ensureHeader_('inc');
  if (op === 'iadd') {
    if (!caps.income) throw new Error('組員、組長可以登記收入');
    var acct = String(b.acct || ''), item = String(b.item || ''), it = incItemOf_(acct, item);
    if (!it) throw new Error('請選收入項目');
    var sub = String(b.sub || '').trim().slice(0, 40);
    if (it.subs.length && it.subs.indexOf(sub) < 0) throw new Error('請選「' + item + '」的細項');
    var amount = Math.round(Number(b.amount));
    if (!(amount > 0 && amount <= 100000000)) throw new Error('請填金額');
    var method = b.method === '匯款' ? '匯款' : '現金';
    var date = normDate_(b.date) || day_(0);
    if (date > day_(0)) throw new Error('日期不能是未來');
    var donor = String(b.donor || '').trim().slice(0, 40), contact = String(b.contact || '').trim().slice(0, 60);
    var area = c.incAreas.indexOf(b.area) >= 0 ? b.area : '';
    if (!it.receipt && !note) throw new Error('「' + item + '」請寫說明（例如賣了什麼）');
    if (it.receipt && !donor) throw new Error('請填捐款人（不想具名可以寫「善心人士」）');
    var rows = incRows_();
    dupCheck_(rows, me.name, function (x) { return x.item === item && x.amount === amount && x.donor === donor && x.status !== '作廢'; });
    var id = newId_('I', rows), links = savePhotos_(Array.isArray(b.photos) ? b.photos : [], me.name, '收入');
    var x = { acct: acct, item: item, amount: amount, method: method, status: '' };
    var st = it.witness ? '待見證' : method === '現金' ? '待點收' : it.receipt ? '待開收據' : '待核對';
    var r = [id, stamp, "'" + date, acct, item, sub, amount, method, donor, contact, area, note, links[0], links[1], links[2], me.name, st];
    while (r.length < INC_COLS) r.push('');
    sh.appendRow(r);
    log_(me.name, '登記收入', acct + ' ' + item + (sub ? '（' + sub + '）' : '') + ' ' + money_(amount) + ' 元・' + method + (donor ? '・' + donor : ''));
    var t = acct + '｜' + item + ' ' + money_(amount) + ' 元（' + method + '）';
    if (it.receipt) incNotify_('🧾 請開收據：' + t, me.name + ' 登記' + (donor ? '・捐款人 ' + donor : '') + (contact ? '・' + contact : ''), finNames_('會計'));
    if (method === '現金' && !it.witness) incNotify_('💵 待點收：' + t, me.name + ' 登記', finNames_('出納'));
    if (it.witness) incNotify_('👀 請見證：' + t, me.name + ' 登記，要另一個人按「見證確認」', [], ['組長', '管理者']);
    return { id: id, status: st };
  }
  var x = incRows_().filter(function (r) { return r.id === String(b.id || ''); })[0];
  if (!x && op !== 'idep') throw new Error('找不到這筆收入，請重新整理');
  if (x && x.status === '作廢') throw new Error('這筆已作廢');
  var t2 = x ? x.acct + '｜' + x.item + ' ' + money_(x.amount) + ' 元' : '';
  if (op === 'iwit') {
    if (!caps.income) throw new Error('組員、組長可以見證');
    if (x.by === me.name) throw new Error('見證要由登記以外的另一個人');
    if (x.witBy) throw new Error('已經由 ' + x.witBy + ' 見證過了');
    sh.getRange(x.row, 21, 1, 2).setValues([[me.name, stamp]]);
    x.witBy = me.name; incSetStage_(x);
    log_(me.name, '見證收入', t2 + '（登記：' + x.by + '）');
    if (x.method === '現金') incNotify_('💵 待點收：' + t2, x.by + ' 登記、' + me.name + ' 見證', finNames_('出納'));
    return { status: incStage_(x) };
  }
  if (op === 'irno') {
    if (!caps.check) throw new Error('只有會計可以填收據號碼');
    var rno = String(b.rno || '').trim().slice(0, 40);
    if (!rno) throw new Error('請填收據號碼（天人橋）');
    var dup = incRows_().filter(function (r) { return r.id !== x.id && r.status !== '作廢' && r.rno === rno; })[0];
    if (dup) throw new Error('收據號碼 ' + rno + ' 已經用在 ' + dup.id + '（' + dup.item + ' ' + money_(dup.amount) + '）');
    sh.getRange(x.row, 18, 1, 3).setValues([[rno, me.name, stamp]]);
    log_(me.name, x.rno ? '改收據號碼' : '填收據號碼', t2 + '：' + (x.rno ? x.rno + ' → ' : '') + rno);
    x.rno = rno; incSetStage_(x);
    incNotify_('🧾 收據號碼 ' + rno, t2 + (x.donor ? '・' + x.donor : '') + '\n現場可以照這個號碼寫紙本收據', [x.by]);
    return { status: incStage_(x), rno: rno };
  }
  if (op === 'icol') {
    if (!caps.direct) throw new Error('只有出納可以點收');
    var n0 = incNeed_(x);
    if (x.method === '匯款') throw new Error('匯款不用點收');
    if (n0.wit) throw new Error('要先有人見證');
    if (x.colBy) throw new Error('已經由 ' + x.colBy + ' 點收');
    if (x.by === me.name) throw new Error('自己登記的，要由另一個人點收');
    sh.getRange(x.row, 23, 1, 2).setValues([[me.name, stamp]]);
    if (note) sh.getRange(x.row, 37).setValue(note);
    x.colBy = me.name; incSetStage_(x);
    log_(me.name, '點收收入', t2 + (note ? '（' + note + '）' : ''));
    return { status: incStage_(x) };
  }
  if (op === 'idep') {
    if (!caps.direct) throw new Error('只有出納可以登記存入');
    var ids = Array.isArray(b.ids) ? b.ids.map(String) : [], all = incRows_();
    var list = all.filter(function (r) { return ids.indexOf(r.id) >= 0; });
    if (!list.length) throw new Error('請勾選要存入的收入');
    var slips = Array.isArray(b.photos) ? b.photos : [];
    if (!slips.length) throw new Error('請拍存款單');
    var bad = list.filter(function (r) { return r.status === '作廢' || !incNeed_(r).dep; });
    if (bad.length) throw new Error(bad.map(function (r) { return r.item + ' ' + money_(r.amount); }).join('、') + ' 不能存入（還沒點收、已存入或轉入核准中）');
    var ents = {}; list.forEach(function (r) { ents[r.acct] = 1; });
    if (Object.keys(ents).length > 1) throw new Error('德化宮、德筠書院要分開存（不同帳戶）');
    var dl = savePhotos_(slips, me.name, '存款單').filter(String).join('\n'), tot = 0, dd = normDate_(b.date) || day_(0);
    list.forEach(function (r) { sh.getRange(r.row, 25, 1, 3).setValues([[me.name, "'" + dd, dl]]); r.depBy = me.name; incSetStage_(r); tot += incNeed_(r).left; });
    log_(me.name, '收入存入', Object.keys(ents)[0] + ' ' + list.length + ' 筆 ' + money_(tot) + ' 元' + (note ? '（' + note + '）' : ''));
    incNotify_('🏦 已存入 ' + Object.keys(ents)[0] + ' ' + money_(tot) + ' 元', list.length + ' 筆，請核對', finNames_('會計'));
    return { n: list.length, total: tot };
  }
  if (op === 'ichk') {
    if (!caps.check) throw new Error('只有會計可以核對');
    if (x.chkBy) throw new Error('已經核對過了');
    var n1 = incNeed_(x), st1 = incStage_(x);
    if (st1 !== '待核對') throw new Error('還不能核對：目前是「' + st1 + '」');
    if ([x.colBy, x.depBy].indexOf(me.name) >= 0) throw new Error('你點收或存入的，要由另一個人核對');
    sh.getRange(x.row, 28, 1, 2).setValues([[me.name, stamp]]);
    if (note) sh.getRange(x.row, 37).setValue(note);
    x.chkBy = me.name; incSetStage_(x);
    log_(me.name, '核對收入', t2 + (n1.receipt ? '・收據 ' + x.rno : ''));
    return { status: '已核對' };
  }
  if (op === 'itr') {
    if (!(caps.repay || caps.direct)) throw new Error('組長或出納可以申請轉入零用金');
    var ent = INC_ENT[x.acct];
    if (!ent) throw new Error('這個帳戶沒有對應的零用金');
    if (x.method !== '現金' || !x.colBy || x.depBy) throw new Error('只有已點收、還沒存銀行的現金可以轉入零用金');
    if (x.trStatus === '待核准' || x.trStatus === '已轉入') throw new Error('這筆已經' + (x.trStatus === '已轉入' ? '轉入過了' : '在核准中'));
    var amt = Math.round(Number(b.amount)), gap = c.cashQuota[ent] - (cashData_().bal[ent] || 0);
    if (!(amt > 0 && amt <= x.amount)) throw new Error('轉入金額要在 1～' + money_(x.amount) + ' 元之間');
    if (amt > gap) throw new Error(ent + '零用金只差 ' + money_(Math.max(0, gap)) + ' 元到額度，最多只能轉這麼多；其他請存銀行');
    if (!note) throw new Error('請寫原因（例如零用金不夠、急用）');
    sh.getRange(x.row, 30, 1, 6).setValues([[amt, '待核准', me.name + '：' + note, '', '', '']]);
    x.trStatus = '待核准'; incSetStage_(x);
    log_(me.name, '申請收入轉入零用金', t2 + ' → ' + ent + '零用金 ' + money_(amt) + ' 元（' + note + '）');
    incNotify_('🔁 收入轉入零用金待核准', t2 + ' → ' + ent + '零用金 ' + money_(amt) + ' 元\n' + me.name + '：' + note + '\n要出納、會計、執行長都同意', finNames_('出納').concat(finNames_('會計')), ['執行長']);
    return { status: '待核准' };
  }
  if (op === 'itok' || op === 'itno') {
    if (x.trStatus !== '待核准') throw new Error('這筆沒有待核准的轉入');
    var slots = [['出納', 33, x.trCashier, caps.direct], ['會計', 34, x.trAcct, caps.check], ['執行長', 35, x.trCeo, caps.approve]];
    var signed = slots.some(function (s0) { return s0[2] && s0[2].split('（')[0] === me.name; });
    if (signed) throw new Error('你已經簽過這筆了（一個人只能簽一欄）');
    var slot = slots.filter(function (s0) { return s0[3] && !s0[2]; })[0];
    if (!slot) throw new Error('沒有你可以簽的欄位（出納、會計、執行長）');
    if (op === 'itno') {
      if (!note) throw new Error('請填不同意的原因');
      sh.getRange(x.row, slot[1]).setValue(me.name + '（不同意：' + note + '）');
      sh.getRange(x.row, 31).setValue('退回');
      x.trStatus = '退回'; incSetStage_(x);
      log_(me.name, '退回收入轉入', t2 + '（' + note + '）');
      incNotify_('❌ 收入轉入零用金退回', t2 + '\n' + me.name + '（' + slot[0] + '）：' + note, [x.trBy.split('：')[0]]);
      return { status: '退回' };
    }
    var last = slots.filter(function (s0) { return !s0[2]; }).length === 1;
    var ent2 = INC_ENT[x.acct], gap2 = c.cashQuota[ent2] - (cashData_().bal[ent2] || 0);
    if (last && x.trAmt > gap2) throw new Error(ent2 + '零用金現在只差 ' + money_(Math.max(0, gap2)) + ' 元到額度，請按「不同意」退回後重新申請');
    sh.getRange(x.row, slot[1]).setValue(me.name + '（' + String(stamp).slice(1) + '）');
    slot[2] = me.name;
    if (last) {
      var cs = ensureHeader_('cash'), cid = newId_('C', cashRows_());
      var cr = [cid, stamp, "'" + day_(0), '撥入', x.trAmt, '', '由收入 ' + x.id + '（' + x.item + '）轉入', me.name, '', '', '', '已入帳', '', '', '', '', '', '', '核准：' + [x.trCashier, x.trAcct, x.trCeo, me.name].filter(String).join('、'), '', ent2];
      while (cr.length < CASH_COLS) cr.push('');
      cs.appendRow(cr);
      sh.getRange(x.row, 31).setValue('已轉入'); sh.getRange(x.row, 36).setValue(cid);
      x.trStatus = '已轉入'; incSetStage_(x);
      log_(me.name, '收入轉入零用金', t2 + ' → ' + ent2 + ' ' + money_(x.trAmt) + ' 元（' + cid + '）');
      incNotify_('💰 已轉入' + ent2 + '零用金 ' + money_(x.trAmt) + ' 元', '來源：' + t2 + '；出納、會計、執行長都已同意', [x.trBy.split('：')[0]].concat(finNames_('出納')), ['組長']);
      return { status: '已轉入', cash: cid };
    }
    log_(me.name, '同意收入轉入（' + slot[0] + '）', t2);
    return { status: '待核准', slot: slot[0] };
  }
  if (op === 'ivoid') {
    var own = x.by === me.name && !x.colBy && !x.rno, adm2 = me.role === '管理者' && !x.chkBy;
    if (!own && !adm2) throw new Error(x.rno || x.colBy ? '已開收據或已點收的，請管理者作廢' : '只有登記的人可以作廢');
    if (!note) throw new Error('請填作廢原因');
    sh.getRange(x.row, 17).setValue('作廢'); sh.getRange(x.row, 37).setValue('作廢：' + note);
    log_(me.name, '作廢收入', t2 + '（' + note + '）');
    if (x.rno) incNotify_('⚠️ 收入作廢（已開收據 ' + x.rno + '）', t2 + '\n' + me.name + '：' + note + '\n請在天人橋作廢這張收據', finNames_('會計'));
    return { status: '作廢' };
  }
  throw new Error('未知的收入操作');
}
