import { d as listen, i as invoke } from "./settings-panel.js";
import { createMenuPanel } from "./pet-menu.js";
import { overlayRegion } from "./native-overlay.js";
import { drawDesktopIcon, mixCoatColors, defaultMenuCat } from "./pet-stage.js";
import { setLanguage } from "./i18n.js";

const label = "tray-menu";
const shell = document.body;
const fallback = defaultMenuCat();
const handleError = (error) => console.error("Catz tray menu", error);
let nativeOverlay = false;
let lastShape = "[]";

const panel = createMenuPanel({
  tray: true, portrait: drawDesktopIcon, mix: mixCoatColors,
  onAction: (action) => invoke("pet_menu_action", { action }).catch(handleError),
  onDismiss: close,
});
const { menu } = panel;
shell.append(menu);

function close() {
  invoke("close_tray_menu").catch(handleError);
}

function update(data) {
  nativeOverlay = data.macAppStore === true;
  document.documentElement.toggleAttribute("data-native-overlay", nativeOverlay);
  setLanguage(data.language);
  panel.update(data.appearance ?? fallback, data, data.visible);
}

function syncShape() {
  if (!nativeOverlay) return;
  const region = overlayRegion(menu);
  const regions = region ? [region] : [];
  const shape = JSON.stringify(regions);
  if (shape === lastShape) return;
  lastShape = shape;
  invoke("set_native_overlay_regions", { regions }).catch((error) => {
    if (lastShape === shape) lastShape = null;
    handleError(error);
  });
}

document.addEventListener("contextmenu", (event) => event.preventDefault());
new ResizeObserver(syncShape).observe(menu);
window.addEventListener("resize", syncShape);
shell.addEventListener("pointerdown", (event) => {
  if (!menu.contains(event.target)) close();
});

Promise.all([
  listen("tray-menu-open", ({ payload }) => {
    update(payload);
    shell.toggleAttribute("data-above", payload.above);
    menu.style.setProperty("--tray-anchor-x", `${payload.anchorX}px`);
    menu.hidden = false;
    syncShape();
    menu.focus({ preventScroll: true });
  }, { target: label }),
  listen("tray-menu-state", ({ payload }) => {
    if (!menu.hidden) {
      update(payload);
      syncShape();
    }
  }, { target: label }),
  listen("tray-menu-close", () => {
    menu.hidden = true;
    syncShape();
  }, { target: label }),
]).then(() => invoke("tray_menu_ready")).catch(handleError);
