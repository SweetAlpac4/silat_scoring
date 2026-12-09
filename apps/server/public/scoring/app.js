import { mountAdmin } from "./admin.js";
import { mountDevice } from "./live.js";

const page = location.pathname === "/layar" ? "display" : location.pathname === "/juri" ? "judge" : "admin";

document.querySelector(`nav a[href="${page === "display" ? "/layar" : page === "judge" ? "/juri" : "/admin"}"]`)
  .setAttribute("aria-current", "page");

if (page === "admin") mountAdmin();
else mountDevice(page);
