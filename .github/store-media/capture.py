import ctypes
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import time
import zipfile

from PIL import Image, ImageDraw, ImageGrab
import pywintypes
import win32api
import win32con
import win32gui
import win32process


DIGEST = "ff1ff8f46ba5a4a4db54a2ba80b7da1973894c2ac1c68fb54ea3575f1b0d19fd"
REVISION = "df39ac3606e167301a8fd42bd1ccd835acd1f294"


def configure_display():
    ctypes.windll.user32.SetProcessDPIAware()
    options = {}
    index = 0
    while True:
        try:
            mode = win32api.EnumDisplaySettings(None, index)
        except pywintypes.error:
            break
        options.setdefault((mode.PelsWidth, mode.PelsHeight), mode)
        index += 1

    for dimensions in [(1920, 1080), (1600, 900), (1440, 900), (1366, 768)]:
        if dimensions in options:
            if win32api.ChangeDisplaySettings(options[dimensions], 0) == 0:
                time.sleep(1)
                break

    current = win32api.EnumDisplaySettings(None, win32con.ENUM_CURRENT_SETTINGS)
    return current.PelsWidth, current.PelsHeight


def prepare_desktop(width, height, path):
    # A plain CI wallpaper leaves the overlay and the native shell visible.
    backdrop = Image.new("RGB", (width, height))
    draw = ImageDraw.Draw(backdrop)
    for y in range(height):
        ratio = y / max(height - 1, 1)
        rgb = tuple(round(a + (b - a) * ratio) for a, b in zip((223, 232, 218), (237, 224, 202)))
        draw.line((0, y, width, y), fill=rgb)
    backdrop.save(path)
    if not ctypes.windll.user32.SystemParametersInfoW(
        20, 0, ctypes.c_wchar_p(str(path)), 3
    ):
        print("Windows did not accept the capture wallpaper", flush=True)

    def hide_icon_view(handle, _):
        if win32gui.GetClassName(handle) in ("CASCADIA_HOSTING_WINDOW_CLASS", "ConsoleWindowClass"):
            win32gui.ShowWindow(handle, win32con.SW_MINIMIZE)
        folder = win32gui.FindWindowEx(handle, 0, "SHELLDLL_DefView", None)
        if folder:
            icons = win32gui.FindWindowEx(folder, 0, "SysListView32", None)
            if icons:
                win32gui.ShowWindow(icons, win32con.SW_HIDE)

    win32gui.EnumWindows(hide_icon_view, None)


def wait_for_window(process, is_settings):
    for _ in range(50):
        windows = []

        def collect(handle, _):
            if win32process.GetWindowThreadProcessId(handle)[1] != process.pid:
                return
            if not win32gui.IsWindowVisible(handle):
                return
            title = win32gui.GetWindowText(handle)
            if title and ((title != "Catz") == is_settings):
                windows.append(handle)

        win32gui.EnumWindows(collect, None)
        if windows:
            return windows[0]
        if process.poll() is not None:
            break
        time.sleep(0.24)
    for filename in ["catz-panic.log", "catz-startup-error.log"]:
        error_log = Path(os.environ["TEMP"]) / filename
        if error_log.exists():
            print(error_log.read_text(encoding="utf-8", errors="replace")[:2000])
    raise RuntimeError(f"Couldn't find Catz {'Settings' if is_settings else 'desktop'} window")


def move_window(handle, left, top):
    win32gui.SetWindowPos(
        handle, 0, left, top, 0, 0,
        win32con.SWP_NOSIZE | win32con.SWP_NOZORDER | win32con.SWP_NOACTIVATE,
    )


def click_panel(panel, x_fraction, y_fraction):
    left, top, right, bottom = win32gui.GetWindowRect(panel)
    win32api.SetCursorPos((int(left + x_fraction * (right - left)), int(top + y_fraction * (bottom - top))))
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)


def tap_key(key):
    win32api.keybd_event(key, 0, 0, 0)
    win32api.keybd_event(key, 0, win32con.KEYEVENTF_KEYUP, 0)


def grab(box):
    return ImageGrab.grab(bbox=box, include_layered_windows=True).convert("RGB")


def record(folder, seconds, action, box):
    folder.mkdir()
    count = 0
    started = time.perf_counter()
    while (elapsed := time.perf_counter() - started) < seconds:
        action(elapsed)
        grab(box).save(folder / f"{count:04d}.jpg", quality=82, subsampling="4:2:0")
        count += 1
        time.sleep(max(0, started + count / 20 - time.perf_counter()))
    elapsed = time.perf_counter() - started
    print(f"{folder.name}: {count} frames in {elapsed:.2f}s", flush=True)
    return {"frames": count, "seconds": elapsed}


def main(package, output):
    output.mkdir(parents=True, exist_ok=True)
    if hashlib.sha256(package.read_bytes()).hexdigest() != DIGEST:
        raise RuntimeError("Unexpected Catz submission package")

    width, height = configure_display()
    print(f"Windows display: {width}×{height}", flush=True)
    prepare_desktop(width, height, output.parent / "capture-wallpaper.bmp")
    # Crop the edges of the CI monitor while preserving the native app pixels.
    inset_x, inset_y = (width - 1600) // 2, (height - 900) // 2
    box = (inset_x, inset_y - 24, width - inset_x, height - inset_y - 24) if width >= 1920 and height >= 1080 else None

    binary = output.parent / "catz.exe"
    with zipfile.ZipFile(package) as archive:
        binary.write_bytes(archive.read("catz.exe"))
    settings_dir = Path(os.environ["APPDATA"]) / "com.miraclove.catz"
    settings_dir.mkdir(parents=True, exist_ok=True)
    settings_path = settings_dir / "settings.json"
    settings = {
        "settings": {
            "language": "en",
            "scale": 1.4,
            "breed": "black",
            "showKeyLabels": False,
            "showKeyBubbles": False,
        },
        "window": {"x": width // 2 - 282, "y": height // 2 - 215},
    }
    settings_path.write_text(json.dumps(settings), encoding="utf-8")
    process = subprocess.Popen([str(binary)])
    try:
        pet = wait_for_window(process, is_settings=False)
        win32api.SetCursorPos((width // 2 + 50, height // 2))
        time.sleep(2)
        grab(box).save(output / "01-desktop.png")

        def move_pointer(elapsed):
            x = int(width / 2 + width * 0.24 * math.sin(elapsed * 1.8))
            y = int(height / 2 + height * 0.14 * math.cos(elapsed * 2.1))
            win32api.SetCursorPos((x, y))

        scenes = {"pointer": record(output / "pointer", 5, move_pointer, box)}
        subprocess.Popen([str(binary)])
        panel = wait_for_window(process, is_settings=True)
        time.sleep(0.5)
        move_window(pet, max(0, width // 4 - 240), height // 2 - 215)
        left, top, right, bottom = win32gui.GetWindowRect(panel)
        panel_width = right - left
        panel_height = bottom - top
        move_window(panel, int(width * 0.46), (height - panel_height) // 2)
        time.sleep(1.2)
        print(f"Catz settings window: {win32gui.GetWindowRect(panel)}", flush=True)
        grab(box).save(output / "03-settings-en.png")

        selected = False

        def choose_ragdoll(elapsed):
            nonlocal selected
            if elapsed > 0.55 and not selected:
                click_panel(panel, 0.83, 0.29)
                time.sleep(0.16)
                tap_key(win32con.VK_END)
                tap_key(win32con.VK_RETURN)
                selected = True

        scenes["handover"] = record(output / "handover", 5, choose_ragdoll, box)
        actual_breed = json.loads(settings_path.read_text(encoding="utf-8"))["settings"]["breed"]
        print(f"Breed selected through Settings: {actual_breed}", flush=True)
        if actual_breed != "ragdoll":
            raise RuntimeError("The Catz breed picker did not set Ragdoll")

        click_panel(panel, 0.12, 0.22)
        time.sleep(0.6)
        grab(box).save(output / "04-input-sync-en.png")
        win32gui.ShowWindow(panel, win32con.SW_HIDE)
        move_window(pet, width // 2 - 282, height // 2 - 215)
        time.sleep(2)
        grab(box).save(output / "02-ragdoll.png")

        last_key = -1

        def type_keys(elapsed):
            nonlocal last_key
            win32api.SetCursorPos((width // 2 + 40, height // 2 + 54))
            tick = int(elapsed * 5)
            if tick != last_key:
                key = ord("CATZ"[tick % 4])
                tap_key(key)
                last_key = tick

        scenes["typing"] = record(output / "typing", 5, type_keys, box)
        (output / "capture.json").write_text(json.dumps({
            "source": "catz.exe from the Catz Microsoft Store MSIX",
            "msix_sha256": DIGEST,
            "revision": REVISION,
            "display": [width, height],
            "capture_box": box,
            "scenes": scenes,
        }, indent=2), encoding="utf-8")
    finally:
        process.terminate()
        process.wait(timeout=10)


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
