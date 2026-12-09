export const app = document.querySelector("#app");
const notice = document.querySelector("#notice");
const connection = document.querySelector("#connection");
let noticeTimer;

export const roles = { ADMIN: "Admin", JUDGE: "Juri", REFEREE: "Wasit", DISPLAY: "Layar skor" };
export const statuses = { PENDING: "Menunggu", ONGOING: "Berlangsung", PAUSED: "Dijeda", FINISHED: "Selesai" };
export const corners = { RED: "Merah", BLUE: "Biru", DRAW: "Seri" };
export const techniques = { PUKULAN: "Pukulan", TENDANGAN: "Tendangan", JATUHAN: "Jatuhan", KUNCIAN: "Kuncian" };

export function escapeHtml(value) {
  const chars = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => chars[char]);
}

export function notify(message, error = false) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.dataset.error = error;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, error ? 9000 : 3500);
}

export function setConnection(label, online = false) {
  connection.textContent = label;
  connection.dataset.online = online;
}

export async function request(url, { method = "GET", data } = {}) {
  const response = await fetch(url, {
    method,
    headers: data && !(data instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
    body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? `Permintaan gagal (${response.status})`);
  return result;
}

export function bindForm(form, submit) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await submit(new FormData(form));
    } catch (error) {
      notify(error.message, true);
    } finally {
      button.disabled = false;
    }
  });
}

export function claim(pairingToken) {
  return request("/pairing/claim", { method: "POST", data: { pairingToken: pairingToken.trim() } });
}

export function readSession(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}
