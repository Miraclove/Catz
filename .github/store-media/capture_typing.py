import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import zipfile

import win32api
import win32con

from capture import DIGEST, REVISION, configure_display, grab, prepare_desktop, wait_for_window


def record_input(folder, box, kind, hits, seconds):
    folder.mkdir()
    planned = sorted(
        (at + delay, value, down)
        for at, value, hold in hits
        for delay, down in [(0, True), (hold, False)]
    )
    pending = iter(planned)
    event = next(pending, None)
    frame_times = []
    applied = []
    started = time.perf_counter()
    while (elapsed := time.perf_counter() - started) < seconds:
        while event and event[0] <= elapsed:
            _, value, down = event
            if kind == "key":
                virtual_key = ord(value)
                scan_code = win32api.MapVirtualKey(virtual_key, 0)
                flags = 0 if down else win32con.KEYEVENTF_KEYUP
                win32api.keybd_event(virtual_key, scan_code, flags, 0)
            else:
                flags = win32con.MOUSEEVENTF_LEFTDOWN if down else win32con.MOUSEEVENTF_LEFTUP
                win32api.mouse_event(flags, 0, 0, 0, 0)
            applied.append({"time": time.perf_counter() - started, "input": value, "down": down})
            event = next(pending, None)
        frame_times.append(time.perf_counter() - started)
        grab(box).save(folder / f"{len(frame_times) - 1:04d}.jpg", quality=92, subsampling="4:2:0")
        time.sleep(max(0, started + len(frame_times) / 30 - time.perf_counter()))
    if len(applied) != len(planned):
        raise RuntimeError(f"Input schedule ended before its last event in {folder.name}")
    print(f"{folder.name}: {len(frame_times)} frames, {len(hits)} {kind} presses", flush=True)
    return {"seconds": time.perf_counter() - started, "frames": frame_times, "events": applied, "kind": kind}


def start_cat(binary, profile, width, height, breed):
    settings = {
        "settings": {
            "language": "en",
            "breed": breed,
            "scale": 1.4,
            "keyboardSound": True,
            "keyboardTone": "mx-blue",
            "mouseSound": True,
            "mouseTone": "crisp",
            "showKeyLabels": True,
            "showKeyBubbles": True,
        },
        "window": {"x": width // 2 - 282, "y": height // 2 - 215},
    }
    profile.write_text(json.dumps(settings), encoding="utf-8")
    process = subprocess.Popen([str(binary)])
    wait_for_window(process, "Catz")
    win32api.SetCursorPos((width // 2 + 44, height // 2 + 18))
    time.sleep(2.6)
    return process


def main(package, output):
    output.mkdir(parents=True, exist_ok=True)
    if hashlib.sha256(package.read_bytes()).hexdigest() != DIGEST:
        raise RuntimeError("Unexpected Catz submission package")
    width, height = configure_display()
    prepare_desktop(width, height, output.parent / "capture-wallpaper.bmp")
    x = width // 2 - 488
    y = height // 2 - 308
    box = (x, y, x + 960, y + 540)
    binary = output.parent / "catz.exe"
    with zipfile.ZipFile(package) as archive:
        binary.write_bytes(archive.read("catz.exe"))
    settings_dir = Path(os.environ["APPDATA"]) / "com.miraclove.catz"
    settings_dir.mkdir(parents=True, exist_ok=True)
    profile = settings_dir / "settings.json"

    black_keys = [
        (0.08, "F", 0.16), (0.39, "J", 0.16), (0.69, "D", 0.14), (0.95, "K", 0.14),
        (1.22, "A", 0.15), (1.57, "L", 0.14), (1.85, "S", 0.15), (2.11, "J", 0.14),
        (2.58, "F", 0.18), (2.93, "K", 0.16), (3.29, "C", 0.15), (3.61, "N", 0.18),
        (3.95, "S", 0.15), (4.24, "J", 0.15), (4.58, "A", 0.20), (4.95, "L", 0.19),
    ]
    ragdoll_keys = [
        (0.10, "S", 0.16), (0.39, "K", 0.16), (0.73, "F", 0.14), (1.06, "J", 0.15),
        (1.40, "D", 0.18), (1.76, "L", 0.17), (2.11, "A", 0.20), (2.49, "K", 0.15),
        (2.83, "C", 0.14), (3.14, "M", 0.18), (3.49, "F", 0.19), (3.84, "J", 0.20),
    ]
    scenes = {}
    for breed, keys, duration in [("black", black_keys, 5.45), ("ragdoll", ragdoll_keys, 4.30)]:
        process = start_cat(binary, profile, width, height, breed)
        try:
            name = f"{breed}-typing"
            scenes[name] = record_input(output / name, box, "key", keys, duration)
            if breed == "ragdoll":
                win32api.SetCursorPos((width * 3 // 4, height // 3))
                time.sleep(0.65)
                clicks = [(0.23, "Left click", 0.2), (0.95, "Left click", 0.16),
                          (1.56, "Left click", 0.20), (2.31, "Left click", 0.18)]
                scenes["mouse-clicks"] = record_input(output / "mouse-clicks", box, "mouse", clicks, 2.93)
        finally:
            process.terminate()
            process.wait(timeout=10)
        time.sleep(0.5)

    (output / "typing-capture.json").write_text(json.dumps({
        "revision": REVISION,
        "msix_sha256": DIGEST,
        "display": [width, height],
        "box": box,
        "scenes": scenes,
    }, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
