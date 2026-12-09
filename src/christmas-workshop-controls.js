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
