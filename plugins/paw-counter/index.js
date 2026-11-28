// Paw Counter — a minimal Catz plugin.
// Copy this folder to the Catz plugins directory, enable it in Settings → Plugins,
// then press keys. Every 20 new key presses the cat announces the count.
export async function activate(ctx) {
  let count = 0;
  let previous = 0;

  const remove = ctx.on("pet:frame", ({ input, settings }) => {
    if (!input || settings?.privacyMode || settings?.paused) return;
    const pressed = Array.isArray(input.pressed) ? input.pressed.length : 0;
    if (pressed > previous) {
      count += pressed - previous;
      if (count % 20 === 0) {
        ctx.ui.notify(`Paw count ${count}`, {
          source: "Paw Counter",
          status: "done",
        });
      }
    }
    previous = pressed;
  });

  ctx.effect(remove);
}
