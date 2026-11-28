const API_VERSION = 1;

export class CatzPluginHost {
  constructor({ invoke, notify, registerBreed, selectBreed, getSettings }) {
    this.invoke = invoke;
    this.notify = notify;
    this.registerBreed = registerBreed;
    this.selectBreed = selectBreed;
    this.getSettings = getSettings;
    this.plugins = new Map();
    this.loading = new Set();
  }

  async sync(settings) {
    if (!this.invoke) return;
    const enabled = new Set(settings?.enabledPlugins || []);
    for (const id of [...this.plugins.keys()]) {
      if (!enabled.has(id)) this.unload(id);
    }
    let installed = [];
    try {
      installed = await this.invoke("list_plugins");
    } catch {
      return;
    }
    for (const manifest of installed) {
      if (!enabled.has(manifest.id) || this.plugins.has(manifest.id) || this.loading.has(manifest.id)) {
        continue;
      }
      this.loading.add(manifest.id);
      try {
        await this.load(manifest);
      } catch (error) {
        this.notify?.({
          source: "Plugin host",
          message: `${manifest.name}: ${error?.message ?? error}`,
          status: "failed",
        });
      } finally {
        this.loading.delete(manifest.id);
      }
    }
    this.emit("settings:changed", settings);
  }

  async load(manifest) {
    const payload = await this.invoke("plugin_source", { id: manifest.id });
    const actual = payload.manifest || manifest;
    if (actual.id !== manifest.id) throw new Error("Plugin id mismatch.");
    const blob = new Blob([payload.source], { type: "text/javascript" });
    const url = URL.createObjectURL(blob);
    let module;
    try {
      module = await import(/* @vite-ignore */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
    if (typeof module.activate !== "function") {
      throw new Error("Plugin must export activate(ctx).");
    }

    const listeners = new Map();
    const disposers = [];
    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      for (const cleanup of disposers.splice(0)) {
        try {
          cleanup?.();
        } catch (error) {
          console.error("Catz plugin cleanup failed", error);
        }
      }
      listeners.clear();
    };

    const ctx = {
      apiVersion: API_VERSION,
      manifest: actual,
      on: (event, listener) => {
        if (typeof listener !== "function") return () => {};
        const set = listeners.get(event) || new Set();
        set.add(listener);
        listeners.set(event, set);
        const remove = () => set.delete(listener);
        disposers.push(remove);
        return remove;
      },
      effect: (cleanup) => {
        if (typeof cleanup === "function") disposers.push(cleanup);
        return cleanup;
      },
      ui: {
        notify: (message, options = {}) =>
          this.notify?.({
            source: options.source || actual.name,
            message: String(message),
            status: options.status || "done",
            taskId: options.taskId || actual.id,
          }),
      },
      pet: {
        registerBreed: (profile) => {
          const id = profile.id?.startsWith("plugin-")
            ? profile.id
            : `plugin-${actual.id}-${profile.id || "cat"}`;
          this.registerBreed?.({ ...profile, id, source: "plugin" });
          return id;
        },
        selectBreed: (id) => this.selectBreed?.(id),
      },
      storage: {
        get: (key, fallback = null) => {
          try {
            const value = localStorage.getItem(`catz.plugin.${actual.id}.${key}`);
            return value === null ? fallback : JSON.parse(value);
          } catch {
            return fallback;
          }
        },
        set: (key, value) => {
          try {
            localStorage.setItem(`catz.plugin.${actual.id}.${key}`, JSON.stringify(value));
          } catch {
            // Storage is best-effort for plugins.
          }
        },
        remove: (key) => localStorage.removeItem(`catz.plugin.${actual.id}.${key}`),
      },
      settings: {
        get: () => this.getSettings?.(),
      },
    };

    const entry = { manifest: actual, dispose, listeners };
    this.plugins.set(actual.id, entry);
    try {
      const cleanup = await module.activate(ctx);
      if (typeof cleanup === "function") disposers.push(cleanup);
    } catch (error) {
      this.plugins.delete(actual.id);
      dispose();
      throw error;
    }
  }

  unload(id) {
    const plugin = this.plugins.get(id);
    if (!plugin) return;
    plugin.dispose();
    this.plugins.delete(id);
  }

  emit(event, payload) {
    for (const [id, plugin] of this.plugins) {
      const listeners = plugin.listeners.get(event);
      if (!listeners) continue;
      for (const listener of [...listeners]) {
        try {
          listener(payload);
        } catch (error) {
          console.error(`Catz plugin ${id} failed in ${event}`, error);
        }
      }
    }
  }

  dispose() {
    for (const id of [...this.plugins.keys()]) this.unload(id);
  }
}
