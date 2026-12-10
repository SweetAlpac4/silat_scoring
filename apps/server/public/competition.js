const shell = document.querySelector('#shell');
const dialog = document.querySelector('#dialog');
const notice = document.querySelector('#notice');
const [page, id, screenCompetition, screenId] = location.pathname.split('/').filter(Boolean);
const formats = {
  rubric: { label: 'Rubrik juri', icon: 'clipboard', example: 'Tari, debat, karya ilmiah', color: 'red' },
  ranking: { label: 'Peringkat angka / waktu', icon: 'timer', example: 'Kuis, lari, panahan', color: 'blue' },
  match: { label: 'Pertandingan', icon: 'trophy', example: 'Futsal, badminton, esports', color: 'gold' },
};
const sportPresets = {
  'silat-tanding': { label: 'Silat — Tanding', format: 'match' },
  'silat-seni': { label: 'Silat — Seni', format: 'rubric' },
  'karate-kumite': { label: 'Karate — Kumite', format: 'match' },
  'karate-kata': { label: 'Karate — Kata', format: 'rubric' },
};
const monitorColors = {
  leftScore: ['Angka sisi kiri', '--monitor-left-score'],
  rightScore: ['Angka sisi kanan', '--monitor-right-score'],
  leftColor: ['Aksen sisi kiri', '--monitor-left-color'],
  rightColor: ['Aksen sisi kanan', '--monitor-right-color'],
  background: ['Latar monitor', '--monitor-background'],
  accent: ['Judul dan ornamen', '--monitor-accent'],
  borderColor: ['Warna border', '--monitor-border'],
};
const paths = {
  mark: '<path d="M4 17h3v3H4zM10 12h3v8h-3zM16 6h3v14h-3z" fill="currentColor" stroke="none"/><path d="m4 11 4-4 4 2 6-6m-4 0h4v4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  trophy: '<path d="M8 21h8m-4-4v4M7 4h10v6a5 5 0 0 1-10 0Zm0 2H4v2a4 4 0 0 0 3 4m10-6h3v2a4 4 0 0 1-3 4"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m0-16a3 3 0 0 1 0 6m6 10v-2a5 5 0 0 0-4-5"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 11h6m-6 4h6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M9 2h6m-3 7v4l2 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  full: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  external: '<path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3m10-8h8v16h-8"/>',
  screen: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  link: '<path d="m10 13 4-4m-6 7-2 2a3 3 0 1 1-4-4l4-4a3 3 0 0 1 4 0m4-2 2-2a3 3 0 1 1 4 4l-4 4a3 3 0 0 1-4 0"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
};
const icon = (name, size = 20) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const brand = () => `<a class="brand" href="/"><span class="brand-icon">${icon('mark', 23)}</span><span>SICOR</span></a>`;
const button = (label, type = 'secondary', glyph, attributes = '') => `<button class="button ${type}" ${attributes}>${glyph ? icon(glyph, 17) : ''}${label}</button>`;
const typeIcon = format => `<span class="type-icon ${formats[format].color}">${icon(formats[format].icon)}</span>`;
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const score = value => value == null ? '—' : numberFormat.format(value);
const displayUrl = key => `/skor/${encodeURIComponent(key)}`;
const screenUrl = (competition, screen) => `/skor/monitor/${encodeURIComponent(competition)}/${encodeURIComponent(screen)}`;
const judgeUrl = (competition, judge) => `/nilai/${encodeURIComponent(competition)}#${encodeURIComponent(judge.token)}`;
const competitionUrl = competition => `/workspace/${encodeURIComponent(competition)}`;

let user;
let competition;
let competitions = [];
let judgeState;
let displayState;
let selectedMatchId;
let selectedSecondMatchId;
let joinKey;
let workspaceArea = '';
const courtSelections = new Map();
const expandedPanels = new Set();
let activeParticipant;
let judgeToken;
let noticeTimeout;
let busy = false;

function notify(message, error = false) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.dataset.error = String(error);
  notice.hidden = false;
  noticeTimeout = setTimeout(() => { notice.hidden = true; }, 5000);
}

async function request(path, { method = 'GET', data, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(result?.message || result?.error || 'Permintaan gagal. Coba lagi.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function statusTag(data) {
  if (data.finalizedAt) return '<span class="status official">Hasil resmi</span>';
  if (data.published || data.displayKey) return '<span class="status live">Tayang</span>';
  return '<span class="status draft">Draf</span>';
}
function empty(glyph, title, text, action = '') {
  return `<div class="empty"><span class="empty-icon">${icon(glyph, 26)}</span><h3>${title}</h3><p>${text}</p>${action}</div>`;
}
function showError(error) {
  shell.innerHTML = `<div class="standalone"><header>${brand()}</header><main class="panel">${empty('clipboard', 'Halaman belum bisa dibuka', escapeHtml(error.message), '<a class="button secondary" href="/">Ke beranda</a>')}</main></div>`;
}
function loading() {
  shell.innerHTML = `<main class="standalone"><header>${brand()}</header><p role="status">Memuat…</p></main>`;
}

function authPage(mode = 'register') {
  const register = mode === 'register';
  shell.innerHTML = `<main class="entry">
    <section class="entry-main">
      ${brand()}
      <div class="entry-copy">
        <h1>Penilaian siap untuk setiap lomba.</h1>
        <p>Kelola peserta, tentukan cara penilaian, dan tampilkan hasil dari satu ruang kerja.</p>
        <ul class="entry-formats">${Object.entries(formats).map(([key, format]) => `<li>${typeIcon(key)}<div><strong>${format.label}</strong><span>${format.example}</span></div></li>`).join('')}</ul>
      </div>
    </section>
    <section class="entry-login" aria-label="Akun penyelenggara">
      <div class="login-card">
        <div class="auth-tabs">
          ${button('Daftar', register ? 'selected' : 'quiet', null, 'data-auth="register"')}
          ${button('Masuk', register ? 'quiet' : 'selected', null, 'data-auth="login"')}
        </div>
        <h2>${register ? 'Buat akun penyelenggara' : 'Masuk ke ruang kerja'}</h2>${page === 'gabung' ? '<p>Masuk atau daftar untuk menerima undangan panitia.</p>' : ''}
        <form data-form="${mode}" class="stack">
          ${register ? '<label>Nama penyelenggara<input name="name" autocomplete="name" maxlength="80" required placeholder="Nama Anda atau tim"></label>' : ''}
          <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required placeholder="nama@email.com"></label>
          <label>Kata sandi<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" minlength="${register ? 10 : 1}" maxlength="128" required placeholder="${register ? 'Minimal 10 karakter' : 'Kata sandi Anda'}"></label>
          <p class="form-error" role="alert" hidden></p>
          ${button(register ? 'Buat akun' : 'Masuk', 'primary', 'arrow', 'type="submit"')}
        </form>
      </div>
    </section>
  </main>`;
}

function workspace(content, heading = 'Lomba') {
  const initial = escapeHtml(Array.from(user.name.trim())[0]?.toUpperCase() || 'S');
  shell.innerHTML = `<div class="layout">
    <aside class="sidebar">
      ${brand()}
      <nav aria-label="Ruang kerja"><a href="/workspace" class="nav-current" ${!id ? 'aria-current="page"' : ''}>${icon('grid', 18)} Lomba</a></nav>
    </aside>
    <div class="main-column">
      <header class="topbar"><span>${heading}</span><div class="profile"><span class="avatar">${initial}</span><strong>${escapeHtml(user.name)}</strong>${button('Keluar', 'quiet small', 'logout', 'data-action="logout"')}</div></header>
      <main class="workspace">${content}</main>
    </div>
  </div>`;
}
function competitionCard(row) {
  const terms = escapeHtml(`${row.name} ${row.category}`.toLocaleLowerCase('id'));
  return `<a class="competition-card" href="${competitionUrl(row.id)}" data-terms="${terms}" data-format="${row.format}">
    <div class="card-top">${typeIcon(row.format)}${statusTag(row)}</div>
    <div><h3>${escapeHtml(row.name)}</h3><p>${escapeHtml(row.category || formats[row.format].label)}</p></div>
    <footer><span>${icon('users', 16)} ${row.participantCount} peserta</span>${icon('arrow', 17)}</footer>
  </a>`;
}
function renderList() {
  const live = competitions.filter(row => row.published && !row.finalizedAt).length;
  const final = competitions.filter(row => row.finalizedAt).length;
  workspace(`
    <section class="intro">
      <div><h1>Ruang kerja lomba</h1><p>Kelola peserta, penilaian, dan hasil setiap lomba.</p></div>
      ${button('Buat lomba', 'primary', 'plus', 'data-action="create"')}
    </section>
    <div class="summary">
      ${[['trophy', 'Total lomba', competitions.length, 'red'], ['screen', 'Sedang tayang', live, 'blue'], ['check', 'Hasil resmi', final, 'gold']].map(([glyph, label, count, color]) => `<div class="panel metric"><span class="type-icon ${color}">${icon(glyph)}</span><div><span>${label}</span><strong>${count}</strong></div></div>`).join('')}
    </div>
    <section class="list-section">
      <div class="section-head"><h2>Daftar lomba</h2>${competitions.length ? `<div class="filters"><label class="search">${icon('search', 17)}<input type="search" id="competition-search" aria-label="Cari lomba" placeholder="Cari lomba"></label><select id="competition-format" aria-label="Filter format"><option value="">Semua format</option>${Object.entries(formats).map(([key, format]) => `<option value="${key}">${format.label}</option>`).join('')}</select></div>` : ''}</div>
      ${competitions.length ? `<div class="card-grid">${competitions.map(competitionCard).join('')}</div><p class="panel no-match" id="no-match" hidden>Tidak ada lomba yang cocok.</p>` : `<div class="panel">${empty('trophy', 'Belum ada lomba', 'Pilih format penilaian untuk mulai menyiapkan lomba pertama.', button('Buat lomba pertama', 'primary', 'plus', 'data-action="create"'))}</div>`}
    </section>
    <section class="format-section"><h2>Mulai dari format</h2><div class="format-grid">
      ${Object.entries(formats).map(([key, format]) => `<button class="panel format-card" data-action="create" data-format="${key}">${typeIcon(key)}<span><strong>${format.label}</strong><small>${format.example}</small></span>${icon('arrow', 17)}</button>`).join('')}
    </div></section>`);
}

function criterionRow(label = '', weight = 1, max = 10) {
  return `<div class="criterion-row">
    <label>Kriteria<input name="criterion" maxlength="48" required value="${escapeHtml(label)}" placeholder="Contoh: Teknik"></label>
    <label>Maks.<input name="max" type="number" min="0.001" max="10000" step="0.001" required value="${max}"></label>
    <label>Bobot<input name="weight" type="number" min="0.001" max="100" step="0.001" required value="${weight}"></label>
    ${button(icon('close', 17), 'quiet icon-button', null, 'type="button" data-action="remove-criterion" aria-label="Hapus kriteria"')}
  </div>`;
}
function setFormat(form, choice) {
  const format = sportPresets[choice]?.format ?? choice;
  for (const fieldset of form.querySelectorAll('fieldset[data-format]')) {
    const active = fieldset.dataset.format === format;
    fieldset.hidden = !active;
    fieldset.disabled = !active;
  }
}
function openCreate(format = 'rubric') {
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="create-title">Buat lomba</h2><p>Tentukan cara hasil dihitung untuk lomba ini.</p></div>${button(icon('close'), 'quiet icon-button', null, 'data-action="close-dialog" aria-label="Tutup"')}</div>
    <form data-form="create" class="stack">
      <label>Nama lomba<input name="name" maxlength="100" required placeholder="Contoh: Lomba Tari Kreasi"></label>
      <label>Kategori / acara <small>Opsional</small><input name="category" maxlength="70" placeholder="Contoh: SMA · Festival Seni"></label>
      <label>Format penilaian<select name="format"><optgroup label="Format umum">${Object.entries(formats).map(([key, value]) => `<option value="${key}" ${format === key ? 'selected' : ''}>${value.label}</option>`).join('')}</optgroup><optgroup label="Silat dan karate">${Object.entries(sportPresets).map(([key, preset]) => `<option value="${key}">${preset.label}</option>`).join('')}</optgroup></select></label>
      <fieldset data-format="rubric" class="criteria">
        <legend>Rubrik nilai</legend><p class="help">Nilai dinormalisasi ke skala 100 berdasarkan bobot, lalu dirata-ratakan antarjuri.</p>
        <div id="criteria-rows">${criterionRow()}</div>
        ${button('Tambah kriteria', 'secondary small', 'plus', 'type="button" data-action="add-criterion"')}
      </fieldset>
      <fieldset data-format="ranking" class="fields">
        <label>Urutan peringkat<select name="direction"><option value="highest">Nilai tertinggi</option><option value="lowest">Angka / waktu terendah</option></select></label>
        <label>Satuan <small>Opsional</small><input name="unit" maxlength="24" placeholder="poin, detik, meter…"></label>
      </fieldset>
      <fieldset data-format="match" class="criteria"><p class="help">Pasangkan dua peserta per pertandingan dan masukkan skor masing-masing. Skor tertinggi menang.</p></fieldset>
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">${button('Batal', 'quiet', null, 'type="button" data-action="close-dialog"')}${button('Buat lomba', 'primary', 'plus', 'type="submit"')}</div>
    </form>`;
  dialog.setAttribute('aria-labelledby', 'create-title');
  setFormat(dialog.querySelector('form'), format);
  dialog.showModal();
}

function areaName(data, areaId) {
  return data.areas.find(area => area.id === areaId)?.name ?? '';
}

function areaOptions(data, selected, emptyLabel = 'Tanpa kelompok') {
  return `<option value="">${emptyLabel}</option>${data.areas.map(area => `<option value="${area.id}"${area.id === selected ? ' selected' : ''}>${escapeHtml(area.name)}</option>`).join('')}`;
}

function areaField(data, selected, label = 'Lapangan / kelompok', emptyLabel) {
  if (!data.areas.length || data.access.areaId) return '';
  return `<label>${label}<select name="areaId">${areaOptions(data, selected, emptyLabel)}</select></label>`;
}

function assignmentButton(action, entry, label = 'Pindah kelompok') {
  return button(label, 'quiet small', null, `type="button" data-action="${action}" data-id="${entry.id}"`);
}

function organizationPanel(data) {
  if (!data.access.owner) return '';
  const panels = [
    ['areas', 'Lapangan dan kelompok', data.areas.length, `
      <form class="fields organization-add" data-form="addArea"><label>Nama lapangan atau kelompok<input name="name" maxlength="55" required placeholder="Lapangan A"></label>${button('Tambah lapangan', 'secondary', 'plus', 'type="submit"')}</form>
      ${data.areas.length ? `<div class="roster">${data.areas.map(area => `<div class="roster-row"><div><strong>${escapeHtml(area.name)}</strong></div>${assignmentButton('renameArea', area, 'Ganti nama')}</div>`).join('')}</div>` : ''}
    `],
    ['staff', 'Panitia', data.staff.length, `
      <form class="fields organization-add" data-form="inviteStaff"><label>Nama atau tugas panitia<input name="name" maxlength="70" required placeholder="Operator Lapangan A"></label>
        ${areaField(data, '', 'Akses panitia', 'Semua lapangan / kelompok')}${button('Buat undangan', 'secondary', 'plus', 'type="submit"')}
      </form>
      ${data.staff.length ? `<div class="roster">${data.staff.map(member => `<div class="judge-row"><div><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(areaName(data, member.areaId) || 'Semua lapangan / kelompok')} · ${member.user ? escapeHtml(member.user.name) : 'Undangan belum diterima'}</small></div>
        <div class="judge-actions">${member.inviteKey ? button('Salin undangan', 'secondary small', 'link', `data-copy="/gabung#${member.inviteKey}"`) : ''}
        ${assignmentButton('editStaff', member, 'Ubah akses')}${button('Cabut', 'quiet small', null, `data-action="removeStaff" data-id="${member.id}"`)}</div></div>`).join('')}</div>` : ''}
    `],
    ['screens', 'Monitor terpisah', data.screens.length, `
      ${data.areas.length ? button('Tambah monitor', 'secondary', 'plus', 'data-action="addScreen"') : '<p class="help">Tambahkan lapangan atau kelompok untuk mengatur isi setiap monitor.</p>'}
      ${data.screens.length && !data.displayKey ? '<p class="help">Bagikan layar hasil untuk mengaktifkan tautan monitor.</p>' : ''}
      ${data.screens.length ? `<div class="roster">${data.screens.map(screen => `<div class="judge-row"><div><strong>${escapeHtml(screen.name)}</strong><small>${escapeHtml(screen.areaIds.map(area => areaName(data, area)).join(', '))}</small></div>
        <div class="judge-actions">${data.displayKey ? `<a class="button quiet small" href="${screenUrl(data.id, screen.id)}" target="_blank" rel="noopener">Buka monitor ${icon('external', 14)}</a>${button('Salin tautan', 'secondary small', 'link', `data-copy="${screenUrl(data.id, screen.id)}"`)}` : ''}
        ${assignmentButton('editScreen', screen, 'Ubah monitor')}${button('Hapus', 'quiet small', null, `data-action="removeScreen" data-id="${screen.id}"`)}</div></div>`).join('')}</div>` : ''}
    `],
  ];
  return `<div class="organization-panels">${panels.map(([key, label, count, body]) => `<details class="panel organization-panel" data-organization="${key}"${expandedPanels.has(key) ? ' open' : ''}>
    <summary>${label} <span class="count">${count}</span></summary><div class="organization-body">${body}</div>
  </details>`).join('')}</div>`;
}

function columnOptions(value = 0) {
  return [0, 1, 2, 3, 4].map(count => `<option value="${count}"${count === value ? ' selected' : ''}>${count ? `${count} kolom` : 'Otomatis'}</option>`).join('');
}

function organizationDialog(action, entryId) {
  const data = competition;
  const screen = data.screens.find(entry => entry.id === entryId);
  const staff = data.staff.find(entry => entry.id === entryId);
  const area = data.areas.find(entry => entry.id === entryId);
  const assignment = {
    assignParticipant: ['Pindah kelompok peserta', 'participantId', data.participants],
    assignJudge: ['Pindah kelompok juri', 'judgeId', data.judges],
    assignFixture: ['Pindah jadwal lapangan', 'fixtureId', data.matches],
  }[action];
  let title;
  let fields;
  if (action === 'addScreen' || action === 'editScreen') {
    title = screen ? 'Ubah monitor' : 'Tambah monitor';
    fields = `<input type="hidden" name="screenId" value="${screen?.id ?? ''}">
      <label>Nama monitor<input name="name" maxlength="55" required value="${escapeHtml(screen?.name)}" placeholder="Monitor A"></label>
      <fieldset class="area-checkboxes"><legend>Lapangan atau kelompok yang ditayangkan</legend>
        ${data.areas.map(item => `<label><input type="checkbox" name="areaIds" value="${item.id}" ${screen?.areaIds.includes(item.id) ? 'checked' : ''}>${escapeHtml(item.name)}</label>`).join('')}
      </fieldset>
      <div class="fields"><label>Tata letak<select name="layout">${[['grid', 'Grid lapangan'], ['list', 'Daftar'], ['inherit', 'Ikuti monitor utama']].map(([value, label]) => `<option value="${value}" ${value === screen?.layout ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label>Jumlah kolom<select name="columns">${columnOptions(screen?.columns)}</select></label></div>
      <label>Tema monitor<select name="theme">${[['inherit', 'Ikuti monitor utama'], ['light', 'Terang'], ['dark', 'Gelap']].map(([value, label]) => `<option value="${value}"${value === screen?.theme ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
  } else if (action === 'editStaff' && staff) {
    title = 'Ubah akses panitia';
    fields = `<input type="hidden" name="memberId" value="${staff.id}"><label>Nama atau tugas panitia<input name="name" maxlength="70" value="${escapeHtml(staff.name)}" required></label>
      ${areaField(data, staff.areaId, 'Akses panitia', 'Semua lapangan / kelompok')}`;
  } else if (action === 'renameArea' && area) {
    title = 'Ganti nama lapangan atau kelompok';
    fields = `<input type="hidden" name="areaId" value="${area.id}"><label>Nama lapangan atau kelompok<input name="name" maxlength="55" required value="${escapeHtml(area.name)}"></label>`;
  } else if (assignment) {
    const [label, key, entries] = assignment;
    const entry = entries.find(row => row.id === entryId);
    if (!entry) return;
    title = label;
    fields = `<input type="hidden" name="${key}" value="${entry.id}">
      ${areaField(data, entry.areaId, 'Lapangan / kelompok tujuan', action === 'assignJudge' ? 'Semua lapangan / kelompok' : 'Tanpa kelompok')}`;
  } else return;
  dialog.innerHTML = `<div class="dialog-head"><h2 id="organization-title">${title}</h2>${button(icon('close'), 'quiet icon-button', null, 'data-action="close-dialog" aria-label="Tutup"')}</div>
    <form class="stack" data-form="${action}" data-close-on-success>${fields}<p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">${button('Batal', 'quiet', null, 'type="button" data-action="close-dialog"')}${button('Simpan', 'primary', 'check', 'type="submit"')}</div>
    </form>`;
  dialog.setAttribute('aria-labelledby', 'organization-title');
  dialog.showModal();
}

function participantRows(data) {
  if (!data.participants.length) return empty('users', 'Belum ada peserta', 'Tambahkan nama individu atau tim yang ikut lomba.');
  return `<div class="roster">${data.participants.map((participant, index) => {
    const inUse = data.matches.some(match => match.home === participant.id || match.away === participant.id)
      || data.standings.some(row => row.id === participant.id && row.value !== null);
    return `<div class="roster-row"><span class="roster-index">${index + 1}</span><div><strong>${escapeHtml(participant.name)}</strong>${[participant.team, areaName(data, participant.areaId)].filter(Boolean).length ? `<small>${escapeHtml([participant.team, areaName(data, participant.areaId)].filter(Boolean).join(' · '))}</small>` : ''}</div>
      ${!data.finalizedAt && !data.access.areaId && data.areas.length ? assignmentButton('assignParticipant', participant) : ''}
      ${!data.finalizedAt && !inUse && (!data.access.areaId || participant.areaId === data.access.areaId) ? button('Hapus', 'quiet small', null, `data-action="removeParticipant" data-id="${participant.id}" aria-label="Hapus ${escapeHtml(participant.name)}"`) : ''}</div>`;
  }).join('')}</div>`;
}
function judgePanel(data) {
  return `<section class="panel room-panel"><div class="panel-title"><span class="type-icon red">${icon('clipboard')}</span><div><h2>Juri</h2><p>Setiap juri punya tautan untuk mengisi nilainya sendiri.</p></div></div>
    <div class="criteria-chips">${data.criteria.map(row => `<span>${escapeHtml(row.label)} · maks. ${score(row.max)} · bobot ${score(row.weight)}</span>`).join('')}</div>
    ${data.finalizedAt ? '' : `<form class="fields judge-add" data-form="addJudge"><label>Nama juri<input name="name" maxlength="70" required placeholder="Nama juri"></label>${areaField(data, workspaceArea, 'Kelompok juri', 'Semua lapangan / kelompok')}${button('Tambah juri', 'secondary', 'plus', 'type="submit"')}</form>`}
    ${data.judges.length ? `<div class="roster">${data.judges.map(judge => `<div class="judge-row">
      <div><strong>${escapeHtml(judge.name)}</strong><small>${judge.submitted}/${judge.eligible} peserta dinilai${data.areas.length ? ' · ' + escapeHtml(areaName(data, judge.areaId) || 'Semua kelompok') : ''}</small></div>
      <div class="judge-actions">
        <a class="button quiet small" href="${judgeUrl(data.id, judge)}" target="_blank" rel="noopener">Buka ${icon('external', 14)}</a>
        ${button('Salin tautan', 'secondary small', 'link', `data-copy="${judgeUrl(data.id, judge)}"`)}
        ${!data.finalizedAt && !data.access.areaId && data.areas.length ? assignmentButton('assignJudge', judge) : ''}
        ${data.finalizedAt ? '' : button('Ganti tautan', 'quiet small', null, `data-action="rotateJudge" data-id="${judge.id}"`) + button('Hapus', 'quiet small', null, `data-action="removeJudge" data-id="${judge.id}"`)}
      </div></div>`).join('')}</div>` : '<p class="help">Tambahkan juri untuk mulai menerima nilai.</p>'}
  </section>`;
}
function measurementPanel(data) {
  if (!data.participants.length || data.finalizedAt) return '';
  const unit = data.unit ? ` (${escapeHtml(data.unit)})` : '';
  return `<section class="panel room-panel"><div class="panel-title"><span class="type-icon blue">${icon('timer')}</span><div><h2>Catat angka atau waktu</h2><p>${data.direction === 'lowest' ? 'Angka terendah' : 'Angka tertinggi'} menempati peringkat pertama.</p></div></div>
    <div class="measures">${data.standings.map(row => `<form class="measurement" data-form="measurement" data-id="${row.id}"><strong>${escapeHtml(row.name)}</strong><label>Hasil${unit}<input name="value" type="number" min="-1000000000" max="1000000000" step="0.001" required value="${row.value ?? ''}" aria-label="Hasil ${escapeHtml(row.name)}${unit}"></label>${button('Simpan', 'secondary small', null, 'type="submit"')}</form>`).join('')}</div></section>`;
}
function fixturePanel(data) {
  if (data.finalizedAt) return '';
  const options = data.participants.map(row => `<option value="${row.id}">${escapeHtml(row.name)}</option>`).join('');
  return `<section class="panel room-panel"><div class="panel-title"><span class="type-icon gold">${icon('trophy')}</span><div><h2>Pertandingan</h2><p>Buat pasangan per babak, lalu masukkan skor akhir.</p></div></div>
    ${data.participants.length < 2 ? '<p class="help">Tambahkan minimal dua peserta untuk membuat pertandingan.</p>' : `<form class="fields fixtures" data-form="addFixture"><label>Babak <small>Opsional</small><input name="label" maxlength="70" placeholder="Contoh: Semifinal"></label><label>Peserta A<select name="home" required><option value="">Pilih peserta</option>${options}</select></label><label>Peserta B<select name="away" required><option value="">Pilih peserta</option>${options}</select></label>${areaField(data, workspaceArea, 'Lapangan pertandingan')}${button('Tambah', 'secondary', 'plus', 'type="submit"')}</form>`}
    ${data.matches.map(match => `<form class="fixture-score" data-form="fixtureScore" data-id="${match.id}">
      ${match.label || match.areaId ? `<span class="fixture-label">${escapeHtml([areaName(data, match.areaId), match.label].filter(Boolean).join(' · '))}</span>` : ''}
      <label>${escapeHtml(match.homeName)}<input name="homeScore" type="number" min="0" max="1000000" step="0.001" required value="${match.scores?.[0] ?? ''}"></label>
      <label>${escapeHtml(match.awayName)}<input name="awayScore" type="number" min="0" max="1000000" step="0.001" required value="${match.scores?.[1] ?? ''}"></label>
      ${button('Simpan skor', 'secondary small', null, 'type="submit"')}${!data.access.areaId && data.areas.length ? assignmentButton('assignFixture', match, 'Pindah lapangan') : ''}${button('Hapus', 'quiet small', null, `type="button" data-action="removeFixture" data-id="${match.id}"`)}
    </form>`).join('')}</section>`;
}

function resultTable(data) {
  if (data.format === 'match') {
    if (!data.matches.length) return empty('trophy', 'Belum ada pertandingan', 'Pertandingan yang dibuat akan muncul di sini.');
    return `<div class="table-wrap"><table><thead><tr><th>Babak</th><th>Peserta A</th><th class="numeric">Skor</th><th>Peserta B</th><th>Hasil</th></tr></thead>
      <tbody>${data.matches.map(match => `<tr><td>${escapeHtml(match.label || '—')}${match.areaId ? `<small>${escapeHtml(areaName(data, match.areaId))}</small>` : ''}</td><td><strong>${escapeHtml(match.homeName)}</strong></td><td class="numeric">${match.scores ? match.scores.map(score).join(' : ') : '—'}</td><td><strong>${escapeHtml(match.awayName)}</strong></td><td>${escapeHtml(match.result || 'Menunggu skor')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (!data.standings.length) return empty('trophy', 'Belum ada hasil', 'Hasil peserta akan muncul di sini.');
  const label = data.format === 'rubric' ? 'Nilai / 100' : data.unit ? `Hasil (${escapeHtml(data.unit)})` : 'Hasil';
  return `<div class="table-wrap"><table><thead><tr><th class="numeric">Peringkat</th><th>Peserta</th><th class="numeric">${label}</th>${data.format === 'rubric' && !data.finalizedAt ? '<th>Nilai juri</th>' : ''}</tr></thead>
    <tbody>${data.standings.map(row => `<tr><td class="numeric"><span class="${row.rank === 1 ? 'first-place' : ''}">${row.rank ?? '—'}</span></td><td><strong>${escapeHtml(row.name)}</strong>${row.team || row.areaId ? `<small>${escapeHtml([row.team, areaName(data, row.areaId)].filter(Boolean).join(' · '))}</small>` : ''}</td><td class="numeric"><strong>${score(row.value)}</strong></td>
      ${data.format === 'rubric' && !data.finalizedAt ? `<td>${row.submitted} / ${row.expected}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

function renderCompetition() {
  const data = competition;
  const operational = { ...data };
  if (workspaceArea) {
    const matchesArea = entry => (entry.areaId || 'unassigned') === workspaceArea;
    operational.matches = data.matches.filter(matchesArea);
    operational.standings = data.standings.filter(matchesArea);
    operational.judges = data.judges.filter(matchesArea);
    if (data.format !== 'match') operational.participants = data.participants.filter(matchesArea);
  }
  const csvQuery = workspaceArea ? `?area=${encodeURIComponent(workspaceArea)}` : '';
  workspace(`
    <a class="back-link" href="/workspace">${icon('back', 17)} Semua lomba</a>
    <section class="intro details-intro">
      <div class="details-title">${typeIcon(data.format)}<div><p>${escapeHtml(data.category || formats[data.format].label)}</p><h1>${escapeHtml(data.name)}</h1></div></div>
      ${statusTag(data)}
    </section>
    ${organizationPanel(data)}
    ${data.access.areaId ? `<p class="area-filter">Bertugas di <strong>${escapeHtml(areaName(data, data.access.areaId))}</strong></p>`
      : data.areas.length ? `<label class="area-filter">Filter lapangan / kelompok<select id="workspace-area">
        <option value="">Semua lapangan / kelompok</option><option value="unassigned" ${workspaceArea === 'unassigned' ? 'selected' : ''}>Tanpa kelompok</option>
        ${data.areas.map(area => `<option value="${area.id}" ${workspaceArea === area.id ? 'selected' : ''}>${escapeHtml(area.name)}</option>`).join('')}
      </select></label>` : ''}
    <section class="panel room-panel"><div class="panel-title"><span class="type-icon red">${icon('users')}</span><div><h2>Peserta <span class="count">${operational.participants.length}</span></h2></div></div>
      ${data.finalizedAt ? '' : `<form class="fields participants" data-form="addParticipant"><label>Nama peserta<input name="name" maxlength="80" required placeholder="Nama peserta atau tim"></label><label>Tim / asal <small>Opsional</small><input name="team" maxlength="70" placeholder="Sekolah, klub, atau daerah"></label>${areaField(data, workspaceArea)}${button('Tambah peserta', 'secondary', 'plus', 'type="submit"')}</form>`}
      ${participantRows({ ...operational, matches: data.matches, standings: data.standings })}
    </section>
    ${data.format === 'rubric' ? judgePanel(operational) : data.format === 'ranking' ? measurementPanel(operational) : fixturePanel(operational)}
    <section class="panel room-panel results-panel"><div class="panel-title"><span class="type-icon blue">${icon('screen')}</span><div><h2>Hasil ${data.finalizedAt ? 'resmi' : 'sementara'}</h2><p>${data.finalizedAt ? 'Nilai sudah dikunci.' : 'Lengkapi semua nilai untuk mengunci hasil resmi.'}</p></div></div>
      <div class="result-actions">
        ${data.access.owner ? button('Pengaturan monitor', 'secondary small', 'screen', 'data-action="monitor-settings"') : ''}
        ${data.displayKey
          ? `<a class="button secondary small" href="${displayUrl(data.displayKey)}" target="_blank" rel="noopener">${icon('screen', 16)} Buka layar</a>${button('Salin tautan layar', 'quiet small', 'link', `data-copy="${displayUrl(data.displayKey)}"`)}${button('Hentikan tayangan', 'quiet small', null, 'data-action="unpublish"')}`
          : data.access.owner ? button('Bagikan layar hasil', 'secondary small', 'screen', 'data-action="publish"') : ''}
        <a class="button quiet small" href="/api/competitions/${data.id}/results.csv${csvQuery}">${icon('download', 16)} Unduh CSV</a>
        ${data.format === 'rubric' ? `<a class="button quiet small" href="/api/competitions/${data.id}/judges.csv${csvQuery}">${icon('download', 16)} CSV nilai juri</a>` : ''}
        ${data.finalizedAt ? '' : button('Perbarui hasil', 'quiet small', null, 'data-action="refresh"')}
        ${data.finalizedAt || !data.access.owner ? '' : button('Kunci hasil', 'primary small', 'lock', `data-action="finalize"${data.canFinalize ? '' : ' disabled'}`)}
      </div>
      ${resultTable(operational)}
    </section>`);
}

function renderJudge() {
  const data = judgeState;
  if (!data.participants.some(row => row.id === activeParticipant)) {
    activeParticipant = data.participants.find(row => !data.ballots[row.id])?.id || data.participants[0]?.id;
  }
  const current = data.ballots[activeParticipant] || [];
  shell.innerHTML = `<div class="standalone">
    <header>${brand()}<span class="status ${data.finalizedAt ? 'official' : 'draft'}">${data.finalizedAt ? 'Hasil resmi' : 'Formulir juri'}</span></header>
    <main><div class="standalone-title"><p>${escapeHtml(data.category || 'Rubrik penilaian')}</p><h1>${escapeHtml(data.name)}</h1><p>Juri ${escapeHtml(data.judgeName)}${data.areaName ? ' · ' + escapeHtml(data.areaName) : ''} · ${Object.keys(data.ballots).length}/${data.participants.length} peserta dinilai</p></div>
      <section class="panel room-panel">
        ${!data.participants.length ? empty('users', 'Menunggu peserta', 'Perbarui halaman setelah penyelenggara menambahkan peserta.') : `<form class="stack" data-form="ballot">
          ${data.finalizedAt ? '<p class="help">Hasil sudah dikunci oleh penyelenggara.</p>' : ''}
          <label>Peserta<select id="judge-participant" name="participantId">${data.participants.map(row => `<option value="${row.id}" ${row.id === activeParticipant ? 'selected' : ''}>${escapeHtml(row.name)}${data.ballots[row.id] ? ' ✓' : ''}</option>`).join('')}</select></label>
          <div class="judge-criteria">${data.criteria.map((criterion, index) => `<label>${escapeHtml(criterion.label)}<small>Maks. ${score(criterion.max)} · bobot ${score(criterion.weight)}</small><input type="number" name="value" value="${current[index] ?? ''}" step="0.001" min="0" max="${criterion.max}" required ${data.finalizedAt ? 'readonly' : ''}></label>`).join('')}</div>
          <p class="form-error" role="alert" hidden></p>
          ${data.finalizedAt ? '' : button(current.length ? 'Perbarui nilai' : 'Kirim nilai', 'primary', 'check', 'type="submit"')}
        </form>`}
      </section>
    </main></div>`;
}
function scoreCharacters(value) {
  return Math.ceil([...value].reduce((count, char) => count + (/[.,]/.test(char) ? 0.55 : 1), 0));
}

function sizeMonitorScores(root) {
  for (const value of root.querySelectorAll('[data-size]')) value.style.setProperty('--digits', value.dataset.size);
}

function monitorScore(entry, large = false) {
  const value = score(entry.value);
  return `<strong data-monitor-score="${entry.id}"${large ? ` class="monitor-score" data-size="${Math.max(2, scoreCharacters(value))}"` : ''}${entry.value == null ? ' data-pending aria-label="Belum ada nilai"' : ''}><span class="monitor-score-value">${value}</span></strong>`;
}

function displayEntry(entry, side) {
  return `<article class="monitor-entry ${side}">
    <div class="monitor-score-frame">${monitorScore(entry, true)}</div>
    <div class="monitor-nameplate"><h3>${escapeHtml(entry.name)}</h3>${entry.team ? `<p>${escapeHtml(entry.team)}</p>` : ''}
      ${entry.detail ? `<span class="monitor-entry-detail">${escapeHtml(entry.detail)}</span>` : ''}</div>
  </article>`;
}

function scoreboard(entries, label, context) {
  return `<div class="monitor-scoreboard${entries.length === 1 ? ' monitor-single' : ''}">
    ${displayEntry(entries[0], 'gold')}
    <div class="monitor-center"><strong>${escapeHtml(label)}</strong><p>${escapeHtml(context)}</p></div>
    ${entries[1] ? displayEntry(entries[1], 'blue') : ''}
  </div>`;
}

function applyMonitorStyle(element, theme, style) {
  element.dataset.monitorTheme = theme;
  element.dataset.monitorBorder = style.borderStyle;
  element.dataset.monitorCorners = style.corners;
  element.dataset.monitorFill = String(style.fillSides);
  for (const [key, [, property]] of Object.entries(monitorColors)) {
    element.style.setProperty(property, style[key]);
  }
}

function openMonitorSettings() {
  const draft = structuredClone(competition.monitorSettings);
  let theme = draft.activeTheme;
  dialog.classList.add('monitor-settings-dialog');
  dialog.setAttribute('aria-labelledby', 'monitor-settings-title');
  dialog.innerHTML = `<div class="dialog-head">
    <div><h2 id="monitor-settings-title">Pengaturan monitor</h2><p>Simpan untuk menerapkan desain ke layar publik.</p></div>
    ${button(icon('close'), 'quiet icon-button', null, 'data-action="close-dialog" aria-label="Tutup"')}
  </div>
  <form class="stack monitor-settings-form">
    <div class="monitor-settings-grid">
      <div class="stack monitor-fields">
        <div class="fields">
          <label>Tema monitor<select name="theme"><option value="light">Terang</option><option value="dark">Gelap</option></select></label>
          <label>Tata letak<select name="layout">
            <option value="auto">Otomatis</option><option value="list">Daftar</option><option value="grid">Grid lapangan</option>
            <option value="spotlight">${competition.format === 'match' ? 'Satu pertandingan' : 'Dua peserta unggulan'}</option>
            ${competition.format === 'match' ? '<option value="split">Dua pertandingan</option>' : ''}
          </select></label>
        </div>
        <label data-grid-columns>Jumlah kolom grid<select name="columns">${columnOptions(draft.columns)}</select></label>
        <fieldset class="monitor-color-fields">
          <legend>Warna</legend>
          ${Object.entries(monitorColors).map(([key, [label]]) => `<label>${label}<input type="color" name="${key}"></label>`).join('')}
        </fieldset>
        <div class="fields">
          <label>Gaya border<select name="borderStyle"><option value="none">Tanpa border</option><option value="line">Garis tipis</option><option value="bold">Garis tebal</option><option value="double">Garis ganda</option><option value="dashed">Putus-putus</option></select></label>
          <label>Bentuk sudut<select name="corners"><option value="round">Membulat</option><option value="square">Siku</option></select></label>
        </div>
        <label class="monitor-fill-control"><input type="checkbox" name="fillSides"> Isi latar kedua sisi</label>
      </div>
      <section class="monitor-preview-area">
        <h3>Pratinjau</h3>
        <div class="arena-display monitor monitor-preview">
          <div class="arena-frieze" aria-hidden="true"><span><i></i></span><span><i></i></span><span><i></i></span></div>
          <div class="monitor-masthead"><strong>${escapeHtml(competition.name)}</strong></div>
          <div class="monitor-preview-results"></div>
        </div>
      </section>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">
      ${button('Reset tema ini', 'quiet', null, 'type="button" data-reset-monitor')}
      ${button('Batal', 'quiet', null, 'type="button" data-action="close-dialog"')}
      ${button('Simpan desain', 'primary', 'check', 'type="submit"')}
    </div>
  </form>`;
  const form = dialog.querySelector('form');
  const preview = dialog.querySelector('.monitor-preview');
  const previewResults = preview.querySelector('.monitor-preview-results');
  const input = name => form.elements.namedItem(name);
  input('layout').value = draft.layout;
  input('columns').value = draft.columns;
  function updatePreviewLayout() {
    previewResults.innerHTML = monitorContent(competition, draft.layout, null, true);
    preview.style.setProperty('--monitor-grid-columns', draft.columns || 2);
    form.querySelector('[data-grid-columns]').hidden = draft.layout !== 'grid' && draft.layout !== 'auto';
    sizeMonitorScores(previewResults);
  }
  function loadTheme() {
    input('theme').value = theme;
    for (const [name, value] of Object.entries(draft.themes[theme])) {
      if (name === 'fillSides') input(name).checked = value;
      else input(name).value = value;
    }
    applyMonitorStyle(preview, theme, draft.themes[theme]);
  }
  form.addEventListener('input', event => {
    const field = event.target;
    if (field.name === 'theme') {
      theme = field.value;
      draft.activeTheme = theme;
      loadTheme();
      return;
    }
    if (field.name === 'layout' || field.name === 'columns') {
      draft[field.name] = field.name === 'columns' ? Number(field.value) : field.value;
      updatePreviewLayout();
      return;
    }
    if (!field.name) return;
    draft.themes[theme][field.name] = field.type === 'checkbox' ? field.checked : field.value;
    applyMonitorStyle(preview, theme, draft.themes[theme]);
  });
  form.querySelector('[data-reset-monitor]').addEventListener('click', () => {
    draft.themes[theme] = { ...competition.monitorDefaults.themes[theme] };
    loadTheme();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const submit = form.querySelector('button[type="submit"]');
    const feedback = form.querySelector('.form-error');
    feedback.hidden = true;
    submit.disabled = true;
    busy = true;
    try {
      await mutate('setMonitor', { settings: draft });
      dialog.close();
      shell.querySelector('[data-action="monitor-settings"]')?.focus();
      notify('Desain monitor disimpan.');
    } catch (error) {
      feedback.textContent = error.message;
      feedback.hidden = false;
    } finally {
      submit.disabled = false;
      busy = false;
    }
  });
  loadTheme();
  updatePreviewLayout();
  dialog.showModal();
}

function matchEntries(match) {
  const scores = match.scores;
  return [
    { id: `${match.id}:home`, name: match.homeName, value: scores?.[0], detail: scores?.[0] > scores?.[1] ? 'Pemenang' : '' },
    { id: `${match.id}:away`, name: match.awayName, value: scores?.[1], detail: scores?.[1] > scores?.[0] ? 'Pemenang' : '' },
  ];
}

function matchStatus(match) {
  if (!match.scores) return 'Menunggu skor';
  return match.scores[0] === match.scores[1] ? 'Hasil seri' : 'Skor pertandingan';
}

function matchPicker(matches, active, secondary = false, area = "") {
  return `<label class="monitor-picker">${secondary ? 'Pertandingan kedua' : 'Pertandingan'}
    <select id="${area ? `monitor-court-${area}` : secondary ? 'monitor-match-secondary' : 'monitor-match'}"${area ? ` data-monitor-court="${area}"` : ''}>${matches.map((match, index) => `<option value="${match.id}" ${match.id === active.id ? 'selected' : ''}>${index + 1}. ${match.label ? escapeHtml(match.label) + ' · ' : ''}${escapeHtml(match.homeName)} vs ${escapeHtml(match.awayName)}</option>`).join('')}</select>
  </label>`;
}

function selectedFixture(matches, selected) {
  return matches.find(match => match.id === selected) ?? matches.findLast(match => match.scores !== null) ?? matches[0];
}

function displayMatches(matches, layout, selection) {
  if (!matches.length) return empty('trophy', 'Menunggu pertandingan', 'Pertandingan akan tampil setelah penyelenggara membuatnya.');
  if (layout === 'list') {
    return `<ol class="monitor-match-list">${matches.map(match => {
      const [home, away] = matchEntries(match);
      return `<li class="monitor-match-list-row">
        <div class="monitor-match-label"><strong>${escapeHtml([match.areaName, match.label].filter(Boolean).join(' · ') || 'Pertandingan')}</strong>${!match.scores || match.scores[0] === match.scores[1] ? `<small>${matchStatus(match)}</small>` : ''}</div>
        <div class="monitor-match-name"><strong>${escapeHtml(home.name)}</strong>${home.detail ? `<small>${home.detail}</small>` : ''}</div>
        <div class="monitor-match-score" data-size="${scoreCharacters(score(home.value)) + scoreCharacters(score(away.value)) + 1}">${monitorScore(home)}<span aria-hidden="true">:</span>${monitorScore(away)}</div>
        <div class="monitor-match-name"><strong>${escapeHtml(away.name)}</strong>${away.detail ? `<small>${away.detail}</small>` : ''}</div>
      </li>`;
    }).join('')}</ol>`;
  }
  const active = selectedFixture(matches, selection?.primary);
  const activeBoard = scoreboard(matchEntries(active), [active.areaName, active.label].filter(Boolean).join(' · ') || 'Pertandingan', matchStatus(active));
  const primaryPicker = selection && selection.showPicker !== false && matches.length > 1 ? matchPicker(matches, active) : '';
  const neighboring = matches[matches.indexOf(active) + 1] ?? matches[matches.indexOf(active) - 1];
  const secondary = layout === 'split' ? matches.find(match => match.id !== active.id && match.id === selection?.secondary) ?? neighboring : undefined;
  if (!secondary) return activeBoard + primaryPicker;
  const secondBoard = scoreboard(matchEntries(secondary), [secondary.areaName, secondary.label].filter(Boolean).join(' · ') || 'Pertandingan', matchStatus(secondary));
  const secondaryPicker = selection && selection.showPicker !== false && matches.length > 1 ? matchPicker(matches, secondary, true) : '';
  return `<div class="monitor-dual"><section aria-label="Pertandingan pertama">${activeBoard}${primaryPicker}</section><section aria-label="Pertandingan kedua">${secondBoard}${secondaryPicker}</section></div>`;
}

function displayStandings(data, layout) {
  const label = data.format === 'rubric' ? 'Nilai / 100' : data.unit ? `Hasil (${data.unit})` : 'Hasil';
  const hasJudgeProgress = data.format === 'rubric' && !data.finalizedAt && data.judgeCount > 0;
  if (!data.standings.length) return empty('users', 'Menunggu peserta', 'Nama dan hasil akan tampil setelah peserta ditambahkan.');
  if (layout === 'spotlight' || (layout === 'auto' && data.standings.length <= 2)) {
    const rows = layout === 'spotlight' && data.standings.length > 2
      ? data.standings.slice(0, 2)
      : [...data.standings].sort((a, b) => a.name.localeCompare(b.name, 'id') || a.id.localeCompare(b.id));
    const entries = rows.map(row => ({
      ...row,
      detail: [row.rank !== null ? `Peringkat ${row.rank}` : '', hasJudgeProgress ? `${row.submitted}/${row.expected ?? data.judgeCount} juri` : ''].filter(Boolean).join(' · '),
    }));
    const context = entries.every(row => row.value === null) ? 'Menunggu nilai' : 'Peringkat lomba';
    return scoreboard(entries, label, context);
  }
  return `<div class="monitor-leaderboard">
    <div class="monitor-leaderboard-heading"><span>Peserta</span><span>${escapeHtml(label)}</span></div>
    <ol>${data.standings.map(row => `<li>
      <span class="monitor-rank" data-leading="${row.rank === 1}" aria-label="${row.rank === null ? 'Belum berperingkat' : `Peringkat ${row.rank}`}">${row.rank ?? '—'}</span>
      <div class="monitor-leaderboard-name"><strong>${escapeHtml(row.name)}</strong>${row.team || row.areaId ? `<small>${escapeHtml([row.team, areaName(data, row.areaId)].filter(Boolean).join(' · '))}</small>` : ''}</div>
      <div class="monitor-leaderboard-result">${monitorScore(row)}${hasJudgeProgress ? `<small>${row.submitted}/${row.expected ?? data.judgeCount} juri</small>` : ''}</div>
    </li>`).join('')}</ol>
  </div>`;
}

function displayCourtGrid(data, preview) {
  const groups = [...data.areas];
  const entries = data.format === 'match' ? data.matches : data.standings;
  if (entries.some(entry => !entry.areaId)) groups.push({ id: null, name: 'Tanpa kelompok' });
  if (preview && !groups.length) {
    return displayCourtGrid({
      ...data, format: 'match',
      areas: ['A', 'B', 'C'].map(id => ({ id, name: `Contoh lapangan ${id}` })),
      matches: ['A', 'B', 'C'].map((areaId, index) => ({
        id: `example-${areaId}`, areaId, label: '', homeName: 'Tim kiri', awayName: 'Tim kanan', scores: [8 + index, 5],
      })),
    }, true);
  }
  if (!groups.length) return empty('grid', 'Belum ada lapangan', 'Papan skor akan tampil saat lapangan atau peserta ditambahkan.');
  return `<div class="monitor-court-grid" data-count="${groups.length}">${groups.map(group => {
    const key = group.id ?? 'unassigned';
    const assigned = entries.filter(entry => (entry.areaId ?? null) === group.id);
    let content;
    if (data.format === 'match') {
      const fixture = selectedFixture(assigned, courtSelections.get(key));
      content = fixture
        ? scoreboard(matchEntries(fixture), fixture.label || 'Pertandingan', matchStatus(fixture))
          + (!preview && assigned.length > 1 ? matchPicker(assigned, fixture, false, key) : '')
        : '<p class="monitor-court-waiting">Menunggu pertandingan</p>';
    } else {
      content = assigned.length ? displayStandings({ ...data, areas: [], standings: assigned }, 'list') : '<p class="monitor-court-waiting">Menunggu peserta</p>';
    }
    return `<section class="monitor-court" data-area="${key}"><h2>${escapeHtml(group.name)}</h2>${content}</section>`;
  }).join('')}</div>`;
}

function monitorContent(data, layout, selection, preview = false) {
  if (layout === 'grid' || (layout === 'auto' && data.areas.length > 1)) return displayCourtGrid(data, preview);
  if (data.format === 'match') {
    const matches = data.matches.map(match => ({ ...match, areaName: areaName(data, match.areaId) }));
    const minimum = layout === 'split' || layout === 'list' ? 2 : 1;
    if (preview && matches.length < minimum) {
      const examples = [
        { id: 'sample-1', label: 'Contoh pertandingan A', scores: [8, 4], homeName: 'Tim Merah', awayName: 'Tim Biru' },
        { id: 'sample-2', label: 'Contoh pertandingan B', scores: [5, 3], homeName: 'Tim Hijau', awayName: 'Tim Putih' },
      ];
      matches.push(...examples.slice(0, minimum - matches.length));
    }
    const featured = preview && matches.length ? { primary: matches[0].id, showPicker: false } : selection;
    return displayMatches(matches, layout, featured);
  }
  if (preview && !data.standings.length) {
    const standings = [92, 84, 78].slice(0, layout === 'list' ? 3 : 2).map((value, index) => ({
      id: `sample-${index}`, name: `Contoh peserta ${index + 1}`, rank: index + 1, value, submitted: 1,
    }));
    return displayStandings({ ...data, standings }, layout);
  }
  return displayStandings(data, layout);
}

function rollMonitorScore(node, scoreText) {
  const offsets = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const values = Array.from({ length: 5 }, () => {
    const [firstOffset] = offsets.splice(Math.floor(Math.random() * offsets.length), 1);
    let firstDigit = true;
    return scoreText.replace(/\d/g, digit => {
      const offset = firstDigit ? firstOffset : 1 + Math.floor(Math.random() * 9);
      firstDigit = false;
      return (Number(digit) + offset) % 10;
    });
  });
  const upwards = Math.random() < 0.5;
  values.push(scoreText);
  if (!upwards) values.reverse();
  const roll = document.createElement('span');
  roll.className = 'monitor-score-roll';
  roll.setAttribute('aria-hidden', 'true');
  const track = document.createElement('span');
  track.className = 'monitor-score-track';
  for (const value of values) {
    const frame = document.createElement('span');
    frame.textContent = value;
    track.append(frame);
  }

  roll.append(track);
  node.append(roll);
  node.classList.add('monitor-score-rolling');
  const offset = `translateY(-${100 * (values.length - 1) / values.length}%)`;
  const animation = track.animate(
    [{ transform: upwards ? 'translateY(0)' : offset }, { transform: upwards ? offset : 'translateY(0)' }],
    { duration: 680, easing: 'cubic-bezier(.24, .65, .29, 1)' },
  );
  const settle = () => {
    roll.remove();
    node.classList.remove('monitor-score-rolling');
  };
  animation.finished.then(settle, settle);
}

function renderDisplay(data, force = false) {
  if (!force && displayState && JSON.stringify(displayState) === JSON.stringify(data)) return;
  const previousScores = new Map(
    [...shell.querySelectorAll('[data-monitor-score]')].map(node => [node.dataset.monitorScore, node.querySelector('.monitor-score-value').textContent]),
  );
  const focusedPicker = document.activeElement?.closest('.monitor-picker') ? document.activeElement.id : '';
  const restoreFullscreenFocus = document.activeElement?.hasAttribute('data-monitor-fullscreen');
  displayState = data;
  document.title = `${data.name} · SICOR`;
  shell.innerHTML = `<div class="arena-display monitor">
    <div class="arena-frieze" aria-hidden="true"><span><i></i></span><span><i></i></span><span><i></i></span></div>
    <header class="monitor-masthead">
      <div class="monitor-meta">${brand()}${data.category || data.screenName ? `<p>${escapeHtml([data.category, data.screenName].filter(Boolean).join(' · '))}</p>` : ''}</div>
      <h1>${escapeHtml(data.name)}</h1>
      <span class="status ${data.finalizedAt ? 'official' : 'live'}">${data.finalizedAt ? 'Hasil resmi' : 'Hasil sementara'}</span>
    </header>
    <main class="monitor-main">
      <p id="board-connection" role="status" hidden></p>
      <div id="board-results">${monitorContent(data, data.monitorStyle.layout ?? 'auto', { primary: selectedMatchId, secondary: selectedSecondMatchId })}</div>
    </main>
    ${document.fullscreenEnabled ? `<footer class="monitor-tools">${button('Layar penuh', 'secondary small', 'full', 'data-monitor-fullscreen')}</footer>` : ''}
  </div>`;
  const monitor = shell.querySelector('.monitor');
  applyMonitorStyle(monitor, data.monitorStyle.theme, data.monitorStyle);
  const gridCount = Number(monitor.querySelector('.monitor-court-grid')?.dataset.count);
  const columns = data.monitorStyle.columns || (gridCount >= 3 ? Math.min(gridCount, 4) : 2);
  monitor.style.setProperty('--monitor-grid-columns', columns);
  sizeMonitorScores(shell);
  const allowMotion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const value of shell.querySelectorAll('[data-monitor-score]')) {
    const previous = previousScores.get(value.dataset.monitorScore);
    const current = value.querySelector('.monitor-score-value').textContent;
    if (allowMotion && previous !== undefined && previous !== current && !value.hasAttribute('data-pending')) {
      rollMonitorScore(value, current);
    }
  }
  if (focusedPicker) document.getElementById(focusedPicker)?.focus({ preventScroll: true });
  if (restoreFullscreenFocus) document.querySelector('[data-monitor-fullscreen]')?.focus({ preventScroll: true });
}
async function pollBoard() {
  try {
    const path = id === 'monitor' ? `screen/${encodeURIComponent(screenCompetition)}/${encodeURIComponent(screenId)}` : encodeURIComponent(id);
    const board = await request(`/api/competitions/display/${path}`);
    renderDisplay(board);
    document.querySelector('#board-connection').hidden = true;
    setTimeout(pollBoard, 3000);
  } catch (error) {
    const status = document.querySelector('#board-connection');
    if (status && error.status !== 404) {
      status.textContent = 'Koneksi terputus. Mencoba memuat hasil terbaru…';
      status.hidden = false;
    } else {
      displayState = undefined;
      showError(error);
    }
    if (error.status !== 404) setTimeout(pollBoard, 5000);
  }
}
async function mutate(action, data = {}) {
  competition = await request(`/api/competitions/${id}`, { method: 'PATCH', data: { action, ...data } });
  renderCompetition();
}

function filterList() {
  const query = document.querySelector('#competition-search')?.value.trim().toLocaleLowerCase('id') ?? '';
  const format = document.querySelector('#competition-format')?.value;
  let matches = 0;
  for (const card of document.querySelectorAll('.competition-card')) {
    card.hidden = !card.dataset.terms.includes(query) || Boolean(format && card.dataset.format !== format);
    if (!card.hidden) matches++;
  }
  const noMatch = document.querySelector('#no-match');
  if (noMatch) noMatch.hidden = matches > 0;
}

async function copyLink(path) {
  const url = new URL(path, location.origin).href;
  try {
    await navigator.clipboard.writeText(url);
    notify('Tautan disalin.');
  } catch {
    dialog.innerHTML = `<div class="dialog-head"><h2 id="copy-title">Salin tautan</h2>${button(icon('close'), 'quiet icon-button', null, 'data-action="close-dialog" aria-label="Tutup"')}</div><label>Tautan<input value="${escapeHtml(url)}" readonly></label>`;
    dialog.setAttribute('aria-labelledby', 'copy-title');
    dialog.showModal();
    dialog.querySelector('input').select();
  }
}

const confirmations = {
  finalize: 'Kunci hasil resmi? Setelah dikunci, nilai dan peserta tidak bisa diubah.',
  unpublish: 'Hentikan tayangan? Tautan layar saat ini akan berhenti berfungsi.',
  rotateJudge: 'Ganti tautan juri? Tautan sebelumnya akan berhenti berfungsi.',
  removeJudge: 'Hapus juri beserta seluruh nilai yang dikirim juri ini?',
  removeFixture: 'Hapus pertandingan beserta skornya?',
  removeStaff: 'Cabut akses atau undangan panitia ini?',
  removeScreen: 'Hapus monitor ini? Tautannya akan berhenti berfungsi.',
};

dialog.addEventListener('close', () => dialog.classList.remove('monitor-settings-dialog'));

document.addEventListener('click', async event => {
  const control = event.target.closest('button');
  if (!control) return;
  if (control.hasAttribute('data-monitor-fullscreen')) {
    await document.documentElement.requestFullscreen().catch(() => notify('Layar penuh tidak tersedia.', true));
    return;
  }
  if (control.dataset.auth) return authPage(control.dataset.auth);
  if (control.dataset.copy) return copyLink(control.dataset.copy);
  const { action } = control.dataset;
  if (!action) return;
  if (action === 'close-dialog') return dialog.close();
  if (action === 'create') return openCreate(control.dataset.format);
  if (action === 'monitor-settings') return openMonitorSettings();
  if (['renameArea', 'addScreen', 'editScreen', 'editStaff', 'assignParticipant', 'assignFixture', 'assignJudge'].includes(action)) return organizationDialog(action, control.dataset.id);
  if (action === 'add-criterion') {
    const rows = dialog.querySelector('#criteria-rows');
    if (rows.children.length < 8) {
      rows.insertAdjacentHTML('beforeend', criterionRow());
      rows.lastElementChild.querySelector('input').focus();
    } else notify('Maksimal 8 kriteria.');
    return;
  }
  if (action === 'remove-criterion') {
    const row = control.closest('.criterion-row');
    if (row.parentElement.children.length > 1) row.remove();
    return;
  }
  if (busy || (confirmations[action] && !window.confirm(confirmations[action]))) return;
  busy = true;
  control.disabled = true;
  try {
    if (action === 'logout') {
      await request('/api/auth/sign-out', { method: 'POST', data: {} });
      location.assign('/');
    } else if (action === 'refresh') {
      competition = await request(`/api/competitions/${id}`);
      renderCompetition();
      notify('Hasil diperbarui.');
    } else {
      const entity = { removeParticipant: 'participantId', removeFixture: 'fixtureId', rotateJudge: 'judgeId', removeJudge: 'judgeId', removeStaff: 'memberId', removeScreen: 'screenId' }[action];
      await mutate(action, entity ? { [entity]: control.dataset.id } : {});
      notify('Perubahan disimpan.');
    }
  } catch (error) {
    notify(error.message, true);
  } finally {
    busy = false;
    control.disabled = false;
  }
});

document.addEventListener('toggle', event => {
  const panel = event.target.dataset?.organization;
  if (panel && event.target.isConnected) {
    if (event.target.open) expandedPanels.add(panel);
    else expandedPanels.delete(panel);
  }
}, true);

document.addEventListener('change', event => {
  if (event.target.id === 'workspace-area') {
    workspaceArea = event.target.value;
    renderCompetition();
    document.getElementById('workspace-area').focus();
  }
  if (event.target.dataset.monitorCourt) {
    courtSelections.set(event.target.dataset.monitorCourt, event.target.value);
    renderDisplay(displayState, true);
  }
  if (event.target.id === 'monitor-match' || event.target.id === 'monitor-match-secondary') {
    const primary = document.getElementById('monitor-match');
    const secondary = document.getElementById('monitor-match-secondary');
    selectedMatchId = primary.value;
    selectedSecondMatchId = secondary?.value;
    if (selectedMatchId === selectedSecondMatchId) {
      const previous = event.target.querySelector('option[selected]').value;
      if (event.target === primary) selectedSecondMatchId = previous;
      else selectedMatchId = previous;
    }
    renderDisplay(displayState, true);
  }
  if (event.target.matches('[data-form="create"] select[name="format"]')) setFormat(event.target.form, event.target.value);
  if (event.target.id === 'competition-format') filterList();
  if (event.target.id === 'judge-participant') {
    activeParticipant = event.target.value;
    renderJudge();
    document.querySelector('#judge-participant').focus();
  }
});
document.addEventListener('input', event => {
  if (event.target.id === 'competition-search') filterList();
});
document.addEventListener('submit', async event => {
  const form = event.target;
  const action = form.dataset.form;
  if (!action) return;
  event.preventDefault();
  if (busy) return;
  busy = true;
  const submit = form.querySelector('button[type="submit"]');
  const feedback = form.querySelector('.form-error');
  const values = new FormData(form);
  const payload = Object.fromEntries(values);
  submit.disabled = true;
  if (feedback) feedback.hidden = true;
  try {
    if (action === 'login' || action === 'register') {
      const endpoint = action === 'login' ? 'sign-in' : 'sign-up';
      await request(`/api/auth/${endpoint}/email`, { method: 'POST', data: payload });
      location.assign(page === 'workspace' || page === 'gabung' ? location.pathname : '/workspace');
    } else if (action === 'joinStaff') {
      const accepted = await request('/api/competitions/join', { method: 'POST', data: { key: joinKey } });
      sessionStorage.removeItem('sicor:staff-invite');
      location.assign(competitionUrl(accepted.competitionId));
    } else if (action === 'create') {
      const preset = sportPresets[payload.format];
      if (preset) {
        payload.format = preset.format;
        if (!payload.category.trim()) payload.category = preset.label;
      }
      if (payload.format === 'rubric') {
        payload.criteria = values.getAll('criterion').map((label, index) => ({ label, max: Number(values.getAll('max')[index]), weight: Number(values.getAll('weight')[index]) }));
      }
      const created = await request('/api/competitions', { method: 'POST', data: payload });
      location.assign(competitionUrl(created.id));
    } else if (action === 'ballot') {
      judgeState = await request(`/api/competitions/${encodeURIComponent(id)}/judge`, {
        method: 'POST', token: judgeToken, data: { participantId: activeParticipant, values: values.getAll('value').map(Number) },
      });
      renderJudge();
      notify('Nilai juri tersimpan.');
    } else {
      if (action === 'measurement') {
        payload.value = Number(payload.value);
        payload.participantId = form.dataset.id;
      }
      if (action === 'fixtureScore') {
        payload.homeScore = Number(payload.homeScore);
        payload.awayScore = Number(payload.awayScore);
        payload.fixtureId = form.dataset.id;
      }
      if (action === 'addScreen' || action === 'editScreen') {
        payload.areaIds = values.getAll('areaIds');
        payload.columns = Number(payload.columns);
      }
      await mutate(action, payload);
      if (form.hasAttribute('data-close-on-success')) dialog.close();
      notify('Perubahan disimpan.');
    }
  } catch (error) {
    if (feedback) {
      feedback.textContent = error.message;
      feedback.hidden = false;
    } else notify(error.message, true);
  } finally {
    busy = false;
    submit.disabled = false;
  }
});

async function start() {
  loading();
  if (page === 'skor') return pollBoard();
  if (page === 'gabung') {
    const fragment = location.hash.slice(1);
    joinKey = fragment || sessionStorage.getItem('sicor:staff-invite');
    if (fragment) {
      history.replaceState(null, '', location.pathname);
      if (/^[A-Za-z0-9_-]{32}$/.test(fragment)) sessionStorage.setItem('sicor:staff-invite', fragment);
    }
    if (!joinKey || !/^[A-Za-z0-9_-]{32}$/.test(joinKey)) throw new Error('Undangan panitia tidak aktif.');
  }
  if (page === 'nilai') {
    const fragment = location.hash.slice(1);
    const storageKey = `sicor:judge:${id}`;
    judgeToken = fragment || sessionStorage.getItem(storageKey);
    if (fragment && /^[A-Za-z0-9_-]{32}$/.test(fragment)) sessionStorage.setItem(storageKey, fragment);
    if (fragment) history.replaceState(null, '', location.pathname);
    judgeState = await request(`/api/competitions/${encodeURIComponent(id)}/judge`, { token: judgeToken });
    return renderJudge();
  }
  try {
    const session = await request('/api/auth/get-session');
    user = session?.user;
  } catch (error) {
    if (error.status !== 503 && error.status !== 401) throw error;
  }
  if (!user) return authPage(page === 'workspace' || page === 'gabung' ? 'login' : 'register');
  if (page === 'gabung') {
    shell.innerHTML = `<div class="standalone"><header>${brand()}</header><main class="panel room-panel stack"><h1>Undangan panitia</h1>
      <p>Terima undangan dengan akun <strong>${escapeHtml(user.name)}</strong>.</p>
      <form data-form="joinStaff" class="stack"><p class="form-error" role="alert" hidden></p>${button('Terima undangan', 'primary', 'check', 'type="submit"')}</form>
    </main></div>`;
    return;
  }
  if (!page) return location.replace('/workspace');
  if (id) {
    competition = await request(`/api/competitions/${encodeURIComponent(id)}`);
    return renderCompetition();
  }
  competitions = await request('/api/competitions');
  return renderList();
}
start().catch(showError);
