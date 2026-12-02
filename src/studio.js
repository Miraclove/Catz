import { getLanguage, LANGUAGES, normalizeLanguage, setLanguage, setLocalizedText } from "./i18n.js";
import { ADD_YOUR_CAT_TITLE, installAiStudio } from "./ai-studio.js";
import { installConnect } from "./connect.js";

const ICONS = {
  ai: '<path d="M12 3.5 13.8 8l4.5 1.8-4.5 1.8L12 16l-1.8-4.4L5.7 9.8 10.2 8 12 3.5Z"/><path d="M18.5 15.5 19.4 17.7l2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2Z"/><path d="M5 15.5 5.7 17l1.5.6-1.5.6L5 19.7l-.6-1.5-1.5-.6 1.5-.6.6-1.5Z"/>',
  connect: '<path d="M9 7.5h-2a4.5 4.5 0 0 0 0 9h2m6-9h2a4.5 4.5 0 1 1 0 9h-2m-7-4.5h10"/>',
  plugins: '<path d="M8 4.5h3v3a2.5 2.5 0 0 0 5 0v-3h3v4h-3a2.5 2.5 0 0 0 0 5h3v4h-4v-3a2.5 2.5 0 0 0-5 0v3H8v-4h3a2.5 2.5 0 0 0 0-5H8v-4Z"/>',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function installStudio({ root, invoke, settings, macAppStore = false }) {
  const settingsPanel = root.querySelector("#settings");
  if (!settingsPanel) return;
  const nav = settingsPanel.querySelector(".panel-sidebar nav");
  const scroll = settingsPanel.querySelector(".panel-scroll");
  const builtInSections = [...scroll.querySelectorAll(":scope > section")];
  const builtInButtons = [...nav.querySelectorAll("button")];
  const toast = (message, values) => {
    const node = settingsPanel.querySelector("#panel-toast");
    if (!node) return;
    setLocalizedText(node, message, values);
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      node.hidden = true;
    }, 4500);
  };

  const pages = [
    { id: "ai", title: ADD_YOUR_CAT_TITLE, icon: ICONS.ai },
    { id: "connect", title: "Connect", icon: ICONS.connect },
  ];
  if (!macAppStore) pages.push({ id: "plugins", title: "Plugins", icon: ICONS.plugins });

  const navButtons = {};
  for (const page of pages) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.studioPage = page.id;
    button.setAttribute("aria-controls", `page-studio-${page.id}`);
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${page.icon}</svg><span>${page.title}</span>`;
    button.addEventListener("click", () => showStudio(page.id));
    nav.append(button);
    navButtons[page.id] = button;
  }

  const sections = {};
  for (const page of pages) {
    const section = el("section");
    section.id = `page-studio-${page.id}`;
    section.hidden = true;
    scroll.append(section);
    sections[page.id] = section;
  }

  const languagePicker = el("div", "language-picker");
  const languageLabel = el("label", "", "Language");
  languageLabel.htmlFor = "catz-language";
  const languageSelect = el("select", "language-select");
  languageSelect.id = "catz-language";
  for (const language of LANGUAGES) {
    const option = new Option(language.label, language.id);
    option.translate = false;
    languageSelect.append(option);
  }
  const syncLanguage = (language) => {
    languageSelect.value = normalizeLanguage(language);
  };
  syncLanguage(settings.language);
  languagePicker.append(languageLabel, languageSelect);
  const sidebar = settingsPanel.querySelector(".panel-sidebar");
  const footer = sidebar?.querySelector(".panel-footer");
  if (sidebar && footer) sidebar.insertBefore(languagePicker, footer);
  languageSelect.addEventListener("change", async () => {
    const language = languageSelect.value;
    languageSelect.disabled = true;
    try {
      const updated = await invoke("update_settings", { patch: { language } });
      setLanguage(updated.language);
    } catch (error) {
      toast(String(error?.message ?? error));
    } finally {
      syncLanguage(getLanguage());
      languageSelect.disabled = false;
    }
  });

  function showStudio(id) {
    for (const button of builtInButtons) button.removeAttribute("aria-current");
    for (const [key, button] of Object.entries(navButtons)) {
      if (key === id) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
    for (const section of builtInSections) section.hidden = true;
    for (const [key, section] of Object.entries(sections)) section.hidden = key !== id;
    scroll.scrollTop = 0;
    if (id === "ai") {
      aiStudio.show();
    } else if (id === "plugins") {
      renderPlugins();
    }
  }

  for (const button of builtInButtons) {
    button.addEventListener("click", () => {
      for (const pageButton of Object.values(navButtons)) pageButton.removeAttribute("aria-current");
      for (const section of Object.values(sections)) section.hidden = true;
    });
  }

  const aiStudio = installAiStudio(sections.ai, invoke, settings, toast, { macAppStore });

  installConnect({ section: sections.connect, invoke, settings, toast, macAppStore });
  if (macAppStore) return syncLanguage;

  // ── Plugins ───────────────────────────────────────────────

  sections.plugins.innerHTML = `
    <h1>Plugins</h1>
    <p class="pref-note">Plugins let Catz grow without changing the core pet. Each plugin is a local folder with a manifest and an ES module entry point. Plugins are trusted local code; enable only what you understand.</p>
    <div class="pref-group">
      <div class="pref-row"><div><span class="pref-label">Plugin host</span><p>API v1 · effect-scoped lifecycle · manifest permissions</p></div><span class="connection-status is-ready">Ready</span></div>
      <div class="pref-row"><div><span class="pref-label">Installed plugins</span><p id="plugin-path">Loading…</p></div><div class="studio-inline"><button class="secondary-button" id="plugin-open" type="button">Open folder</button><button class="primary-button" id="plugin-example" type="button">Install example</button></div></div>
      <div id="plugin-list" class="studio-plugin-list"></div>
    </div>
    <h3>Extension points</h3>
    <div class="pref-group">
      <div class="pref-row"><div><span class="pref-label">Pet</span><p>Breeds, palette profiles and reactions.</p></div></div>
      <div class="pref-row"><div><span class="pref-label">UI</span><p>Notifications and plugin status cards.</p></div></div>
      <div class="pref-row"><div><span class="pref-label">Events</span><p><code>pet:frame</code>, <code>settings:changed</code>, <code>notification</code>.</p></div></div>
    </div>
    <p class="pref-note">Plugin JS runs in the pet WebView and has the same local access as the page. Native binaries and automatic downloads are intentionally not supported. The Paw Counter example counts key presses and speaks up every 20.</p>
  `;

  async function renderPlugins() {
    const path = sections.plugins.querySelector("#plugin-path");
    const list = sections.plugins.querySelector("#plugin-list");
    try {
      const [installed, state] = await Promise.all([
        invoke("list_plugins"),
        invoke("get_settings_state"),
      ]);
      const enabled = new Set(state.settings.enabledPlugins || []);
      if (installed.length) {
        setLocalizedText(path, "Installed in the Catz app data folder: {count}", { count: installed.length });
      } else {
        path.textContent = "No plugins installed yet. Install the example or open the folder.";
      }
      list.innerHTML = "";
      for (const plugin of installed) {
        const row = el("div", "studio-plugin-row");
        const info = el("div");
        const name = el("span", "pref-label", plugin.name);
        name.translate = false;
        const description = el("p", "", plugin.description || "No description.");
        if (plugin.description) description.translate = false;
        info.append(name, description);
        const meta = el("span", "studio-plugin-meta", `v${plugin.version} · ${plugin.id}`);
        info.append(meta);
        const toggle = el("button", "secondary-button", enabled.has(plugin.id) ? "Disable" : "Enable");
        toggle.type = "button";
        toggle.addEventListener("click", async () => {
          const next = new Set(enabled);
          if (next.has(plugin.id)) next.delete(plugin.id);
          else next.add(plugin.id);
          try {
            await invoke("update_settings", { patch: { enabledPlugins: [...next] } });
            await renderPlugins();
            toast(next.has(plugin.id) ? "{plugin} enabled." : "{plugin} disabled.", { plugin: plugin.name });
          } catch (error) {
            toast(String(error?.message ?? error));
          }
        });
        row.append(info, toggle);
        list.append(row);
      }
      if (!installed.length) {
        list.append(el("p", "pref-note", "The plugin folder is empty."));
      }
    } catch (error) {
      path.textContent = String(error?.message ?? error);
    }
  }

  sections.plugins.querySelector("#plugin-open").addEventListener("click", () => {
    invoke("open_plugins_dir").catch((error) => toast(String(error?.message ?? error)));
  });

  sections.plugins.querySelector("#plugin-example").addEventListener("click", async () => {
    try {
      await invoke("install_example_plugin");
      await renderPlugins();
      toast("Paw Counter installed. Enable it in the list.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

  // ── Boot ──────────────────────────────────────────────────

  renderPlugins();
  return syncLanguage;
}
