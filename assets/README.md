# Catz assets

## Audio

Catz sound effects. Keep the filenames stable so the desktop app and preview can load them.

| File | Purpose | Format |
| --- | --- | --- |
| `keyboard-mx-clear.wav` | MX Clear tactile keyboard sound | 44.1 kHz / 16-bit / mono / 0.12 s |
| `keyboard-mx-blue.wav` | MX Blue clicky keyboard sound | 44.1 kHz / 16-bit / mono / 0.12 s |
| `mouse-crisp.wav` | Crisp mouse click | 44.1 kHz / 16-bit / mono / 0.18 s |
| `mouse-g502.wav` | Logitech G502 mouse click | 44.1 kHz / 16-bit / mono / 0.18 s |
| `meow-handover.wav` | Meow during the handover duel | 44.1 kHz / 16-bit / mono / 3.0 s |
| `meow-permission.wav` | Short meow when Mac input setup is needed, trimmed from the handover recording | 44.1 kHz / 16-bit / mono / 0.87 s |

All WAV files were decoded and re-encoded as clean PCM with no RIFF INFO or source metadata.

## App icon

The packaged app icon comes from the same cat-head renderer as the running tray and taskbar icons. The master is `assets/icon-master.png`, a transparent 1024 × 1024 PNG of the default black cat.

To regenerate it, start `npm run dev` and open the local preview. Run this code in the preview's browser console and save the downloaded image over `assets/icon-master.png`.

```js
const { drawDesktopIcon } = await import("/src/pet-stage.js");
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 1024;
drawDesktopIcon(canvas);
const download = document.createElement("a");
download.href = canvas.toDataURL("image/png");
download.download = "icon-master.png";
download.click();
```

Run `npm run tauri -- icon assets/icon-master.png` from the repository root to regenerate `src-tauri/icons`. The Windows executable embeds `icon.ico`, and the tray uses the generated `32x32.png` at startup.
