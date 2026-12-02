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
