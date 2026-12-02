const defaultBase = "https://api.openai.com/v1";
const manualModelLabel = "Enter model ID";

function baseWithoutRoute(value) {
  return value.trim().replace(/\/+$/, "").replace(/\/(?:chat\/completions|models)$/, "");
}

function usableCustomBase(value) {
  try {
    const url = new URL(value);
    return /^(https?:)$/.test(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function message(error) {
  return String(error?.message ?? error);
}

export function installVisionProvider(root, invoke, settings, toast) {
  const provider = root.querySelector("#ai-provider");
  const base = root.querySelector("#ai-base");
  const baseRow = root.querySelector("#ai-base-row");
  const key = root.querySelector("#ai-key");
  const keyStatus = root.querySelector("#ai-key-status");
  const save = root.querySelector("#ai-save-key");
  const clear = root.querySelector("#ai-clear-key");
  const model = root.querySelector("#ai-model");
  const picker = root.querySelector("#ai-model-options");
  const modelStatus = root.querySelector("#ai-model-status");
  const refresh = root.querySelector("#ai-load-models");
  const catalog = new Map();
  const rememberedModels = new Map();
  let customBase = "";
  let current;
  let configured = false;
  let catalogLoad;
  let configSave = Promise.resolve();
  let modelTimer, connectionTimer;
  let requestId = 0;

  function selectedConnection() {
    const selected = catalog.get(provider.value);
    if (!selected) return null;
    return { provider: selected.id, baseUrl: selected.id === "custom" ? base.value.trim() : null };
  }

  function scope(connection) {
    return JSON.stringify(connection);
  }

  function ready(connection) {
    return connection && (connection.provider !== "custom" || usableCustomBase(connection.baseUrl));
  }

  function persist(connection, selection) {
    if (!ready(connection)) return Promise.resolve();
    const aiBaseUrl = connection.baseUrl ?? catalog.get(connection.provider).baseUrl;
    const patch = { aiProvider: connection.provider, aiBaseUrl, aiModel: selection };
    configSave = configSave.catch(() => {}).then(() => invoke("update_settings", { patch }));
    return configSave;
  }

  function cancelModelRequest() {
    clearTimeout(modelTimer);
    requestId++;
    refresh.disabled = !ready(selectedConnection());
    refresh.textContent = "Load models";
  }

  function clearModelList() {
    picker.replaceChildren();
    picker.hidden = true;
    model.hidden = false;
    modelStatus.textContent = "";
  }

  function connectedKey(isConfigured) {
    configured = isConfigured;
    clear.hidden = !configured;
    keyStatus.textContent = configured ? "Key saved in the OS keychain." : "";
  }

  async function readCredential(connection) {
    if (!ready(connection)) return;
    try {
      const status = await invoke("ai_status", connection);
      if (scope(selectedConnection()) !== scope(connection)) return;
      connectedKey(Boolean(status.configured));
      queueModelRequest(0);
    } catch (error) {
      if (scope(selectedConnection()) === scope(connection)) keyStatus.textContent = message(error);
    }
  }

  function openConnection(delay = 0) {
    const next = selectedConnection();
    if (scope(next) === scope(current)) return;
    if (current) rememberedModels.set(scope(current), model.value.trim());
    current = next;
    key.value = "";
    connectedKey(false);
    cancelModelRequest();
    clearModelList();
    model.value = rememberedModels.get(scope(next)) ?? "";
    clearTimeout(connectionTimer);
    if (!ready(next)) return;
    connectionTimer = setTimeout(() => {
      persist(next, model.value.trim()).catch((error) => { modelStatus.textContent = message(error); });
      readCredential(next);
    }, delay);
  }

  async function loadModels() {
    const connection = selectedConnection();
    if (!ready(connection)) return;
    const entered = key.value.trim();
    if (!entered && !configured && catalog.get(connection.provider).requiresKey) {
      modelStatus.textContent = "Enter an API key first.";
      return;
    }
    const id = ++requestId;
    refresh.disabled = true;
    refresh.textContent = "Loading…";
    modelStatus.textContent = "Loading vision models…";
    try {
      const ids = await invoke("ai_list_models", { ...connection, key: entered || null });
      if (id !== requestId) return;
      if (!ids.length) {
        clearModelList();
        modelStatus.textContent = "No vision models found. Enter a model ID.";
        return;
      }
      const previous = model.value.trim();
      const choice = previous || ids[0];
      const models = ids.map((modelId) => {
        const option = new Option(modelId, modelId);
        option.translate = false;
        return option;
      });
      picker.replaceChildren(new Option(manualModelLabel, ""), ...models);
      picker.value = ids.includes(choice) ? choice : "";
      picker.hidden = false;
      model.value = choice;
      model.hidden = Boolean(picker.value);
      modelStatus.textContent = "";
      if (!previous) await persist(connection, choice);
    } catch (error) {
      if (id === requestId) {
        clearModelList();
        modelStatus.textContent = message(error);
      }
    } finally {
      if (id === requestId) {
        refresh.disabled = false;
        refresh.textContent = "Load models";
      }
    }
  }

  function queueModelRequest(delay) {
    cancelModelRequest();
    const connection = selectedConnection();
    if (!ready(connection)) return;
    if (key.value.trim() || configured || !catalog.get(connection.provider).requiresKey) {
      modelTimer = setTimeout(loadModels, delay);
    }
  }

  provider.addEventListener("change", () => {
    baseRow.hidden = provider.value !== "custom";
    base.value = baseRow.hidden ? "" : customBase;
    openConnection();
  });
  base.addEventListener("input", () => {
    customBase = base.value;
    openConnection(450);
  });
  key.addEventListener("input", () => {
    clearModelList();
    queueModelRequest(420);
  });
  refresh.addEventListener("click", () => {
    cancelModelRequest();
    loadModels();
  });
  picker.addEventListener("change", () => {
    model.hidden = Boolean(picker.value);
    if (picker.value) model.value = picker.value;
    else {
      model.focus();
      model.select();
    }
    persist(selectedConnection(), model.value.trim()).catch((error) => { modelStatus.textContent = message(error); });
  });
  model.addEventListener("change", () => {
    persist(selectedConnection(), model.value.trim()).catch((error) => { modelStatus.textContent = message(error); });
  });

  save.addEventListener("click", async () => {
    const connection = selectedConnection();
    const entered = key.value.trim();
    try {
      if (!ready(connection)) throw new Error("Enter a valid Base URL.");
      if (!entered) throw new Error("Enter an API key first.");
      save.disabled = true;
      await invoke("save_ai_key", { ...connection, key: entered });
      if (scope(selectedConnection()) === scope(connection) && key.value.trim() === entered) {
        key.value = "";
        connectedKey(true);
        queueModelRequest(0);
      }
      toast("API key saved to the OS keychain.");
    } catch (error) {
      if (scope(selectedConnection()) === scope(connection)) keyStatus.textContent = message(error);
    } finally {
      save.disabled = false;
    }
  });
  key.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      save.click();
    }
  });
  clear.addEventListener("click", async () => {
    const connection = selectedConnection();
    if (!ready(connection)) return;
    try {
      await invoke("clear_ai_key", connection);
      if (scope(selectedConnection()) !== scope(connection)) return;
      connectedKey(false);
      clearModelList();
      queueModelRequest(0);
      toast("API key removed.");
    } catch (error) {
      keyStatus.textContent = message(error);
    }
  });

  async function show() {
    if (!catalogLoad) {
      catalogLoad = invoke("ai_providers").then((providers) => {
        for (const item of providers) {
          catalog.set(item.id, item);
          provider.append(new Option(item.label, item.id));
        }
        const savedBase = settings.aiBaseUrl || defaultBase;
        const inferred = providers.find((item) => item.baseUrl && baseWithoutRoute(item.baseUrl) === baseWithoutRoute(savedBase));
        provider.value = catalog.has(settings.aiProvider) ? settings.aiProvider : inferred?.id ?? "custom";
        baseRow.hidden = provider.value !== "custom";
        if (!baseRow.hidden) base.value = customBase = savedBase;
        current = selectedConnection();
        model.value = settings.aiModel || "";
        provider.disabled = false;
        cancelModelRequest();
        readCredential(current);
      }).catch((error) => {
        catalogLoad = null;
        modelStatus.textContent = message(error);
      });
    }
    await catalogLoad;
  }

  async function generationOptions() {
    const connection = selectedConnection();
    if (!ready(connection)) throw new Error("Enter a valid Base URL.");
    const selection = model.value.trim();
    if (!selection) throw new Error("Select or enter a model first.");
    const entered = key.value.trim();
    if (!entered && !configured && catalog.get(connection.provider).requiresKey) {
      throw new Error("Enter an API key first.");
    }
    clearTimeout(connectionTimer);
    await persist(connection, selection);
    return { ...connection, model: selection, key: entered || null };
  }

  function generationDestination({ provider, baseUrl }) {
    return provider === "custom" ? new URL(baseUrl).host : catalog.get(provider).label;
  }

  return { show, generationOptions, generationDestination };
}
