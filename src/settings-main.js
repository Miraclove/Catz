import {
  m as mountSettings,
  b as settingsBridge,
  I as isNative,
  d as listen,
  i as invoke
} from "./settings-panel.js";
import { installStudio } from "./studio.js";
import { installAutostartSettings } from "./autostart.js";
import { applyTranslations, observeTranslations, setLanguage } from "./i18n.js";
import { createChristmasWorkshopPreview, renderChristmasWorkshopCard } from "./pet-stage.js";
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

function mountBrowserSettings() {
  const panel = mountSettings(app, () => window.location.replace("/"));
  const state = settingsBridge.startSettings(panel.setSettings);
  panel.setSettings(state.settings);
  panel.setStatus(state.input);
}

async function mountNativeSettings() {
  let settingsUpdate;
  let statusUpdate;
  let updateSettings = (settings) => { settingsUpdate = settings; };
  let updateStatus = (status) => { statusUpdate = status; };
  await Promise.all([
    listen("pet-settings", ({ payload }) => updateSettings(payload)),
    listen("panel-status", ({ payload }) => updateStatus(payload)),
  ]);
  settingsUpdate = statusUpdate = undefined;
  const state = await invoke("get_settings_state");
  const settings = settingsUpdate ?? state.settings;
  const panel = mountSettings(app, closeWindow, {
    usesSystemPreferences: state.usesSystemPreferences,
    platform: state.platform,
    desktopAvailable: state.desktopAvailable,
    workshopActions: state.desktopAvailable ? {
      openGift: () => invoke("unwrap_christmas_gift"),
      renderCard: renderChristmasWorkshopCard,
      createPreview: createChristmasWorkshopPreview,
    } : undefined,
  });
  setLanguage(settings.language || "en");
  panel.setSettings(settings);
  panel.setStatus(statusUpdate ?? state.status);
  if (state.macAppStore) {
    const policy = app.querySelector("#open-privacy-policy");
    policy.hidden = false;
    policy.addEventListener("click", () => invoke("open_privacy_policy").catch(console.error));
  }
  const syncStudioLanguage = installStudio({
    root: app,
    invoke,
    settings,
    macAppStore: state.macAppStore,
    macOS: state.platform === "macos",
    desktopAvailable: state.desktopAvailable,
    notificationsAvailable: state.notificationsAvailable,
  });
  updateSettings = (settings) => {
    setLanguage(settings.language || "en");
    syncStudioLanguage?.(settings.language);
    panel.setSettings(settings);
  };
  updateStatus = panel.setStatus;

  installAutostartSettings({ root: app, invoke });
  if (!state.macAppStore) {
    const updates = installUpdateSettings({
      root: app, invoke, version: state.version, initialOffer: state.update,
      distributionChannel: state.distributionChannel,
    });
    await listen("software-update", (event) => updates.setOffer?.(event.payload));
    await listen("update-progress", (event) => updates.setProgress?.(event.payload));
    await listen("show-software-update", () => updates.show());
  }
}

try {
  if (isNative) await mountNativeSettings();
  else mountBrowserSettings();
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
