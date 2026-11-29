# Catz UI rules

## Desktop icons

- The system tray, Windows taskbar button and native window icons use the same portrait of the cat currently on the desktop. Render the head from the active cat's coat and facial features.
- Set the portrait when the app loads, when a new cat takes over and when the active cat's face changes. An animated handover updates all running icons together when the incoming cat takes over. Reopened Settings shows the latest portrait.
- Use the default black-cat head from `drawDesktopIcon` for packaged icons, including the `catz.exe` resource, installer, launch shortcuts and startup fallback. Regenerate them together from `assets/icon-master.png` using the procedure in [assets/README.md](assets/README.md).
- Verify icon changes with a built-in cat and a customized cat. On Windows, check the actual taskbar button and the tray in addition to the rendered portrait.
- After updating the packaged portrait, build `catz.exe` and verify the file icon in Explorer or extract the icon from the built executable.

## Language

- Apply a language change live to all Catz-owned text, including Settings, the preview, Canvas input bubbles, notifications, accessibility labels and native menus. A bubble or notification already on screen follows the new language.
- Use the shared frontend catalog for DOM and Canvas text and the native label catalog for system surfaces. Add or update every supported locale when changing a label. Keep user-entered names, model IDs and commands as supplied.
- Verify switching out of English and back with Settings already open. Include mouse clicks, scrolling and an existing notification in the check.
