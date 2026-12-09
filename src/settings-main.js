import {
  m as mountSettings,
  d as listen,
  i as invoke
} from "./settings-panel.js";
import { saveWorkshopCard } from "./christmas-workshop-controls.js";
import { installStudio } from "./studio.js";
import { installAutostartSettings } from "./autostart.js";
import { applyTranslations, observeTranslations, setLanguage } from "./i18n.js";
import { renderChristmasWorkshopCard } from "./pet-stage.js";
import { installUpdateSettings } from "./updates.js";

const app = document.querySelector("#app");
let openedAt = performance.now();

window.addEventListener("focus", () => {
  openedAt = performance.now();
});

function closeWindow({ revealPet = false } = {}) {
  // Showing a window under the pointer can produce a ghost click on the
  // close button. Ignore close requests for a short moment after focus.
  if (!revealPet && performance.now() - openedAt < 600) return;
  invoke("close_settings").catch(() => {
    window.close();
  });
}

try {
  const state = await invoke("get_settings_state");
  const panel = mountSettings(app, closeWindow, {
    usesSystemPreferences: state.usesSystemPreferences,
    workshopActions: {
      openGift: () => invoke("unwrap_christmas_gift"),
      saveCard: (settings) => saveWorkshopCard(renderChristmasWorkshopCard(settings), { native: true, invoke }),
    },
  });
  setLanguage(state.settings.language || "en");
  panel.setSettings(state.settings);
  panel.setStatus(state.status);
  if (state.macAppStore) {
    const policy = app.querySelector("#open-privacy-policy");
    policy.hidden = false;
    policy.addEventListener("click", () => invoke("open_privacy_policy").catch(console.error));
  }
  const syncStudioLanguage = installStudio({
    root: app,
    invoke,
    settings: state.settings,
    macAppStore: state.macAppStore,
    macOS: state.platform === "macos",
  });
  installAutostartSettings({ root: app, invoke });
  if (!state.macAppStore) {
    const updates = installUpdateSettings({ root: app, invoke, version: state.version, initialOffer: state.update });
    await listen("software-update", (event) => updates.setOffer(event.payload));
    await listen("update-progress", (event) => updates.setProgress(event.payload));
    await listen("show-software-update", () => updates.show());
  }

  await listen("pet-settings", (event) => {
    setLanguage(event.payload.language || "en");
    syncStudioLanguage?.(event.payload.language);
    panel.setSettings(event.payload);
  });
  await listen("panel-status", (event) => panel.setStatus(event.payload));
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
        <p class="pref-note" id="settings-error-detail"></p>
        <button class="secondary-button" type="button" id="settings-error-close">Close</button>
      </div>
    </section>`;
  app.querySelector("#settings-error-detail").textContent = String(error?.message ?? error);
  app.querySelector("#settings-error-close").addEventListener("click", closeWindow);
  applyTranslations(app);
}
