import { app, bindForm, claim, escapeHtml as h, notify, readSession, request, roles, setConnection } from "./ui.js";
import { mountLive } from "./live.js";

const post = (url, data) => request(url, { method: "POST", data });
const patch = (url, data) => request(url, { method: "PATCH", data });
const option = (id, label) => `<option value="${h(id)}">${h(label)}</option>`;
const matchName = (match) => `${match.redAthlete.name} vs ${match.blueAthlete.name} · ${match.category}`;
const form = (id, title, fields, button, open = false) => `<details${open ? " open" : ""}><summary>${title}</summary>
  <form id="${id}">${fields}<button type="submit">${button}</button></form></details>`;

export async function mountAdmin() {
  app.innerHTML = `<div><h1>Panel pertandingan</h1><p class="muted">Siapkan pertandingan dan hubungkan perangkat di arena.</p></div>
    <div class="layout"><aside class="stack">
      <section class="card">
        <h2>Turnamen</h2>
        <label>Pilih turnamen <select id="tournament"></select></label>
        ${form("new-tournament", "Turnamen baru", '<label>Nama turnamen <input name="name" required></label><label>Lokasi <input name="location"></label>', "Simpan turnamen", true)}
      </section>
      <section id="setup" class="card" hidden></section>
      <section id="theme-panel" class="card" hidden></section>
    </aside>
    <div class="stack"><section class="card"><h2>Pertandingan</h2>
      <label>Pilih pertandingan <select id="match"><option value="">Pilih pertandingan</option></select></label>
      <div id="match-setup"></div></section>
      <section id="admin-live" class="card" hidden></section>
      <section id="devices" class="card" hidden></section></div>
    </div>`;
  const tournament = app.querySelector("#tournament");
  const match = app.querySelector("#match");
  const setup = app.querySelector("#setup");
  const matchSetup = app.querySelector("#match-setup");
  const live = app.querySelector("#admin-live");
  const devices = app.querySelector("#devices");
  const themePanel = app.querySelector("#theme-panel");
  let closeLive;
  let tournamentLoad = 0;
  let matchLoad = 0;
  let deviceRefresh;
  let invite;
  setConnection("Memuat data");

  function showError(error) {
    notify(error.message, true);
  }

  async function loadTournaments(preferredId = sessionStorage.getItem("silat:tournament")) {
    const records = await request("/tournaments");
    tournament.innerHTML = '<option value="">Pilih turnamen</option>' + records.map((record) => option(record.id, record.name)).join("");
    tournament.value = records.some(({ id }) => id === preferredId) ? preferredId : records[0]?.id ?? "";
    await loadTournament();
  }

  async function loadTournament() {
    const generation = ++tournamentLoad;
    const tournamentId = tournament.value;
    sessionStorage.setItem("silat:tournament", tournamentId);
    setup.hidden = true;
    themePanel.hidden = true;
    match.disabled = true;
    matchSetup.innerHTML = "";
    match.innerHTML = '<option value="">Pilih pertandingan</option>';
    clearMatch();
    if (!tournamentId) {
      setConnection("API terhubung", true);
      return;
    }
    try {
      const query = `?tournamentId=${encodeURIComponent(tournamentId)}`;
      const [athletes, rules, matches, themes] = await Promise.all(
        ["/athletes", "/rules", "/matches", "/themes"].map((route) => request(route + query))
      );
      if (generation !== tournamentLoad) return;
      renderSetup(tournamentId, athletes, rules);
      renderThemes(tournamentId, themes);
      match.innerHTML = '<option value="">Pilih pertandingan</option>' + matches.map((record) => option(record.id, matchName(record))).join("");
      const preferred = sessionStorage.getItem(`silat:match:${tournamentId}`);
      match.value = matches.some(({ id }) => id === preferred) ? preferred : matches[0]?.id ?? "";
      match.disabled = false;
      await openMatch();
    } catch (error) {
      if (generation === tournamentLoad) {
        setConnection("Gagal memuat data");
        showError(error);
      }
    }
  }

  function renderSetup(tournamentId, athletes, rules) {
    const athleteOptions = athletes.map((athlete) => option(athlete.id, athlete.contingent ? `${athlete.name} · ${athlete.contingent}` : athlete.name)).join("");
    const ruleOptions = rules.map((rule) => option(rule.id, rule.name)).join("");
    setup.hidden = false;
    setup.innerHTML = `<h2>Persiapan pertandingan</h2>
      ${form("new-athlete", `Tambah pesilat (${athletes.length})`, '<label>Nama pesilat <input name="name" required></label><label>Kontingen <input name="contingent"></label>', "Simpan pesilat", athletes.length < 2)}
      ${form("new-rule", `Tambah aturan nilai (${rules.length})`, `<label>Nama aturan <input name="name" required></label>
        <div class="fields">${[["pukulan", 1], ["tendangan", 2], ["jatuhan", 3], ["kuncian", 3]].map(([name, points]) =>
          `<label>Poin ${name} <input name="${name}Points" type="number" min="0" max="999" value="${points}" required></label>`).join("")}</div>`, "Simpan aturan", !rules.length)}`;
    bindForm(setup.querySelector("#new-athlete"), async (fields) => {
      await post("/athletes", { ...Object.fromEntries(fields), tournamentId });
      await loadTournament();
      notify("Pesilat tersimpan.");
    });
    bindForm(setup.querySelector("#new-rule"), async (fields) => {
      const data = Object.fromEntries(fields);
      for (const key of ["pukulanPoints", "tendanganPoints", "jatuhanPoints", "kuncianPoints"]) data[key] = Number(data[key]);
      await post("/rules", { ...data, tournamentId });
      await loadTournament();
      notify("Aturan nilai tersimpan.");
    });

    matchSetup.innerHTML = form("new-match", "Pertandingan baru", `<label>Kategori <input name="category" required></label>
      <div class="fields">
        <label>Sudut merah <select name="redAthleteId" required><option value="">Pilih pesilat</option>${athleteOptions}</select></label>
        <label>Sudut biru <select name="blueAthleteId" required><option value="">Pilih pesilat</option>${athleteOptions}</select></label>
        <label>Aturan nilai <select name="ruleSetId" required><option value="">Pilih aturan</option>${ruleOptions}</select></label>
      </div>`, "Simpan pertandingan", !match.value);
    bindForm(matchSetup.querySelector("#new-match"), async (fields) => {
      const data = Object.fromEntries(fields);
      if (data.redAthleteId === data.blueAthleteId) throw new Error("Pilih dua pesilat yang berbeda.");
      const record = await post("/matches", { ...data, tournamentId });
      sessionStorage.setItem(`silat:match:${tournamentId}`, record.id);
      await loadTournament();
      notify("Pertandingan tersimpan. Tambahkan babak di panel pertandingan.");
    });
  }

  function renderThemes(tournamentId, themes) {
    themePanel.hidden = false;
    themePanel.innerHTML = `<h2>Tema layar</h2>${form("new-theme", "Tema baru", `<label>Nama tema <input name="name" required></label>
      <label>Latar (opsional) <input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <div class="fields"><label>Warna aksen <input name="primaryColor" type="color" value="#b9f363"></label>
      <label>Warna bingkai <input name="secondaryColor" type="color" value="#2a3545"></label></div>`, "Simpan tema")}
      <ul class="items">${themes.map((theme) => `<li><span>${h(theme.name)}</span>
        ${theme.isActive ? "<small>Aktif</small>" : `<button data-theme="${h(theme.id)}">Aktifkan</button>`}</li>`).join("")}</ul>`;
    bindForm(themePanel.querySelector("form"), async (fields) => {
      const { name, image, primaryColor, secondaryColor } = Object.fromEntries(fields);
      let backgroundImageUrl;
      if (image.size) {
        if (image.size > 4 * 1024 * 1024) throw new Error("Ukuran gambar maksimal 4 MB.");
        const upload = new FormData();
        upload.set("image", image);
        backgroundImageUrl = (await post("/themes/upload", upload)).url;
      }
      await post("/themes", { tournamentId, name, primaryColor, secondaryColor, backgroundImageUrl });
      await loadTournament();
      notify("Tema tersimpan.");
    });
    themePanel.querySelectorAll("[data-theme]").forEach((button) => {
      button.onclick = async () => {
        button.disabled = true;
        try {
          await post(`/themes/${button.dataset.theme}/activate`);
          const records = await request(`/themes?tournamentId=${encodeURIComponent(tournamentId)}`);
          if (tournament.value === tournamentId) renderThemes(tournamentId, records);
          notify("Tema layar diaktifkan.");
        } catch (error) {
          showError(error);
          button.disabled = false;
        }
      };
    });
  }

  function clearMatch() {
    matchLoad++;
    closeLive?.();
    closeLive = null;
    clearInterval(deviceRefresh);
    invite = null;
    live.hidden = true;
    devices.hidden = true;
  }

  async function openMatch() {
    clearMatch();
    const generation = matchLoad;
    const matchId = match.value;
    sessionStorage.setItem(`silat:match:${tournament.value}`, matchId);
    if (!matchId) {
      setConnection("API terhubung", true);
      return;
    }

    try {
      const [record, pairings] = await Promise.all([request(`/matches/${matchId}`), listDevices(matchId)]);
      if (generation !== matchLoad) return;
      live.hidden = false;
      live.innerHTML = `<div id="admin-board"></div>
        ${form("new-round", "Tambah babak", `<div class="fields">
          <label>Nomor babak <input name="number" type="number" min="1" value="${Math.max(0, ...record.rounds.map((round) => round.number)) + 1}" required></label>
          <label>Durasi (detik) <input name="durationSeconds" type="number" min="1" max="3600" value="120" required></label></div>`, "Simpan babak", !record.rounds.length)}`;
      bindForm(live.querySelector("#new-round"), async (fields) => {
        const number = Number(fields.get("number"));
        await post("/rounds", { matchId, number, durationSeconds: Number(fields.get("durationSeconds")) });
        if (generation === matchLoad) live.querySelector('#new-round [name="number"]').value = number + 1;
        notify(`Babak ${number} tersimpan.`);
      });

      renderDevices(matchId, pairings, generation);
      const key = `silat:admin:${matchId}`;
      const session = readSession(key) ?? await createAdminSession(matchId);
      if (generation !== matchLoad) return;
      sessionStorage.setItem(key, JSON.stringify(session));
      const adminBoard = live.querySelector("#admin-board");
      closeLive = mountLive(adminBoard, session, (error) => {
        if (generation !== matchLoad) return;
        sessionStorage.removeItem(key);
        closeLive?.();
        adminBoard.innerHTML = '<button type="button" class="primary">Sambungkan ulang kontrol</button>';
        adminBoard.querySelector("button").onclick = openMatch;
        notify(error, true);
      });
      deviceRefresh = setInterval(async () => {
        try {
          const records = await listDevices(matchId);
          if (generation === matchLoad) renderDeviceList(records, matchId, generation);
        } catch {
          // Keep the last device list available during a brief connection interruption.
        }
      }, 10000);
    } catch (error) {
      if (generation === matchLoad) {
        setConnection("Gagal memuat pertandingan");
        showError(error);
      }
    }
  }

  async function createAdminSession(matchId) {
    const pairing = await post("/pairing/generate", { matchId, role: "ADMIN", deviceLabel: "Panel admin" });
    return claim(pairing.pairingToken);
  }

  function listDevices(matchId) {
    return request(`/pairing?matchId=${encodeURIComponent(matchId)}`);
  }

  function renderDevices(matchId, pairings, generation) {
    devices.hidden = false;
    devices.innerHTML = `<h2>Pairing perangkat</h2>
      <form id="new-device"><div class="fields">
        <label>Peran <select name="role"><option value="JUDGE">Juri</option><option value="REFEREE">Wasit</option><option value="DISPLAY">Layar skor</option></select></label>
        <label id="judge-number">Nomor juri <input name="judgeNumber" required type="number" min="1" value="1"></label>
        <label>Nama perangkat <input name="deviceLabel" placeholder="Opsional"></label>
      </div><button type="submit" class="primary">Buat kode pairing</button></form>
      <div id="invite" class="invite" hidden></div><ul class="items" id="device-list"></ul>`;
    const pairingForm = devices.querySelector("#new-device");
    pairingForm.elements.role.onchange = () => {
      const isJudge = pairingForm.elements.role.value === "JUDGE";
      devices.querySelector("#judge-number").hidden = !isJudge;
      pairingForm.elements.judgeNumber.disabled = !isJudge;
    };
    bindForm(pairingForm, async (fields) => {
      const { role, judgeNumber, deviceLabel } = Object.fromEntries(fields);
      const record = await post("/pairing/generate", {
        matchId, role, judgeNumber: judgeNumber ? Number(judgeNumber) : undefined, deviceLabel,
      });
      if (generation !== matchLoad) return;
      showInvite(record);
      renderDeviceList(await listDevices(matchId), matchId, generation);
    });
    renderDeviceList(pairings, matchId, generation);
  }

  function showInvite(record) {
    invite = record.id;
    const target = record.role === "DISPLAY" ? "/layar" : "/juri";
    const link = new URL(target, location.origin);
    link.hash = new URLSearchParams({ pair: record.pairingToken });
    const root = devices.querySelector("#invite");
    root.hidden = false;
    root.innerHTML = `<strong>${roles[record.role]}${record.judgeNumber ? ` ${h(record.judgeNumber)}` : ""}</strong>
      <p>Kode <code>${h(record.pairingToken)}</code></p>
      <label>Tautan pairing <input readonly value="${h(link.href)}"></label>
      <img src="/pairing/qr?data=${encodeURIComponent(link.href)}" alt="QR pairing ${roles[record.role]}" width="150" height="150">
      <p class="controls"><a class="button" href="${h(link.href)}" target="_blank" rel="noopener noreferrer">Buka di tab baru</a></p>`;
    root.querySelector("input").onclick = (event) => event.currentTarget.select();
  }

  function renderDeviceList(records, matchId, generation) {
    if (generation !== matchLoad) return;
    const list = devices.querySelector("#device-list");
    const visible = records.filter(({ role }) => role !== "ADMIN");
    list.innerHTML = visible.length ? visible.map((record) => {
      const joined = record.claimedAt
        ? (Date.now() - Date.parse(record.lastHeartbeatAt) < 35000 ? "Terhubung" : "Pernah terhubung")
        : "Belum dipasangkan";
      return `<li><span>${roles[record.role]}${record.judgeNumber ? ` ${h(record.judgeNumber)}` : ""}${record.deviceLabel ? ` · ${h(record.deviceLabel)}` : ""}
        <br><small>${record.isActive ? joined : "Dinonaktifkan"}</small></span>
        ${record.isActive ? `<div class="row"><button data-invite="${h(record.id)}">Lihat kode</button><button data-revoke="${h(record.id)}">Nonaktifkan</button></div>` : ""}</li>`;
    }).join("") : '<li class="muted">Belum ada perangkat.</li>';
    list.querySelectorAll("[data-invite]").forEach((button) => {
      button.onclick = () => showInvite(visible.find((record) => record.id === button.dataset.invite));
    });
    list.querySelectorAll("[data-revoke]").forEach((button) => {
      button.onclick = async () => {
        if (!confirm("Putuskan akses perangkat ini?")) return;
        const id = button.dataset.revoke;
        button.disabled = true;
        try {
          await patch(`/pairing/${id}`, { isActive: false });
          if (generation === matchLoad && invite === id) devices.querySelector("#invite").hidden = true;
          renderDeviceList(await listDevices(matchId), matchId, generation);
        } catch (error) {
          showError(error);
          button.disabled = false;
        }
      };
    });
  }

  bindForm(app.querySelector("#new-tournament"), async (fields) => {
    const created = await post("/tournaments", Object.fromEntries(fields));
    app.querySelector("#new-tournament").reset();
    await loadTournaments(created.id);
    notify("Turnamen tersimpan.");
  });
  tournament.onchange = loadTournament;
  match.onchange = openMatch;
  try {
    await loadTournaments();
  } catch (error) {
    setConnection("API tidak tersedia");
    showError(error);
  }
}
