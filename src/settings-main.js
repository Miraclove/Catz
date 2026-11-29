import {
  m as mountSettings,
  d as listen,
  i as invoke
} from "./settings-panel.js";
import { installStudio } from "./studio.js";
import { applyTranslations, observeTranslations, setLanguage } from "./i18n.js";

const app = document.querySelector("#app");
let openedAt = performance.now();

window.addEventListener("focus", () => {
  openedAt = performance.now();
});

function closeWindow() {
  // Showing a window under the pointer can produce a ghost click on the
  // close button. Ignore close requests for a short moment after focus.
  if (performance.now() - openedAt < 600) return;
  invoke("close_settings").catch(() => {
    window.close();
  });
}

try {
  const panel = mountSettings(app, closeWindow);
  const state = await invoke("get_settings_state");
  setLanguage(state.settings.language || "en");
  panel.setSettings(state.settings);
  panel.setStatus(state.status);

  await listen("pet-settings", (event) => {
    setLanguage(event.payload.language || "en");
    panel.setSettings(event.payload);
  });
  await listen("panel-status", (event) => panel.setStatus(event.payload));
  installStudio({ root: app, invoke, settings: state.settings });
  observeTranslations();
  applyTranslations(app);

  app.focus();
  app.querySelector("#settings")?.focus();
} catch (error) {
  console.error(error);
  app.innerHTML = `
    <section class="settings-panel">
      <div class="panel-scroll">
        <h1>Settings could not open</h1>
        <p class="pref-note">${String(error?.message ?? error)}</p>
        <button class="secondary-button" type="button" id="settings-error-close">Close</button>
      </div>
    </section>`;
  app.querySelector("#settings-error-close")?.addEventListener("click", closeWindow);
}
