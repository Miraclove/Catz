import { installCatPreviewEditor } from "./cat-preview-editor.js";
import { installVisionProvider } from "./vision-provider.js";
import { setLocalizedText } from "./i18n.js";

export const ADD_YOUR_CAT_TITLE = "Add Your Cat";

function photoRow(id, label, alt, optional = false) {
  return `
    <div class="pref-row studio-photo-row">
      <label class="pref-label" for="${id}">${label}</label>
      <div class="studio-inline" id="${id}-preview" hidden>
        <img class="studio-photo-thumb" id="${id}-image" alt="${alt}" />
        <button type="button" class="secondary-button" id="${id}-remove">Remove</button>
      </div>
      <label class="studio-upload">
        <input type="file" id="${id}" accept="image/*" aria-label="${label}" />
        <span>${optional ? "Choose back photo" : "Choose photo"}</span>
      </label>
    </div>
  `;
}

async function readPhoto(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("That image could not be read."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 900 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.84), canvas };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function installPhoto(root, id, toast) {
  const input = root.querySelector(`#${id}`);
  const preview = root.querySelector(`#${id}-preview`);
  const image = root.querySelector(`#${id}-image`);
  let photo;
  let revision = 0;
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    const current = ++revision;
    photo = null;
    preview.hidden = true;
    try {
      const next = await readPhoto(file);
      if (current !== revision) return;
      photo = next;
      image.src = photo.dataUrl;
      preview.hidden = false;
    } catch (error) {
      if (current === revision) toast(error.message);
    }
  });
  root.querySelector(`#${id}-remove`).addEventListener("click", () => {
    revision++;
    photo = null;
    image.removeAttribute("src");
    preview.hidden = true;
    input.value = "";
  });
  return () => photo;
}

function rgbHex(channels) {
  return "#" + channels.map((channel) => channel.toString(16).padStart(2, "0")).join("");
}

function localProfile(photo, name) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 160 / Math.max(photo.canvas.width, photo.canvas.height));
  canvas.width = Math.max(1, Math.round(photo.canvas.width * scale));
  canvas.height = Math.max(1, Math.round(photo.canvas.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(photo.canvas, 0, 0, canvas.width, canvas.height);
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  const buckets = new Map();
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (x < width * 0.3 || x > width * 0.7 || y < height * 0.22 || y > height * 0.82) continue;
      const i = (y * width + x) * 4;
      const [r, g, b, alpha] = data.slice(i, i + 4);
      if (alpha < 180) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if ((max > 234 && min > 218) || (max - min < 10 && max > 135)) continue;
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const entry = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0, sat: 0 };
      entry.count++;
      entry.r += r;
      entry.g += g;
      entry.b += b;
      entry.sat += max - min;
      buckets.set(key, entry);
    }
  }
  const ranked = [...buckets.values()].sort((a, b) => b.count - a.count);
  const dominant = ranked[0] ?? { r: 120, g: 96, b: 76, count: 1 };
  const coat = [dominant.r, dominant.g, dominant.b].map((sum) => Math.floor(sum / dominant.count));
  const lively = ranked.filter((item) => item.count > 2).sort((a, b) => b.sat / b.count - a.sat / a.count)[0];
  const iris = lively && (lively.b > lively.r * 1.08 || lively.g > lively.r * 1.12)
    ? rgbHex([lively.r, lively.g, lively.b].map((sum) => Math.floor(sum / lively.count)))
    : "#69d1ff";
  return {
    id: `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: name || "My cat",
    fur: rgbHex(coat),
    edge: rgbHex(coat.map((channel) => Math.round(channel * 0.7))),
    iris,
    whisker: rgbHex(coat.map((channel) => Math.round(channel + (255 - channel) * 0.55))),
    tabby: ranked.length > 5 && ranked[1].count < dominant.count * 0.55,
    faceMarkings: [],
    backMarkings: [],
    source: "local",
  };
}

export function installAiStudio(root, invoke, settings, toast, { macAppStore = false } = {}) {
  root.innerHTML = `
    <h1>${ADD_YOUR_CAT_TITLE}</h1>
    <h3>Vision provider</h3>
    <div class="pref-group studio-connection">
      <div class="pref-row">
        <label class="pref-label" for="ai-provider">Provider</label>
        <select id="ai-provider" class="studio-input studio-field" disabled></select>
      </div>
      <div class="pref-row" id="ai-base-row" hidden>
        <div><label class="pref-label" for="ai-base">Base URL</label><p>Any OpenAI-compatible vision endpoint.</p></div>
        <input class="studio-input studio-field" id="ai-base" type="url" placeholder="https://api.example.com/v1" spellcheck="false" />
      </div>
      <div class="pref-row">
        <div><label class="pref-label" for="ai-key">API key</label><p id="ai-key-status" role="status"></p></div>
        <div class="studio-credential">
          <input class="studio-input" type="password" id="ai-key" placeholder="Paste API key" autocomplete="off" autocapitalize="off" spellcheck="false" />
          <div class="studio-inline">
            <button type="button" class="secondary-button" id="ai-save-key">Save key</button>
            <button type="button" class="secondary-button" id="ai-clear-key" hidden>Clear key</button>
          </div>
        </div>
      </div>
      <div class="pref-row">
        <label class="pref-label" for="ai-model-options">Vision model</label>
        <div class="studio-model-controls">
          <div class="studio-inline">
            <select class="studio-input" id="ai-model-options" aria-label="Vision model" hidden></select>
            <button type="button" class="secondary-button" id="ai-load-models" disabled>Load models</button>
          </div>
          <input class="studio-input" id="ai-model" aria-label="Model ID" placeholder="Enter model ID" spellcheck="false" />
          <p id="ai-model-status" role="status"></p>
        </div>
      </div>
    </div>
    <h3>Cat photos</h3>
    <div class="pref-group">
      ${photoRow("ai-photo", "Cat photo", "Selected cat")}
      ${photoRow("ai-back-photo", "Back photo (optional)", "Selected back photo", true)}
      <div class="pref-row">
        <label class="pref-label" for="ai-name">Cat name</label>
        <input class="studio-input studio-field" id="ai-name" maxlength="40" placeholder="My cat" />
      </div>
    </div>
    <p class="pref-note">Photos are sent only when you generate.</p>
    <div class="studio-actions">
      <button type="button" class="primary-button" id="ai-generate">Generate cat</button>
      <button type="button" class="secondary-button" id="ai-local">Use local palette</button>
    </div>
    ${macAppStore ? `
      <dialog class="studio-ai-consent" id="ai-consent" aria-labelledby="ai-consent-title" aria-describedby="ai-consent-message">
        <h2 id="ai-consent-title">Generate cat</h2>
        <p class="pref-note" id="ai-consent-message"></p>
        <form class="studio-actions" method="dialog">
          <button class="secondary-button" type="submit" value="cancel" autofocus>Cancel</button>
          <button class="primary-button" type="submit" value="send">Send and generate</button>
        </form>
      </dialog>
    ` : ""}
    <div id="ai-saved-row" class="pref-group studio-saved-cats" hidden>
      <div class="pref-row">
        <label class="pref-label" for="ai-saved-cat">Saved cats</label>
        <select class="studio-input studio-field" id="ai-saved-cat"></select>
      </div>
    </div>
    <div id="ai-result" class="studio-result" hidden></div>
  `;
  const get = (id) => root.querySelector(`#ai-${id}`);
  const provider = installVisionProvider(root, invoke, settings, toast);
  const front = installPhoto(root, "ai-photo", toast);
  const back = installPhoto(root, "ai-back-photo", toast);
  const name = get("name");
  const saved = get("saved-cat");
  const generate = get("generate");
  const consent = get("consent");
  const consentMessage = get("consent-message");
  let savedCats = settings.customCats ?? [];
  let previewRevision = 0;

  function renderSaved(cats) {
    savedCats = cats;
    const previous = saved.value;
    get("saved-row").hidden = cats.length === 0;
    const options = cats.map((cat) => {
      const option = new Option(cat.name, cat.id);
      option.translate = false;
      return option;
    });
    saved.replaceChildren(new Option("Choose a saved cat", ""), ...options);
    if (cats.some((cat) => cat.id === previous)) saved.value = previous;
  }

  const editor = installCatPreviewEditor(get("result"), {
    onDiscard: () => {
      previewRevision++;
      saved.value = "";
    },
    async onSave(profile, editing) {
      try {
        const state = await invoke("get_settings_state");
        const cats = [...(state.settings.customCats ?? [])];
        const index = cats.findIndex((cat) => cat.id === profile.id);
        if (index === -1) cats.push(profile);
        else cats[index] = profile;
        const updated = await invoke("update_settings", { patch: { customCats: cats, breed: profile.id } });
        renderSaved(updated.customCats ?? cats);
        saved.value = profile.id;
        toast(editing ? "Cat updated." : "Cat added. Watch the pet window for the handover.");
        if (!editing) await invoke("close_settings");
        return true;
      } catch (error) {
        toast(String(error?.message ?? error));
        return false;
      }
    },
  });
  renderSaved(savedCats);
  saved.addEventListener("change", () => {
    const profile = savedCats.find((cat) => cat.id === saved.value);
    if (profile) {
      previewRevision++;
      editor.show(profile, true);
    }
  });
  generate.addEventListener("click", async () => {
    const image = front()?.dataUrl;
    const backImage = back()?.dataUrl ?? null;
    const displayName = name.value.trim();
    if (!image) {
      toast("Choose a cat photo first.");
      return;
    }
    const current = ++previewRevision;
    try {
      generate.disabled = true;
      if (!consent) generate.textContent = "Generating…";
      const options = await provider.generationOptions();
      if (consent) {
        setLocalizedText(consentMessage, "Your selected photos and cat name will be sent to {provider}. The provider will process the request under its own privacy policy.", {
          provider: provider.generationDestination(options),
        });
        consent.returnValue = "";
        const confirmed = await new Promise((resolve) => {
          consent.showModal();
          consent.addEventListener("close", () => resolve(consent.returnValue === "send"), { once: true });
        });
        if (!confirmed) return;
        generate.textContent = "Generating…";
      }
      const profile = await invoke("ai_generate_cat", { ...options, image, backImage, name: displayName });
      if (current === previewRevision) {
        saved.value = "";
        editor.show(profile);
      }
    } catch (error) {
      if (current === previewRevision) toast(String(error?.message ?? error));
    } finally {
      generate.disabled = false;
      generate.textContent = "Generate cat";
    }
  });
  get("local").addEventListener("click", () => {
    const photo = front();
    if (!photo) {
      toast("Choose a cat photo first.");
      return;
    }
    previewRevision++;
    saved.value = "";
    editor.show(localProfile(photo, name.value.trim()));
  });

  return {
    show() {
      provider.show();
      invoke("get_settings_state").then((state) => renderSaved(state.settings.customCats ?? [])).catch(() => {});
    },
  };
}
