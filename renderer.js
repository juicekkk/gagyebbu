// ---------- 폰 브라우저 디버깅: 오류를 맥 쪽 로그로 보낸다 ----------
// 맥에서 띄운 로컬 서버(http)로 열었을 때만. Electron 창이나 GitHub Pages(https)에서는 동작 안 함
if (!window.gagyebbu && location.protocol === 'http:') {
  const sendLog = (payload) => {
    try {
      fetch('/__log', { method: 'POST', body: JSON.stringify(payload) });
    } catch (_) {
      // 로그 전송 실패는 무시
    }
  };
  window.addEventListener('error', (e) => {
    sendLog({ type: 'error', message: e.message, source: e.filename, line: e.lineno, col: e.colno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    sendLog({ type: 'rejection', message: String(e.reason && (e.reason.stack || e.reason)) });
  });
  window.addEventListener('load', () => {
    sendLog({ type: 'loaded', width: window.innerWidth, height: window.innerHeight, ua: navigator.userAgent });
  });
}

// ---------- 기기 사이즈 선택 (툴바) ----------
const select = document.getElementById('device');
const info = document.getElementById('info');

function buildOptions({ devices, freeId }) {
  const groups = {};
  for (const device of devices) {
    (groups[device.group] ??= []).push(device);
  }

  for (const [label, items] of Object.entries(groups)) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const device of items) {
      group.append(new Option(`${device.name}  ${device.width} × ${device.height}`, device.id));
    }
    select.append(group);
  }

  const etc = document.createElement('optgroup');
  etc.label = '기타';
  etc.append(new Option('자유 크기 (리사이즈 가능)', freeId));
  select.append(etc);
}

function showInfo(result) {
  info.textContent = result.free ? '자유 크기' : `${result.width} × ${result.height}`;
}

async function choose(id) {
  const result = await window.gagyebbu.selectDevice(id);
  showInfo(result);
}

// ---------- 화면 전환 ----------
const screenEl = document.getElementById('screen');
const tabs = document.querySelectorAll('.tab');
const views = document.querySelectorAll('.view');
const overlays = document.querySelectorAll('.overlay');

let currentTab = 'home';
const stack = []; // 열려 있는 상세 화면 id 목록

function renderScreen() {
  const top = stack[stack.length - 1];
  screenEl.classList.toggle('is-overlay', Boolean(top));

  for (const tab of tabs) {
    tab.classList.toggle('is-active', tab.dataset.tab === currentTab);
  }
  for (const view of views) {
    view.hidden = view.dataset.view !== currentTab;
  }
  for (const overlay of overlays) {
    overlay.hidden = overlay.dataset.screen !== top;
  }
}

function showTab(name) {
  currentTab = name;
  stack.length = 0;
  renderScreen();
}

function openScreen(id) {
  if (id === 's-add-tx') resetAddTx();
  if (id === 's-budget') renderBudget();
  if (id === 's-categories') renderCategories();
  if (id === 's-recurring') renderRecurringList();
  if (id === 's-recurring-add') resetRecForm();
  stack.push(id);
  renderScreen();
}

function goBack() {
  stack.pop();
  renderScreen();
}

// ---------- 관계: 목록 / 지도 전환 ----------
let peopleMapBuilt = false;

function setPeopleMode(mode) {
  if (mode === 'map' && !peopleMapBuilt) {
    const src = document.querySelector('#home-map');
    if (src) {
      const card = src.cloneNode(true);
      card.removeAttribute('id');
      document.getElementById('people-map').append(card);
    }
    peopleMapBuilt = true;
  }
  document.getElementById('people-list').hidden = mode === 'map';
  document.getElementById('people-map').hidden = mode !== 'map';
  for (const btn of document.querySelectorAll('[data-people-mode]')) {
    btn.classList.toggle('is-on', btn.dataset.peopleMode === mode);
  }
}

// ---------- 대화: 4주 공백 미리보기 ----------
function setAwayMode(on) {
  document.getElementById('talk-normal').hidden = on;
  document.getElementById('talk-return').hidden = !on;
}

// ---------- 내역 추가: 1단계(지출/수입)에 따라 2단계 셀렉트 옵션 전환 ----------
const TX_CATEGORIES = {
  지출: ['식비', '주거비', '통신비', '생활비', '교통비', '문화생활', '쇼핑', '의료비', '기타'],
  수입: ['급여', '부수입', '용돈', '기타'],
  저축: ['비상금', '적금', '투자'],
  부채: ['대출 원금', '카드 할부', '기타 부채'],
};
const txKind = document.getElementById('tx-kind');
const txSub = document.getElementById('tx-sub');

function fillTxSub() {
  txSub.replaceChildren(...TX_CATEGORIES[txKind.value].map((name) => new Option(name, name)));
}
txKind.addEventListener('change', fillTxSub);
fillTxSub();

// ---------- 공통 클릭 처리 (위임) ----------
document.addEventListener('click', (event) => {
  const el = event.target.closest(
    '[data-tab], [data-tab-go], [data-open], [data-back], [data-people-mode], [data-hist-mode], [data-answer], .switch, .seg button, .seg-row button'
  );
  if (!el) return;

  if (el.dataset.tab) return showTab(el.dataset.tab);
  if (el.dataset.tabGo) return showTab(el.dataset.tabGo);
  if (el.dataset.open) return openScreen(el.dataset.open);
  if (el.hasAttribute('data-back')) return goBack();
  if (el.dataset.peopleMode) return setPeopleMode(el.dataset.peopleMode);
  if (el.dataset.histMode) {
    histMode = el.dataset.histMode;
    return renderHistory();
  }

  if (el.dataset.answer) {
    const card = document.getElementById('suggest');
    card.innerHTML = `<div class="label accent-text">관계 단계 제안</div><div class="suggest-text">${el.dataset.answer}</div>`;
    return;
  }

  if (el.classList.contains('switch')) {
    el.setAttribute('aria-checked', String(el.getAttribute('aria-checked') !== 'true'));
    return;
  }

  // 세그먼트: 같은 묶음에서 하나만 선택
  const group = el.parentElement;
  if (group.classList.contains('seg') || group.classList.contains('seg-row')) {
    for (const sibling of group.querySelectorAll('button')) {
      sibling.classList.toggle('is-on', sibling === el);
    }
  }
});

// ---------- 대화 입력 (데모: 보낸 메시지를 대화창에 추가) ----------
document.getElementById('chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.getElementById('chat-msg');
  const text = input.value.trim();
  if (!text) return;

  const log = document.getElementById('chat-log');
  const bubble = document.createElement('div');
  bubble.className = 'bubble me';
  bubble.textContent = text;
  log.insertBefore(bubble, document.getElementById('suggest'));
  log.scrollTop = log.scrollHeight;
  input.value = '';
});

// ---------- 홈: 막대 너비 (CSP 때문에 인라인 style 대신 여기서 적용) ----------
for (const bar of document.querySelectorAll('[data-pct]')) {
  bar.style.width = bar.dataset.pct + '%';
}

// ---------- 홈: + 추가 메뉴 ----------
const fab = document.querySelector('.ledger-fab');
const fabMenu = document.querySelector('.ledger-menu');

function setFabMenu(open) {
  fabMenu.hidden = !open;
  fab.setAttribute('aria-expanded', String(open));
}

fab.addEventListener('click', (event) => {
  event.stopPropagation();
  setFabMenu(fabMenu.hidden);
});
document.addEventListener('click', (event) => {
  if (!fab.contains(event.target)) setFabMenu(false);
});

// ---------- 숫자 키패드 (공용) ----------
const padWrap = document.getElementById('pad-wrap');
const padTitle = document.getElementById('pad-title');
const padDisplay = document.getElementById('pad-display');
let padState = null; // { digits, apply(digits) }

function formatWon(digits) {
  return digits ? Number(digits).toLocaleString('ko-KR') + '원' : '';
}

function renderPad() {
  padDisplay.textContent = formatWon(padState.digits);
}

function openKeypad(title, digits, apply) {
  padState = { digits, apply };
  padTitle.textContent = title;
  renderPad();
  padWrap.hidden = false;
}

function closePad() {
  padWrap.hidden = true;
  padState = null;
}

function pressPadKey(key) {
  if (!padState) return;
  let next = padState.digits;
  if (key === 'clear') {
    next = '';
  } else if (key === 'back') {
    next = next.slice(0, -1);
  } else if (next.length < 12 && !(next === '' && (key === '0' || key === '00'))) {
    next += key;
  }
  padState.digits = next;
  padState.apply(next);
  renderPad();
}

document.getElementById('pad-scrim').addEventListener('click', closePad);
document.getElementById('pad-ok').addEventListener('click', closePad);
for (const key of document.querySelectorAll('[data-key]')) {
  key.addEventListener('click', () => pressPadKey(key.dataset.key));
}

// ---------- 내역 추가: 금액 ----------
const txAmountBtn = document.getElementById('tx-amount');
const txAmountText = document.getElementById('tx-amount-text');
let amountDigits = '';

function renderAmount() {
  txAmountText.textContent = amountDigits ? formatWon(amountDigits) : '눌러서 입력';
  txAmountText.classList.toggle('is-empty', !amountDigits);
}

txAmountBtn.addEventListener('click', () => {
  openKeypad('금액', amountDigits, (d) => {
    amountDigits = d;
    renderAmount();
  });
});
renderAmount();

// ---------- 내역 추가: 날짜 선택 팝업 (달력) ----------
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const txDateBtn = document.getElementById('tx-date-btn');
const txDateText = document.getElementById('tx-date-text');
const calWrap = document.getElementById('cal-wrap');
const calYear = document.getElementById('cal-year');
const calMonth = document.getElementById('cal-month');
const calGrid = document.getElementById('cal-grid');

let txDate = new Date();
let calDraft = null;
let calViewYear = txDate.getFullYear();
let calViewMonth = txDate.getMonth();
txDateText.textContent = formatTxDate(txDate);

for (let y = 2020; y <= 2035; y++) calYear.append(new Option(`${y}년`, String(y)));
for (let m = 0; m < 12; m++) calMonth.append(new Option(`${m + 1}월`, String(m)));

function formatTxDate(d) {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY_NAMES[d.getDay()]})`;
}

function setCalView(year, month) {
  const first = new Date(year, month, 1);
  calViewYear = first.getFullYear();
  calViewMonth = first.getMonth();
  renderCal();
}

function renderCal() {
  calYear.value = String(calViewYear);
  calMonth.value = String(calViewMonth);
  calGrid.replaceChildren();

  const offset = new Date(calViewYear, calViewMonth, 1).getDay();
  const last = new Date(calViewYear, calViewMonth + 1, 0).getDate();
  for (let i = 0; i < offset; i++) calGrid.append(document.createElement('span'));

  for (let day = 1; day <= last; day++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = String(day);
    btn.dataset.day = String(day);
    const dow = (offset + day - 1) % 7;
    if (dow === 0) btn.classList.add('sun');
    if (dow === 6) btn.classList.add('sat');
    if (calDraft && calDraft.getFullYear() === calViewYear && calDraft.getMonth() === calViewMonth && calDraft.getDate() === day) {
      btn.classList.add('is-on');
    }
    calGrid.append(btn);
  }
  refreshDropdowns();
}

let calOnConfirm = null;

function openCal(initial, onConfirm) {
  closeAllDropdowns();
  calOnConfirm = onConfirm;
  calDraft = new Date(initial);
  setCalView(calDraft.getFullYear(), calDraft.getMonth());
  calWrap.hidden = false;
}

function closeCal() {
  calWrap.hidden = true;
}

txDateBtn.addEventListener('click', () => {
  openCal(txDate, (d) => {
    txDate = d;
    txDateText.textContent = formatTxDate(d);
  });
});
document.getElementById('cal-scrim').addEventListener('click', closeCal);
document.getElementById('cal-cancel').addEventListener('click', closeCal);
document.getElementById('cal-ok').addEventListener('click', () => {
  if (calDraft && calOnConfirm) calOnConfirm(calDraft);
  closeCal();
});
document.getElementById('cal-prev').addEventListener('click', () => setCalView(calViewYear, calViewMonth - 1));
document.getElementById('cal-next').addEventListener('click', () => setCalView(calViewYear, calViewMonth + 1));
calYear.addEventListener('change', () => setCalView(Number(calYear.value), calViewMonth));
calMonth.addEventListener('change', () => setCalView(calViewYear, Number(calMonth.value)));
calGrid.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-day]');
  if (!btn) return;
  calDraft = new Date(calViewYear, calViewMonth, Number(btn.dataset.day));
  renderCal();
});

// ---------- 내역 추가: 페이지에 들어올 때마다 입력 초기화 ----------
function resetAddTx() {
  txKind.value = '지출';
  fillTxSub();
  amountDigits = '';
  renderAmount();
  document.getElementById('tx-memo').value = '';
  // 내역 탭 달력에서 날짜를 고르고 + 를 눌렀으면 그 날짜로 시작
  txDate = pendingTxDate || new Date();
  pendingTxDate = null;
  txDateText.textContent = formatTxDate(txDate);
  // 수정·복사로 들어왔으면 그 내역 값으로 채운다
  editingTx = null;
  document.getElementById('tx-title').textContent = '내역추가';
  if (pendingTxPrefill) {
    const { tx, mode } = pendingTxPrefill;
    pendingTxPrefill = null;
    txKind.value = kindOf(tx);
    fillTxSub();
    if ([...txSub.options].some((o) => o.value === tx.cat)) txSub.value = tx.cat;
    amountDigits = String(tx.amount);
    renderAmount();
    document.getElementById('tx-memo').value = tx.name === tx.cat ? '' : tx.name;
    const [y, m, d] = tx.date.split('-').map(Number);
    txDate = mode === 'copy' ? new Date() : new Date(y, m - 1, d);
    txDateText.textContent = formatTxDate(txDate);
    if (mode === 'edit') editingTx = tx;
    document.getElementById('tx-title').textContent = mode === 'edit' ? '내역수정' : '내역복사';
  }
  closePad();
  closeCal();
  closeAllDropdowns();
  refreshDropdowns();
}

// ---------- 내역 탭: 목록 / 달력 ----------
const TX_DATA = [
  { date: '2026-07-03', name: '장보기', cat: '식비', amount: 210000 },
  { date: '2026-07-12', name: '여름 옷', cat: '쇼핑', amount: 350000 },
  { date: '2026-07-18', name: '교통카드 충전', cat: '교통비', amount: 98000 },
  { date: '2026-07-25', name: '월세', cat: '주거비', amount: 824000 },
  { date: '2026-08-02', name: '월세', cat: '주거비', amount: 824000 },
  { date: '2026-08-09', name: '식료품', cat: '식비', amount: 198500 },
  { date: '2026-08-16', name: '생필품', cat: '생활비', amount: 124000 },
  { date: '2026-08-28', name: '공연', cat: '문화생활', amount: 90000 },
  { date: '2026-09-01', name: '월세', cat: '주거비', amount: 824000 },
  { date: '2026-09-06', name: '외식', cat: '식비', amount: 264000 },
  { date: '2026-09-14', name: '가방', cat: '쇼핑', amount: 210000 },
  { date: '2026-09-22', name: '휴대폰 요금', cat: '통신비', amount: 55000 },
  { date: '2026-09-27', name: '약국', cat: '의료비', amount: 45000 },
  { date: '2026-10-01', name: '월세', cat: '주거비', amount: 824000 },
  { date: '2026-10-10', name: '식료품', cat: '식비', amount: 151300 },
  { date: '2026-10-19', name: '생필품', cat: '생활비', amount: 88000 },
  { date: '2026-10-30', name: '버스 정기권', cat: '교통비', amount: 42000 },
  { date: '2026-11-01', name: '월세', cat: '주거비', amount: 824000 },
  { date: '2026-11-08', name: '식료품', cat: '식비', amount: 220000 },
  { date: '2026-11-15', name: '겨울 신발', cat: '쇼핑', amount: 124800 },
  { date: '2026-11-23', name: '영화 관람', cat: '문화생활', amount: 96000 },
  { date: '2026-12-26', name: '국밥집 점심', cat: '식비', amount: 12000 },
  { date: '2026-12-25', name: '크리스마스 장보기', cat: '식비', amount: 84500 },
  { date: '2026-12-25', name: '지하철 충전', cat: '교통비', amount: 30000 },
  { date: '2026-12-24', name: '영화 예매', cat: '문화생활', amount: 28000 },
  { date: '2026-12-23', name: '마트 생필품', cat: '생활비', amount: 56000 },
  { date: '2026-12-22', name: '배달 저녁', cat: '식비', amount: 32000 },
  { date: '2026-12-21', name: '온라인 쇼핑', cat: '쇼핑', amount: 96000 },
  { date: '2026-12-20', name: '관리비', cat: '주거비', amount: 182000 },
  { date: '2026-12-18', name: '통신요금', cat: '통신비', amount: 55000 },
  { date: '2026-12-15', name: '카페', cat: '식비', amount: 2500 },
  { date: '2026-12-12', name: '옷 구매', cat: '쇼핑', amount: 120000 },
  { date: '2026-12-08', name: '병원', cat: '의료비', amount: 18000 },
];

const histMonthLabel = document.getElementById('hist-month');
const histList = document.getElementById('hist-list');
const histGrid = document.getElementById('hist-grid');
const histCal = document.getElementById('hist-cal');
const today = new Date();
const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
let histYear = today.getFullYear();
let histMonth = today.getMonth();
let histMode = 'list';
let histSelected = todayKey;

function dateKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function monthPrefix() {
  return dateKey(histYear, histMonth, 1).slice(0, 8);
}

function txOn(key) {
  return allTx().filter((t) => t.date === key);
}

function shortAmount(n) {
  return n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + '만' : String(n);
}

function dayBlock(key) {
  const items = txOn(key);
  const [, m, d] = key.split('-').map(Number);
  const dow = DAY_NAMES[new Date(histYear, m - 1, d).getDay()];
  const section = document.createElement('section');
  section.className = 'ledger-block';
  const title = document.createElement('h2');
  title.textContent = `${m}/${d} (${dow})`;
  section.append(title);
  if (items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'hist-empty';
    empty.textContent = '내역이 없어요';
    section.append(empty);
    return section;
  }
  const ul = document.createElement('ul');
  ul.className = 'ledger-list';
  for (const t of items) {
    const li = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = t.name;
    const sub = document.createElement('small');
    sub.textContent = `${t.cat} · ${kindOf(t)}${t.recurring ? ' · 반복' : ''}`;
    info.append(name, sub);
    const amt = document.createElement('span');
    amt.className = kindOf(t) === '수입' ? 'in' : 'out';
    amt.textContent = t.amount.toLocaleString('ko-KR');
    li.className = 'tx-row';
    li.addEventListener('click', () => openTxSheet(t));
    li.append(info, amt);
    ul.append(li);
  }
  section.append(ul);
  return section;
}

function renderHistCal() {
  const first = new Date(histYear, histMonth, 1).getDay();
  const last = new Date(histYear, histMonth + 1, 0).getDate();
  const totals = {};
  for (const t of allTx().filter(isSpend)) totals[t.date] = (totals[t.date] || 0) + t.amount;

  histGrid.replaceChildren();
  for (let i = 0; i < first; i++) histGrid.append(document.createElement('span'));
  for (let d = 1; d <= last; d++) {
    const key = dateKey(histYear, histMonth, d);
    const dow = (first + d - 1) % 7;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hcal-day';
    btn.dataset.hkey = key;
    if (dow === 0) btn.classList.add('sun');
    if (dow === 6) btn.classList.add('sat');
    if (key === todayKey) btn.classList.add('is-today');
    if (key === histSelected) btn.classList.add('is-on');
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = String(d);
    const amt = document.createElement('span');
    amt.className = 'amt';
    amt.textContent = totals[key] ? shortAmount(totals[key]) : '';
    btn.append(n, amt);
    histGrid.append(btn);
  }
}

function renderHistory() {
  histMonthLabel.textContent = `${histYear}년 ${histMonth + 1}월`;
  for (const btn of document.querySelectorAll('[data-hist-mode]')) {
    btn.classList.toggle('is-on', btn.dataset.histMode === histMode);
  }
  histCal.hidden = histMode !== 'cal';
  histList.replaceChildren();

  if (histMode === 'cal') {
    renderHistCal();
    histList.append(dayBlock(histSelected));
    return;
  }
  const dates = [...new Set(allTx().map((t) => t.date))]
    .filter((key) => key.startsWith(monthPrefix()))
    .sort()
    .reverse();
  if (dates.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'hist-empty';
    empty.textContent = '이번 달 내역이 없어요';
    histList.append(empty);
    return;
  }
  for (const key of dates) histList.append(dayBlock(key));
}

function moveHistMonth(delta) {
  const d = new Date(histYear, histMonth + delta, 1);
  histYear = d.getFullYear();
  histMonth = d.getMonth();
  histSelected = dateKey(histYear, histMonth, 1);
  renderHistory();
}

document.getElementById('hist-prev').addEventListener('click', () => moveHistMonth(-1));
document.getElementById('hist-next').addEventListener('click', () => moveHistMonth(1));
histGrid.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-hkey]');
  if (!btn) return;
  histSelected = btn.dataset.hkey;
  renderHistory();
});

// ---------- 통계 탭: 지출 구성 / 주간 / 월간 ----------
const statMonthLabel = document.getElementById('stat-month');
const statDonut = document.getElementById('stat-donut');
const statLegend = document.getElementById('stat-legend');
const weekChart = document.getElementById('week-chart');
const monthChart = document.getElementById('month-chart');
const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}
// 도넛 조각을 정확한 호(arc)로 그린다. 점선(dasharray) 방식은 원 둘레 계산 오차로 마지막 조각이 첫 조각과 겹친다.
function arcPath(cx, cy, r, a0, a1) {
  if (a1 - a0 >= 2 * Math.PI - 1e-6) {
    return 'M ' + (cx + r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 1 1 ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 1 1 ' + (cx + r) + ' ' + cy;
  }
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return 'M ' + x0 + ' ' + y0 + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1 + ' ' + y1;
}

const CAT_COLORS = ['#E0707F', '#F5B3A9', '#A3485F', '#EBA06E', '#6FA0C4', '#A88BCF', '#6FB394', '#F0C05C'];
let statYear = today.getFullYear();
let statMonth = today.getMonth();

function sumTx(list) {
  return list.reduce((acc, t) => acc + t.amount, 0);
}

function drawBars(container, items, showEmpty = true) {
  const max = Math.max(1, ...items.map((item) => item.value));
  container.replaceChildren();
  for (const item of items) {
    const col = document.createElement('div');
    col.className = 'bar-col' + (item.active ? ' is-active' : '');
    const val = document.createElement('span');
    val.className = 'bar-val';
    val.textContent = item.value ? shortAmount(item.value) : '';
    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('i');
    fill.className = 'bar-fill';
    fill.style.height = item.value ? Math.max(4, (item.value / max) * 100) + '%' : '0%';
    track.append(val, fill);
    const label = document.createElement('span');
    label.className = 'bar-label';
    label.textContent = item.label;
    const sub = document.createElement('span');
    sub.className = 'bar-sub';
    sub.textContent = item.sub;
    col.append(track, label, sub);
    if (item.onClick) {
      col.classList.add('is-clickable');
      col.addEventListener('click', item.onClick);
    }
    container.append(col);
  }
  // 전부 0이면 차트 가운데에 안내 문구
  if (showEmpty && items.every((item) => !item.value)) {
    const empty = document.createElement('div');
    empty.className = 'bar-empty';
    empty.textContent = '아직 지출이 없어요';
    container.append(empty);
  }
}

function renderStats() {
  statMonthLabel.textContent = `${statYear}년 ${statMonth + 1}월`;
  const isStatCurrent = statYear === today.getFullYear() && statMonth === today.getMonth();
  const monthWord = isStatCurrent ? '이번 달' : (statMonth + 1) + '월';
  // 범위: 월별이면 그 달 1일~말일, 기간 모드면 고른 시작~종료
  const isRange = statMode === 'range';
  const rangeFirst = isRange ? dayOnly(rangeStart) : new Date(statYear, statMonth, 1);
  const rangeLast = isRange ? dayOnly(rangeEnd) : new Date(statYear, statMonth + 1, 0);
  const startKey = dateKey(rangeFirst.getFullYear(), rangeFirst.getMonth(), rangeFirst.getDate());
  const endKey = dateKey(rangeLast.getFullYear(), rangeLast.getMonth(), rangeLast.getDate());
  const inRange = (t) => t.date >= startKey && t.date <= endKey;
  const word = isRange ? '기간' : monthWord;
  document.querySelector('.stat-title').textContent = isRange ? '기간 ' + rangeKind + ' 구성' : word + ' 지출 구성';
  const statLabel = isRange ? (rangeSub || rangeKind) + ' 합계' : word + ' 소비';
  const matches = (t) => inRange(t) && (isRange ? kindOf(t) === rangeKind && (!rangeSub || t.cat === rangeSub) : isSpend(t));
  renderRangeBar();
  // 기간 모드: 도넛 크게 + 아래로 목록, 주간·월간은 숨기고 검색 결과를 보여준다
  document.querySelector('.stat-top').classList.toggle('is-side', !isRange);
  document.getElementById('week-section').hidden = isRange;
  document.getElementById('month-section').hidden = isRange;
  document.getElementById('range-results').hidden = !isRange;
  if (isRange) renderRangeResults(allTx().filter(matches));

  // 지출 구성 (선택한 범위)
  const byCat = {};
  for (const t of allTx().filter(matches)) {
    byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
  }
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const total = sumTx(cats.map(([name, amount]) => ({ amount })));
  statLegend.replaceChildren();
  const SIZE = 180;
  const R = 70;
  const C = 2 * Math.PI * R;
  const svg = svgEl('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, width: SIZE, height: SIZE });
  svg.append(svgEl('circle', { cx: 90, cy: 90, r: R, fill: 'none', stroke: '#FCE3DC', 'stroke-width': 26 }));
  const ring = svgEl('g', { transform: 'rotate(-90 90 90)' });
  const label = svgEl('text', { x: 90, y: 84, 'text-anchor': 'middle', fill: '#9A7F80', 'font-size': 12 });
  const value = svgEl('text', { x: 90, y: 106, 'text-anchor': 'middle', fill: '#3D2A2F', 'font-size': 17, 'font-weight': 700 });
  label.textContent = statLabel;
  value.textContent = `${total.toLocaleString('ko-KR')}원`;
  svg.append(ring, label, value);
  statDonut.replaceChildren(svg);

  const segs = [];
  const legendItems = [];

  // 호버한 항목만 강조, 나머지는 흐리게. index 가 null 이면 원래 상태로.
  function focusCategory(index) {
    segs.forEach((seg, j) => {
      seg.setAttribute('opacity', index === null || j === index ? 1 : 0.25);
      seg.setAttribute('stroke-width', j === index ? 32 : 26);
    });
    legendItems.forEach((li, j) => li.classList.toggle('is-focus', j === index));
    if (index === null) {
      label.textContent = statLabel;
      label.setAttribute('font-size', 12);
      label.setAttribute('fill', '#9A7F80');
      value.textContent = `${total.toLocaleString('ko-KR')}원`;
      value.setAttribute('font-size', 17);
    } else {
      const [name, amount] = cats[index];
      label.textContent = name;
      label.setAttribute('font-size', 14);
      label.setAttribute('fill', '#A3485F');
      value.textContent = `${amount.toLocaleString('ko-KR')}원 · ${Math.round((amount / total) * 100)}%`;
      value.setAttribute('font-size', 12);
    }
  }

  let acc = 0;
  cats.forEach(([name, amount], i) => {
    const color = CAT_COLORS[i % CAT_COLORS.length];
    const len = (amount / total) * C;
    const seg = svgEl('path', {
      d: arcPath(90, 90, R, (acc / C) * 2 * Math.PI, ((acc + len) / C) * 2 * Math.PI),
      fill: 'none', stroke: color, 'stroke-width': 26,
    });
    seg.addEventListener('mouseenter', () => focusCategory(i));
    seg.addEventListener('mouseleave', () => focusCategory(null));
    ring.append(seg);
    segs.push(seg);
    acc += len;

    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color;
    const nameEl = document.createElement('span');
    nameEl.className = 'lg-name';
    nameEl.textContent = name;
    const amtEl = document.createElement('span');
    amtEl.className = 'lg-amt';
    amtEl.textContent = amount.toLocaleString('ko-KR') + '원';
    const pctEl = document.createElement('b');
    pctEl.className = 'lg-pct';
    pctEl.textContent = Math.round((amount / total) * 100) + '%';
    li.append(dot, nameEl, amtEl, pctEl);
    li.addEventListener('mouseenter', () => focusCategory(i));
    li.addEventListener('mouseleave', () => focusCategory(null));
    statLegend.append(li);
    legendItems.push(li);
  });
  // 지출이 없는 달은 도넛만 가운데에 둔다
  document.querySelector('.stat-top').classList.toggle('is-empty', cats.length === 0);

  // 주간 지출: 선택한 달 안에서만 나눈다. 1주는 1일부터, 이후는 월~일 단위, 마지막 주는 말일에서 끝난다.
  const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  const fmtMD = (date) => `${date.getMonth() + 1}/${date.getDate()}`;
  const firstDay = rangeFirst;
  const lastDay = rangeLast;
  const monday = addDays(firstDay, -((firstDay.getDay() + 6) % 7));
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const weeks = [];
  for (let weekStart = monday; weekStart <= lastDay; weekStart = addDays(weekStart, 7)) {
    const start = weekStart < firstDay ? firstDay : weekStart;
    const sevenDayEnd = addDays(weekStart, 6);
    const end = sevenDayEnd > lastDay ? lastDay : sevenDayEnd;
    let value = 0;
    for (let day = start; day <= end; day = addDays(day, 1)) {
      value += sumTx(txOn(dateKey(day.getFullYear(), day.getMonth(), day.getDate())).filter(isSpend));
    }
    weeks.push({
      label: `${weeks.length + 1}주`,
      sub: `${fmtMD(start)}~${fmtMD(end)}`,
      value,
      active: todayDay >= start && todayDay <= end,
      start,
      end,
    });
  }
  // 기간이 길면 마지막 8주만 막대로 보여준다
  const shownWeeks = weeks.length > 8 ? weeks.slice(-8) : weeks;
  // 막대가 많으면 날짜 범위가 겹치므로 주의 시작일만 표시
  if (shownWeeks.length > 5) {
    for (const wk of shownWeeks) wk.sub = wk.sub.split('~')[0] + '~';
  }
  document.getElementById('week-chart-title').textContent = weeks.length > 8 ? '주간 지출 (마지막 8주)' : '주간 지출';
  // 월별에서 주 막대를 누르면 그 주 기간으로 기간 보기로 이동
  if (!isRange) {
    for (const wk of shownWeeks) {
      wk.onClick = () => {
        rangeStart = new Date(wk.start);
        rangeEnd = new Date(wk.end);
        rangeQuick = null;
        statMode = 'range';
        renderStats();
        document.querySelector('[data-view="stats"] .scroll').scrollTop = 0;
      };
    }
  }
  drawBars(weekChart, shownWeeks);

  // 월간 지출: 월별이면 선택한 달이 오른쪽 끝인 최근 6개월, 기간이면 기간에 걸친 달 (최대 12개월)
  let months = [];
  if (!isRange) {
    for (let k = 5; k >= 0; k--) {
      const d = new Date(statYear, statMonth - k, 1);
      const key = dateKey(d.getFullYear(), d.getMonth(), 1).slice(0, 8);
      const value = sumTx(allTx().filter((t) => t.date.startsWith(key) && isSpend(t)));
      const y = d.getFullYear();
      const m = d.getMonth();
      // 월별에서 달 막대를 누르면 그 달 1일~말일로 기간 통계로 이동
      const onClick = () => {
        rangeStart = new Date(y, m, 1);
        rangeEnd = new Date(y, m + 1, 0);
        rangeQuick = null;
        statMode = 'range';
        renderStats();
        document.querySelector('[data-view="stats"] .scroll').scrollTop = 0;
      };
      months.push({ label: `${m + 1}월`, sub: String(y), value, active: k === 0, onClick });
    }
    document.getElementById('month-chart-sub').textContent = '최근 6개월';
  } else {
    const lastMonth = new Date(rangeLast.getFullYear(), rangeLast.getMonth(), 1);
    for (let d = new Date(rangeFirst.getFullYear(), rangeFirst.getMonth(), 1); d <= lastMonth; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const key = dateKey(d.getFullYear(), d.getMonth(), 1).slice(0, 8);
      const value = sumTx(allTx().filter((t) => t.date.startsWith(key) && inRange(t)));
      months.push({ label: `${d.getMonth() + 1}월`, sub: String(d.getFullYear()), value, active: false });
    }
    const capped = months.length > 12;
    months = months.slice(-12);
    if (months.length) months[months.length - 1].active = true;
    document.getElementById('month-chart-sub').textContent = capped ? '마지막 12개월' : '기간 내 ' + months.length + '개월';
  }
  drawBars(monthChart, months);
}

function moveStatMonth(delta) {
  const d = new Date(statYear, statMonth + delta, 1);
  statYear = d.getFullYear();
  statMonth = d.getMonth();
  renderStats();
}

document.getElementById('stat-prev').addEventListener('click', () => moveStatMonth(-1));
document.getElementById('stat-next').addEventListener('click', () => moveStatMonth(1));

// ---------- 통계: 기간 모드 (시작 ~ 종료) ----------
let statMode = 'month';
let rangeStart = new Date(today.getFullYear(), today.getMonth(), 1);
let rangeEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate());
let rangeQuick = null;
let rangeKind = '지출';
let rangeSub = '';

// 내역의 1단계: 반복 지출은 저장된 값, 그 외는 2단계 이름이 속한 1단계 (없으면 지출)
function kindOf(t) {
  if (t.kind) return t.kind;
  return Object.keys(TX_CATEGORIES).find((k) => TX_CATEGORIES[k].includes(t.cat)) || '지출';
}

const rangeSubSelect = document.getElementById('range-sub');
function fillRangeSub() {
  rangeSubSelect.replaceChildren(
    new Option('전체', ''),
    ...TX_CATEGORIES[rangeKind].map((name) => new Option(name, name))
  );
  rangeSubSelect.value = rangeSub;
}
fillRangeSub();
rangeSubSelect.addEventListener('change', () => {
  rangeSub = rangeSubSelect.value;
  renderStats();
});

for (const btn of document.querySelectorAll('[data-range-kind]')) {
  btn.addEventListener('click', () => {
    rangeKind = btn.dataset.rangeKind;
    rangeSub = '';
    fillRangeSub();
    renderStats();
  });
}

function renderRangeResults(list) {
  const sorted = [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  document.getElementById('range-results-title').textContent =
    '검색 결과 ' + sorted.length + '건 · 총 ' + sumTx(sorted).toLocaleString('ko-KR') + '원';
  const ul = document.getElementById('range-list');
  ul.replaceChildren();
  if (sorted.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'home-empty';
    empty.textContent = '조건에 맞는 내역이 없어요';
    ul.append(empty);
    return;
  }
  for (const t of sorted) {
    const [, m, d] = t.date.split('-').map(Number);
    const li = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = t.name;
    const sub = document.createElement('small');
    sub.textContent = m + '/' + d + ' · ' + t.cat + (t.recurring ? ' · 반복' : '');
    info.append(name, sub);
    const amt = document.createElement('span');
    amt.className = kindOf(t) === '수입' ? 'in' : 'out';
    amt.textContent = t.amount.toLocaleString('ko-KR');
    li.append(info, amt);
    ul.append(li);
  }
}

function dayOnly(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function shiftDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function fmtRangeDate(d) {
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + ' (' + DAY_NAMES[d.getDay()] + ')';
}

function renderRangeBar() {
  for (const btn of document.querySelectorAll('[data-stat-mode]')) {
    btn.classList.toggle('is-on', btn.dataset.statMode === statMode);
  }
  document.getElementById('stat-month-nav').hidden = statMode !== 'month';
  document.getElementById('stat-range').hidden = statMode !== 'range';
  document.getElementById('range-start-date').textContent = fmtRangeDate(rangeStart);
  document.getElementById('range-end-date').textContent = fmtRangeDate(rangeEnd);
  for (const btn of document.querySelectorAll('[data-range-quick]')) {
    btn.classList.toggle('is-on', btn.dataset.rangeQuick === rangeQuick);
  }
  for (const btn of document.querySelectorAll('[data-range-kind]')) {
    btn.classList.toggle('is-on', btn.dataset.rangeKind === rangeKind);
  }
}

for (const btn of document.querySelectorAll('[data-stat-mode]')) {
  btn.addEventListener('click', () => {
    statMode = btn.dataset.statMode;
    renderStats();
  });
}

document.getElementById('range-start').addEventListener('click', () => {
  openCal(rangeStart, (d) => {
    rangeStart = dayOnly(d);
    if (rangeStart > rangeEnd) rangeEnd = new Date(rangeStart);
    rangeQuick = null;
    renderStats();
  });
});

document.getElementById('range-end').addEventListener('click', () => {
  openCal(rangeEnd, (d) => {
    rangeEnd = dayOnly(d);
    if (rangeEnd < rangeStart) rangeStart = new Date(rangeEnd);
    rangeQuick = null;
    renderStats();
  });
});

for (const btn of document.querySelectorAll('[data-range-quick]')) {
  btn.addEventListener('click', () => {
    const end = dayOnly(today);
    const key = btn.dataset.rangeQuick;
    rangeEnd = end;
    rangeStart = key === 'year' ? new Date(end.getFullYear(), 0, 1) : shiftDays(end, -(Number(key) - 1));
    rangeQuick = key;
    renderStats();
  });
}

// ---------- 설정: 예산 · 카테고리 · 반복 지출 (세션 동안만 유지, 저장 아님) ----------
const BUDGET = { total: '2000000' };
let recurringItems = [];
let nextRecurringId = 1;
let recAmountDigits = '';

function monthKeyOf(date) {
  return dateKey(date.getFullYear(), date.getMonth(), 1).slice(0, 7);
}

function thisMonthKey() {
  return todayKey.slice(0, 7);
}

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return y + '년 ' + m + '월';
}

function prevMonthKey(key) {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 2, 1));
}

// 마지막 기간이 아직 끝나지 않았으면 '진행 중'
function isRecActive(item) {
  const last = item.periods[item.periods.length - 1];
  return last.end === null || last.end >= thisMonthKey();
}

// 기간마다 매월 날짜를 펼쳐서 오늘까지 지난 날짜만 내역으로 만든다.
function recurringTx() {
  const out = [];
  const current = thisMonthKey();
  for (const item of recurringItems) {
    for (const period of item.periods) {
      const last = period.end && period.end < current ? period.end : current;
      const [sy, sm] = period.start.split('-').map(Number);
      for (let d = new Date(sy, sm - 1, 1); monthKeyOf(d) <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
        const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        const days = [];
        if (item.repeat[0] === 'w') {
          const jsDay = Number(item.repeat.slice(1)) % 7; // 월=1 … 토=6, 일=0
          for (let day = 1; day <= lastDay; day++) {
            if (new Date(d.getFullYear(), d.getMonth(), day).getDay() === jsDay) days.push(day);
          }
        } else {
          days.push(Math.min(Number(item.repeat.slice(1)), lastDay));
        }
        for (const day of days) {
          const date = dateKey(d.getFullYear(), d.getMonth(), day);
          if (date <= todayKey) {
            out.push({ date, name: item.name, cat: item.cat, kind: item.kind, amount: item.amount, recurring: true });
          }
        }
      }
    }
  }
  return out;
}

function allTx() {
  return TX_DATA.concat(recurringTx());
}

function refreshData() {
  renderHome();
  renderHistory();
  renderStats();
}

function moneyRow(label, digits, onChange) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'money-row';
  const name = document.createElement('span');
  name.textContent = label;
  const val = document.createElement('span');
  val.className = 'money-val';
  const show = () => {
    val.textContent = digits ? formatWon(digits) : '미설정';
    val.classList.toggle('is-empty', !digits);
  };
  show();
  btn.addEventListener('click', () => {
    openKeypad(label, digits, (next) => {
      digits = next;
      onChange(next);
      show();
    });
  });
  btn.append(name, val);
  return btn;
}

let budgetDraft = { total: '' };

// 예산 설정 페이지를 열 때마다 저장된 값으로 임시본을 만든다. 저장 전까지 BUDGET 은 바뀌지 않는다.
function renderBudget() {
  budgetDraft = { total: BUDGET.total };
  document.getElementById('budget-total').replaceChildren(
    moneyRow('월 예산', budgetDraft.total, (d) => { budgetDraft.total = d; })
  );
}

function saveBudget() {
  BUDGET.total = budgetDraft.total;
  renderHome();
}

document.getElementById('budget-save-bottom').addEventListener('click', saveBudget);

// 1단계(지출·수입·저축·부채)는 고정, 2단계 항목만 추가·삭제·드래그 순서 변경
let catTab = '지출';
const catTabs = document.getElementById('cat-tabs');
const catList = document.getElementById('cat-list');
const catNew = document.getElementById('cat-new');
let dragFrom = null;

function renderCatTabs() {
  for (const btn of catTabs.querySelectorAll('[data-cat-tab]')) {
    btn.classList.toggle('is-on', btn.dataset.catTab === catTab);
  }
}

function renderCatList() {
  const list = TX_CATEGORIES[catTab];
  catList.replaceChildren();
  if (list.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'cat-empty';
    empty.textContent = '아직 항목이 없어요';
    catList.append(empty);
    return;
  }
  list.forEach((name, index) => {
    const li = document.createElement('li');
    li.className = 'cat-row';
    li.draggable = true;

    const handle = document.createElement('span');
    handle.className = 'cat-handle';
    handle.setAttribute('aria-hidden', 'true');
    handle.textContent = '≡';

    const label = document.createElement('span');
    label.className = 'cat-name';
    label.textContent = name;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'chip-x';
    del.setAttribute('aria-label', name + ' 삭제');
    del.textContent = '×';
    del.addEventListener('click', () => {
      TX_CATEGORIES[catTab] = TX_CATEGORIES[catTab].filter((_, i) => i !== index);
      renderCatList();
      fillTxSub();
    });

    li.addEventListener('dragstart', (event) => {
      dragFrom = index;
      li.classList.add('is-dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', name);
    });
    li.addEventListener('dragend', () => {
      dragFrom = null;
      for (const row of catList.querySelectorAll('.is-dragging, .is-over')) {
        row.classList.remove('is-dragging', 'is-over');
      }
    });
    li.addEventListener('dragover', (event) => {
      event.preventDefault();
      li.classList.add('is-over');
    });
    li.addEventListener('dragleave', () => li.classList.remove('is-over'));
    li.addEventListener('drop', (event) => {
      event.preventDefault();
      if (dragFrom === null || dragFrom === index) return;
      const next = [...TX_CATEGORIES[catTab]];
      const [moved] = next.splice(dragFrom, 1);
      next.splice(index, 0, moved);
      TX_CATEGORIES[catTab] = next;
      dragFrom = null;
      renderCatList();
      fillTxSub();
    });

    li.append(handle, label, del);
    catList.append(li);
  });
}

function renderCategories() {
  renderCatTabs();
  renderCatList();
}

function addCat() {
  const value = catNew.value.trim();
  const list = TX_CATEGORIES[catTab];
  if (!value || list.includes(value)) return;
  TX_CATEGORIES[catTab] = [...list, value];
  catNew.value = '';
  renderCatList();
  fillTxSub();
}

catTabs.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-cat-tab]');
  if (!btn) return;
  catTab = btn.dataset.catTab;
  renderCategories();
});
document.getElementById('cat-add-btn').addEventListener('click', addCat);
// 한글 조합 중 Enter 는 글자를 확정하는 키라서, 확정이 끝난 뒤에 한 번만 추가한다.
let addAfterComposition = false;
catNew.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  if (event.isComposing || event.keyCode === 229) {
    addAfterComposition = true;
    return;
  }
  addCat();
});
catNew.addEventListener('compositionend', () => {
  if (!addAfterComposition) return;
  addAfterComposition = false;
  addCat();
});

// 매월 날짜: 5개 정도 보이는 스크롤 휠. 고른 날짜는 강조된다.
const recDay = document.getElementById('rec-day');
let recDayValue = 'd1';
const WEEK_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

function repeatText(key) {
  return key[0] === 'w' ? '매주 ' + WEEK_NAMES[Number(key.slice(1)) - 1] + '요일' : '매월 ' + key.slice(1) + '일';
}

function renderDayWheel() {
  for (const btn of recDay.querySelectorAll('button')) {
    btn.classList.toggle('is-on', btn.dataset.day === recDayValue);
  }
}

// 한 줄(선택한 날짜)만 보이고, 누르면 펼쳐져서 5개 정도 보인다. 날짜를 고르면 다시 접힌다.
recDay.addEventListener('click', () => {
  if (recDay.classList.contains('is-open')) return;
  recDay.classList.add('is-open');
  const idx = [...recDay.children].findIndex((b) => b.dataset.day === recDayValue);
  recDay.scrollTop = Math.max(0, idx) * 38;
});

// 펼친 상태에서 바깥을 누르면 접는다.
document.addEventListener('click', (event) => {
  if (recDay.classList.contains('is-open') && !recDay.contains(event.target)) {
    recDay.classList.remove('is-open');
  }
});

const REPEAT_KEYS = [];
for (let d = 1; d <= 31; d++) REPEAT_KEYS.push('d' + d);
for (let w = 1; w <= 7; w++) REPEAT_KEYS.push('w' + w);

for (const key of REPEAT_KEYS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.day = key;
  btn.textContent = key[0] === 'w' ? repeatText(key) : key.slice(1) + '일';
  if (key === 'w1') btn.classList.add('is-week-first');
  btn.addEventListener('click', (event) => {
    // 접혀 있을 때는 누른 칸이 보이는 선택값이라서, 이벤트를 위(피커)로 넘겨 펼치게 한다.
    if (!recDay.classList.contains('is-open')) return;
    event.stopPropagation();
    recDayValue = key;
    renderDayWheel();
    renderDurHint();
    recDay.classList.remove('is-open');
  });
  recDay.append(btn);
}

function renderRecAmount() {
  const el = document.getElementById('rec-amount-text');
  el.textContent = recAmountDigits ? formatWon(recAmountDigits) : '눌러서 입력';
  el.classList.toggle('is-empty', !recAmountDigits);
}

function fillRecCat() {
  document.getElementById('rec-cat').replaceChildren(
    ...TX_CATEGORIES[document.getElementById('rec-kind').value].map((name) => new Option(name, name))
  );
}

function renderRecurringForm() {
  fillRecCat();
  renderRecAmount();
}

function renderRecurringList() {
  const list = document.getElementById('rec-list');
  list.replaceChildren();
  if (recurringItems.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'hist-empty';
    empty.textContent = '등록된 반복 지출이 없어요';
    list.append(empty);
    return;
  }
  const ul = document.createElement('ul');
  ul.className = 'ledger-list';
  for (const item of recurringItems) {
    const active = isRecActive(item);
    const last = item.periods[item.periods.length - 1];
    const li = document.createElement('li');
    if (!active) li.classList.add('is-off');

    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = item.name;
    const sub = document.createElement('small');
    sub.textContent = item.cat + ' · ' + repeatText(item.repeat) + ' · ' + item.amount.toLocaleString('ko-KR') + '원';
    const period = document.createElement('small');
    period.textContent = monthLabel(last.start) + ' ~ ' + (last.end ? monthLabel(last.end) : '계속') + (active ? '' : ' (중지됨)');
    info.append(name, sub, period);

    const actions = document.createElement('div');
    actions.className = 'rec-actions';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'rec-btn';
    toggle.textContent = active ? '중지' : '재개';
    toggle.addEventListener('click', () => {
      if (active) {
        last.end = prevMonthKey(thisMonthKey());
      } else {
        item.periods.push({ start: thisMonthKey(), end: null });
      }
      renderRecurringList();
      refreshData();
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'chip-x';
    del.setAttribute('aria-label', item.name + ' 삭제');
    del.textContent = '×';
    del.addEventListener('click', () => {
      recurringItems = recurringItems.filter((x) => x !== item);
      renderRecurringList();
      refreshData();
    });
    actions.append(toggle, del);
    li.append(info, actions);
    ul.append(li);
  }
  list.append(ul);
}

document.getElementById('rec-amount').addEventListener('click', () => {
  openKeypad('반복 금액', recAmountDigits, (d) => {
    recAmountDigits = d;
    renderRecAmount();
  });
});

document.getElementById('rec-kind').addEventListener('change', fillRecCat);

// 기간: 계속(null) 또는 개월 수. 시작은 추가하는 달부터.
const DURATIONS = [null, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 24, 36];
const recDurGrid = document.getElementById('rec-dur');
const recDurHint = document.getElementById('rec-dur-hint');
let recDuration = null;

function addMonthsKey(key, n) {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 1 + n, 1));
}

function renderDuration() {
  const start = thisMonthKey();
  recDurGrid.replaceChildren(...DURATIONS.map((n) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = n === null ? '계속' : n + '개월';
    btn.classList.toggle('is-on', n === recDuration);
    btn.addEventListener('click', () => {
      recDuration = n;
      renderDuration();
    });
    return btn;
  }));
  renderDurHint();
}

// 기간 안내: 달력 아이콘 + 기간(굵게) + 매월 며칠 · 몇 개월(작게)
function renderDurHint() {
  const start = thisMonthKey();
  const ico = document.createElement('span');
  ico.className = 'dur-ico';
  ico.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  const text = document.createElement('span');
  text.className = 'dur-text';
  const main = document.createElement('b');
  const sub = document.createElement('small');
  if (recDuration === null) {
    main.textContent = monthLabel(start) + '부터 계속';
    sub.textContent = repeatText(recDayValue) + ' · 끝나는 달 없이 들어가요';
  } else {
    main.textContent = monthLabel(start) + ' ~ ' + monthLabel(addMonthsKey(start, recDuration - 1));
    sub.textContent = repeatText(recDayValue) + ' · ' + recDuration + '개월 동안 들어가요';
  }
  text.append(main, sub);
  recDurHint.replaceChildren(ico, text);
}

function resetRecForm() {
  document.getElementById('rec-name').value = '';
  document.getElementById('rec-kind').value = '지출';
  recAmountDigits = '';
  recDuration = null;
  recDayValue = 'd1';
  renderRecurringForm();
  renderDuration();
  renderDayWheel();
  // 폼이 화면에 보인 뒤에 선택한 날짜가 가운데 오도록 맞춘다 (항목 높이 38px)
  closeAllDropdowns();
  refreshDropdowns();
  recDay.classList.remove('is-open');
  setTimeout(() => {
    recDay.scrollTop = 0;
  }, 0);
}

function saveRecurring() {
  if (!recAmountDigits) return false;
  const start = thisMonthKey();
  const end = recDuration === null ? null : addMonthsKey(start, recDuration - 1);
  const cat = document.getElementById('rec-cat').value;
  const memo = document.getElementById('rec-name').value.trim();
  recurringItems.push({
    id: nextRecurringId++,
    name: memo || cat,
    cat,
    kind: document.getElementById('rec-kind').value,
    amount: Number(recAmountDigits),
    repeat: recDayValue,
    periods: [{ start, end }],
  });
  renderRecurringList();
  refreshData();
  return true;
}

for (const id of ['rec-save-bottom']) {
  document.getElementById(id).addEventListener('click', () => {
    if (saveRecurring()) goBack();
  });
}

// ---------- 분류 드롭다운: 기본 셀렉트(값 보관용)는 숨기고 직접 그린 목록을 띄운다 ----------
const dropdowns = [];

function closeAllDropdowns() {
  for (const dd of dropdowns) dd.close();
}

function refreshDropdowns() {
  for (const dd of dropdowns) dd.render();
}

function enhanceSelect(select) {
  const wrap = select.parentElement;
  wrap.classList.add('is-enhanced');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-label', select.getAttribute('aria-label') || '');
  const list = document.createElement('div');
  list.className = 'dd-list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  wrap.append(btn, list);

  const close = () => {
    list.hidden = true;
    wrap.classList.remove('is-open');
  };

  const render = () => {
    const current = select.options[select.selectedIndex];
    btn.textContent = current ? current.textContent : '';
    list.replaceChildren(...[...select.options].map((opt) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dd-item' + (opt.value === select.value ? ' is-on' : '');
      item.textContent = opt.textContent;
      item.addEventListener('click', (event) => {
        event.stopPropagation();
        select.value = opt.value;
        // 기존 change 리스너(1단계 → 2단계 갱신)가 그대로 돌도록 이벤트를 보낸다.
        select.dispatchEvent(new Event('change'));
        close();
        render();
      });
      return item;
    }));
  };

  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!list.hidden) return close();
    closeAllDropdowns();
    render();
    list.hidden = false;
    wrap.classList.add('is-open');
    const on = list.querySelector('.is-on');
    if (on) list.scrollTop = on.offsetTop - 6;
  });

  // 2단계처럼 옵션이 통째로 바뀌면 다시 그린다.
  new MutationObserver(render).observe(select, { childList: true });
  render();
  dropdowns.push({ render, close });
}

document.addEventListener('click', (event) => {
  if (!event.target.closest('.tx-select.is-enhanced')) closeAllDropdowns();
});

for (const id of ['tx-kind', 'tx-sub', 'rec-kind', 'rec-cat', 'cal-year', 'cal-month', 'range-sub']) {
  enhanceSelect(document.getElementById(id));
}

// ---------- 홈: 선택한 달의 소비 · 예산 · TOP3 · 최근 내역 ----------
let homeYear = today.getFullYear();
let homeMonth = today.getMonth();

function homeEmpty(text) {
  const li = document.createElement('li');
  li.className = 'home-empty';
  li.textContent = text;
  return li;
}

function renderHome() {
  const won = (n) => '₩ ' + n.toLocaleString('ko-KR');
  const isCurrent = homeYear === today.getFullYear() && homeMonth === today.getMonth();
  document.getElementById('home-month').textContent = homeYear + '년 ' + (homeMonth + 1) + '월';
  document.getElementById('home-label').textContent = isCurrent ? '이번 달 소비' : (homeMonth + 1) + '월 소비';

  const prefix = dateKey(homeYear, homeMonth, 1).slice(0, 8);
  const monthTx = allTx().filter((t) => t.date.startsWith(prefix) && isSpend(t));
  const total = sumTx(monthTx);
  const budget = Number(BUDGET.total) || 0;
  const remain = budget - total;
  document.getElementById('home-total').textContent = won(total);
  document.getElementById('home-budget').textContent = budget ? won(budget) : '미설정';
  document.getElementById('home-remain').textContent = !budget ? '-' : remain >= 0 ? won(remain) : '초과 ' + won(-remain);
  document.getElementById('home-bar').style.width = (budget ? Math.min(100, (total / budget) * 100) : 0) + '%';

  // 카테고리 TOP3
  const byCat = {};
  for (const t of monthTx) byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const cats = document.getElementById('home-cats');
  cats.replaceChildren();
  if (top.length === 0) cats.append(homeEmpty('이 달 지출이 없어요'));
  for (const [name, amount] of top) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = name;
    const track = document.createElement('div');
    track.className = 'ledger-track';
    const fill = document.createElement('i');
    fill.style.width = (amount / total) * 100 + '%';
    track.append(fill);
    const value = document.createElement('b');
    value.textContent = amount.toLocaleString('ko-KR');
    li.append(label, track, value);
    cats.append(li);
  }

  // 이번 달: 최근 내역 5건 / 다른 달: 간단한 지출 구성 도넛 (TOP3 아래에서 전체 비율을 보여준다)
  const title = document.getElementById('home-recent-title');
  const list = document.getElementById('home-recent');
  const donut = document.getElementById('home-donut');
  list.hidden = !isCurrent;
  donut.hidden = isCurrent;
  document.getElementById('home-more-history').dataset.tabGo = isCurrent ? 'history' : 'stats';
  const viewBtn = document.getElementById('home-view-history');
  viewBtn.hidden = isCurrent;
  viewBtn.textContent = (homeMonth + 1) + '월 내역 보기 ›';
  if (!isCurrent) {
    title.textContent = (homeMonth + 1) + '월 지출 구성';
    renderHomeDonut(donut, Object.entries(byCat).sort((a, b) => b[1] - a[1]), total);
    return;
  }

  title.textContent = '최근 내역';
  const recent = [...monthTx].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 5);
  list.replaceChildren();
  if (recent.length === 0) list.append(homeEmpty('이 달 내역이 없어요'));
  for (const t of recent) {
    const [, m, d] = t.date.split('-').map(Number);
    const li = document.createElement('li');
    const info = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = t.name;
    const sub = document.createElement('small');
    sub.textContent = m + '/' + d + ' · ' + t.cat;
    info.append(name, sub);
    const amt = document.createElement('span');
    amt.className = 'out';
    amt.textContent = t.amount.toLocaleString('ko-KR');
    li.append(info, amt);
    list.append(li);
  }
}

// 홈용 작은 도넛: 상위 4개 + 기타, 가운데에 합계
function renderHomeDonut(container, cats, total) {
  container.replaceChildren();
  if (cats.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'home-donut-empty';
    empty.textContent = '이 달 지출이 없어요';
    container.append(empty);
    return;
  }
  const shown = cats.slice(0, 4);
  const rest = cats.slice(4).reduce((acc, [, v]) => acc + v, 0);
  if (rest) shown.push(['기타', rest]);

  const R = 50;
  const C = 2 * Math.PI * R;
  const svg = svgEl('svg', { viewBox: '0 0 132 132', width: 132, height: 132 });
  svg.append(svgEl('circle', { cx: 66, cy: 66, r: R, fill: 'none', stroke: '#FCE3DC', 'stroke-width': 20 }));
  const ring = svgEl('g', { transform: 'rotate(-90 66 66)' });
  const legend = document.createElement('ul');
  legend.className = 'home-legend';
  let acc = 0;
  shown.forEach(([name, amount], i) => {
    const color = name === '기타' ? '#F0DCD5' : CAT_COLORS[i % CAT_COLORS.length];
    const len = (amount / total) * C;
    ring.append(svgEl('path', {
      d: arcPath(66, 66, R, (acc / C) * 2 * Math.PI, ((acc + len) / C) * 2 * Math.PI),
      fill: 'none', stroke: color, 'stroke-width': 20,
    }));
    acc += len;
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color;
    const label = document.createElement('span');
    label.className = 'name';
    label.textContent = name;
    const pct = document.createElement('b');
    pct.textContent = Math.round((amount / total) * 100) + '%';
    li.append(dot, label, pct);
    legend.append(li);
  });
  svg.append(ring);
  const center = svgEl('text', { x: 66, y: 71, 'text-anchor': 'middle', fill: '#3D2A2F', 'font-size': 13, 'font-weight': 700 });
  center.textContent = shortAmount(total) + '원';
  svg.append(center);
  container.append(svg, legend);
}

function moveHomeMonth(delta) {
  const d = new Date(homeYear, homeMonth + delta, 1);
  homeYear = d.getFullYear();
  homeMonth = d.getMonth();
  renderHome();
}

document.getElementById('home-prev').addEventListener('click', () => moveHomeMonth(-1));
// 홈에서 전체보기로 넘어가면 내역·통계도 홈에서 보던 달로 맞춘다.
document.getElementById('home-more-history').addEventListener('click', () => {
  histYear = homeYear;
  histMonth = homeMonth;
  histSelected = dateKey(homeYear, homeMonth, 1);
  renderHistory();
  statYear = homeYear;
  statMonth = homeMonth;
  statMode = 'month';
  renderStats();
});
// 지난 달 도넛 아래 '내역 보기': 그 달 내역 탭으로
document.getElementById('home-view-history').addEventListener('click', () => {
  histYear = homeYear;
  histMonth = homeMonth;
  histSelected = dateKey(homeYear, homeMonth, 1);
  renderHistory();
});
document.getElementById('home-more-stats').addEventListener('click', () => {
  statYear = homeYear;
  statMonth = homeMonth;
  statMode = 'month';
  renderStats();
});
document.getElementById('home-next').addEventListener('click', () => moveHomeMonth(1));

// ---------- 내역 탭 + : 달력에서 고른 날짜로 내역추가 ----------
let pendingTxDate = null;
document.querySelector('.hist-fab').addEventListener('click', () => {
  if (histMode !== 'cal') return;
  const [y, m, d] = histSelected.split('-').map(Number);
  pendingTxDate = new Date(y, m - 1, d);
});

// ---------- 내역 관리: 수정 · 복사 · 삭제 (앱을 끄면 사라짐, 저장 아님) ----------
let editingTx = null;
let pendingTxPrefill = null;
let sheetTx = null;
const txSheet = document.getElementById('tx-sheet');
const tsDelete = document.getElementById('ts-delete');

function isSpend(t) {
  return kindOf(t) === '지출';
}

function openTxSheet(t) {
  sheetTx = t;
  const [, m, d] = t.date.split('-').map(Number);
  document.getElementById('ts-name').textContent = t.name;
  document.getElementById('ts-meta').textContent = m + '/' + d + ' · ' + t.cat + ' · ' + kindOf(t);
  const amt = document.getElementById('ts-amount');
  amt.textContent = t.amount.toLocaleString('ko-KR') + '원';
  amt.className = kindOf(t) === '수입' ? 'in' : 'out';
  // 반복 지출로 생긴 내역은 여기서 고치지 않고 반복 지출 화면으로 안내
  document.getElementById('ts-actions').hidden = Boolean(t.recurring);
  document.getElementById('ts-note').hidden = !t.recurring;
  document.getElementById('ts-go-rec').hidden = !t.recurring;
  tsDelete.textContent = '삭제';
  tsDelete.classList.remove('is-confirm');
  txSheet.hidden = false;
}

function closeTxSheet() {
  txSheet.hidden = true;
  sheetTx = null;
}

document.getElementById('tx-sheet-scrim').addEventListener('click', closeTxSheet);
document.getElementById('ts-close').addEventListener('click', closeTxSheet);
document.getElementById('ts-edit').addEventListener('click', () => {
  pendingTxPrefill = { tx: sheetTx, mode: 'edit' };
  closeTxSheet();
  openScreen('s-add-tx');
});
document.getElementById('ts-copy').addEventListener('click', () => {
  pendingTxPrefill = { tx: sheetTx, mode: 'copy' };
  closeTxSheet();
  openScreen('s-add-tx');
});
// 삭제는 한 번 더 눌러야 실행 (실수 방지)
tsDelete.addEventListener('click', () => {
  if (!tsDelete.classList.contains('is-confirm')) {
    tsDelete.classList.add('is-confirm');
    tsDelete.textContent = '한 번 더 누르면 삭제';
    return;
  }
  const i = TX_DATA.indexOf(sheetTx);
  if (i >= 0) TX_DATA.splice(i, 1);
  closeTxSheet();
  refreshData();
});
document.getElementById('ts-go-rec').addEventListener('click', () => {
  closeTxSheet();
  openScreen('s-recurring');
});

// 내역추가 저장: 새 내역은 추가, 수정이면 그 내역을 고친다
document.getElementById('tx-save').addEventListener('click', () => {
  if (!amountDigits) return;
  const memo = document.getElementById('tx-memo').value.trim();
  const values = {
    date: dateKey(txDate.getFullYear(), txDate.getMonth(), txDate.getDate()),
    name: memo || txSub.value,
    cat: txSub.value,
    kind: txKind.value,
    amount: Number(amountDigits),
  };
  if (editingTx) Object.assign(editingTx, values);
  else TX_DATA.push(values);
  editingTx = null;
  refreshData();
  goBack();
});

// ---------- 초기화 ----------
// ---------- 모바일로 보기 (Electron 창에서만) ----------
async function openMobileModal() {
  const info = await window.gagyebbu.mobileInfo();
  const qr = document.getElementById('mobile-qr');
  if (info.ok) {
    qr.innerHTML = info.qrSvg;
    document.getElementById('mobile-url').textContent = info.url;
  } else {
    qr.replaceChildren();
    document.getElementById('mobile-url').textContent = '와이파이 연결을 찾지 못했어요';
  }
  document.getElementById('mobile-modal').hidden = false;
}

function closeMobileModal() {
  document.getElementById('mobile-modal').hidden = true;
}

async function init() {
  // 폰 브라우저에서 열면 Electron 기능(기기 크기, 모바일로 보기)이 없으므로 툴바를 숨기고 건너뛴다
  if (window.gagyebbu) {
    const config = await window.gagyebbu.listDevices();
    buildOptions(config);
    select.value = config.defaultId;
    await choose(config.defaultId);
    select.addEventListener('change', () => choose(select.value));
    document.getElementById('mobile-btn').addEventListener('click', openMobileModal);
    document.getElementById('mobile-scrim').addEventListener('click', closeMobileModal);
    document.getElementById('mobile-close').addEventListener('click', closeMobileModal);
  } else {
    document.body.classList.add('is-browser');
  }

  renderHome();
  renderHistory();
  renderStats();
  renderScreen();
}

init();
