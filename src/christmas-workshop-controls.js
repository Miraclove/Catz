import { drawWorkshopCard, limitCardText } from "./christmas-card.js";
import { applyTranslations, getLanguage, setLocalizedText } from "./i18n.js";

if (typeof document !== "undefined") {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("./christmas-card.css", import.meta.url);
  document.head.append(stylesheet);
}

export async function saveWorkshopCard(canvas, { native, invoke }) {
  if (native) {
    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("Could not encode the Christmas card as PNG.");
    return invoke("save_christmas_card", { png: Array.from(new Uint8Array(await png.arrayBuffer())) });
  }

  // Start the download within the original click or tap, including on file://.
  const png = canvas.toDataURL("image/png");
  if (!png.startsWith("data:image/png;base64,")) throw new Error("Could not encode the Christmas card as PNG.");
  const link = document.createElement("a");
  link.href = png;
  link.download = "Catz-Christmas-Card.png";
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
  }
  return true;
}

let activeEditor;

export function syncWorkshopCardEditor() {
  activeEditor?.sync();
}

export async function openWorkshopCardEditor({ getSettings, renderCard, native, invoke, isAvailable }) {
  if (!isAvailable()) return false;
  if (activeEditor) return activeEditor.result;

  const returnFocus = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "christmas-card-editor";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-labelledby", "christmas-card-title");
  dialog.innerHTML = `
    <form class="christmas-card-editor__form" autocomplete="off">
      <div class="christmas-card-editor__body">
        <h2 id="christmas-card-title" tabindex="-1" autofocus>Write a Christmas card</h2>
        <canvas width="1200" height="800" role="img" aria-label="Christmas card preview"></canvas>
        <div class="christmas-card-editor__fields">
          <label for="christmas-card-recipient">
            <span>Recipient (optional)</span>
            <output id="christmas-card-recipient-count" aria-hidden="true" translate="no"></output>
          </label>
          <textarea id="christmas-card-recipient" rows="1" autocomplete="off" spellcheck="false"></textarea>
          <label for="christmas-card-greeting">
            <span>Greeting (optional)</span>
            <output id="christmas-card-greeting-count" aria-hidden="true" translate="no"></output>
          </label>
          <textarea id="christmas-card-greeting" rows="2" autocomplete="off" spellcheck="false"></textarea>
          <p>Leave both blank to use the default greeting.</p>
        </div>
      </div>
      <footer class="christmas-card-editor__footer">
        <p role="status"></p>
        <div class="christmas-card-editor__actions">
          <button type="button">Cancel</button>
          <button type="button" style="border-color: #275043; background: #275043; color: #fff9eb">Save Christmas card</button>
        </div>
      </footer>
    </form>`;

  const form = dialog.querySelector("form");
  const heading = dialog.querySelector("h2");
  const canvas = dialog.querySelector("canvas");
  const [recipient, greeting] = dialog.querySelectorAll("textarea");
  const [recipientCount, greetingCount] = dialog.querySelectorAll("output");
  const [cancel, save] = dialog.querySelectorAll("button");
  const status = dialog.querySelector("[role='status']");
  const viewport = window.visualViewport;
  const localeObserver = new MutationObserver(sync);
  let finishResult;
  const result = new Promise((resolve) => { finishResult = resolve; });
  const editor = { result, sync };
  let saving = false;
  let artwork;
  let artworkSettings;
  let artworkLanguage;
  let composingField;

  function position() {
    dialog.style.setProperty("--card-viewport-height", `${viewport.height}px`);
    dialog.style.setProperty("--card-viewport-top", `${viewport.offsetTop}px`);
  }

  function close(saved) {
    if (activeEditor !== editor) return;
    activeEditor = undefined;
    localeObserver.disconnect();
    viewport?.removeEventListener("resize", position);
    viewport?.removeEventListener("scroll", position);
    dialog.close();
    dialog.remove();
    if (returnFocus?.isConnected && returnFocus.getClientRects().length) {
      returnFocus.focus({ preventScroll: true });
    }
    finishResult(saved);
  }

  function read(field, counter, limit, composing) {
    const { value, length } = limitCardText(field.value, limit);
    if (!composing && field.value !== value) field.value = value;
    const count = `${length} / ${limit}`;
    if (counter.textContent !== count) counter.textContent = count;
    return value;
  }

  function repaint(refreshArtwork = false) {
    const settings = getSettings();
    const language = getLanguage();
    if (refreshArtwork || !artwork || settings !== artworkSettings || language !== artworkLanguage) {
      artwork = renderCard(settings);
      artworkSettings = settings;
      artworkLanguage = language;
    }
    drawWorkshopCard(canvas, artwork, settings, {
      recipient: read(recipient, recipientCount, 36, composingField === recipient),
      greeting: read(greeting, greetingCount, 120, composingField === greeting),
    });
  }

  function sync() {
    if (isAvailable()) repaint(true);
    else close(false);
  }

  function setSaving(pending) {
    saving = pending;
    recipient.readOnly = greeting.readOnly = pending;
    cancel.setAttribute("aria-disabled", String(pending));
    save.setAttribute("aria-disabled", String(pending));
  }

  async function saveCard() {
    if (saving) return;
    if (!isAvailable()) {
      close(false);
      return;
    }
    setSaving(true);
    setLocalizedText(status, "Saving…");
    try {
      // Paint the current values synchronously and encode the canvas shown above.
      repaint();
      if (await saveWorkshopCard(canvas, { native, invoke }) === true) close(true);
      else status.replaceChildren();
    } catch {
      setLocalizedText(status, "Could not save the Christmas card.");
    } finally {
      if (activeEditor === editor) {
        setSaving(false);
        save.focus({ preventScroll: true });
      }
    }
  }

  form.addEventListener("compositionstart", (event) => { composingField = event.target; });
  form.addEventListener("input", () => repaint());
  form.addEventListener("compositionend", () => {
    composingField = undefined;
    repaint();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveCard();
  });

  save.addEventListener("click", saveCard);
  cancel.addEventListener("click", () => { if (!saving) close(false); });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (!saving && !composingField) close(false);
  });
  dialog.addEventListener("close", () => close(false));
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const focused = document.activeElement;
    if (event.shiftKey && (focused === heading || focused === recipient)) {
      event.preventDefault();
      save.focus();
    } else if (!event.shiftKey && focused === save) {
      event.preventDefault();
      recipient.focus();
    }
  });

  applyTranslations(dialog);
  repaint();
  document.body.append(dialog);
  activeEditor = editor;
  try {
    if (viewport) position();
    dialog.showModal();
  } catch (error) {
    activeEditor = undefined;
    dialog.remove();
    throw error;
  }
  localeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  viewport?.addEventListener("resize", position);
  viewport?.addEventListener("scroll", position);
  return result;
}
