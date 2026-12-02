import { setLocalizedText } from "./i18n.js";

const icons = {
  settings: "M3 6h7m4 0h7M10 3v6M3 12h11m4 0h3m-7-3v6M3 18h4m4 0h10M7 15v6",
  pause: "M9 5v14m6-14v14",
  resume: "m9 5 10 7-10 7V5Z",
  updates: "M12 3v12m-4-4 4 4 4-4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4",
  privacy: "M12 3c2.5 1.8 5 2.8 8 3.4v5c0 4.2-2.7 7.6-8 9.6-5.3-2-8-5.4-8-9.6v-5C7 5.8 9.5 4.8 12 3Z",
  toggle: "M3 11c2.3 3.4 5.4 5 9 5s6.7-1.6 9-5M5.7 14l-1.6 2.2m7.9 0v2.7m6.3-4.9 1.6 2.2",
  show: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  quit: "M12 3v8m4.7-5.4a7.5 7.5 0 1 1-9.4 0",
  check: "m5 12 4 4 10-10",
};

const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;

const labels = {
  settings: "Settings", pause: "Pause input sync", privacy: "Privacy mode",
  toggle: "Hide cat", updates: "Software Update", quit: "Quit Catz",
};
const actions = ["settings", "pause", "privacy", "toggle", null, "quit"];
const trayActions = ["toggle", "settings", "updates", null, "pause", "privacy", null, "quit"];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createMenuPanel({ tray = false, portrait, mix, onAction, onDismiss }) {
  const menu = document.createElement("div");
  menu.className = "pet-menu";
  menu.hidden = true;
  menu.tabIndex = -1;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-labelledby", "pet-menu-name");
  menu.innerHTML = `
    <div class="pet-menu-header">
      <canvas width="96" height="96" aria-hidden="true"></canvas>
      <span id="pet-menu-name" dir="auto"></span>
    </div>
    <div class="pet-menu-actions">
      ${(tray ? trayActions : actions).map((id) => {
        if (!id) return '<div class="pet-menu-divider" role="separator"></div>';
        return `
        <button type="button" data-pet-action="${id}" tabindex="-1"
          ${id === "privacy" ? 'role="menuitemcheckbox" aria-checked="false"' : 'role="menuitem"'}>
          <span class="pet-menu-glyph">${icon(id)}</span>
          <span class="pet-menu-label">${labels[id]}</span>
          ${id === "privacy" ? `<span class="pet-menu-check">${icon("check")}</span>` : ""}
        </button>`;
      }).join("")}
    </div>`;

  const buttons = [...menu.querySelectorAll("button")];
  const pause = menu.querySelector('[data-pet-action="pause"]');
  const privacy = menu.querySelector('[data-pet-action="privacy"]');
  const toggle = menu.querySelector('[data-pet-action="toggle"]');
  const updates = menu.querySelector('[data-pet-action="updates"]');
  const name = menu.querySelector("#pet-menu-name");
  const avatar = menu.querySelector("canvas");
  let drawnCoat, displayedName, paused, shown;

  function theme(coat) {
    if (coat === drawnCoat) return;
    drawnCoat = coat;
    const fur = parseInt(coat.fur.slice(1), 16);
    const dark = .213 * (fur >> 16 & 255) + .715 * (fur >> 8 & 255) + .072 * (fur & 255) < 110;
    const base = dark ? "#302b32" : "#fffaf3";
    menu.toggleAttribute("data-dark", dark);
    menu.style.setProperty("--menu-paper", mix(base, coat.fur, dark ? .3 : .13));
    menu.style.setProperty("--menu-coat-tint", mix(base, coat.fur, dark ? .5 : .33));
    menu.style.setProperty("--menu-line", mix(base, coat.edge, dark ? .58 : .31));
    menu.style.setProperty("--menu-accent", mix(dark ? "#fff8ec" : "#191e22", coat.iris, dark ? .72 : .33));
    menu.style.setProperty("--menu-accent-fill", mix(base, coat.iris, dark ? .16 : .28));
    menu.style.setProperty("--menu-hover", mix(base, coat.iris, dark ? .22 : .23));
    portrait(avatar, coat);
  }

  function update({ coat, label, custom }, prefs, visible = true) {
    theme(coat);
    if (displayedName?.label !== label || displayedName?.custom !== custom) {
      displayedName = { label, custom };
      name.translate = !custom;
      if (custom) name.textContent = label;
      else setLocalizedText(name, label);
    }
    if (paused !== !!prefs.paused) {
      paused = !!prefs.paused;
      pause.querySelector(".pet-menu-glyph").innerHTML = icon(paused ? "resume" : "pause");
      setLocalizedText(pause.querySelector(".pet-menu-label"), paused ? "Resume input sync" : "Pause input sync");
    }
    if (shown !== visible) {
      shown = visible;
      toggle.querySelector(".pet-menu-glyph").innerHTML = icon(visible ? "toggle" : "show");
      setLocalizedText(toggle.querySelector(".pet-menu-label"), visible ? "Hide cat" : "Show cat");
    }
    privacy.setAttribute("aria-checked", String(!!prefs.privacyMode));
    if (updates) updates.hidden = prefs.macAppStore === true;
    menu.toggleAttribute("data-quiet", !!prefs.reducedMotion);
  }

  for (const button of buttons) button.addEventListener("click", () => onAction(button.dataset.petAction));
  menu.addEventListener("keydown", (event) => {
    const available = buttons.filter((button) => !button.hidden);
    const index = available.indexOf(document.activeElement);
    let target;
    switch (event.key) {
      case "ArrowDown": target = available[(index + 1) % available.length]; break;
      case "ArrowUp": target = available[index <= 0 ? available.length - 1 : index - 1]; break;
      case "Home": target = available[0]; break;
      case "End": target = available.at(-1); break;
      case "Escape":
      case "Tab": onDismiss(); break;
      default: return;
    }
    event.preventDefault();
    target?.focus({ preventScroll: !tray });
  });
  return { menu, update };
}

export function createPetMenu(stage, { scene, settings, cat, head, portrait, mix, onAction, onFocus, onChange, onError }) {
  let anchor, viewport, region;
  let focusWork = Promise.resolve();
  const panel = createMenuPanel({
    portrait, mix,
    onDismiss: () => close(),
    onAction: async (action) => {
      await close();
      onAction(action).catch(onError);
    },
  });
  const { menu } = panel;
  stage.append(menu);

  function focusWindow(open) {
    focusWork = focusWork.then(() => onFocus(open)).catch(onError);
    return focusWork;
  }

  function place() {
    const stageBox = stage.getBoundingClientRect();
    const scaleX = stageBox.width / scene.width, scaleY = stageBox.height / scene.height;
    if (!scaleX || !scaleY) return false;
    const inset = 8;
    const left = Math.max(stageBox.left, viewport?.left ?? stageBox.left) + inset;
    const top = Math.max(stageBox.top, viewport?.top ?? stageBox.top) + inset;
    const right = Math.min(stageBox.right, viewport?.right ?? stageBox.right) - inset;
    const bottom = Math.min(stageBox.bottom, viewport?.bottom ?? stageBox.bottom) - inset;
    const width = menu.offsetWidth, height = menu.offsetHeight;
    if (right - left < width || bottom - top < height) return false;

    const { x, y, face } = anchor;
    const after = Math.max(x, face?.right ?? x) + inset;
    const before = Math.min(x, face?.left ?? x) - width - inset;
    const menuX = after + width <= right ? Math.max(left, after) : clamp(before, left, right - width);
    const menuY = y + inset + height <= bottom ? Math.max(top, y + inset) : clamp(y - inset - height, top, bottom - height);
    menu.style.left = `${menuX - stageBox.left}px`;
    menu.style.top = `${menuY - stageBox.top}px`;
    menu.style.transformOrigin = `${clamp(x - menuX, 0, width)}px ${clamp(y - menuY, 0, height)}px`;
    region = {
      x: (menuX - stageBox.left) / scaleX, y: (menuY - stageBox.top) / scaleY,
      width: width / scaleX, height: height / scaleY, kind: "rect",
    };
    return true;
  }

  function open(x, y) {
    const wasOpen = !!anchor;
    const face = head();
    anchor = {
      x, y,
      face: face && x >= face.left - 3 && x <= face.right + 3 && y >= face.top - 3 && y <= face.bottom + 3 ? face : null,
    };
    menu.hidden = false;
    panel.update(cat(), settings());
    if (!place()) {
      close(wasOpen);
      return false;
    }
    onChange();
    if (!wasOpen) focusWindow(true);
    menu.focus({ preventScroll: true });
    return true;
  }

  function close(releaseFocus = true) {
    if (!anchor) return Promise.resolve();
    anchor = region = undefined;
    menu.hidden = true;
    onChange();
    return releaseFocus ? focusWindow(false) : Promise.resolve();
  }

  function sync() {
    if (!anchor) return;
    if (settings().clickThrough) {
      close();
      return;
    }
    panel.update(cat(), settings());
    if (place()) onChange();
    else close();
  }

  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target) && (event.button !== 2 || !stage.contains(event.target))) close();
  }, true);
  window.addEventListener("blur", () => close());
  return {
    open, close, sync, contains: (node) => menu.contains(node),
    hitRegion: () => region,
    setViewport(next) {
      viewport = next;
      sync();
    },
  };
}
