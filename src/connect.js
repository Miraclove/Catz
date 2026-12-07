import { setLocalizedText, t } from "./i18n.js";

const icons = {
  codex: '<path d="M4 5h16v14H4zM8 10l2 2-2 2m5 0h3"/>',
  "claude-code": '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8m0-12.8L5.6 18.4"/>',
  custom: '<path d="M9 6 3 12l6 6m6-12 6 6-6 6"/>',
  disclosure: '<path d="m9 5 6 7-6 7"/>',
};

const agents = [
  { id: "codex", name: "Codex" },
  { id: "claude-desktop", name: "Claude Desktop", iconId: "claude-code" },
  { id: "claude-code", name: "Claude Code" },
];

const setupFailures = {
  missingCli: "The {agent} command is unavailable. Install it or copy the setup prompt.",
  missingApp: "Could not find {agent}. Install it or open it once, then try again.",
  conflict: "A Catz entry already exists with different settings. Copy the setup prompt to review it.",
  invalidConfig: "The {agent} configuration is invalid. Fix it and try again.",
  permissionDenied: "Access to {agent}’s settings was denied. Reopen Catz from your desktop and try again.",
  configChanged: "The {agent} configuration changed during setup. Try again.",
  timedOut: "{agent} did not finish setup in time. Try again or copy the setup prompt.",
  failed: "Automatic setup could not finish. Copy the setup prompt to continue.",
};

const icon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>`;

function agentRow({ id, name, iconId = id }, macAppStore) {
  const connectButton = '<button class="primary-button" type="button" data-connect>Connect</button>';
  const testButton = '<button class="secondary-button" type="button" data-test>Send test</button>';
  return `<div class="connect-agent" role="group" aria-labelledby="connect-${id}-name" data-agent="${id}">
    <div class="connect-row">
      <span class="connect-icon connect-icon-${iconId}">${icon(iconId)}</span>
      <span class="connect-name" id="connect-${id}-name" translate="no">${name}</span>
      <div class="connect-actions">
        <button class="secondary-button" type="button" data-prompt>Copy setup prompt</button>
        ${macAppStore ? (id === "codex" ? testButton : "") : connectButton}
      </div>
    </div>
    <p class="connect-feedback" role="status" hidden></p>
  </div>`;
}

function toolConfig(config) {
  return { mcpServers: { catz: { command: config.command, args: config.args } } };
}

function installAgentNotifications(find, invoke, toast, macAppStore) {
  let configuration;
  async function getConfiguration() {
    configuration ??= invoke("get_mcp_config").catch((error) => {
      configuration = undefined;
      throw error;
    });
    return configuration;
  }

  for (const { id, name } of agents) {
    const row = find(`[data-agent="${id}"]`);
    const button = row.querySelector("[data-connect], [data-test]");
    const status = row.querySelector(".connect-feedback");
    let codexConfigured = false;
    const feedback = (message, state) => {
      status.hidden = false;
      status.dataset.state = state;
      setLocalizedText(status, message, { agent: name });
    };
    async function sendTest() {
      button.disabled = true;
      setLocalizedText(button, "Testing…");
      try {
        await invoke("test_codex_notification");
        feedback("Test sent. In Codex, approve Catz in Settings → Hooks for automatic alerts.", "success");
      } catch {
        feedback("Could not send the test notification. Try again.", "manual");
      } finally {
        setLocalizedText(button, "Send test");
        button.disabled = false;
      }
    }
    button?.addEventListener("click", async () => {
      if (macAppStore || codexConfigured) return sendTest();
      button.disabled = true;
      setLocalizedText(button, "Connecting…");
      status.hidden = true;
      let result;
      try {
        result = await invoke("connect_agent", { agent: id });
      } catch {
        result = "failed";
      }
      if (result === "codexConfigured") {
        codexConfigured = true;
        return sendTest();
      }
      if (result === "added" || result === "alreadyAdded") {
        setLocalizedText(button, "Added");
        const message = id === "claude-desktop"
          ? "Quit and reopen {agent} to use Catz."
          : "Open a new {agent} session to use Catz.";
        feedback(message, "success");
        return;
      }
      feedback(setupFailures[result] ?? setupFailures.failed, "manual");
      setLocalizedText(button, "Connect");
      button.disabled = false;
    });
    row.querySelector("[data-prompt]").addEventListener("click", async () => {
      try {
        const config = await getConfiguration();
        const instruction = id === "codex"
          ? t("Connect Catz using the local server configuration below. Preserve my settings. Add a Codex Stop hook that calls catz_notify when a task finishes, then show me how to review the hook.")
          : t("Connect Catz to {agent} on this computer using the local server configuration below. Preserve my other connections. If a Catz entry already exists, inspect it before changing it. Ask me to open a new session if needed, then use catz_notify to send a test notification. Use catz_notify when a task finishes, fails, or needs my input.", { agent: name });
        await navigator.clipboard.writeText(`${instruction}\n\n${JSON.stringify(toolConfig(config), null, 2)}`);
        toast("Setup prompt copied.");
      } catch {
        feedback("Could not copy the setup prompt.", "manual");
      }
    });
  }

  const custom = find(".connect-custom");
  const code = find("#connect-config");
  const copyConfig = find("#connect-copy-config");
  const configStatus = find(".connect-config-status");
  copyConfig.disabled = true;
  custom.addEventListener("toggle", async () => {
    if (!custom.open) return;
    try {
      code.textContent = JSON.stringify(toolConfig(await getConfiguration()), null, 2);
      copyConfig.disabled = false;
      configStatus.hidden = true;
    } catch {
      configStatus.hidden = false;
      setLocalizedText(configStatus, "Could not load the connection configuration.");
    }
  });
  copyConfig.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      toast("Configuration copied.");
    } catch {
      configStatus.hidden = false;
      setLocalizedText(configStatus, "Could not copy the connection configuration.");
    }
  });
}

export function installConnect({ section, invoke, settings, toast, macAppStore = false, notificationsAvailable = true }) {
  section.setAttribute("aria-labelledby", "connect-title");
  section.innerHTML = `
    <h1 id="connect-title">Connect</h1>
    ${notificationsAvailable ? `<p class="connect-intro">Let your agent send task notifications to your cat.</p>
    <div class="pref-group connect-list">
      ${agents.map((agent) => agentRow(agent, macAppStore)).join("")}
      <details class="connect-custom">
        <summary class="connect-row">
          <span class="connect-icon connect-icon-custom">${icon("custom")}</span>
          <span class="connect-name">Custom</span>
          <span class="connect-chevron">${icon("disclosure")}</span>
        </summary>
        <div class="connect-disclosure">
          <p>Paste this configuration into the other app’s MCP settings.</p>
          <pre class="studio-code" id="connect-config" translate="no"></pre>
          <button class="secondary-button" id="connect-copy-config" type="button">Copy config</button>
          <p class="connect-config-status" role="status" hidden></p>
        </div>
      </details>
    </div>` : ""}
    ${macAppStore ? "" : `<details class="connect-watch">
      <summary>Watch an external tool</summary>
      <p class="pref-note">Catz can inspect tools on another agent's MCP server and watch a tool result, then notify you when it changes.</p>
      <div class="pref-group">
        <div class="pref-row"><label class="pref-label" for="mcp-name">Name</label><input class="studio-input" id="mcp-name" placeholder="Claude Code" /></div>
        <div class="pref-row"><label class="pref-label" for="mcp-cmd">Command</label><input class="studio-input studio-input-wide" id="mcp-cmd" placeholder="npx" /></div>
        <div class="pref-row"><div><label class="pref-label" for="mcp-args">Arguments</label><p>Space-separated command arguments.</p></div><input class="studio-input studio-input-wide" id="mcp-args" /></div>
        <div class="pref-row"><label class="pref-label" for="mcp-watch-tool">Watch tool</label><select class="breed-select" id="mcp-watch-tool"><option value="">None</option></select></div>
        <div class="pref-row"><div><label class="pref-label" for="mcp-watch-args">Watch arguments</label><p>JSON object passed to the watch tool.</p></div><input class="studio-input studio-input-wide" id="mcp-watch-args" placeholder="{}" /></div>
        <div class="pref-row"><div><span class="pref-label">Discovered tools</span><p id="mcp-tools" role="status">Not tested yet.</p></div><div class="studio-inline"><button class="secondary-button" id="mcp-test" type="button">Test</button><button class="primary-button" id="mcp-add" type="button">Add server</button></div></div>
      </div>
      <div id="mcp-list"></div>
    </details>`}`;

  const find = (selector) => section.querySelector(selector);
  if (notificationsAvailable) installAgentNotifications(find, invoke, toast, macAppStore);

  if (macAppStore) return;
  const watchers = find(".connect-watch");
  const list = find("#mcp-list");
  const name = find("#mcp-name");
  const command = find("#mcp-cmd");
  const argumentsInput = find("#mcp-args");
  const watchTool = find("#mcp-watch-tool");
  const watchArgs = find("#mcp-watch-args");
  const tools = find("#mcp-tools");
  const args = () => argumentsInput.value.trim() ? argumentsInput.value.trim().split(/\s+/) : [];

  function renderWatchers(servers) {
    list.replaceChildren();
    if (!servers.length) {
      list.innerHTML = '<p class="pref-note">No external MCP servers configured.</p>';
      return;
    }
    const group = document.createElement("div");
    group.className = "pref-group";
    for (const server of servers) {
      const row = document.createElement("div");
      row.className = "pref-row";
      row.innerHTML = '<div><span class="pref-label" translate="no"></span><p></p></div><button class="secondary-button" type="button">Remove</button>';
      row.querySelector("span").textContent = server.name;
      const detail = row.querySelector("p");
      const line = [server.command, ...(server.args || [])].join(" ");
      if (server.watchTool) setLocalizedText(detail, "{command} · watching {tool}", { command: line, tool: server.watchTool });
      else {
        detail.translate = false;
        detail.textContent = line;
      }
      row.querySelector("button").addEventListener("click", async () => {
        try {
          const state = await invoke("get_settings_state");
          const next = (state.settings.mcpServers ?? []).filter((item) => item.id !== server.id);
          const saved = await invoke("update_settings", { patch: { mcpServers: next } });
          renderWatchers(saved.mcpServers ?? next);
          toast("MCP server removed.");
        } catch (error) {
          toast(String(error?.message ?? error));
        }
      });
      group.append(row);
    }
    list.append(group);
  }

  renderWatchers(settings.mcpServers ?? []);
  watchers.addEventListener("toggle", async () => {
    if (!watchers.open) return;
    try {
      const state = await invoke("get_settings_state");
      renderWatchers(state.settings.mcpServers ?? []);
    } catch (error) {
      toast(String(error?.message ?? error));
    }
  });
  const test = find("#mcp-test");
  test.addEventListener("click", async () => {
    test.disabled = true;
    try {
      if (!command.value.trim()) throw new Error("Enter an MCP command first.");
      setLocalizedText(tools, "Testing…");
      const result = await invoke("mcp_test_server", { command: command.value.trim(), args: args(), env: {} });
      const discovered = result.tools ?? [];
      watchTool.replaceChildren(new Option("None", ""), ...discovered.map(({ name: tool }) => {
        const option = new Option(tool, tool);
        option.translate = false;
        return option;
      }));
      const names = discovered.map(({ name: tool }) => tool).join(", ");
      if (discovered.length && result.serverInfo?.name) setLocalizedText(tools, "{server} · {tools}", { server: result.serverInfo.name, tools: names });
      else if (discovered.length) setLocalizedText(tools, "Server · {tools}", { tools: names });
      else setLocalizedText(tools, "Connected, but no tools were returned.");
    } catch (error) {
      setLocalizedText(tools, String(error?.message ?? error));
    } finally {
      test.disabled = false;
    }
  });
  const add = find("#mcp-add");
  add.addEventListener("click", async () => {
    add.disabled = true;
    try {
      if (!command.value.trim()) throw new Error("Enter an MCP command first.");
      const state = await invoke("get_settings_state");
      const server = {
        id: `mcp-${Date.now().toString(36)}`,
        name: name.value.trim() || "MCP server",
        command: command.value.trim(), args: args(), env: {}, enabled: true,
        watchTool: watchTool.value || null, watchArgs: JSON.parse(watchArgs.value.trim() || "{}"), pollIntervalSecs: 20,
      };
      const next = [...(state.settings.mcpServers ?? []), server];
      const saved = await invoke("update_settings", { patch: { mcpServers: next } });
      renderWatchers(saved.mcpServers ?? next);
      for (const input of [name, command, argumentsInput, watchArgs]) input.value = "";
      watchTool.replaceChildren(new Option("None", ""));
      setLocalizedText(tools, "Not tested yet.");
      toast(server.watchTool ? "MCP server saved and watcher enabled." : "MCP server saved.");
    } catch (error) {
      toast(String(error?.message ?? error));
    } finally {
      add.disabled = false;
    }
  });
}
