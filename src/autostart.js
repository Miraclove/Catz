import { setLocalizedText } from "./i18n.js";

const blockedMessage = "Windows blocked startup changes for this copy of Catz. Try the installed app.";

export function installAutostartSettings({ root, invoke }) {
  const group = document.createElement("div");
  group.className = "pref-group";
  group.innerHTML = `
    <div class="pref-row">
      <div>
        <span class="pref-label" id="autostart-label">Launch at sign-in</span>
        <p id="autostart-status" role="status"></p>
      </div>
      <button class="switch" type="button" role="switch" aria-checked="false"
        aria-labelledby="autostart-label" aria-describedby="autostart-status" disabled><span></span></button>
    </div>`;
  const toggle = group.querySelector("button");
  const status = group.querySelector("#autostart-status");
  root.querySelector("#page-general").append(group);

  let state;
  let pending = false;

  async function update(command, args, errorMessage) {
    if (pending) return;
    pending = true;
    toggle.disabled = true;
    toggle.setAttribute("aria-busy", "true");
    try {
      state = await invoke(command, args);
      toggle.setAttribute("aria-checked", String(state.enabled));
      const message = state.blocked
        ? state.managedByWindows ? "Manage Catz in Windows Startup apps." : blockedMessage
        : state.available ? "" : "Launch at sign-in is unavailable on this platform.";
      setLocalizedText(status, message);
    } catch (error) {
      console.error(error);
      const blocked = error === "startupPermissionDenied";
      if (blocked && state) state.blocked = true;
      setLocalizedText(status, blocked ? blockedMessage : errorMessage);
    } finally {
      pending = false;
      toggle.disabled = !state?.available || state.blocked;
      toggle.removeAttribute("aria-busy");
    }
  }

  function refresh() {
    return update("get_autostart", {}, "Could not read the launch at sign-in setting.");
  }

  toggle.addEventListener("click", () => {
    if (!state?.available || state.blocked) return;
    update("set_autostart", { enabled: !state.enabled }, "Could not change the launch at sign-in setting.");
  });
  window.addEventListener("focus", refresh);
  refresh();
}
