const view = ({ '/admin': 'admin', '/juri': 'judge', '/layar': 'screen' })[location.pathname] || 'home';
const app = document.querySelector('#app');
const header = document.querySelector('#header');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notice');
const keySlot = `sicor:${view}:key`;
const accessRequired = view === 'judge' || view === 'admin';
const actions = [
  ['ts', 'T+S', 10], ['st', 'S.T', 20], ['sk', 'S.K', 30], ['sj', 'S.J', 40],
  ['t1', 'T1', -10], ['t2', 'T2', -20], ['p1', 'P1', -30], ['p2', 'P2', -40],
];
const statusNames = { ready: 'Siap dimulai', running: 'Sedang berjalan', paused: 'Dijeda', elapsed: 'Waktu habis', final: 'Partai selesai' };
const labels = { pending: 'Menunggu', approved: 'Sah', confirmed: 'Konfirmasi', rejected: 'Dibatalkan' };
const icons = {
  play: '<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5v14M15 5v14" stroke-width="2.8"/>',
  next: '<path d="m6 5 10 7-10 7z" fill="currentColor" stroke="none"/><path d="M19 5v14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  screen: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  tablet: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>',
  arrow: '<path d="m9 18 6-6-6-6"/>',
  launch: '<path d="M13 5h6v6M19 5l-9 9m6-2v6H5V7h6"/>',
  full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const icon = (name, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const emblem = (label = '') => `<span class="brand-emblem"><img src="/brand/tapak-suci-ar-raniry.jpg" alt="${label}" width="740" height="1600"></span>`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const colorName = (side) => side === 'yellow' ? 'Kuning' : 'Biru';
const pointLabel = (value) => value > 0 ? `+${value}` : String(value).replace('-', '−');
const labelOf = (action) => actions.find(([id]) => id === action)?.[1];
const formatTime = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const formatDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const formatArenaScore = new Intl.NumberFormat('id-ID', { minimumIntegerDigits: 2 });

function getStorage(slot) {
  try { return localStorage.getItem(slot); } catch { return null; }
}
const judgeSeatSlot = 'sicor:judge-seat';
let judgeSeat = '';
if (view === 'judge') {
  try {
    if (location.hash) sessionStorage.removeItem(judgeSeatSlot);
    else judgeSeat = sessionStorage.getItem(judgeSeatSlot) || '';
  } catch { /* The seat still works for this session. */ }
}
const accessSlot = () => judgeSeat ? `${keySlot}:${judgeSeat}` : keySlot;
let key = accessRequired ? location.hash.slice(1) || getStorage(accessSlot()) || '' : '';
if (location.hash && accessRequired) history.replaceState(null, '', location.pathname);
const scope = () => judgeSeat ? `${key}:${judgeSeat}` : key;
const queueSlot = () => `sicor:queue:${scope()}`;
const failedSlot = () => `sicor:conflicts:${scope()}`;
const cacheSlot = () => `sicor:last:v2:${view}:${scope()}`;
function loadList(slot) {
  try { return JSON.parse(getStorage(slot) || '[]'); } catch { return []; }
}
let queue = loadList(queueSlot()).map((item) => ({ ...item, delayed: true }));
let failed = loadList(failedSlot());
let state;
let connected = false;
let received = 0;
let frozenArenaTime;
let lastArenaScore;
let usingCache = false;
let version = 0;
let shareAddress = '';
let signature = '';
let polling = false;
let sending = false;
let mutating = false;
let section = 'desk';
let errorMessage = '';
let noticeTimeout;

const smoothScrolling = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
let wheelTarget;
let wheelDestination = 0;
let lastWheelAt = 0;

window.addEventListener('wheel', (event) => {
  if (!smoothScrolling.matches || !event.cancelable || event.ctrlKey || event.shiftKey
    || Math.abs(event.deltaX) >= Math.abs(event.deltaY)
    || (event.deltaMode === 0 && Math.abs(event.deltaY) < 45)) return;

  const root = document.scrollingElement;
  if (!root) return;
  for (let target = event.target; target instanceof Element; target = target.parentElement) {
    if (!(target instanceof HTMLElement)) continue;
    if (target === document.body) target = root;
    const range = target.scrollHeight - target.clientHeight;
    if (range > 1 && (target === root || /^(auto|scroll)$/.test(getComputedStyle(target).overflowY))) {
      const now = performance.now();
      const sameScroll = wheelTarget === target && now - lastWheelAt < 300
        && Math.sign(wheelDestination - target.scrollTop) === Math.sign(event.deltaY);
      const start = sameScroll ? wheelDestination : target.scrollTop;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? target.clientHeight : 1;
      const next = Math.min(range, Math.max(0, start + event.deltaY * unit));
      if (Math.abs(next - target.scrollTop) > 1) {
        event.preventDefault();
        wheelTarget = target;
        wheelDestination = next;
        lastWheelAt = now;
        target.scrollTo({ top: next, behavior: 'smooth' });
        return;
      }
    }
    if (target === root || (target instanceof HTMLDialogElement && target.open)) break;
  }
}, { passive: false });

function toast(message) {
  notice.textContent = message;
  notice.classList.toggle('shown', Boolean(message));
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => notice.classList.remove('shown'), 3500);
}
function link(path, label, glyph) {
  const active = location.pathname === path;
  return `<a href="${path}" class="nav-link${active ? ' active' : ''}"${active ? ' aria-current="page"' : ''} title="${label}">${icon(glyph, 16)}<span class="nav-label">${label}</span></a>`;
}
header.innerHTML = `<div class="topbar"><a class="brand" href="/sicor" aria-label="Beranda SICOR">${emblem()}<span class="brand-wordmark">SICOR<small>Tapak Suci</small></span></a>
  ${accessRequired ? `<button type="button" class="sidebar-toggle" aria-controls="room-navigation" aria-expanded="true" aria-label="Ciutkan sidebar">${icon('arrow', 19)}</button>` : ''}
  <nav id="room-navigation" aria-label="Navigasi ruang">${link('/admin', 'Meja Dewan', 'grid')}${link('/juri', 'Tablet Juri', 'tablet')}${link('/layar', 'Layar Arena', 'screen')}</nav>
  <div id="connection" class="connection" role="status"></div></div>`;
document.body.dataset.view = view;
const arenaThemeSlot = 'sicor:arena-theme';
function setArenaTheme(theme) {
  document.body.dataset.arenaTheme = theme;
  if (view === 'screen') {
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#101119' : '#f3f0e8';
    const picker = document.querySelector('#arena-theme');
    if (picker) picker.value = theme;
  }
}
if (view === 'screen' || view === 'admin') {
  setArenaTheme(getStorage(arenaThemeSlot) === 'dark' ? 'dark' : 'light');
  window.addEventListener('storage', (event) => {
    if (event.key === arenaThemeSlot || event.key === null) {
      setArenaTheme(getStorage(arenaThemeSlot) === 'dark' ? 'dark' : 'light');
    }
  });
}
if (accessRequired) {
  const toggle = header.querySelector('.sidebar-toggle');
  const sidebarSlot = 'sicor:sidebar-collapsed';

  function setSidebar(collapsed) {
    document.body.dataset.sidebar = collapsed ? 'collapsed' : 'expanded';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    const label = collapsed ? 'Buka sidebar' : 'Ciutkan sidebar';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }

  setSidebar(getStorage(sidebarSlot) === 'true');
  toggle.addEventListener('click', () => {
    const collapsed = toggle.getAttribute('aria-expanded') === 'true';
    setSidebar(collapsed);
    try { localStorage.setItem(sidebarSlot, String(collapsed)); } catch { /* The current page still responds. */ }
  });
}


async function request(path, payload, format = 'json') {
  const response = await fetch(path, {
    method: payload ? 'POST' : 'GET',
    headers: { 'X-SICOR-Key': key, 'X-SICOR-View': view,
      ...(judgeSeat && { 'X-SICOR-Seat': judgeSeat }),
      ...(payload && { 'Content-Type': 'application/json' }) },
    ...(payload && { body: JSON.stringify(payload) }),
    signal: AbortSignal.timeout(format === 'blob' ? 30000 : 2600),
    cache: 'no-store',
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw Object.assign(new Error(detail.error || 'Server belum tersedia.'), { status: response.status });
  }
  return format === 'blob' ? response.blob() : response.json();
}
function accept(snapshot) {
  usingCache = false;
  state = snapshot;
  document.title = `SICOR · ${view === 'judge' ? `Juri ${snapshot.seat}` : view === 'screen' ? 'Layar Arena' : 'Meja Dewan'}`;
  received = performance.now();
  frozenArenaTime = undefined;
  if (view === 'judge' || view === 'screen') {
    try { localStorage.setItem(cacheSlot(), JSON.stringify(snapshot)); } catch { /* The open page retains the last snapshot. */ }
  }
}
function remainingTime() {
  if (!state?.match) return 0;
  if (frozenArenaTime !== undefined) return frozenArenaTime;
  const { phase, remaining } = state.match;
  const running = phase === 'running' && !usingCache;
  return Math.max(0, remaining - (running ? performance.now() - received : 0));
}
function secondsLeft() {
  return Math.ceil(remainingTime() / 1000);
}
function clockText() {
  const seconds = secondsLeft();
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function scoreText(score) {
  return formatArenaScore.format(score).replace('-', '−');
}
function tick() {
  const time = clockText();
  document.querySelectorAll('[data-clock]').forEach((element) => {
    if (element.textContent !== time) element.textContent = time;
  });
  if ((view === 'screen' || view === 'admin') && state?.match) {
    const clock = document.querySelector('[data-arena-clock]');
    if (clock && clock.dataset.arenaClock !== time) {
      clock.dataset.arenaClock = time;
      clock.setAttribute('aria-label', time);
      clock.textContent = time;
    }
    const progress = document.querySelector('[data-clock-progress]');
    if (progress) progress.value = remainingTime();
    const urgent = connected && state.match.phase === 'running' && secondsLeft() <= 10;
    document.querySelector('.arena-clock')?.classList.toggle('urgent', urgent);
  }
  if (view === 'judge' && state?.match) {
    const allowed = !usingCache && state.match.phase === 'running' && secondsLeft() > 0 && state.seat <= state.match.judges;
    document.querySelectorAll('[data-score]').forEach((button) => { button.disabled = !allowed; });
  }
}
function updateConnection() {
  const el = document.querySelector('#connection');
  el.hidden = view === 'home';
  if (el.hidden) return;
  el.classList.toggle('ok', connected);
  const title = connected ? 'Server terhubung' : state ? 'Koneksi terputus' : 'Belum terhubung';
  if (el.dataset.status !== title) {
    el.dataset.status = title;
    el.title = title;
    el.innerHTML = `<span class="connection-dot" aria-hidden="true"></span><span class="connection-text">${title}</span>`;
  }
}
function home() {
  return `<section class="landing" aria-labelledby="home-title">
    <div class="landing-hero">
      <div class="landing-main">
        <p class="hero-organizer">${emblem()} <span>UKM Tapak Suci<br>UIN Ar-Raniry</span></p>
        <h1 id="home-title">Digital Scoring<br><em>Tapak Suci</em></h1>
        <p class="hero-copy">Penilaian pertandingan dari meja dewan dan tablet juri, dengan skor langsung di layar arena.</p>
        <a class="button hero-button" href="/admin">Buka Meja Dewan ${icon('arrow', 18)}</a>
      </div>
      <div class="hero-art"><img src="/brand/maskot-tapak-suci-arena.webp" alt="Maskot elang Tapak Suci" width="860" height="1135" fetchpriority="high"></div>
    </div>
    <div class="role-cards" aria-label="Ruang penilaian">${[
      ['/admin', 'grid', 'Meja Dewan', 'Atur partai, tinjau nilai, dan kunci hasil.'],
      ['/juri', 'tablet', 'Tablet Juri', 'Pilih posisi juri untuk memasukkan nilai dan penalti.'],
      ['/layar', 'screen', 'Layar Arena', 'Tampilkan skor resmi, timer, dan hasil.'],
    ].map(([path, glyph, title, text]) => `<a class="panel role-card" href="${path}"><span class="role-icon">${icon(glyph, 23)}</span><div><h2>${title}</h2><p>${text}</p></div><span class="role-link">${icon('arrow', 19)}</span></a>`).join('')}</div>
  </section>`;
}
function login() {
  const seatField = view === 'judge'
    ? `<label>Posisi juri<select name="seat">${[1, 2, 3, 4].map((seat) => `<option value="${seat}"${judgeSeat === String(seat) ? ' selected' : ''}>Juri ${seat}</option>`).join('')}</select></label>`
    : '';
  const title = view === 'admin' ? 'Meja Dewan' : 'Tablet Juri';
  const guidance = view === 'admin' ? 'Masukkan kode akses meja dewan.' : 'Pilih posisi juri dan masukkan kode akses.';
  return `<section class="login" aria-labelledby="login-title">
    <div class="login-brand">${emblem('Lambang UKM Tapak Suci UIN Ar-Raniry')}<div><strong>SICOR</strong><span>Tapak Suci · UIN Ar-Raniry</span></div></div>
    <div class="login-content"><span class="role-icon">${icon(view === 'admin' ? 'grid' : 'tablet', 24)}</span>
      <h1 id="login-title">${title}</h1><p>${guidance}</p>
      <form id="access">${seatField}<label>Kode akses<input name="code" type="password" required maxlength="30" autocomplete="off"></label><button class="button primary">Masuk ${icon('arrow', 17)}</button></form>
      <p id="access-error" class="error" role="alert"></p>
    </div>
  </section>`;
}
function arenaCorner(side, bumped) {
  const { match, score } = state;
  const athlete = match[side];
  const value = scoreText(score[side]);
  const winner = match.result?.winner === side;
  return `<section class="arena-corner ${side}" aria-label="Sudut ${colorName(side)}">
    <div class="arena-score-window">
      <strong class="arena-score${bumped ? ' score-updated' : ''}" role="img" aria-label="${score[side]}">${value}</strong>
    </div>
    <div class="arena-nameplate">
      <div><h3>${esc(athlete.name)}</h3><p>${esc(athlete.team)}</p></div>
      <span class="arena-side-label" aria-hidden="true">${colorName(side)}</span>
      ${winner ? '<span class="arena-winner">Pemenang</span>' : ''}
    </div>
  </section>`;
}
function arenaTools() {
  const dark = document.body.dataset.arenaTheme === 'dark';
  return `<div class="arena-tools">
    <a href="/" class="arena-back" aria-label="Beranda SICOR">${icon('arrow', 16)} SICOR</a>
    <div class="arena-settings">
      <label for="arena-theme">Tema monitor</label>
      <select id="arena-theme"><option value="light"${dark ? '' : ' selected'}>Cerah</option><option value="dark"${dark ? ' selected' : ''}>Gelap</option></select>
      <button class="arena-full" data-full aria-label="Layar penuh" title="Layar penuh">${icon('full', 18)} <span>Layar penuh</span></button>
    </div>
  </div>`;
}
function arenaWaiting(title, detail) {
  return `<section class="arena-display"><div class="arena-waiting">
    ${emblem('Lambang Tapak Suci')}<h1>${title}</h1><p>${detail}</p>
  </div>${arenaTools()}</section>`;
}
function arenaDisplay(preview = false) {
  const { match, score } = state;
  const changed = (side) => connected && lastArenaScore?.id === match.id && lastArenaScore[side] !== score[side];
  const scoreCharacters = Math.max(...[score.yellow, score.blue].map((value) => {
    const text = scoreText(value);
    const separators = text.split('.').length - 1;
    return text.length - separators * .5;
  }));
  const phase = connected ? match.phase : 'offline';
  const status = phase === 'offline'
    ? 'Koneksi terputus'
    : match.result?.winner === 'draw' ? 'Hasil seri' : phase === 'running' ? 'Berlangsung' : statusNames[phase];
  const finished = match.phase === 'final';
  const time = clockText();
  const titleTag = preview ? 'h3' : 'h1';
  const board = `<section class="arena-display${preview ? ' arena-preview' : ''}">
    <div class="arena-cabinet">
      <div class="arena-frieze" aria-hidden="true"><span><i></i></span><span><i></i></span><span><i></i></span></div>
      <header class="arena-masthead">
        <div class="arena-meta">${emblem('Lambang Tapak Suci')}<span>Partai ${esc(match.number)}</span><span>${esc(match.arena)}</span><span>${esc(match.category)}</span></div>
        <div class="arena-identity"><${titleTag}>${esc(match.title)}</${titleTag}></div>
      </header>
      <div class="arena-board" data-score-characters="${scoreCharacters}">
        ${arenaCorner('yellow', changed('yellow'))}
        <div class="arena-center">
          <div class="arena-round">Babak ${match.round} / ${match.rounds}</div>
          <div class="arena-clock">
            ${finished ? '<strong class="arena-final">Hasil akhir</strong>' : `<strong class="arena-clock-time" role="img" aria-label="${time}" data-arena-clock="${time}">${time}</strong>
              <progress data-clock-progress max="${match.duration * 1000}" value="${remainingTime()}" aria-hidden="true"></progress>`}
          </div>
          <div class="arena-status ${phase}" role="status">${status}</div>
          ${!connected ? '<p class="arena-stale">Skor terakhir</p>' : ''}
        </div>
        ${arenaCorner('blue', changed('blue'))}
      </div>
    </div>
    ${preview ? '' : arenaTools()}
  </section>`;
  lastArenaScore = { id: match.id, ...score };
  return board;
}
function devices() {
  const { devices, lanAddresses } = state;
  const localAdmin = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const address = shareAddress || (localAdmin ? lanAddresses[0] : '');
  const origin = address ? `http://${address}:${location.port || '80'}` : location.origin;
  const LAN = localAdmin && lanAddresses.length
    ? `<label class="address">Alamat untuk tablet<select id="share-address">${lanAddresses.map((ip) => `<option ${ip === address ? 'selected' : ''}>${ip}</option>`).join('')}</select></label>`
    : '';
  return `${LAN}<div class="device-list">${devices.map(({ seat, key: judgeKey, connected: present, name }) => {
    const url = `${origin}/juri#${judgeKey}`;
    return `<div class="device"><div class="device-icon">${icon('tablet', 18)}</div><div class="device-title"><strong>Juri ${seat}</strong>${name ? `<span class="device-judge-name">${esc(name)}</span>` : ''}<small><i class="${present ? 'online' : ''}"></i>${present ? 'Terhubung' : 'Belum terhubung'}</small></div>
      <button class="button mini outline" data-copy="${url}">Salin</button><a class="icon-button" href="/juri#${judgeKey}" target="_blank" rel="noopener" aria-label="Buka Juri ${seat}">${icon('launch', 17)}</a></div>`;
  }).join('')}</div>`;
}
function eventLine(event, controls) {
  const judge = event.seat ? `Juri ${event.seat}${event.judgeName ? ` · ${esc(event.judgeName)}` : ''} · ` : '';
  return `<div class="event-row"><span class="event-points ${event.side}">${pointLabel(event.points)}</span>
    <div class="event-info"><strong>${labelOf(event.action)} · Sudut ${colorName(event.side)}</strong><small>${judge}Babak ${event.round} · ${esc(event.reason)} · ${formatTime.format(event.at)}</small></div>
    <span class="event-status ${event.status}">${labels[event.status]}</span>
    ${controls ? `<div class="event-buttons">${event.status === 'pending' ? `<button class="button mini accept" data-event="${event.id}" data-command="approve">Sahkan</button>` : ''}
      ${event.status !== 'rejected' ? `<button class="button outline mini" data-event="${event.id}" data-command="reject">Batalkan</button>` : ''}</div>` : ''}</div>`;
}
function adminDesk() {
  const { match, events } = state;
  const pending = events.filter(({ status }) => status === 'pending');
  const list = ({ pending, all: events, desk: events.slice(0, 12) })[section];
  const canConfigure = match.phase === 'ready' && match.round === 1 && !events.length;
  return `<div class="dashboard">
    <div class="page-heading"><div><div class="eyebrow">${esc(match.title)} <span>/</span> ${esc(match.arena)}</div><h1>Meja Dewan</h1></div>
    <a class="button outline" href="/layar" target="_blank" rel="noopener">${icon('screen')} Buka layar ${icon('launch', 15)}</a></div>
    ${!connected ? '<p class="connection-alert">Koneksi ke server terputus. Kontrol tersedia lagi saat tersambung.</p>' : ''}
    <div class="desk-grid">
    <section class="panel match-panel"><div class="panel-top"><h2>Pratinjau Layar Arena</h2>
    ${canConfigure || match.result ? `<button class="button outline mini" data-config ${connected ? '' : 'disabled'}>${match.result ? 'Partai baru' : 'Atur partai'}</button>` : ''}</div>
    ${arenaDisplay(true)}
    <div class="controls"><div><span>${match.result ? 'Hasil dikunci' : 'Kontrol pertandingan'}</span><small>${match.mode === 'consensus' ? `2 juri · Jendela ${match.window} detik` : 'Pengesahan admin'}</small></div>
    <div class="control-buttons">
    ${[
      [['ready', 'paused'].includes(match.phase), 'start', match.phase === 'paused' ? 'Lanjutkan babak' : 'Mulai babak', true],
      [match.phase === 'running', 'pause', 'Jeda', true],
      [['paused', 'elapsed'].includes(match.phase) && match.round < match.rounds, 'next', 'Babak berikutnya', true],
      [['paused', 'elapsed'].includes(match.phase), 'finish', 'Tetapkan hasil', false],
    ].filter(([show]) => show).map(([, cmd, label, primary]) => `<button class="button ${primary ? 'primary' : 'outline'}" data-command="${cmd}" ${connected ? '' : 'disabled'}>${icon(({ start: 'play', pause: 'pause', next: 'next', finish: 'check' })[cmd], 16)}${label}</button>`).join('')}</div></div>
    </section>
    <aside class="panel device-panel"><div class="panel-top"><div><div class="eyebrow">JARINGAN ARENA</div><h2>Tablet juri</h2></div><span class="count">${state.devices.filter((device) => device.connected).length}/${state.devices.length}</span></div>
    ${devices()}<p class="device-note">Bagikan tautan sesuai posisi juri.</p>
    ${match.result ? '' : `<button class="button outline mini judge-names-button" data-judge-names ${connected ? '' : 'disabled'}>Ubah nama juri</button>`}</aside>
    </div>
    <div class="desk-grid lower">
    <section class="panel activity"><div class="panel-top"><div><div class="eyebrow">PENILAIAN</div><h2>${section === 'pending' ? 'Tinjauan input' : 'Aktivitas partai'}</h2></div><div class="switcher"><button data-section="desk" class="${section === 'desk' ? 'selected' : ''}">Terbaru</button><button data-section="all" class="${section === 'all' ? 'selected' : ''}">Semua</button><button data-section="pending" class="${section === 'pending' ? 'selected' : ''}">Menunggu <b>${pending.length}</b></button></div></div>
    ${list.length ? list.map((event) => eventLine(event, connected && !match.result)).join('') : '<div class="empty">' + icon('list', 24) + '<p>Belum ada input di daftar ini.</p></div>'}</section>
    ${archivePanel()}
    </div></div>`;
}

function archivePanel() {
  return `<aside class="panel archive"><div class="panel-top"><div><div class="eyebrow">REKAP</div><h2>Hasil partai</h2></div><div class="export-buttons">
    ${state.history.length ? '<button class="button outline mini" data-export>CSV</button>' : ''}
    ${state.match || state.history.length ? '<button class="button outline mini" data-export-workbook>Excel</button>' : ''}
    </div></div>
    ${state.history.length ? `<div class="archive-list">${state.history.map((item) => `<details><summary>Partai ${esc(item.number)} <strong>${item.result.score.yellow} : ${item.result.score.blue}</strong></summary>
    <p>${esc(item.yellow.name)} × ${esc(item.blue.name)}</p><p>${item.result.winner === 'draw' ? 'Seri' : `Menang · ${esc(item[item.result.winner].name)}`}</p><small>${formatDate.format(item.result.at)}</small></details>`).join('')}</div>` : '<div class="empty">' + icon('clock', 24) + '<p>Hasil muncul setelah partai dikunci.</p></div>'}</aside>`;
}
function emptyArena() {
  if (view === 'admin') {
    return `<div class="dashboard">
      <div class="page-heading"><h1>Meja Dewan</h1></div>
      <div class="desk-grid">
        <section class="panel match-panel arena-setup">
          <h2>Belum ada partai aktif</h2>
          <p>${connected ? 'Isi data acara dan pesilat untuk menyiapkan partai.' : 'Kontrol tersedia saat server terhubung.'}</p>
          <button class="button primary" data-config ${connected ? '' : 'disabled'}>Buat partai</button>
        </section>
        ${archivePanel()}
      </div>
    </div>`;
  }
  if (view === 'judge') {
    return `<section class="judge-desk">
      <div class="page-heading"><h1>Tablet Juri ${state.seat}</h1></div>
      <div class="panel arena-setup"><h2>Belum ada partai aktif</h2><p>Meja Dewan akan menyiapkan partai.</p></div>
    </section>`;
  }
  return arenaWaiting('Belum ada partai aktif', connected
    ? 'Skor dan timer akan tampil saat Meja Dewan membuat partai.' : 'Menunggu koneksi ke server arena.');
}
function judgeDesk() {
  const { match, seat, events } = state;
  const count = queue.length;
  return `<section class="judge-desk"><div class="page-heading"><div><div class="eyebrow">${esc(match.arena)} / PARTAI ${esc(match.number)}</div><h1>Tablet Juri ${seat}</h1>${state.judgeName ? `<p class="judge-name">${esc(state.judgeName)}</p>` : ''}<p>${esc(match.category)}</p></div>
    <div class="judge-clock timebox"><span class="round-label">BABAK ${match.round} / ${match.rounds}</span><strong data-clock>${clockText()}</strong><span class="match-status ${match.phase}">${statusNames[match.phase]}</span></div></div>
    ${!connected ? '<p class="connection-alert">Server terputus. Input yang tersimpan akan dikirim untuk ditinjau saat tersambung.</p>' : ''}
    ${seat > match.judges ? '<p class="connection-alert">Posisi juri ini tidak aktif pada partai sekarang.</p>' : ''}
    <div class="judge-sides">${['yellow', 'blue'].map((side) => {
      const buttons = (penalty) => actions.filter(([, , points]) => (points < 0) === penalty)
        .map(([id, label, points]) => `<button class="score-button ${penalty ? 'penalty' : ''}" data-score="${id}" data-side="${side}" aria-label="${label} ${pointLabel(points)} Sudut ${colorName(side)}"><span>${label}</span><strong>${pointLabel(points)}</strong></button>`).join('');
      return `<article class="panel judge-side ${side}"><div class="side-heading"><div><span class="corner"><i></i> SUDUT ${colorName(side).toUpperCase()}</span><h2>${esc(match[side].name)}</h2><p>${esc(match[side].team)}</p></div><div class="judge-score"><span>Skor sah</span><strong class="judge-total">${state.score[side]}</strong></div></div>
      <div class="score-group"><h3>Nilai</h3><div class="score-buttons">${buttons(false)}</div></div>
      <div class="score-group"><h3>Penalti</h3><div class="score-buttons">${buttons(true)}</div></div></article>`;
    }).join('')}</div>
    <section class="panel activity judge-activity"><div class="panel-top"><div><div class="eyebrow">PENGIRIMAN</div><h2>Input saya</h2></div><span class="count">${count} di antrean</span></div>
    ${failed.length ? `<details class="connection-alert conflict"><summary>${failed.length} input gagal masuk. Catat dan laporkan ke meja dewan.</summary><ul>${failed.map(({ item, reason }) => `<li>${formatTime.format(item.capturedAt)} · Partai ${esc(item.number)} · Babak ${item.round} · ${colorName(item.side)} ${labelOf(item.action)} · ${esc(reason)}</li>`).join('')}</ul><button class="button mini outline" data-clear-failed>Sudah dicatat</button></details>` : ''}
    ${events.length ? events.slice(0, 8).map((event) => eventLine(event, false)).join('') : '<div class="empty"><p>Input akan tercatat di sini.</p></div>'}</section></section>`;
}
function render() {
  updateConnection();
  const next = JSON.stringify([view, state && { ...state, now: undefined, match: { ...state.match, remaining: undefined } }, connected, section, queue.length, failed.length, Boolean(key), shareAddress]);
  if (signature === next) { tick(); return; }
  signature = next;
  const focus = document.activeElement;
  const keepCode = focus?.closest('#access');
  if (keepCode && !state) return;
  if (view === 'home') app.innerHTML = home();
  else if (accessRequired && !state) {
    app.innerHTML = login();
    document.querySelector('#access-error').textContent = errorMessage;
  } else if (!state) app.innerHTML = arenaWaiting('Menunggu server arena', 'Layar akan terbuka saat server terhubung.');
  else if (!state.match) app.innerHTML = emptyArena();
  else app.innerHTML = ({ screen: arenaDisplay, judge: judgeDesk, admin: adminDesk })[view]();
  const board = app.querySelector('[data-score-characters]');
  if (board) board.style.setProperty('--score-characters', board.dataset.scoreCharacters);
  tick();
}
async function poll() {
  if (view === 'home' || (accessRequired && !key) || polling || mutating || sending) return;
  polling = true;
  const pollVersion = version;
  try {
    const snapshot = await request('/api/state');
    if (pollVersion !== version) return;
    connected = true;
    errorMessage = '';
    if (accessRequired) {
      try { localStorage.setItem(accessSlot(), key); } catch { /* The key still works for this session. */ }
    }
    accept(snapshot);
  } catch (error) {
    if (pollVersion !== version) return;
    if ((view === 'screen' || view === 'admin') && connected) frozenArenaTime = remainingTime();
    connected = false;
    if (error.status === 401) {
      state = undefined;
      errorMessage = error.message;
      key = '';
      try { localStorage.removeItem(accessSlot()); } catch { /* The rejected key is removed from memory. */ }
    } else if (!state) errorMessage = 'Server arena belum terhubung. Coba lagi setelah jaringan tersambung.';
  } finally {
    polling = false;
    render();
    const status = document.querySelector('#access-error');
    if (status) status.textContent = errorMessage;
  }
  if (connected && view === 'judge') await flush();
}
function saveQueue(items) {
  localStorage.setItem(queueSlot(), JSON.stringify(items));
  queue = items;
}
function markDelayed() {
  saveQueue(queue.map((item) => ({ ...item, delayed: true })));
}
async function flush() {
  if (!connected || sending || !queue.length) return;
  sending = true;
  let saved = false;
  try {
    while (queue.length && connected) {
      const item = queue[0];
      try {
        await request('/api/score', { ...item, delayed: item.delayed || Date.now() - item.capturedAt > 1500 });
      } catch (error) {
        if (![400, 403, 409].includes(error.status)) {
          markDelayed();
          connected = false;
          break;
        }
        if (!failed.some((entry) => entry.item.id === item.id)) {
          const conflicts = [...failed, { item, reason: error.message }];
          localStorage.setItem(failedSlot(), JSON.stringify(conflicts));
          failed = conflicts;
        }
        toast('Ada input yang perlu dilaporkan ke dewan.');
      }
      saveQueue(queue.filter(({ id }) => id !== item.id));
      saved = true;
    }
  } catch {
    connected = false;
    toast('Penyimpanan tablet bermasalah. Beri tahu meja dewan.');
  } finally {
    sending = false;
    render();
  }
  if (saved && connected) void poll();
}
function inputScore(button) {
  if (!state?.match || usingCache || button.disabled || !secondsLeft()) return;
  const { match } = state;
  const random = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  try {
    saveQueue([...queue, { id, matchId: match.id, number: match.number, round: match.round, side: button.dataset.side,
      action: button.dataset.score, run: match.run, delayed: !connected, capturedAt: Date.now() }]);
    toast(connected ? 'Input dicatat.' : 'Input tersimpan di tablet.');
    render();
    void flush();
  } catch {
    toast('Input gagal disimpan. Hubungi meja dewan.');
  }
}
async function adminCommand(type, extra = {}) {
  if (mutating || !connected) return;
  dialog.querySelector('.form-error')?.remove();
  mutating = true;
  version += 1;
  try {
    accept(await request('/api/admin', { type, matchId: state.match?.id ?? null, ...extra }));
    render();
    return true;
  } catch (error) {
    if (!error.status) {
      connected = false;
      render();
    }
    if (dialog.open) {
      const message = document.createElement('p');
      message.className = 'form-error';
      message.setAttribute('role', 'alert');
      message.textContent = error.message;
      dialog.querySelector('.dialog-actions').before(message);
    } else toast(error.message);
    return false;
  } finally {
    mutating = false;
  }
}
function configDialog() {
  const match = state.match;
  const field = (name, label, value, attributes = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attributes} required></label>`;
  const number = match?.result && /^\d{1,11}$/.test(match.number)
    ? String(Number(match.number) + 1).padStart(match.number.length, '0') : match?.number;
  const setupTitle = !match ? 'Buat partai' : match.result ? 'Partai baru' : 'Atur partai';
  dialog.innerHTML = `<form id="config-form"><div class="dialog-heading"><h2>${setupTitle}</h2><button type="button" class="icon-button" data-close aria-label="Tutup">×</button></div>
    <div class="form-grid">
      ${field('title', 'Nama acara', match?.title, 'maxlength="80"')}
      ${field('arena', 'Arena', match?.arena, 'maxlength="30"')}
      ${field('number', 'Nomor partai', number, 'maxlength="12"')}
      ${field('category', 'Kategori', match?.category, 'maxlength="80"')}
      ${field('yellow', 'Nama pesilat kuning', match?.result ? '' : match?.yellow.name, 'maxlength="80"')}
      ${field('yellowTeam', 'Kontingen kuning', match?.result ? '' : match?.yellow.team, 'maxlength="80"')}
      ${field('blue', 'Nama pesilat biru', match?.result ? '' : match?.blue.name, 'maxlength="80"')}
      ${field('blueTeam', 'Kontingen biru', match?.result ? '' : match?.blue.team, 'maxlength="80"')}
      ${field('rounds', 'Jumlah babak', match?.rounds ?? 2, 'type="number" min="1" max="5"')}
      ${field('duration', 'Detik per babak', match?.duration ?? 120, 'type="number" min="15" max="600"')}
      ${field('judges', 'Jumlah juri', match?.judges ?? 4, 'type="number" min="1" max="4"')}
      ${field('window', 'Jendela kesepakatan (detik)', match?.window ?? 3, 'type="number" min="1" max="10"')}
      <label class="wide">Pengesahan nilai<select name="mode"><option value="consensus" ${match?.mode !== 'review' ? 'selected' : ''}>Otomatis jika cocok dari 2 juri</option><option value="review" ${match?.mode === 'review' ? 'selected' : ''}>Tinjauan admin untuk setiap input</option></select></label>
    </div><div class="dialog-actions"><button type="button" class="button outline" data-close>Batal</button><button class="button primary">Simpan partai</button></div></form>`;
  dialog.showModal();
}
function finishDialog() {
  const { match, events } = state;
  if (events.some(({ status }) => status === 'pending')) {
    section = 'pending';
    render();
    toast('Tinjau seluruh input yang masih menunggu sebelum menetapkan hasil.');
    return;
  }
  dialog.innerHTML = `<form id="finish-form"><div class="dialog-heading"><h2>Tetapkan hasil</h2><button type="button" class="icon-button" data-close aria-label="Tutup">×</button></div>
    <p>Partai ${esc(match.number)} · Skor ${state.score.yellow} : ${state.score.blue}</p>
    <label>Hasil resmi<select name="winner" required><option value="">Pilih hasil</option><option value="yellow">Kuning · ${esc(match.yellow.name)}</option><option value="blue">Biru · ${esc(match.blue.name)}</option><option value="draw">Seri</option></select></label>
    <p class="muted">Pastikan semua tablet sudah mengirim antreannya. Skor dan hasil dikunci setelah konfirmasi.</p>
    <div class="dialog-actions"><button type="button" class="button outline" data-close>Batal</button><button class="button primary">Kunci hasil</button></div></form>`;
  dialog.showModal();
}
function judgeNamesDialog() {
  const { id, judges, judgeNames } = state.match;
  dialog.innerHTML = `<form id="judge-names-form" data-match-id="${esc(id)}">
    <div class="dialog-heading"><h2>Nama juri</h2><button type="button" class="icon-button" data-close aria-label="Tutup">×</button></div>
    <p>Nama yang disimpan dipakai untuk input yang diterima setelah perubahan.</p>
    <div class="form-grid">${Array.from({ length: judges }, (_, index) =>
      `<label>Juri ${index + 1}<input name="judge${index + 1}" value="${esc(judgeNames?.[index])}" maxlength="80"></label>`).join('')}</div>
    <div class="dialog-actions"><button type="button" class="button outline" data-close>Batal</button><button class="button primary">Simpan nama</button></div>
  </form>`;
  dialog.showModal();
}
function confirmCommand(button) {
  const { command, event } = button.dataset;
  const titles = { reject: 'Batalkan input?', next: 'Akhiri babak ini?' };
  if (!titles[command]) {
    void adminCommand(command, { eventId: event });
    return;
  }
  dialog.innerHTML = `<form id="confirm-form" data-command="${command}" data-event="${event || ''}"><div class="dialog-heading"><h2>${titles[command]}</h2></div>
    <p>${command === 'reject' ? 'Jika input tergabung dalam satu kesepakatan, seluruh kelompok input ikut dibatalkan.' : 'Timer akan disiapkan untuk babak berikutnya. Skor partai tetap diteruskan.'}</p>
    <div class="dialog-actions"><button type="button" class="button outline" data-close>Kembali</button><button class="button primary">${command === 'reject' ? 'Batalkan input' : 'Siapkan babak'}</button></div></form>`;
  dialog.showModal();
}
function exportCSV() {
  const rows = [['Partai', 'Arena', 'Kategori', 'Pesilat Kuning', 'Pesilat Biru', 'Skor Kuning', 'Skor Biru', 'Hasil', 'Waktu']];
  for (const match of state.history) {
    const { result } = match;
    rows.push([match.number, match.arena, match.category, match.yellow.name, match.blue.name, result.score.yellow,
      result.score.blue, result.winner === 'draw' ? 'Seri' : match[result.winner].name, new Date(result.at).toISOString()]);
  }
  const cell = (value) => {
    const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(value) ? `'${value}` : String(value);
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const file = new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  downloadFile(file, 'hasil-sicor.csv');
}
function downloadFile(file, filename) {
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function exportWorkbook() {
  try {
    downloadFile(await request('/api/export/xlsx', undefined, 'blob'), 'hasil-sicor.xlsx');
  } catch (error) {
    toast(error.message);
  }
}
document.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = Object.fromEntries(new FormData(form));
  if (form.id === 'access') {
    if (view === 'judge') {
      judgeSeat = data.seat;
      try { sessionStorage.setItem(judgeSeatSlot, judgeSeat); } catch { /* The seat still works for this session. */ }
    }
    key = data.code.trim();
    queue = loadList(queueSlot()).map((item) => ({ ...item, delayed: true }));
    failed = loadList(failedSlot());
    errorMessage = '';
    await poll();
    return;
  }
  let done;
  if (form.id === 'config-form') {
    const config = {
      ...data, duration: Number(data.duration), rounds: Number(data.rounds), judges: Number(data.judges), window: Number(data.window),
      yellow: { name: data.yellow, team: data.yellowTeam }, blue: { name: data.blue, team: data.blueTeam },
    };
    done = await adminCommand(!state.match || state.match.result ? 'new' : 'configure', { config });
  }
  if (form.id === 'finish-form') done = await adminCommand('finish', { winner: data.winner });
  if (form.id === 'judge-names-form') {
    done = await adminCommand('name-judges', { matchId: form.dataset.matchId, names: Object.values(data) });
  }
  if (form.id === 'confirm-form') done = await adminCommand(form.dataset.command, { eventId: form.dataset.event });
  if (done) dialog.close();
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'arena-theme') {
    const theme = event.target.value === 'dark' ? 'dark' : 'light';
    setArenaTheme(theme);
    try { localStorage.setItem(arenaThemeSlot, theme); } catch { /* Theme still applies to this page. */ }
  }
  if (event.target.id === 'share-address') {
    shareAddress = event.target.value;
    render();
  }
});
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const data = button.dataset;
  if ('close' in data) dialog.close();
  if ('config' in data) configDialog();
  if ('judgeNames' in data) judgeNamesDialog();
  if ('section' in data) { section = data.section; render(); }
  if ('score' in data) inputScore(button);
  if ('command' in data) {
    if (data.command === 'finish') finishDialog();
    else confirmCommand(button);
  }
  if ('export' in data) exportCSV();
  if ('exportWorkbook' in data) void exportWorkbook();
  if ('clearFailed' in data) {
    try { localStorage.removeItem(failedSlot()); failed = []; render(); }
    catch { toast('Catatan gagal dihapus dari tablet.'); }
  }
  if ('copy' in data) {
    try {
      await navigator.clipboard.writeText(data.copy);
      toast('Tautan tablet disalin.');
    } catch {
      dialog.innerHTML = `<div class="dialog-heading"><h2>Tautan tablet juri</h2><button class="icon-button" data-close aria-label="Tutup">×</button></div>
      <label>Salin tautan ini<input readonly value="${esc(data.copy)}"></label>`;
      dialog.showModal();
      dialog.querySelector('input').select();
    }
  }
  if ('full' in data) {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { toast('Gunakan fitur layar penuh browser.'); }
  }
});

if ((view === 'judge' && key) || view === 'screen') {
  try {
    state = JSON.parse(getStorage(cacheSlot()) || 'null');
    usingCache = Boolean(state);
  } catch { /* A fresh server snapshot will replace invalid cached data. */ }
}
render();
if (view !== 'home') {
  void poll();
  setInterval(poll, 700);
  setInterval(tick, 150);
  window.addEventListener('online', poll);
}
