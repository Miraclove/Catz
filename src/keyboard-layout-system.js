const IDLE_REFRESH_MS = 2_000;
const ACTIVE_REFRESH_MS = 250;
const subscribers = new Set();
let currentSnapshot;
let stopObservation;

function sameLayout(previous, next) {
  if (previous === next) return true;
  if (!previous || !next || previous.source !== next.source || previous.form !== next.form) return false;
  const codes = Object.keys(next.labels);
  if (codes.length !== Object.keys(previous.labels).length
    || codes.some((code) => next.labels[code] !== previous.labels[code])) return false;
  const deadKeys = next.deadKeys ?? [];
  const previousDeadKeys = previous.deadKeys ?? [];
  return deadKeys.length === previousDeadKeys.length && deadKeys.every((code) => previousDeadKeys.includes(code));
}

function publish(snapshot) {
  const next = snapshot?.labels && Object.keys(snapshot.labels).length ? snapshot : null;
  if (sameLayout(currentSnapshot, next)) return;
  currentSnapshot = next;
  for (const { onChange } of subscribers) onChange(next);
}

async function readBrowserLayout(keyboard) {
  const map = await keyboard.getLayoutMap();
  if (!map?.size) return null;
  return {
    source: "browser",
    form: null,
    labels: Object.fromEntries(map),
    deadKeys: [],
  };
}

async function detach(unlisten) {
  try {
    await unlisten?.();
  } catch {
    // The native window can close before the listener is removed.
  }
}

function observe({ invoke, listen }) {
  const keyboard = invoke ? null : navigator.keyboard;
  let read;
  if (invoke) read = () => invoke("get_keyboard_layout");
  else if (typeof keyboard?.getLayoutMap === "function") read = () => readBrowserLayout(keyboard);
  let stopped = false;
  let revision = 0;
  let queued = false;
  let pending = false;
  let lastRead = -Infinity;
  let unlisten;
  let timer;
  let shouldPoll = false;

  function refresh() {
    if (queued || stopped || document.hidden) return;
    queued = true;
    const requested = ++revision;
    queueMicrotask(async () => {
      queued = false;
      if (stopped || requested !== revision || document.hidden) return;
      pending = true;
      lastRead = performance.now();
      let next = null;
      try {
        if (read) next = await read();
      } catch {
        // A blocked layout map may become available when the page regains focus.
      }
      if (stopped || requested !== revision) return;
      pending = false;
      publish(next);
    });
  }

  function poll() {
    if (pending || document.hidden || !document.hasFocus()) return;
    const active = keyboard && Array.from(subscribers).some(({ isForegroundActive }) => isForegroundActive?.());
    if (active || performance.now() - lastRead >= IDLE_REFRESH_MS) refresh();
  }

  function stopPolling() {
    clearInterval(timer);
    timer = undefined;
  }

  function syncPolling() {
    if (!shouldPoll || !read || stopped || document.hidden || !document.hasFocus()) {
      stopPolling();
    } else if (timer === undefined) {
      timer = setInterval(poll, keyboard ? ACTIVE_REFRESH_MS : IDLE_REFRESH_MS);
    }
  }

  function onForegroundChange() {
    syncPolling();
    refresh();
  }

  function onBrowserLayoutChange() {
    if (document.hasFocus()) refresh();
  }

  async function listenForNativeLayout() {
    try {
      const cleanup = await listen("keyboard-layout", ({ payload }) => {
        if (stopped) return;
        // A reply to an earlier query must never replace a newer broadcast.
        revision++;
        pending = false;
        publish(payload);
      });
      if (stopped) {
        await detach(cleanup);
        return;
      }
      unlisten = cleanup;
    } catch {
      // Initial reads and focus refreshes also work without native events.
    }
    if (stopped) return;
    shouldPoll = !unlisten;
    onForegroundChange();
  }

  window.addEventListener("focus", onForegroundChange);
  window.addEventListener("blur", stopPolling);
  document.addEventListener("visibilitychange", onForegroundChange);
  keyboard?.addEventListener?.("layoutchange", onBrowserLayoutChange);
  if (invoke && listen) {
    void listenForNativeLayout();
  } else {
    shouldPoll = true;
    onForegroundChange();
  }

  return () => {
    stopped = true;
    stopPolling();
    window.removeEventListener("focus", onForegroundChange);
    window.removeEventListener("blur", stopPolling);
    document.removeEventListener("visibilitychange", onForegroundChange);
    keyboard?.removeEventListener?.("layoutchange", onBrowserLayoutChange);
    void detach(unlisten);
  };
}

export function watchSystemKeyboardLayout(onChange, options = {}) {
  const subscriber = { onChange, isForegroundActive: options.isForegroundActive };
  subscribers.add(subscriber);
  if (!stopObservation) stopObservation = observe(options);
  if (currentSnapshot !== undefined) onChange(currentSnapshot);
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0 && stopObservation) {
      stopObservation();
      stopObservation = undefined;
    }
  };
}
