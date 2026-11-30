import { d as listen, i as invoke } from "./settings-panel.js";
import { createMenuPanel } from "./pet-menu.js";
import { drawDesktopIcon, mixCoatColors, defaultMenuCat } from "./pet-stage.js";
import { setLanguage } from "./i18n.js";

const label = "tray-menu";
const shell = document.body;
const fallback = defaultMenuCat();
const handleError = (error) => console.error("Catz tray menu", error);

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
  setLanguage(data.language);
  panel.update(data.appearance ?? fallback, data, data.visible);
}

document.addEventListener("contextmenu", (event) => event.preventDefault());
shell.addEventListener("pointerdown", (event) => {
  if (!menu.contains(event.target)) close();
});

Promise.all([
  listen("tray-menu-open", ({ payload }) => {
    update(payload);
    shell.toggleAttribute("data-above", payload.above);
    menu.style.setProperty("--tray-anchor-x", `${payload.anchorX}px`);
    menu.hidden = false;
    menu.focus({ preventScroll: true });
  }, { target: label }),
  listen("tray-menu-state", ({ payload }) => {
    if (!menu.hidden) update(payload);
  }, { target: label }),
  listen("tray-menu-close", () => { menu.hidden = true; }, { target: label }),
]).then(() => invoke("tray_menu_ready")).catch(handleError);
