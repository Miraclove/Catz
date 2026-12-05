export function createNativeCanvasPresenter(context, invoke) {
  let inFlight = false;

  return async function presentFrame() {
    if (inFlight) return;
    inFlight = true;
    try {
      const { width, height } = context.canvas;
      const { data } = context.getImageData(0, 0, width, height);
      await invoke("present_native_canvas", data.buffer, {
        headers: {
          "x-catz-frame-width": String(width),
          "x-catz-frame-height": String(height),
        },
      });
    } catch (error) {
      console.error("Could not present the desktop frame", error);
    } finally {
      inFlight = false;
    }
  };
}

export function overlayRegion(element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  if (!width || !height) return null;

  const style = getComputedStyle(element);
  if (style.visibility === "hidden" || style.opacity === "0") return null;

  return {
    x, y, width, height,
    radius: Number.parseFloat(style.borderTopLeftRadius) || 0,
  };
}
