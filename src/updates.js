import { setLocalizedText } from "./i18n.js";

const reminderPrefix = "catz.update.notified.";

export function watchForUpdates({ invoke, isVisible, notify }) {
  let pending;
  const notified = new Set();

  function showPending() {
    if (!pending || !isVisible() || notified.has(pending.version)) return;
    const key = reminderPrefix + pending.version;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      // In-memory reminders still work when storage is unavailable.
    }
    notify(pending);
    notified.add(pending.version);
    try {
      localStorage.setItem(key, "1");
    } catch {
      // The same release is already remembered for this session.
    }
  }

  async function check() {
    try {
      pending = await invoke("check_for_updates");
      showPending();
    } catch {
      // Background checks stay quiet while GitHub is unavailable.
    }
  }

  const initialCheck = setTimeout(check, 3000);
  const recurringCheck = setInterval(check, 12 * 60 * 60 * 1000);
  return {
    showPending,
    dispose() {
      clearTimeout(initialCheck);
      clearInterval(recurringCheck);
    },
  };
}

const downloadErrors = {
  verificationFailed: "The installer could not be verified.",
  saveFailed: "Could not save settings before updating.",
  unavailable: "The update changed. Check again.",
  busy: "An update is already in progress.",
  openFailed: "Could not open the installer.",
  checkFailed: "Could not check for updates.",
};

const restartingMessage = "Installing update… Catz will restart.";

const storeUpdates = new Map([
  ["microsoftStore", { status: "Microsoft Store manages updates.", action: "Open Microsoft Store" }],
  ["macAppStore", { status: "Mac App Store manages updates.", action: "Open App Store" }],
]);

export function installUpdateSettings({ root, invoke, version, initialOffer, distributionChannel }) {
  const section = document.createElement("section");
  section.innerHTML = `
    <h3>Software Update</h3>
    <div class="pref-group">
      <div class="pref-row software-update-row">
        <div>
          <span class="pref-label" data-update-version translate="no"></span>
          <p data-update-status role="status"></p>
          <progress data-update-progress max="100" value="0" aria-label="Update download progress" hidden></progress>
        </div>
        <div class="studio-inline software-update-actions">
          <button class="secondary-button" type="button" data-update-release hidden>View on GitHub</button>
          <button class="secondary-button" type="button" data-update-action></button>
        </div>
      </div>
    </div>`;
  const get = (name) => section.querySelector(`[data-update-${name}]`);
  const status = get("status");
  const progress = get("progress");
  const action = get("action");
  const release = get("release");
  get("version").textContent = version ? `Catz ${version}` : "Catz";
  root.querySelector("#page-general").append(section);

  let offer = initialOffer;
  let phase = "idle";
  let checked = Boolean(offer);
  const store = storeUpdates.get(distributionChannel);

  function show() {
    root.querySelector('[data-page="general"]').click();
    section.scrollIntoView({ block: "nearest" });
    action.focus({ preventScroll: true });
    if (!store && !offer && phase === "idle") check();
  }

  if (store) {
    setLocalizedText(status, store.status);
    setLocalizedText(action, store.action);
    action.addEventListener("click", async () => {
      action.disabled = true;
      try {
        await invoke("open_update_store");
        setLocalizedText(status, store.status);
      } catch {
        setLocalizedText(status, "Could not open the Store.");
      } finally {
        action.disabled = false;
      }
    });
    return { show };
  }

  function updateButtons() {
    const canInstall = offer?.installerAvailable;
    const installAction = offer?.restartAfterInstall ? "Update and restart" : "Download and open installer";
    action.disabled = phase !== "idle";
    action.classList.toggle("primary-button", !!canInstall);
    action.classList.toggle("secondary-button", !canInstall);
    setLocalizedText(action, canInstall ? installAction : "Check for updates");
    release.hidden = !offer;
    release.disabled = phase !== "idle";
  }

  function renderOffer() {
    if (offer) {
      setLocalizedText(status, "Catz {version} is available.", { version: offer.version });
    } else {
      setLocalizedText(status, checked ? "Catz is up to date." : "");
    }
    updateButtons();
  }

  async function check() {
    phase = "checking";
    updateButtons();
    setLocalizedText(status, "Checking for updates…");
    try {
      offer = await invoke("check_for_updates");
      checked = true;
      renderOffer();
    } catch {
      checked = false;
      setLocalizedText(status, "Could not check for updates.");
    } finally {
      phase = "idle";
      updateButtons();
    }
  }

  async function download() {
    phase = offer.restartAfterInstall ? "updating" : "downloading";
    updateButtons();
    progress.value = 0;
    progress.hidden = false;
    setLocalizedText(status, "Downloading update…");
    try {
      const restarting = await invoke("download_update", { version: offer.version });
      if (restarting) phase = "restarting";
      setLocalizedText(status, restarting ? restartingMessage : "Installer opened.");
    } catch (error) {
      if (error === "unavailable") offer = null;
      const message = Object.hasOwn(downloadErrors, error) ? downloadErrors[error] : "Could not download the update.";
      setLocalizedText(status, message);
    } finally {
      progress.hidden = true;
      if (phase !== "restarting") phase = "idle";
      updateButtons();
    }
  }

  action.addEventListener("click", () => {
    if (phase !== "idle") return;
    if (offer?.installerAvailable) download();
    else check();
  });
  release.addEventListener("click", () => {
    invoke("open_update_release").catch(() => setLocalizedText(status, "Could not open GitHub."));
  });
  renderOffer();

  return {
    setOffer(next) {
      const versionChanged = offer?.version !== next?.version ||
        offer?.installerAvailable !== next?.installerAvailable ||
        offer?.restartAfterInstall !== next?.restartAfterInstall;
      offer = next;
      const shouldRender = !checked || versionChanged;
      checked = true;
      if (shouldRender && phase === "idle") renderOffer();
    },
    setProgress(percent) {
      if (phase !== "downloading" && phase !== "updating") return;
      progress.value = percent;
      if (percent === 100) setLocalizedText(status, phase === "updating" ? restartingMessage : "Opening installer…");
    },
    show,
  };
}
