# Catz roadmap

Catz is a desktop cat that reacts to real input. The 0.1.0 release establishes the pet, handover, settings, tray and packaging. The next releases turn it into an extensible companion platform.

## Guiding principles

1. **The cat is the product.** Extensions must make the pet feel more alive, not turn the window into a dashboard.
2. **Small core, explicit extension points.** The core owns input, animation, windowing, settings and permissions. Everything else is a plugin.
3. **Capabilities, not ambient trust.** A plugin declares what it needs and the host enforces it. Photos and API keys are especially sensitive.
4. **Local first.** The pet works offline. AI is opt-in and provider-agnostic; a local palette-based fallback is always available.
5. **One UI language.** Host and plugin UI share the same theme tokens, layout patterns and English-first copy.
6. **Compatible by construction.** Plugins target an API version and can be disabled without corrupting data or the pet.

## 0.1.0 — Foundation (shipped)

- Transparent always-on-top pet window, click-through outside hit regions.
- Global keyboard/mouse input, key bubbles, three breeds, 10.58 s handover.
- Tray, settings window, persistence, single instance, multi-monitor positioning.
- Windows NSIS and macOS Universal builds.
- English-only UI.

## 0.2.0 — Plugin host

### Core changes

- Add a `PluginHost` service with plugin discovery, manifest validation, lifecycle and scoped effects.
- Add a plugin manager page under **Settings → Plugins**: install from a local folder, enable/disable, inspect permissions, view logs, remove.
- Define a versioned public API (`CATZ_PLUGIN_API = 1`) and a small SDK package for authoring plugins.
- Add contribution registries:
  - `pet.breeds` — palette/marking based cats, plus optional trusted render hooks.
  - `pet.actions` — reactions to input, idle or handover events.
  - `ui.settings` — settings sections and controls.
  - `ui.commands` — tray, context-menu and command-palette entries.
  - `audio.cues` — named sound cues.
  - `ai.providers` — image-to-cat providers.
- Add a scoped `storage` service and per-plugin data directory.
- Add an event bus: `input:key`, `input:mouse`, `pet:frame`, `pet:breed`, `handover:start`, `handover:end`, `settings:changed`, `app:ready`, `app:quit`.
- Plugin packages use a manifest and an ES module `activate(ctx)` export; every registration is an effect with a disposer.

### Manifest sketch

```json
{
  "name": "catz-plugin-weather-paw",
  "version": "0.1.0",
  "catz": {
    "apiVersion": 1,
    "id": "com.example.weather-paw",
    "title": "Weather paw",
    "description": "Suggests an umbrella when rain is nearby.",
    "entry": "./index.js",
    "permissions": ["input:read", "ui:settings", "storage", "network:api.example.com"],
    "contributes": {
      "settings": ["weather-paw"],
      "commands": ["weather-paw.refresh"]
    }
  }
}
```

### Permission model

| Permission | Grants |
| --- | --- |
| `pet:read` | Current breed, pose, frame and handover state |
| `pet:write` | Register breeds, actions and decorations |
| `input:read` | Normalized key/mouse events and focus state |
| `ui:settings` | Add a settings section |
| `ui:commands` | Add tray/context-menu commands |
| `storage` | Read/write its own data directory |
| `network:<host>` | Fetch only the named host |
| `ai:provider` | Register an image-to-cat provider |
| `files:cat-photos` | Read user-selected cat photos, with consent |

Plugins are disabled by default after install and show their permissions before activation. Native binaries are not part of 0.2.0.

### Loading and isolation

- Built-in plugins ship inside the app bundle.
- User plugins live in the app data directory under `plugins/<id>/`.
- JavaScript runs in the WebView host for 0.2.0 with a capability-scoped API and no Node.js access.
- A later release moves third-party plugins into a worker/iframe sandbox with an RPC bridge. Until then the plugin manager marks third-party plugins as trusted local code.
- A plugin crash is isolated to its effect scope; the host disables the plugin and keeps the pet running.

## 0.3.0 — AI Cat Studio

### User flow

1. **Add a cat** from Settings or the tray.
2. Pick 3–8 photos of the same cat; crop/rotate if needed.
3. Choose **Local palette** (offline) or an AI provider.
4. Preview the generated cat in the existing animation system.
5. Name it, confirm, and add it to the breed roster. New cats participate in the handover animation.

### Cat profile

The AI returns a declarative profile, never executable code:

```ts
interface CatProfile {
  id: string;
  name: string;
  palette: {
    fur: string;
    edge: string;
    iris: string;
    whisker: string;
    point?: string;
    tabby?: boolean;
  };
  markings?: Array<{
    kind: "mask" | "socks" | "tail-rings" | "blaze" | "patch";
    color: string;
    amount?: number;
  }>;
  confidence?: number;
  source: "ai" | "local" | "manual";
}
```

The current canvas renderer already supports palette, tabby and point variants. 0.3.0 maps AI output onto those parameters and adds a small set of declarative markings. Custom geometry comes later; this keeps the cat on-model and animation-safe.

### Provider API

```ts
interface CatVisionProvider {
  id: string;
  title: string;
  requiresApiKey: boolean;
  analyze(input: {
    images: Blob[];
    signal: AbortSignal;
    config: Record<string, string>;
  }): Promise<CatProfile>;
}
```

- OpenAI-compatible chat/completions endpoints are the default adapter (base URL + model + API key), so DeepSeek-style API configuration works where the provider supports vision.
- Add adapters for other vision APIs without changing the UI.
- The prompt asks for strict JSON matching `CatProfile`; the host validates it with a schema and rejects unknown fields.
- Timeouts, cancellation, retry and a clear cost/consent notice are mandatory.

### Local fallback

- Crop the cat, sample the dominant fur/edge/eye colors with k-means, detect tabby/point tendencies from contrast, and produce a palette-only profile.
- No network, no key, no photo leaves the machine.
- This is the default when AI is not configured.

### Privacy and storage

- Photos are read only after the user selects them and are stored under `cats/<id>/photos/`.
- Cloud upload happens only after an explicit consent dialog naming the provider and endpoint.
- API keys are stored in the OS keychain through the Rust backend (`keyring`), never in `settings.json` or logs.
- A delete action removes the profile, photos and cached previews.
- No photo is used for training by Catz; provider terms are shown before upload.

### Preview animation

- Render the candidate in a dedicated preview canvas using idle, blink, typing and handover poses.
- Show a side-by-side of the current cat and the candidate.
- “Add cat” persists the profile and triggers the normal handover.

## 0.4.0 — Ecosystem

- Plugin marketplace/registry with signatures and version ranges.
- Sandboxed third-party UI and network broker.
- Plugin themes and custom accessory layers.
- Multiple cat roster management, per-app rules and scheduling.
- Optional cloud sync of cat profiles (photos opt-in only).

## Plugin API mapping to DeepSeek Harness concepts

| DSH concept | Catz equivalent |
| --- | --- |
| Bundle + patch | Plugin package + manifest |
| Plugin context and effects | `PluginContext` with scoped disposers |
| Services | `settings`, `input`, `pet`, `ui`, `storage`, `ai` |
| Events | Typed host event bus |
| Config | Per-plugin JSON schema and settings UI |
| Slots | Contribution registries for settings, commands, breeds and overlays |
| Locale metadata | `title`/`description` in the manifest and locale files |
| Capability permissions | Manifest permissions checked by the host |
| Session log as truth | Cat profiles and settings are versioned files; plugin state is derived |

## Non-goals for 0.2/0.3

- No arbitrary native code plugins.
- No background network access without a declared host permission.
- No AI-generated code written into the renderer.
- No photo upload by default.
- No automatic plugin updates.
