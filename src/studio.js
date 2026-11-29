import { LANGUAGES, setLanguage } from "./i18n.js";

const ICONS = {
  ai: '<path d="M12 3.5 13.8 8l4.5 1.8-4.5 1.8L12 16l-1.8-4.4L5.7 9.8 10.2 8 12 3.5Z"/><path d="M18.5 15.5 19.4 17.7l2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2Z"/><path d="M5 15.5 5.7 17l1.5.6-1.5.6L5 19.7l-.6-1.5-1.5-.6 1.5-.6.6-1.5Z"/>',
  mcp: '<path d="M8.5 4.5v5m0 0a2 2 0 1 0 0 4v5m7-14v5m0 0a2 2 0 1 1 0 4v5"/><path d="M6 7.5h5m2 0h5M6 16.5h5m2 0h5"/>',
  plugins: '<path d="M8 4.5h3v3a2.5 2.5 0 0 0 5 0v-3h3v4h-3a2.5 2.5 0 0 0 0 5h3v4h-4v-3a2.5 2.5 0 0 0-5 0v3H8v-4h3a2.5 2.5 0 0 0 0-5H8v-4Z"/>',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function installStudio({ root, invoke, settings }) {
  const settingsPanel = root.querySelector("#settings");
  if (!settingsPanel) return;
  const nav = settingsPanel.querySelector(".panel-sidebar nav");
  const scroll = settingsPanel.querySelector(".panel-scroll");
  const builtInSections = [...scroll.querySelectorAll(":scope > section")];
  const builtInButtons = [...nav.querySelectorAll("button")];
  const toast = (message) => {
    const node = settingsPanel.querySelector("#panel-toast");
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      node.hidden = true;
    }, 4500);
  };

  const pages = [
    { id: "ai", title: "AI Cat Studio", icon: ICONS.ai },
    { id: "mcp", title: "MCP", icon: ICONS.mcp },
    { id: "plugins", title: "Plugins", icon: ICONS.plugins },
  ];

  const navButtons = {};
  for (const page of pages) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.studioPage = page.id;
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
    languageSelect.append(new Option(language.label, language.id));
  }
  languagePicker.append(languageLabel, languageSelect);
  const sidebar = settingsPanel.querySelector(".panel-sidebar");
  const footer = sidebar?.querySelector(".panel-footer");
  if (sidebar && footer) sidebar.insertBefore(languagePicker, footer);
  languageSelect.addEventListener("change", async () => {
    try {
      await invoke("update_settings", { patch: { language: languageSelect.value } });
      setLanguage(languageSelect.value);
    } catch (error) {
      toast(String(error?.message ?? error));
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
      refreshKeyStatus().catch(() => {});
    } else if (id === "mcp") {
      loadMcpConfig();
      invoke("get_settings_state")
        .then((state) => renderMcpServers(state.settings.mcpServers || []))
        .catch(() => {});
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

  // ── AI Cat Studio ─────────────────────────────────────────

  sections.ai.innerHTML = `
    <h1>AI Cat Studio</h1>
    <h3>Cat profile</h3>
    <div class="pref-group">
      <div class="pref-row">
        <div>
          <span class="pref-label">Cat photo</span>
          <p>Upload one clear photo. It is used only for this generation.</p>
        </div>
        <label class="studio-upload">
          <input type="file" id="ai-photo" accept="image/*" />
          <span>Choose photo</span>
        </label>
      </div>
      <div class="studio-photo" id="ai-photo-preview" hidden>
        <img id="ai-photo-image" alt="Selected cat" />
        <button type="button" class="secondary-button" id="ai-photo-remove">Remove</button>
      </div>
      <div class="pref-row">
        <label class="pref-label" for="ai-name">Cat name</label>
        <input class="studio-input" id="ai-name" maxlength="40" placeholder="My cat" />
      </div>
    </div>
    <h3>LLM provider</h3>
    <div class="pref-group">
      <div class="pref-row">
        <div><label class="pref-label" for="ai-base">Base URL</label><p>Any OpenAI-compatible vision endpoint.</p></div>
        <input class="studio-input studio-input-wide" id="ai-base" placeholder="https://api.openai.com/v1" />
      </div>
      <div class="pref-row">
        <div><span class="pref-label">Model</span><p>A model that accepts image input.</p></div>
        <div class="studio-model-controls">
          <div class="studio-inline">
            <select class="studio-input" id="ai-model-options" aria-label="Model" hidden></select>
            <button type="button" class="secondary-button" id="ai-load-models">Load models</button>
          </div>
          <input class="studio-input" id="ai-model" aria-label="Model ID" placeholder="Model ID" />
          <p id="ai-model-status" role="status"></p>
        </div>
      </div>
      <div class="pref-row">
        <div><label class="pref-label" for="ai-key">API key</label><p id="ai-key-status">Checking credential…</p></div>
        <div class="studio-inline">
          <input class="studio-input" type="password" id="ai-key" autocomplete="off" />
          <button type="button" class="secondary-button" id="ai-save-key">Save key</button>
        </div>
      </div>
      <div class="pref-row">
        <div><span class="pref-label">Credential store</span><p>The key is kept in the OS keychain, not in settings.json.</p></div>
        <button type="button" class="secondary-button" id="ai-clear-key">Clear key</button>
      </div>
    </div>
    <div class="studio-actions">
      <button type="button" class="primary-button" id="ai-generate">Generate cat</button>
      <button type="button" class="secondary-button" id="ai-local">Use local palette</button>
    </div>
    <div id="ai-result" class="studio-result" hidden>
      <div class="studio-result-head"><span class="pref-label" id="ai-result-name">New cat</span><span class="connection-status is-ready" id="ai-result-source">AI</span></div>
      <div class="studio-swatches" id="ai-swatches"></div>
      <p class="pref-note" id="ai-result-note"></p>
      <div class="studio-actions">
        <button type="button" class="primary-button" id="ai-add">Add cat &amp; preview</button>
        <button type="button" class="secondary-button" id="ai-discard">Discard</button>
      </div>
    </div>
  `;

  const ai = {
    photo: null,
    candidate: null,
    base: sections.ai.querySelector("#ai-base"),
    model: sections.ai.querySelector("#ai-model"),
    models: sections.ai.querySelector("#ai-model-options"),
    modelStatus: sections.ai.querySelector("#ai-model-status"),
    name: sections.ai.querySelector("#ai-name"),
    key: sections.ai.querySelector("#ai-key"),
    keyStatus: sections.ai.querySelector("#ai-key-status"),
    photoPreview: sections.ai.querySelector("#ai-photo-preview"),
    photoImage: sections.ai.querySelector("#ai-photo-image"),
    result: sections.ai.querySelector("#ai-result"),
    resultName: sections.ai.querySelector("#ai-result-name"),
    resultSource: sections.ai.querySelector("#ai-result-source"),
    swatches: sections.ai.querySelector("#ai-swatches"),
    resultNote: sections.ai.querySelector("#ai-result-note"),
  };

  ai.base.value = settings.aiBaseUrl || "https://api.openai.com/v1";
  ai.model.value = settings.aiModel || "";
  languageSelect.value = settings.language || "en";

  async function refreshKeyStatus() {
    const status = await invoke("ai_status");
    ai.keyStatus.textContent = status.configured
      ? "A key is saved in the OS keychain."
      : "No key saved. Local palette still works.";
    ai.keyStatus.dataset.configured = String(Boolean(status.configured));
  }

  const providerBase = () => ai.base.value.trim() || "https://api.openai.com/v1";
  let pendingConfigSave = Promise.resolve();
  function saveAiConfig() {
    const aiBaseUrl = providerBase();
    const aiModel = ai.model.value.trim();
    if (!aiModel) return Promise.reject(new Error("Select or enter a model first."));
    pendingConfigSave = pendingConfigSave.catch(() => {}).then(() =>
      invoke("update_settings", { patch: { aiBaseUrl, aiModel } }),
    );
    return pendingConfigSave;
  }

  function resizePhoto(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        const max = 900;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.84), canvas });
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("That image could not be read."));
      };
      image.src = url;
    });
  }

  sections.ai.querySelector("#ai-photo").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await resizePhoto(file);
      ai.photo = dataUrl;
      ai.photoImage.src = dataUrl;
      ai.photoPreview.hidden = false;
      toast("Photo ready.");
    } catch (error) {
      toast(error.message);
    }
  });

  sections.ai.querySelector("#ai-photo-remove").addEventListener("click", () => {
    ai.photo = null;
    ai.photoImage.removeAttribute("src");
    ai.photoPreview.hidden = true;
    sections.ai.querySelector("#ai-photo").value = "";
  });

  sections.ai.querySelector("#ai-save-key").addEventListener("click", async () => {
    try {
      const key = ai.key.value.trim();
      if (!key) throw new Error("Enter an API key first.");
      await invoke("save_ai_key", { key });
      ai.key.value = "";
      await refreshKeyStatus();
      toast("API key saved to the OS keychain.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

  function resetModelList() {
    ai.models.replaceChildren();
    ai.models.hidden = true;
    ai.model.hidden = false;
    ai.modelStatus.textContent = "";
  }

  ai.base.addEventListener("input", resetModelList);
  ai.models.addEventListener("change", async () => {
    const model = ai.models.value;
    ai.model.hidden = Boolean(model);
    if (!model) {
      ai.model.focus();
      return;
    }
    ai.model.value = model;
    try {
      await saveAiConfig();
    } catch (error) {
      ai.modelStatus.textContent = String(error?.message ?? error);
    }
  });

  const loadModelsButton = sections.ai.querySelector("#ai-load-models");
  loadModelsButton.addEventListener("click", async () => {
    const baseUrl = providerBase();
    resetModelList();
    loadModelsButton.disabled = true;
    loadModelsButton.textContent = "Loading…";
    try {
      const models = await invoke("ai_list_models", {
        baseUrl,
        key: ai.key.value.trim() || null,
      });
      if (providerBase() !== baseUrl) return;
      if (models.length === 0) {
        ai.modelStatus.textContent = "No models returned.";
        return;
      }
      ai.models.append(new Option("Enter model ID", ""));
      for (const id of models) {
        const option = new Option("", id);
        option.label = id;
        ai.models.append(option);
      }
      const currentModel = ai.model.value.trim();
      ai.models.value = models.includes(currentModel) ? currentModel : "";
      ai.model.hidden = Boolean(ai.models.value);
      ai.models.hidden = false;
      ai.modelStatus.textContent = "Models loaded.";
    } catch (error) {
      // Providers' errors fall back to English through the normal translation lookup.
      if (providerBase() === baseUrl) ai.modelStatus.textContent = String(error?.message ?? error);
    } finally {
      loadModelsButton.disabled = false;
      loadModelsButton.textContent = "Load models";
    }
  });

  sections.ai.querySelector("#ai-clear-key").addEventListener("click", async () => {
    try {
      await invoke("clear_ai_key");
      await refreshKeyStatus();
      toast("API key removed.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

  function showCandidate(candidate) {
    ai.candidate = candidate;
    ai.result.hidden = false;
    ai.resultName.textContent = candidate.name;
    ai.resultSource.textContent = candidate.source === "ai" ? "AI profile" : "Local profile";
    ai.resultSource.classList.toggle("is-ready", candidate.source === "ai");
    ai.swatches.innerHTML = "";
    for (const [key, color] of Object.entries({
      fur: candidate.fur,
      edge: candidate.edge,
      iris: candidate.iris,
      whisker: candidate.whisker,
      ...(candidate.point ? { point: candidate.point } : {}),
      ...(candidate.ears ? { ears: candidate.ears } : {}),
      ...(candidate.faceMask ? { "face mask": candidate.faceMask } : {}),
      ...(candidate.muzzle ? { muzzle: candidate.muzzle } : {}),
      ...(candidate.chest ? { chest: candidate.chest } : {}),
      ...(candidate.paws ? { paws: candidate.paws } : {}),
    })) {
      const swatch = el("span", "studio-swatch");
      swatch.style.background = color;
      swatch.title = `${key}: ${color}`;
      ai.swatches.append(swatch);
    }
    ai.resultNote.textContent = candidate.tabby ? "Tabby stripes enabled." : "Solid coat profile.";
  }

  const generateButton = sections.ai.querySelector("#ai-generate");
  generateButton.addEventListener("click", async () => {
    const generation = { image: ai.photo, name: ai.name.value.trim(), key: ai.key.value.trim() || null };
    try {
      if (!generation.image) throw new Error("Choose a cat photo first.");
      generateButton.disabled = true;
      generateButton.textContent = "Generating…";
      await saveAiConfig();
      const candidate = await invoke("ai_generate_cat", generation);
      showCandidate(candidate);
      toast("Cat profile generated. Review it, then add it.");
    } catch (error) {
      toast(String(error?.message ?? error));
    } finally {
      generateButton.disabled = false;
      generateButton.textContent = "Generate cat";
    }
  });

  function darken(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.round(((value >> 16) & 255) * (1 - amount)));
    const g = Math.max(0, Math.round(((value >> 8) & 255) * (1 - amount)));
    const b = Math.max(0, Math.round((value & 255) * (1 - amount)));
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
  }

  function lighten(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((value >> 16) & 255) + (255 - ((value >> 16) & 255)) * amount));
    const g = Math.min(255, Math.round(((value >> 8) & 255) + (255 - ((value >> 8) & 255)) * amount));
    const b = Math.min(255, Math.round((value & 255) + (255 - (value & 255)) * amount));
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
  }

  function localProfile(canvas) {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const { width, height } = canvas;
    const data = context.getImageData(0, 0, width, height).data;
    const buckets = new Map();
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (x < width * 0.3 || x > width * 0.7 || y < height * 0.22 || y > height * 0.82) continue;
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const alpha = data[i + 3];
        if (alpha < 180) continue;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (max > 234 && min > 218) continue;
        if (max - min < 10 && max > 135) continue;
        const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
        const entry = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0, sat: 0 };
        entry.count += 1;
        entry.r += r;
        entry.g += g;
        entry.b += b;
        entry.sat += max - min;
        buckets.set(key, entry);
      }
    }
    const ranked = [...buckets.values()].sort((a, b) => b.count - a.count);
    const dominant = ranked[0] || { r: 120, g: 96, b: 76, count: 1 };
    const fur = `#${((dominant.r / dominant.count) << 0).toString(16).padStart(2, "0")}${((dominant.g / dominant.count) << 0).toString(16).padStart(2, "0")}${((dominant.b / dominant.count) << 0).toString(16).padStart(2, "0")}`;
    const vivid = ranked
      .filter((entry) => entry.count > 2)
      .sort((a, b) => b.sat / b.count - a.sat / a.count)[0];
    const vividColor = vivid
      ? {
          r: vivid.r / vivid.count,
          g: vivid.g / vivid.count,
          b: vivid.b / vivid.count,
        }
      : null;
    const iris =
      vividColor && (vividColor.b > vividColor.r * 1.08 || vividColor.g > vividColor.r * 1.12)
        ? `#${(vividColor.r << 0).toString(16).padStart(2, "0")}${(vividColor.g << 0).toString(16).padStart(2, "0")}${(vividColor.b << 0).toString(16).padStart(2, "0")}`
        : "#69d1ff";
    return {
      id: `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: ai.name.value.trim() || "My cat",
      fur,
      edge: darken(fur, 0.3),
      iris,
      whisker: lighten(fur, 0.55),
      point: null,
      tabby: ranked.length > 5 && ranked[1].count < dominant.count * 0.55,
      faceMask: null,
      muzzle: null,
      blaze: false,
      chest: null,
      paws: null,
      source: "local",
      confidence: null,
    };
  }

  sections.ai.querySelector("#ai-local").addEventListener("click", () => {
    try {
      if (!ai.photo) throw new Error("Choose a cat photo first.");
      const image = ai.photoImage;
      const canvas = document.createElement("canvas");
      const max = 160;
      const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0, canvas.width, canvas.height);
      showCandidate(localProfile(canvas));
      toast("Local palette created. No photo left this device.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

  sections.ai.querySelector("#ai-discard").addEventListener("click", () => {
    ai.candidate = null;
    ai.result.hidden = true;
  });

  sections.ai.querySelector("#ai-add").addEventListener("click", async () => {
    try {
      if (!ai.candidate) throw new Error("Generate or create a profile first.");
      const state = await invoke("get_settings_state");
      const cats = [...(state.settings.customCats || []), ai.candidate].filter(
        (cat, index, array) => array.findIndex((item) => item.id === cat.id) === index,
      );
      await invoke("update_settings", {
        patch: { customCats: cats, breed: ai.candidate.id },
      });
      await invoke("close_settings");
      toast("Cat added. Watch the pet window for the handover.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

  // ── MCP ───────────────────────────────────────────────────

  sections.mcp.innerHTML = `
    <h1>MCP</h1>
    <h3>Catz as an MCP server</h3>
    <p class="pref-note">Add Catz to Claude Code, Codex, Antigravity or any MCP client. Agents can call <code>catz_notify</code> when a task finishes.</p>
    <div class="pref-group">
      <div class="pref-row"><div><span class="pref-label">Server command</span><p id="mcp-command">Loading…</p></div><button class="secondary-button" id="mcp-copy" type="button">Copy config</button></div>
      <div class="pref-row"><div><span class="pref-label">Tools</span><p>catz_notify · catz_react · catz_status</p></div><span class="connection-status is-ready">Ready</span></div>
    </div>
    <details class="studio-details">
      <summary>Claude Code / generic MCP JSON</summary>
      <pre class="studio-code" id="mcp-json"></pre>
    </details>
    <details class="studio-details">
      <summary>Codex config.toml</summary>
      <pre class="studio-code" id="mcp-codex"></pre>
    </details>
    <details class="studio-details">
      <summary>Generic notification hook</summary>
      <pre class="studio-code" id="mcp-hook"></pre>
    </details>
    <h3>Connect an external MCP server</h3>
    <p class="pref-note">Catz can inspect tools on another agent's MCP server and watch a tool result, then notify you when it changes.</p>
    <div class="pref-group">
      <div class="pref-row"><div><span class="pref-label">Name</span><p>Display name for notifications.</p></div><input class="studio-input" id="mcp-name" placeholder="Claude Code" /></div>
      <div class="pref-row"><div><span class="pref-label">Command</span><p>The MCP server executable.</p></div><input class="studio-input studio-input-wide" id="mcp-cmd" placeholder="npx" /></div>
      <div class="pref-row"><div><span class="pref-label">Arguments</span><p>Space-separated command arguments.</p></div><input class="studio-input studio-input-wide" id="mcp-args" placeholder="-y @modelcontextprotocol/server-..." /></div>
      <div class="pref-row"><div><span class="pref-label">Watch tool</span><p id="mcp-watch-note">Optional. Catz polls this tool and notifies on changes.</p></div><select class="breed-select" id="mcp-watch-tool"><option value="">None</option></select></div>
      <div class="pref-row"><div><span class="pref-label">Watch arguments</span><p>JSON object passed to the watch tool.</p></div><input class="studio-input studio-input-wide" id="mcp-watch-args" placeholder="{}" /></div>
      <div class="pref-row"><div><span class="pref-label">Test connection</span><p>Starts the server and requests its tool list.</p></div><div class="studio-inline"><button class="secondary-button" id="mcp-test" type="button">Test</button><button class="primary-button" id="mcp-add" type="button">Add server</button></div></div>
      <div class="pref-row"><div><span class="pref-label">Discovered tools</span><p id="mcp-tools">Not tested yet.</p></div></div>
    </div>
    <div id="mcp-list"></div>
  `;

  const mcp = {
    command: sections.mcp.querySelector("#mcp-command"),
    json: sections.mcp.querySelector("#mcp-json"),
    codex: sections.mcp.querySelector("#mcp-codex"),
    hook: sections.mcp.querySelector("#mcp-hook"),
    name: sections.mcp.querySelector("#mcp-name"),
    cmd: sections.mcp.querySelector("#mcp-cmd"),
    args: sections.mcp.querySelector("#mcp-args"),
    watchTool: sections.mcp.querySelector("#mcp-watch-tool"),
    watchArgs: sections.mcp.querySelector("#mcp-watch-args"),
    tools: sections.mcp.querySelector("#mcp-tools"),
    list: sections.mcp.querySelector("#mcp-list"),
    discovered: [],
  };

  async function loadMcpConfig() {
    try {
      const config = await invoke("get_mcp_config");
      mcp.command.textContent = `${config.command} ${config.args.join(" ")}`;
      const json = {
        mcpServers: {
          catz: { command: config.command, args: config.args },
        },
      };
      mcp.json.textContent = JSON.stringify(json, null, 2);
      mcp.codex.textContent = `[mcp_servers.catz]\ncommand = ${JSON.stringify(config.command)}\nargs = ${JSON.stringify(config.args)}`;
      mcp.hook.textContent = `${JSON.stringify(config.command)} --notify "Task finished"`;
    } catch (error) {
      mcp.command.textContent = String(error?.message ?? error);
    }
  }

  sections.mcp.querySelector("#mcp-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(mcp.json.textContent);
      toast("MCP JSON copied.");
    } catch {
      toast("Could not access the clipboard.");
    }
  });

  async function testMcp() {
    const command = mcp.cmd.value.trim();
    if (!command) throw new Error("Enter an MCP command first.");
    const args = mcp.args.value.trim() ? mcp.args.value.trim().split(/\s+/) : [];
    mcp.tools.textContent = "Testing…";
    const result = await invoke("mcp_test_server", {
      command,
      args,
      env: {},
    });
    mcp.discovered = result.tools || [];
    mcp.watchTool.replaceChildren(new Option("None", ""));
    for (const tool of mcp.discovered) {
      mcp.watchTool.append(new Option(tool.name, tool.name));
    }
    mcp.tools.textContent = mcp.discovered.length
      ? `${result.serverInfo?.name || "Server"}: ${mcp.discovered.map((tool) => tool.name).join(", ")}`
      : "Connected, but no tools were returned.";
    toast("MCP server connected.");
    return result;
  }

  sections.mcp.querySelector("#mcp-test").addEventListener("click", async () => {
    try {
      await testMcp();
    } catch (error) {
      mcp.tools.textContent = String(error?.message ?? error);
      toast(String(error?.message ?? error));
    }
  });

  function renderMcpServers(servers) {
    mcp.list.innerHTML = "";
    if (!servers.length) {
      mcp.list.innerHTML = '<p class="pref-note">No external MCP servers configured.</p>';
      return;
    }
    const group = el("div", "pref-group");
    for (const server of servers) {
      const row = el("div", "pref-row");
      const left = el("div");
      left.append(el("span", "pref-label", server.name));
      const detail = el(
        "p",
        "",
        `${server.command}${server.args?.length ? " " + server.args.join(" ") : ""}${server.watchTool ? " · watching " + server.watchTool : ""}`,
      );
      left.append(detail);
      const actions = el("div", "studio-inline");
      const remove = el("button", "secondary-button", "Remove");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        try {
          const state = await invoke("get_settings_state");
          const next = (state.settings.mcpServers || []).filter((item) => item.id !== server.id);
          await invoke("update_settings", { patch: { mcpServers: next } });
          renderMcpServers(next);
          toast("MCP server removed.");
        } catch (error) {
          toast(String(error?.message ?? error));
        }
      });
      actions.append(remove);
      row.append(left, actions);
      group.append(row);
    }
    mcp.list.append(group);
  }

  sections.mcp.querySelector("#mcp-add").addEventListener("click", async () => {
    try {
      if (!mcp.cmd.value.trim()) throw new Error("Enter an MCP command first.");
      const state = await invoke("get_settings_state");
      const server = {
        id: `mcp-${Date.now().toString(36)}`,
        name: mcp.name.value.trim() || "MCP server",
        command: mcp.cmd.value.trim(),
        args: mcp.args.value.trim() ? mcp.args.value.trim().split(/\s+/) : [],
        env: {},
        enabled: true,
        watchTool: mcp.watchTool.value || null,
        watchArgs: JSON.parse(mcp.watchArgs.value.trim() || "{}"),
        pollIntervalSecs: 20,
      };
      const next = [...(state.settings.mcpServers || []), server];
      await invoke("update_settings", { patch: { mcpServers: next } });
      renderMcpServers(next);
      mcp.name.value = "";
      mcp.cmd.value = "";
      mcp.args.value = "";
      mcp.watchArgs.value = "";
      mcp.watchTool.replaceChildren(new Option("None", ""));
      mcp.tools.textContent = "Not tested yet.";
      toast(server.watchTool ? "MCP server saved and watcher enabled." : "MCP server saved.");
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });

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
      path.textContent = installed.length
        ? `${installed.length} installed in the Catz app data folder.`
        : "No plugins installed yet. Install the example or open the folder.";
      list.innerHTML = "";
      for (const plugin of installed) {
        const row = el("div", "studio-plugin-row");
        const info = el("div");
        info.append(el("span", "pref-label", plugin.name), el("p", "", plugin.description || "No description."));
        const meta = el("span", "studio-plugin-meta", `v${plugin.version} · ${plugin.id}`);
        info.append(meta);
        const toggle = el("button", "secondary-button", enabled.has(plugin.id) ? "Disable" : "Enable");
        toggle.type = "button";
        toggle.addEventListener("click", async () => {
          const next = new Set(enabled);
          if (next.has(plugin.id)) next.delete(plugin.id);
          else next.add(plugin.id);
          await invoke("update_settings", { patch: { enabledPlugins: [...next] } });
          await renderPlugins();
          toast(next.has(plugin.id) ? `${plugin.name} enabled.` : `${plugin.name} disabled.`);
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
  refreshKeyStatus().catch(() => {});
  loadMcpConfig();
  invoke("get_settings_state")
    .then((state) => renderMcpServers(state.settings.mcpServers || []))
    .catch(() => renderMcpServers([]));
}
