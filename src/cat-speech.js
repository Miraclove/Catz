import { setLocalizedText } from "./i18n.js";

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
const meowLeadIn = 940;
const entranceTime = 460;
const readingTime = 8000;
const exitTime = 490;
const minCardWidth = 126;
const maxCardWidth = 228;

function meowAmount(elapsed, start, open, hold, end) {
  const ease = (from, to) => {
    const u = clamp((elapsed - from) / (to - from), 0, 1);
    return u * u * (3 - 2 * u);
  };
  return ease(start, open) * (1 - ease(hold, end));
}

export function createCatSpeech(layer, { stage, scene, canSpeak, head, quiet, onChange, onPermissionSetup, onPermissionCall }) {
  const queue = [];
  const permissionNotice = {};
  let current;
  let viewport;
  let permissionNeeded = false;
  let permissionDismissed = false;
  let permissionCalled = false;

  function layout(refreshCard = true) {
    if (!current) return;
    const { frame, notice } = current;
    const screen = viewport ?? notice.viewport ?? {};
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const sx = w / scene.width;
    const sy = h / scene.height;
    current.bounds = {
      sx, sy,
      left: Math.max(0, (screen.left ?? 0) * sx) + 10,
      right: Math.min(w, (screen.right ?? scene.width) * sx) - 10,
      top: Math.max(0, (screen.top ?? 0) * sy) + 9,
      bottom: Math.min(h, (screen.bottom ?? scene.height) * sy) - 9,
    };
    if (refreshCard) {
      frame.toggleAttribute("data-quiet", quiet());
      current.height = 0;
    }
    return follow(current.pose);
  }

  function setWidth(width) {
    if (current.width === width && current.height) return;
    const { frame, card } = current;
    if (current.width !== width) frame.style.width = `${width}px`;
    current.width = width;
    current.height = card.offsetHeight;
    current.buttonBoxes = Array.from(card.querySelectorAll("button"), (button) => ({
      x: button.offsetLeft + card.clientLeft, y: button.offsetTop + card.clientTop,
      width: button.offsetWidth, height: button.offsetHeight,
    }));
  }

  function follow(pose) {
    if (!current) return false;
    const { frame, bounds: { sx, sy, left, right, top, bottom } } = current;
    if (!sx || !sy) return false;
    current.pose = pose;
    const previousWidth = current.width;
    const face = head(pose);
    const mouthX = face.x * sx;
    const mouthY = face.y * sy;
    const gap = 18;
    const catLeft = face.left * sx - gap;
    const catRight = face.right * sx + gap;
    const room = { left: catLeft - left, right: right - catRight };
    const preferred = room.right >= maxCardWidth || room.right >= room.left ? "right" : "left";
    let side = current.side;
    const sticky = (side === "left" || side === "right") && room[side] >= current.width;
    if (!sticky) side = preferred;
    let x, y;
    if (room[side] >= minCardWidth) {
      // Reserve room for the next movement so a long title does not rewrap on every frame.
      const width = sticky ? current.width : clamp(Math.floor(room[side] - 10), minCardWidth, maxCardWidth);
      setWidth(width);
      x = side === "right" ? catRight : catLeft - width;
      y = clamp(mouthY - current.height * .74, top, bottom - current.height);
    } else {
      setWidth(clamp(Math.floor(right - left), 1, maxCardWidth));
      const crown = face.top * sy - gap;
      const chin = face.bottom * sy + gap;
      const above = crown - top, below = bottom - chin;
      if (!((current.side === "above" && above >= current.height)
          || (current.side === "below" && below >= current.height))) {
        side = above >= current.height || above >= below ? "above" : "below";
      } else side = current.side;
      x = clamp(mouthX - current.width / 2, left, right - current.width);
      y = side === "above" ? crown - current.height : chin;
    }

    const moved = Math.round(current.x) !== Math.round(x) || Math.round(current.y) !== Math.round(y)
      || current.side !== side || previousWidth !== current.width;
    if (current.side !== side) frame.dataset.side = side;
    if (current.x !== x || current.y !== y) frame.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    current.x = x;
    current.y = y;
    current.side = side;
    const tailY = Math.round(clamp(mouthY - y, 22, current.height - 15));
    const tailX = Math.round(clamp(mouthX - x, 22, current.width - 22));
    if (current.tailY !== tailY) frame.style.setProperty("--speech-tail-y", `${tailY}px`);
    if (current.tailX !== tailX) frame.style.setProperty("--speech-tail-x", `${tailX}px`);
    current.tailY = tailY;
    current.tailX = tailX;
    return moved && frame.dataset.phase === "visible";
  }

  function setViewport(next) {
    viewport = next;
    if (layout(false)) onChange();
  }

  function buttonRegions() {
    if (current?.frame.dataset.phase !== "visible") return [];
    const { x, y, buttonBoxes, bounds: { sx, sy } } = current;
    if (!buttonBoxes || !sx || !sy) return [];
    return buttonBoxes.map((box) => ({
      x: Math.round((x + box.x) / sx), y: Math.round((y + box.y) / sy),
      width: box.width / sx, height: box.height / sy, kind: "rect",
      recovery: current.notice === permissionNotice,
    }));
  }

  function clear() {
    if (!current) return;
    current.frame.remove();
    current = undefined;
    onChange();
  }

  function reveal(now) {
    current.dismissAt = current.notice === permissionNotice ? Infinity : now + readingTime + (quiet() ? 0 : entranceTime);
    current.frame.dataset.phase = "visible";
    current.card.inert = false;
    current.card.removeAttribute("aria-hidden");
    onChange();
  }

  function dismiss(now = performance.now()) {
    if (!current || current.closedAt != null) return;
    if (current.notice === permissionNotice) permissionDismissed = true;
    if (quiet()) {
      clear();
      resume(now);
      return;
    }
    current.closedAt = now;
    current.frame.dataset.phase = "closing";
    current.card.inert = true;
    current.card.setAttribute("aria-hidden", "true");
    onChange();
  }

  function resume(now = performance.now()) {
    if (current || !canSpeak()) return;
    const notice = queue.shift() ?? (permissionNeeded && !permissionDismissed ? permissionNotice : null);
    if (!notice) return;
    const isPermission = notice === permissionNotice;
    const firstPermissionCall = isPermission && !permissionCalled;
    const frame = document.createElement("div");
    frame.className = "cat-speech-frame";
    frame.dataset.phase = "calling";
    frame.style.setProperty("--speech-entrance", `${entranceTime}ms`);
    frame.style.setProperty("--speech-exit", `${exitTime}ms`);
    frame.innerHTML = `
      <article class="cat-speech" inert aria-hidden="true">
        <span class="cat-speech-tail" aria-hidden="true"></span>
        <div class="cat-speech-heading">
          <span class="cat-speech-source"></span>
          <button type="button" class="pet-notification-close" aria-label="Dismiss notification" data-speech-close>×</button>
        </div>
        <p class="cat-speech-title" dir="auto" hidden></p>
        <p class="cat-speech-line"></p>
      </article>
      <div class="cat-speech-chirps" aria-hidden="true"><span></span><span></span></div>`;
    const card = frame.querySelector(".cat-speech");
    setLocalizedText(card.querySelector(".cat-speech-source"), isPermission ? "Input Monitoring" : "Codex task");
    setLocalizedText(card.querySelector(".cat-speech-line"), isPermission ? "Meow… I can’t follow your typing yet." : "Meow, done!");
    for (const chirp of frame.querySelectorAll(".cat-speech-chirps span")) setLocalizedText(chirp, "Meow");

    const title = card.querySelector(".cat-speech-title");
    const message = typeof notice.message === "string" ? notice.message.trim() : "";
    if (typeof notice.sessionTitle === "string" && notice.sessionTitle.trim()) {
      title.translate = false;
      title.textContent = notice.sessionTitle;
    } else if (message === "Test notification") {
      setLocalizedText(title, message);
    } else if (message && message !== "Task finished") {
      title.translate = false;
      title.textContent = message;
    } else if (typeof notice.sessionId === "string" && notice.sessionId) {
      setLocalizedText(title, "Session {id}", { id: notice.sessionId.slice(-8) });
    }
    title.hidden = !title.textContent;

    const close = card.querySelector("[data-speech-close]");
    close.addEventListener("click", () => dismiss());
    if (isPermission) {
      const action = document.createElement("button");
      action.type = "button";
      action.className = "primary-button cat-speech-action";
      setLocalizedText(action, "Set up Input Monitoring");
      action.addEventListener("click", async () => {
        action.disabled = true;
        try {
          await onPermissionSetup();
        } finally {
          action.disabled = false;
        }
      });
      card.append(action);
      permissionCalled = true;
    }
    current = { frame, card, notice, startedAt: now };
    layer.append(frame);
    layout();
    if (quiet() || (isPermission && !firstPermissionCall)) reveal(now);
    else if (firstPermissionCall) onPermissionCall();
  }

  function update(now) {
    if (!canSpeak()) return 0;
    if (!current) resume(now);
    if (!current) return 0;
    if (current.closedAt != null) {
      if (quiet() || now - current.closedAt >= exitTime) {
        clear();
        resume(now);
      }
      return 0;
    }
    if (current.dismissAt != null) {
      if (now >= current.dismissAt) dismiss(now);
      return 0;
    }
    const elapsed = now - current.startedAt;
    if (quiet() || elapsed >= meowLeadIn) {
      reveal(now);
      return 0;
    }
    return meowAmount(elapsed, 30, 115, 215, 360) + .88 * meowAmount(elapsed, 404, 524, 642, 817);
  }

  function suspend() {
    if (current && current.notice !== permissionNotice && current.closedAt == null) queue.unshift(current.notice);
    clear();
  }

  function enqueue(notice) {
    const matches = (item) => notice.taskId && item?.taskId === notice.taskId;
    if (matches(current?.notice) || queue.some(matches)) return;
    queue.push(notice);
    if (current?.notice === permissionNotice) clear();
    resume();
  }

  function setPermissionNeeded(needed) {
    if (permissionNeeded === needed) return;
    permissionNeeded = needed;
    if (!needed) {
      permissionDismissed = false;
      if (current?.notice === permissionNotice) clear();
    }
    resume();
  }

  const speaking = () => current?.frame.dataset.phase === "calling" && !quiet();
  const callingForPermission = () => current?.notice === permissionNotice && speaking();
  return { enqueue, layout, follow, setViewport, buttonRegions, resume, update, suspend, speaking, setPermissionNeeded, callingForPermission };
}
