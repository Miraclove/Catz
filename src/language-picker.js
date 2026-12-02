import { getLanguage, LANGUAGES, normalizeLanguage, setLanguage } from "./i18n.js";

function systemPicker(root, selectLanguage) {
  root.innerHTML = '<label for="catz-language">Language</label><select class="language-select" id="catz-language"></select>';
  const select = root.querySelector("select");
  for (const language of LANGUAGES) {
    const option = new Option(language.label, language.id);
    option.translate = false;
    select.append(option);
  }
  select.addEventListener("change", () => selectLanguage(select.value));

  return {
    showLanguage: (language) => { select.value = language; },
    setSaving: (saving) => { select.disabled = saving; },
  };
}

function macPicker(root, selectLanguage) {
  root.classList.add("language-picker--mac");
  root.innerHTML = `
    <button class="language-trigger" id="catz-language" type="button" role="combobox"
      aria-labelledby="catz-language-label catz-language-value" aria-controls="catz-language-options" aria-expanded="false">
      <span class="language-globe" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
          <circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.6" ry="8.5"/><path d="M3.5 12h17"/>
        </svg>
      </span>
      <span class="language-caption">
        <span id="catz-language-label">Language</span>
        <span id="catz-language-value" translate="no"></span>
      </span>
      <svg class="language-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <ul class="language-options" id="catz-language-options" role="listbox" aria-labelledby="catz-language-label" hidden>
      ${LANGUAGES.map(({ id, label }) => `
        <li id="catz-language-${id}" role="option" aria-selected="false">
          <span lang="${id}" translate="no">${label}</span>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="m3.5 8 3 3 6-6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </li>
      `).join("")}
    </ul>`;

  const trigger = root.querySelector("button");
  const value = root.querySelector("#catz-language-value");
  const list = root.querySelector("ul");
  const options = Array.from(list.children);
  let selected = 0;
  let active = 0;

  function pointTo(index, scroll = true) {
    options[active].removeAttribute("data-active");
    active = (index + options.length) % options.length;
    const option = options[active];
    option.setAttribute("data-active", "");
    trigger.setAttribute("aria-activedescendant", option.id);
    if (scroll) option.scrollIntoView({ block: "nearest" });
  }

  function open(index = selected) {
    list.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    trigger.focus({ preventScroll: true });
    pointTo(index);
  }

  function close() {
    if (list.hidden) return;
    list.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-activedescendant");
  }

  function choose(index) {
    close();
    selectLanguage(LANGUAGES[index].id);
  }

  trigger.addEventListener("click", () => {
    if (list.hidden) open();
    else close();
  });
  trigger.addEventListener("blur", close);
  window.addEventListener("blur", close);
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target)) close();
  });
  list.addEventListener("mousedown", (event) => {
    if (event.target.closest("[role=option]")) event.preventDefault();
  });
  list.addEventListener("pointerover", (event) => {
    const option = event.target.closest("[role=option]");
    if (option) pointTo(options.indexOf(option), false);
  });
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[role=option]");
    if (option) choose(options.indexOf(option));
  });

  trigger.addEventListener("keydown", (event) => {
    const { key } = event;
    if (key === "Tab") {
      close();
      return;
    }
    if (key === "Escape" || key === "Enter" || key === " ") {
      if (list.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      if (key === "Escape") close();
      else choose(active);
      return;
    }

    let index;
    if (key === "ArrowDown" || key === "ArrowUp") {
      index = list.hidden ? selected : active + (key === "ArrowDown" ? 1 : -1);
    } else if (key === "Home" || key === "End") {
      index = key === "Home" ? 0 : options.length - 1;
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
      const first = key.toLocaleLowerCase();
      const start = list.hidden ? selected : active;
      for (let offset = 1; offset <= LANGUAGES.length; offset++) {
        const candidate = (start + offset) % LANGUAGES.length;
        if (LANGUAGES[candidate].label.toLocaleLowerCase().startsWith(first)) {
          index = candidate;
          break;
        }
      }
    }
    if (index === undefined) return;
    event.preventDefault();
    if (list.hidden) open(index);
    else pointTo(index);
  });

  return {
    showLanguage(language) {
      options[selected].setAttribute("aria-selected", "false");
      selected = LANGUAGES.findIndex(({ id }) => id === language);
      options[selected].setAttribute("aria-selected", "true");
      value.lang = language;
      value.textContent = LANGUAGES[selected].label;
    },
    setSaving: (saving) => trigger.setAttribute("aria-busy", String(saving)),
  };
}

export function installLanguagePicker(sidebar, { language, macOS, save, onError }) {
  const root = document.createElement("div");
  root.className = "language-picker";
  const picker = macOS ? macPicker(root, selectLanguage) : systemPicker(root, selectLanguage);
  const sync = (value) => picker.showLanguage(normalizeLanguage(value));
  let saving = false;
  sync(language);
  sidebar.insertBefore(root, sidebar.querySelector(".panel-footer"));

  async function selectLanguage(value) {
    if (saving || value === getLanguage()) return;
    saving = true;
    picker.setSaving(true);
    try {
      const updated = await save(value);
      setLanguage(updated.language);
    } catch (error) {
      onError(String(error?.message ?? error));
    } finally {
      sync(getLanguage());
      picker.setSaving(false);
      saving = false;
    }
  }

  return sync;
}
