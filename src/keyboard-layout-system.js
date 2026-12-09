const REFRESH_MS = 2_000;
const subscribers = new Set();
let currentSnapshot;
let currentSignature;
let stopObservation;

function publish(snapshot) {
  const next = snapshot?.labels && Object.keys(snapshot.labels).length ? snapshot : null;
  const signature = next ? JSON.stringify([
    next.source,
    next.form,
    Object.entries(next.labels).sort(),
    [...(next.deadKeys ?? [])].sort(),
  ]) : null;
  if (signature === currentSignature) return;
  currentSignature = signature;
  currentSnapshot = next;
  for (const subscriber of subscribers) subscriber(next);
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
  const read = invoke ? () => invoke("get_keyboard_layout")
    : typeof keyboard?.getLayoutMap === "function" ? () => readBrowserLayout(keyboard)
    : null;
  let stopped = false;
  let revision = 0;
  let queued = false;
  let pending = false;
  let unlisten;
  let timer;

  function refresh() {
    if (queued || stopped || document.hidden) return;
    queued = true;
    const requested = ++revision;
    queueMicrotask(async () => {
      queued = false;
      if (stopped || requested !== revision) return;
      pending = true;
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

  function startPolling() {
    if (!read) return;
    timer = setInterval(() => {
      if (!pending && document.hasFocus()) refresh();
    }, REFRESH_MS);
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
    if (!unlisten) startPolling();
    refresh();
  }

  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  keyboard?.addEventListener?.("layoutchange", refresh);
  if (invoke && listen) {
    void listenForNativeLayout();
  } else {
    startPolling();
    refresh();
  }

  return () => {
    stopped = true;
    clearInterval(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
    keyboard?.removeEventListener?.("layoutchange", refresh);
    void detach(unlisten);
  };
}

export function watchSystemKeyboardLayout(onChange, options = {}) {
  const subscriber = (snapshot) => onChange(snapshot);
  subscribers.add(subscriber);
  if (!stopObservation) stopObservation = observe(options);
  if (currentSnapshot !== undefined) subscriber(currentSnapshot);
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0 && stopObservation) {
      stopObservation();
      stopObservation = undefined;
    }
  };
}
