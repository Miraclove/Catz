import { getLanguage, LANGUAGES, normalizeLanguage, setLanguage, setLocalizedText } from "./i18n.js";
import { ADD_YOUR_CAT_TITLE, installAiStudio } from "./ai-studio.js";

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

  const aiStudio = installAiStudio(sections.ai, invoke, settings, toast);

  // ── MCP ───────────────────────────────────────────────────

  sections.mcp.innerHTML = `
    <h1>MCP</h1>
    <h3>Catz as an MCP server</h3>
    <p class="pref-note" id="mcp-overview"></p>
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
  setLocalizedText(
    sections.mcp.querySelector("#mcp-overview"),
    "Add Catz to Claude Code, Codex, Antigravity or any MCP client. Agents can call {tool} when a task finishes.",
    { tool: "catz_notify" },
  );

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
      const option = new Option(tool.name, tool.name);
      option.translate = false;
      mcp.watchTool.append(option);
    }
    if (mcp.discovered.length) {
      const tools = mcp.discovered.map((tool) => tool.name).join(", ");
      if (result.serverInfo?.name) setLocalizedText(mcp.tools, "{server} · {tools}", { server: result.serverInfo.name, tools });
      else setLocalizedText(mcp.tools, "Server · {tools}", { tools });
    } else {
      mcp.tools.textContent = "Connected, but no tools were returned.";
    }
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
      const name = el("span", "pref-label", server.name);
      name.translate = false;
      left.append(name);
      const detail = el("p");
      const command = [server.command, ...(server.args || [])].join(" ");
      if (server.watchTool) {
        setLocalizedText(detail, "{command} · watching {tool}", { command, tool: server.watchTool });
      } else {
        detail.translate = false;
        detail.textContent = command;
      }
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
  loadMcpConfig();
  invoke("get_settings_state")
    .then((state) => renderMcpServers(state.settings.mcpServers || []))
    .catch(() => renderMcpServers([]));
  return syncLanguage;
}
