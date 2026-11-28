# Catz plugins

Catz 0.2.0 includes a small plugin host for local, trusted plugins. A plugin can react to pet events, show notifications, register a palette-based cat, and keep scoped state.

## Plugin folder

Plugins live in the Catz app data directory:

```text
Windows: %APPDATA%\com.miraclove.catz\plugins\<id>\
macOS:   ~/Library/Application Support/com.miraclove.catz/plugins/<id>/
```

Open it from **Settings → Plugins → Open folder**.

Each plugin is a directory containing `catz-plugin.json` and a single ES module entry file. The host reads the files, creates a module URL, and calls `activate(ctx)`.

## Manifest

```json
{
  "id": "paw-counter",
  "name": "Paw Counter",
  "version": "0.1.0",
  "description": "Counts key presses and celebrates every 20.",
  "entry": "index.js",
  "permissions": ["input:read", "ui:notify"]
}
```

`id` must match the folder name and use lowercase letters, digits, and hyphens. `entry` is relative to the plugin folder and must stay inside it. Permissions are declarations for the user interface; 0.2.0 plugins run as trusted local code in the pet WebView.

## Entry module

```js
export async function activate(ctx) {
  const remove = ctx.on("pet:frame", ({ input, settings }) => {
    if (settings.paused || settings.privacyMode) return;
    // inspect input, update your own state
  });

  ctx.effect(remove);

  ctx.ui.notify("Plugin ready", {
    source: "My plugin",
    status: "done",
  });
}
```

`activate` may return a cleanup function. Every registration should have a disposer so disabling the plugin removes it cleanly.

## API v1

```ts
interface PluginContext {
  apiVersion: 1;
  manifest: PluginManifest;
  on(event: string, listener: (payload: unknown) => void): () => void;
  effect(cleanup: () => void): () => void;
  ui: {
    notify(message: string, options?: {
      source?: string;
      status?: "done" | "failed" | "attention" | "running";
      taskId?: string;
    }): void;
  };
  pet: {
    registerBreed(profile: {
      id?: string;
      name: string;
      fur: string;
      edge: string;
      iris: string;
      whisker: string;
      point?: string | null;
      tabby?: boolean;
    }): string;
    selectBreed(id: string): void;
  };
  storage: {
    get<T>(key: string, fallback?: T): T | null;
    set(key: string, value: unknown): void;
    remove(key: string): void;
  };
  settings: {
    get(): Settings;
  };
}
```

### Events

| Event | Payload |
| --- | --- |
| `pet:frame` | `{ input, settings }` — emitted with the pet frame loop |
| `settings:changed` | Current settings object |
| `notification` | The notification card payload |
| `app:ready` | Current settings object after the pet starts |

### Storage

Plugin storage uses `localStorage` under `catz.plugin.<id>.*`. It is local to the WebView and is not synced.

### Breeds

A registered breed is available for the current session and can be selected with `ctx.pet.selectBreed(id)`. Palette-only breeds reuse the existing cat skeleton and animations. Plugin breeds are not persisted into `settings.json` in 0.2.0.

## Example

**Settings → Plugins → Install example** writes the Paw Counter plugin to the plugin folder. Enable it and press keys; every 20 new key presses it posts a notification.

The source is also in this repository at `plugins/paw-counter/`.

## Limits and safety

- Single-file ES modules only; relative imports are not supported.
- No native binaries, Node.js APIs, network broker, or automatic plugin downloads.
- Plugins are trusted local code with the same WebView access as the page. Enable only plugins you understand.
- A later release adds a worker/iframe sandbox and a signed marketplace.
