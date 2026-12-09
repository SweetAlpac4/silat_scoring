import { app, bindForm, claim, corners, escapeHtml as h, notify, readSession, roles, setConnection, statuses, techniques } from "./ui.js";

const EMPTY = '<p class="muted">Menunggu data pertandingan…</p>';
const techniqueFields = { PUKULAN: "pukulanPoints", TENDANGAN: "tendanganPoints", JATUHAN: "jatuhanPoints", KUNCIAN: "kuncianPoints" };

export function mountDevice(page) {
  const key = `silat:${page}`;
  const allowedRoles = page === "display" ? ["DISPLAY"] : ["JUDGE", "REFEREE"];
  let closeLive;
  const pairingToken = new URLSearchParams(location.hash.slice(1)).get("pair");
  setConnection("Belum terhubung");

  function showPairing() {
    closeLive?.();
    sessionStorage.removeItem(key);
    setConnection("Belum terhubung");
    app.classList.remove("display");
    app.innerHTML = `<section class="card pair-card">
      <h1>${page === "display" ? "Layar skor" : "Panel juri &amp; wasit"}</h1>
      <p class="muted">Pindai QR dari admin atau masukkan kode pairing perangkat.</p>
      <form id="join-form">
        <label>Kode pairing <input name="code" required autocomplete="off" spellcheck="false"></label>
        <button type="submit" class="primary">Hubungkan perangkat</button>
      </form>
    </section>`;
    const form = app.querySelector("form");
    bindForm(form, async (fields) => {
      const session = await claim(fields.get("code"));
      if (!allowedRoles.includes(session.role)) throw new Error("Kode pairing ini untuk panel lain.");
      history.replaceState(null, "", location.pathname);
      sessionStorage.setItem(key, JSON.stringify(session));
      showLive(session);
    });
    return form;
  }

  function showLive(session) {
    app.classList.toggle("display", page === "display");
    app.innerHTML = `<div class="row between"><h1>${roles[session.role]}${session.judgeNumber ? ` ${h(session.judgeNumber)}` : ""}</h1>
      <button id="leave" type="button">Ganti perangkat</button></div>
      <section id="device-live" class="card theme"></section>`;
    app.querySelector("#leave").onclick = () => {
      history.replaceState(null, "", location.pathname);
      showPairing();
    };
    closeLive = mountLive(app.querySelector("#device-live"), session, (error) => {
      showPairing();
      notify(error, true);
    });
  }

  const stored = readSession(key);
  if (pairingToken) {
    const form = showPairing();
    form.elements.code.value = pairingToken;
    form.requestSubmit();
  } else if (stored && allowedRoles.includes(stored.role)) {
    showLive(stored);
  } else {
    showPairing();
  }
}

export function mountLive(root, session, onInvalid) {
  root.innerHTML = `<div data-board>${EMPTY}</div><div data-controls></div><div data-history></div>`;
  const board = root.querySelector("[data-board]");
  const controls = root.querySelector("[data-controls]");
  const history = root.querySelector("[data-history]");
  let state;
  let receivedAt;
  let controlKey;
  let currentSnapshot = false;
  let matchRound;
  let pendingScore;
  const busy = new Set();
  setConnection("Menghubungkan");

  if (typeof window.io !== "function") {
    setConnection("Koneksi realtime gagal");
    board.textContent = "Muat ulang halaman untuk mencoba sambungan realtime.";
    return () => {};
  }

  const socket = window.io({ auth: { token: session.token }, autoConnect: false, transports: ["websocket"] });
  const mayAdminister = session.role === "ADMIN" || session.role === "REFEREE";
  const isDisplay = session.role === "DISPLAY";

  function render() {
    if (!state) return;
    const { match, totals, theme } = state;
    const rounds = match.rounds;
    matchRound = rounds.find((round) => round.status === "ONGOING" || round.status === "PAUSED")
      ?? (match.status === "FINISHED" ? rounds.findLast((round) => round.status === "FINISHED") : rounds.find((round) => round.status === "PENDING") ?? rounds.at(-1));
    const roundStatus = matchRound?.status;
    const finished = match.status === "FINISHED";
    const cornerCard = (corner, athlete) => `<div class="corner ${corner === "RED" ? "red" : "blue"}">
      <strong>Sudut ${corners[corner]}</strong><h2>${h(athlete.name)}</h2>
      <small>${h(athlete.contingent)}</small><output class="score" aria-label="Skor ${corners[corner]}">${h(totals[corner])}</output></div>`;
    board.innerHTML = `<div class="row between"><h2>${h(match.category)}</h2><span class="muted">${statuses[match.status]}</span></div>
      <div class="board">${cornerCard("RED", match.redAthlete)}
        <div class="time"><small>${matchRound ? `Babak ${h(matchRound.number)}` : "Belum ada babak"}</small>
          <output class="clock" aria-label="Waktu tersisa">–:––</output><small>${statuses[roundStatus] ?? ""}</small></div>
        ${cornerCard("BLUE", match.blueAthlete)}</div>
      ${match.winner ? `<p class="result" role="status">${match.winner === "DRAW" ? "Hasil seri" : `Sudut ${corners[match.winner]} menang`}</p>` : ""}`;
    if (isDisplay) applyTheme(root, theme);

    const nextKey = JSON.stringify([matchRound?.id, roundStatus, finished, match.ruleSet]);
    if (nextKey !== controlKey) {
      controlKey = nextKey;
      const roundControls = matchRound && !finished ? `<div class="row controls">
        ${["PENDING", "PAUSED"].includes(roundStatus) ? `<button class="primary" data-round="start">${roundStatus === "PAUSED" ? "Lanjutkan babak" : "Mulai babak"}</button>` : ""}
        ${roundStatus === "ONGOING" ? '<button data-round="pause">Jeda babak</button>' : ""}
        ${["ONGOING", "PAUSED"].includes(roundStatus) ? '<button data-round="end">Akhiri babak</button>' : ""}
      </div>` : "";
      controls.innerHTML = `
        ${mayAdminister ? roundControls : ""}
        ${mayAdminister && !finished && !["ONGOING", "PAUSED"].includes(roundStatus) && rounds.some((round) => round.status === "FINISHED")
          ? '<form id="finish" class="row controls"><label>Hasil pertandingan <select name="winner" required><option value="">Pilih hasil</option><option value="RED">Merah menang</option><option value="BLUE">Biru menang</option><option value="DRAW">Seri</option></select></label><button type="submit">Tetapkan hasil</button></form>' : ""}
        ${session.role === "JUDGE" ? `<div class="judge-buttons">${["RED", "BLUE"].map((corner) => `<div aria-label="Sudut ${corners[corner]}">
          ${Object.entries(techniques).map(([technique, label]) => `<button data-score="${technique}" data-corner="${corner}" aria-label="${corners[corner]}: ${label}"><span>${label} · ${h(match.ruleSet[techniqueFields[technique]])}</span></button>`).join("")}
        </div>`).join("")}</div>` : ""}
        ${session.role === "REFEREE" && !finished ? `<form id="foul" class="row controls">
          <label>Sudut <select name="corner"><option value="RED">Merah</option><option value="BLUE">Biru</option></select></label>
          <label>Pelanggaran <select name="type"><option value="TEGURAN">Teguran</option><option value="PERINGATAN">Peringatan</option><option value="DISKUALIFIKASI">Diskualifikasi</option></select></label>
          <label>Catatan <input name="note" maxlength="240"></label><button type="submit">Catat pelanggaran</button>
        </form>` : ""}
        <div data-retry class="controls" hidden><button data-retry-score>Coba lagi pengiriman nilai</button></div>`;
      const finish = controls.querySelector("#finish");
      if (finish) bindForm(finish, async (fields) => {
        if (confirm("Tetapkan hasil pertandingan ini?")) await send("match:finish", { winner: fields.get("winner") });
      });
      const foul = controls.querySelector("#foul");
      if (foul) bindForm(foul, async (fields) => {
        await send("foul:issue", { ...Object.fromEntries(fields), roundId: matchRound?.id });
        foul.reset();
      });
    }

    if (!isDisplay) renderHistory(history, state, session);
    refreshActions();
    updateClock();
  }

  function refreshActions() {
    const retry = controls.querySelector("[data-retry]");
    if (retry) retry.hidden = !pendingScore;
    root.querySelectorAll("button").forEach((button) => {
      const waiting = !socket.connected || !currentSnapshot || busy.has(button) || state?.match.status === "FINISHED" && !button.matches("[data-void], [data-retry-score]");
      button.disabled = waiting || (button.matches("[data-score]") && (Boolean(pendingScore) || matchRound?.status !== "ONGOING"));
    });
  }

  function updateClock() {
    const clock = board.querySelector(".clock");
    if (!clock || !matchRound) return;
    const resumedAt = matchRound.resumedAt;
    const now = state.serverTime + (performance.now() - receivedAt);
    const elapsed = matchRound.elapsedMilliseconds + (resumedAt ? Math.max(0, now - Date.parse(resumedAt)) : 0);
    const seconds = Math.max(0, Math.ceil(matchRound.durationSeconds - elapsed / 1000));
    clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  async function send(event, data) {
    if (!socket.connected) throw new Error("Koneksi terputus. Tunggu sambungan pulih.");
    const reply = await socket.timeout(6500).emitWithAck(event, data).catch(() => {
      const error = new Error("Server belum mengonfirmasi tindakan.");
      error.unconfirmed = true;
      throw error;
    });
    if (!reply?.ok) throw new Error(reply?.error ?? "Tindakan gagal.");
    return reply;
  }

  async function submitScore(payload) {
    pendingScore = payload;
    refreshActions();
    try {
      const { scoreEvent } = await send("score:submit", payload);
      pendingScore = null;
      notify(`Nilai ${corners[scoreEvent.corner]} +${scoreEvent.points} tersimpan.`);
    } catch (error) {
      if (!error.unconfirmed && socket.connected) pendingScore = null;
      throw error;
    }
  }

  async function onClick(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const { round, score, corner, void: scoreEventId } = button.dataset;
    if (!round && !score && !scoreEventId && !button.matches("[data-retry-score]")) return;
    busy.add(button);
    refreshActions();
    try {
      if (round) await send(`round:${round}`, { roundId: matchRound.id });
      if (score) await submitScore({ roundId: matchRound.id, corner, technique: score, clientEventId: eventId() });
      if (button.matches("[data-retry-score]") && pendingScore) await submitScore(pendingScore);
      if (scoreEventId) {
        const reason = prompt("Alasan pembatalan nilai (opsional)");
        if (reason !== null) await send("score:void", { scoreEventId, reason: reason.slice(0, 240) });
      }
    } catch (error) {
      notify(error.message, true);
    } finally {
      busy.delete(button);
      refreshActions();
    }
  }

  root.addEventListener("click", onClick);
  socket.on("connect", () => {
    setConnection("Terhubung", true);
    socket.emit("heartbeat");
    refreshActions();
  });
  socket.on("disconnect", (reason) => {
    currentSnapshot = false;
    setConnection("Koneksi terputus");
    refreshActions();
    if (reason === "io server disconnect") onInvalid("Akses perangkat ditutup. Minta admin melakukan pairing ulang.");
  });
  socket.on("connect_error", (error) => {
    setConnection("Koneksi gagal");
    if (!socket.active) onInvalid(error.message);
  });
  socket.on("state:update", (snapshot) => {
    currentSnapshot = true;
    state = snapshot;
    receivedAt = performance.now();
    render();
  });
  socket.connect();
  const clockTimer = setInterval(updateClock, 250);
  const heartbeat = setInterval(() => {
    if (socket.connected) socket.emit("heartbeat");
  }, 15000);
  return () => {
    clearInterval(clockTimer);
    clearInterval(heartbeat);
    root.removeEventListener("click", onClick);
    socket.removeAllListeners();
    socket.disconnect();
  };
}

function applyTheme(root, theme) {
  const path = theme?.backgroundImageUrl;
  const localPath = /^\/uploads\/[a-zA-Z0-9._-]+$/.test(path ?? "");
  root.style.backgroundImage = localPath ? `linear-gradient(#101620bf, #101620e8), url("${path}")` : "";
  root.style.setProperty("--accent", /^#[0-9a-f]{6}$/i.test(theme?.primaryColor ?? "") ? theme.primaryColor : "");
  root.style.borderColor = /^#[0-9a-f]{6}$/i.test(theme?.secondaryColor ?? "") ? theme.secondaryColor : "";
}

function renderHistory(root, state, session) {
  const scores = state.scoreEvents.filter((event) => session.role !== "JUDGE" || (session.pairingId ? event.devicePairingId === session.pairingId : event.devicePairing.judgeNumber === session.judgeNumber)).slice(-12).reverse();
  const fouls = state.fouls.slice(-8).reverse();
  root.innerHTML = `<div class="controls"><h3>Nilai terkini</h3>
    ${scores.length ? `<ul class="items">${scores.map((event) => `<li>
      <span>${corners[event.corner]} · ${techniques[event.technique]} · +${h(event.points)}
      ${event.devicePairing.judgeNumber ? ` · Juri ${h(event.devicePairing.judgeNumber)}` : ""}</span>
      ${session.role === "REFEREE" ? `<button data-void="${h(event.id)}">Batalkan nilai</button>` : ""}</li>`).join("")}</ul>` : '<p class="muted">Belum ada nilai.</p>'}
    ${fouls.length ? `<h3 class="controls">Pelanggaran</h3><ul class="items">${fouls.map((foul) => `<li>${corners[foul.corner]} · ${h(foul.type)} ${foul.note ? ` · ${h(foul.note)}` : ""}</li>`).join("")}</ul>` : ""}
  </div>`;
}

function eventId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
}
