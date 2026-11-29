import { createCatStudioPreview } from "./pet-stage.js";

const faceColors = [
  ["iris", "Eyes"],
  ["faceMask", "Face mask", "mask"],
  ["muzzle", "Muzzle", "muzzle"],
];
const coatColors = {
  body: [["fur", "Coat"], ["chest", "Chest"], ["point", "Tail"]],
  face: faceColors,
  ears: [["ears", "Ears"]],
  legs: [["legs", "Leg points"], ["paws", "Socks"]],
};
const markingLabels = { mask: "Face mask", blaze: "Blaze", muzzle: "Muzzle", patch: "Patch" };
const backPatterns = {
  patch: [[0.18, 0.24], [0.39, 0.13], [0.67, 0.14], [0.83, 0.33], [0.78, 0.68], [0.62, 0.85], [0.38, 0.85], [0.2, 0.66]],
  stripe: [[0.46, 0.13], [0.55, 0.13], [0.61, 0.4], [0.58, 0.77], [0.53, 0.94], [0.46, 0.92], [0.4, 0.66], [0.41, 0.35]],
};
const smallPatch = [[0.37, 0.43], [0.49, 0.39], [0.6, 0.43], [0.64, 0.54], [0.58, 0.65], [0.44, 0.67], [0.37, 0.57]];
const maxMarkings = 8;

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

function colorOf(value, fallback = "#776e75") {
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value : fallback;
}

function placePolygon(points, horizontal, vertical, requestedScale) {
  const bounds = [0, 1].map((axis) => {
    const values = points.map((point) => point[axis]);
    const low = Math.min(...values);
    const high = Math.max(...values);
    return { center: (low + high) / 2, span: high - low };
  });
  const signedArea = points.reduce((total, [x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return total + x * nextY - y * nextX;
  }, 0);
  const minimumScale = Math.min(1, Math.sqrt(0.0011 / Math.abs(signedArea)));
  const scale = Math.min(Math.max(minimumScale, requestedScale), ...bounds.map(({ span }) => 1 / span));
  const centers = bounds.map(({ center, span }, axis) => {
    const half = span * scale / 2;
    const moved = center + (axis === 0 ? horizontal : vertical);
    return Math.max(half, Math.min(1 - half, moved));
  });
  return points.map((point) => point.map((value, axis) =>
    Math.round((centers[axis] + (value - bounds[axis].center) * scale) * 10000) / 10000,
  ));
}

function colorInput(host, id, name, value, onInput) {
  const label = document.createElement("label");
  label.className = "studio-color";
  const nameNode = document.createElement("span");
  nameNode.textContent = name;
  const input = document.createElement("input");
  input.type = "color";
  input.id = id;
  input.value = colorOf(value);
  input.addEventListener("input", () => onInput(input.value));
  label.append(nameNode, input);
  host.append(label);
}

export function installCatPreviewEditor(root, { onSave, onDiscard }) {
  root.innerHTML = `
    <div class="studio-result-head">
      <h2 id="ai-result-name">New cat</h2>
      <span class="connection-status" id="ai-result-source"></span>
    </div>
    <div class="studio-result-body">
      <div class="studio-cat-viewer">
        <div class="studio-cat-stage">
          <canvas id="ai-cat-preview" role="img" aria-label="Cat preview" width="380" height="280"></canvas>
        </div>
        <div class="studio-view-switch" role="group" aria-label="Preview angle">
          <button type="button" data-cat-view="front" aria-pressed="true">Front</button>
          <button type="button" data-cat-view="side" aria-pressed="false">Side</button>
          <button type="button" data-cat-view="back" aria-pressed="false">Back</button>
        </div>
      </div>
    <div class="studio-adjustments">
      <div class="studio-editor-row">
        <label class="pref-label" for="ai-adjust-part">Fine-tune</label>
        <select class="studio-input" id="ai-adjust-part">
          <option value="face">Face</option>
          <option value="ears">Ears</option>
          <option value="body">Body &amp; tail</option>
          <option value="legs">Legs &amp; socks</option>
          <option value="back">Back</option>
        </select>
      </div>
      <div class="studio-color-grid" id="ai-color-fields" hidden></div>
      <div class="studio-editor-row" id="ai-back-pattern-row" hidden>
        <label class="pref-label" for="ai-back-pattern">Back pattern</label>
        <select class="studio-input" id="ai-back-pattern">
          <option value="original">Original markings</option>
          <option value="none">None</option>
          <option value="patch">Saddle patch</option>
          <option value="stripe">Dorsal stripe</option>
        </select>
      </div>
      <div class="studio-marking-editor" id="ai-marking-editor" hidden>
        <div class="studio-editor-row">
          <label class="pref-label" for="ai-marking">Marking</label>
          <div class="studio-inline">
            <select class="studio-input" id="ai-marking"></select>
            <button type="button" class="secondary-button" id="ai-marking-add">Add marking</button>
          </div>
        </div>
        <div id="ai-marking-controls" hidden>
          <div class="studio-editor-row">
            <div class="studio-color-grid" id="ai-marking-swatch"></div>
            <button type="button" class="secondary-button" id="ai-marking-remove">Remove marking</button>
          </div>
          <div class="studio-range-grid">
            <label><span>Horizontal</span><input type="range" id="ai-marking-x" min="-40" max="40" value="0" /></label>
            <label><span>Vertical</span><input type="range" id="ai-marking-y" min="-40" max="40" value="0" /></label>
            <label><span>Size</span><input type="range" id="ai-marking-size" min="65" max="150" value="100" /></label>
          </div>
        </div>
      </div>
    </div>
    </div>
    <div class="studio-actions studio-editor-actions">
      <button type="button" class="primary-button" id="ai-add">Add cat</button>
      <button type="button" class="secondary-button" id="ai-reset-edits">Reset edits</button>
      <button type="button" class="secondary-button" id="ai-discard">Discard</button>
    </div>
  `;

  const get = (id) => root.querySelector(`#ai-${id}`);
  const canvas = get("cat-preview");
  const draw = createCatStudioPreview(canvas);
  const viewButtons = [...root.querySelectorAll("[data-cat-view]")];
  const part = get("adjust-part");
  const colors = get("color-fields");
  const pattern = get("back-pattern");
  const markingSelect = get("marking");
  const markingControls = get("marking-controls");
  const markingSwatch = get("marking-swatch");
  const addMarking = get("marking-add");
  const save = get("add");
  const reset = get("reset-edits");
  const positionX = get("marking-x");
  const positionY = get("marking-y");
  const size = get("marking-size");
  let original, draft, editing;
  let baseline;
  let view = "front";
  let editRevision = 0;

  function redraw() {
    if (!draft || !canvas.clientWidth || !canvas.clientHeight) return;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    draw(draft, view);
  }

  function showView(next) {
    view = next;
    for (const button of viewButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.catView === next));
    }
    redraw();
  }

  function markEdited() {
    editRevision++;
    reset.disabled = false;
    redraw();
  }

  function markingField() {
    return part.value === "back" ? "backMarkings" : "faceMarkings";
  }

  function markings() {
    return draft[markingField()] ?? [];
  }

  function selectedMarking() {
    return markings()[Number(markingSelect.value)];
  }

  function faceColor(field, kind) {
    return draft[field] ?? draft.faceMarkings?.find((item) => item.kind === kind)?.color;
  }

  function renderColors() {
    colors.replaceChildren();
    const controls = coatColors[part.value] ?? [];
    colors.hidden = controls.length === 0;
    for (const [field, name, kind] of controls) {
      const fallback = field === "legs" || (field === "ears" && draft.faceMarkings == null)
        ? draft.point ?? draft.fur
        : draft.fur;
      colorInput(colors, `ai-color-${field}`, name, faceColor(field, kind) ?? fallback, (value) => {
        if (field === "point") {
          draft.legs ??= draft.point ?? draft.fur;
          if (draft.faceMarkings == null) {
            draft.ears ??= draft.point ?? draft.fur;
            if (draft.blaze || draft.muzzle) draft.faceMask ??= draft.point;
          }
        }
        draft[field] = value;
        if (kind) {
          for (const item of draft.faceMarkings ?? []) {
            if (item.kind === kind) item.color = value;
          }
          const markingColor = markingSwatch.querySelector("input");
          if (markingColor && selectedMarking()?.kind === kind) markingColor.value = value;
        }
        markEdited();
      });
    }
  }

  function selectMarking() {
    const marking = selectedMarking();
    markingSwatch.replaceChildren();
    markingControls.hidden = !marking;
    if (!marking) return;
    baseline = marking.points.map((point) => [...point]);
    positionX.value = positionY.value = "0";
    size.value = "100";
    const id = part.value === "back" ? "ai-back-color" : "ai-marking-color";
    colorInput(markingSwatch, id, "Marking color", marking.color, (value) => {
      marking.color = value;
      markEdited();
    });
  }

  function refreshMarkings(index = 0) {
    const items = markings();
    addMarking.disabled = items.length >= maxMarkings;
    markingSelect.disabled = !items.length;
    markingSelect.replaceChildren(...items.map((item, i) =>
      new Option(markingLabels[item.kind] ?? String(i + 1), String(i)),
    ));
    if (!items.length) markingSelect.append(new Option("None", ""));
    else markingSelect.value = String(Math.min(index, items.length - 1));
    selectMarking();
  }

  function renderPart() {
    const back = part.value === "back";
    get("back-pattern-row").hidden = !back;
    get("marking-editor").hidden = !back && part.value !== "face";
    renderColors();
    if (back || part.value === "face") refreshMarkings();
  }

  function resetToOriginal() {
    draft = copy(original);
    reset.disabled = true;
    pattern.value = draft.backMarkings?.length ? "original" : "none";
    renderPart();
    redraw();
  }

  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      const next = button.dataset.catView;
      if (next === "back" && part.value !== "back") {
        part.value = "back";
        renderPart();
      }
      showView(next);
    });
  }
  part.addEventListener("change", () => {
    renderPart();
    if (part.value === "back") showView("back");
    else if (view === "back") showView("front");
  });
  pattern.addEventListener("change", () => {
    const previousColor = markings()[0]?.color ?? colorOf(draft.edge);
    const preset = backPatterns[pattern.value];
    draft.backMarkings = pattern.value === "original"
      ? copy(original.backMarkings ?? [])
      : preset ? [{ color: previousColor, points: copy(preset) }] : [];
    refreshMarkings();
    showView("back");
    markEdited();
  });
  markingSelect.addEventListener("change", selectMarking);
  addMarking.addEventListener("click", () => {
    const field = markingField();
    const items = draft[field] ??= [];
    if (items.length >= maxMarkings) return;
    const mark = { color: colorOf(draft.edge), points: copy(smallPatch) };
    if (field === "faceMarkings") mark.kind = "patch";
    items.push(mark);
    refreshMarkings(items.length - 1);
    markEdited();
  });
  get("marking-remove").addEventListener("click", () => {
    const items = markings();
    const index = Number(markingSelect.value);
    const marking = items[index];
    if (!marking) return;
    items.splice(index, 1);
    if (marking.kind && !items.some((item) => item.kind === marking.kind)) {
      if (marking.kind === "mask") draft.faceMask = null;
      if (marking.kind === "blaze") draft.blaze = false;
      if (marking.kind === "muzzle") draft.muzzle = null;
    }
    refreshMarkings(index);
    renderColors();
    markEdited();
  });
  for (const slider of [positionX, positionY, size]) {
    slider.addEventListener("input", () => {
      const marking = selectedMarking();
      if (!marking) return;
      marking.points = placePolygon(baseline, positionX.valueAsNumber / 100, positionY.valueAsNumber / 100, size.valueAsNumber / 100);
      markEdited();
    });
  }
  reset.addEventListener("click", resetToOriginal);
  get("discard").addEventListener("click", () => {
    draft = null;
    root.hidden = true;
    onDiscard();
  });
  save.addEventListener("click", async () => {
    if (!draft) return;
    const active = draft;
    const profile = copy(draft);
    const revision = editRevision;
    save.disabled = true;
    try {
      if (await onSave(profile, editing) && draft === active) {
        original = profile;
        reset.disabled = editRevision === revision;
      }
    } finally {
      save.disabled = false;
    }
  });
  new ResizeObserver(redraw).observe(canvas);

  return {
    show(profile, saved = false) {
      original = copy(profile);
      editing = saved;
      root.hidden = false;
      part.value = "face";
      save.textContent = saved ? "Save changes" : "Add cat";
      const name = get("result-name");
      name.translate = false;
      name.textContent = profile.name;
      const source = get("result-source");
      source.textContent = profile.source === "ai" ? "AI profile" : "Local profile";
      source.classList.toggle("is-ready", profile.source === "ai");
      view = "front";
      resetToOriginal();
      showView("front");
      root.scrollIntoView({ block: "start" });
    },
  };
}
