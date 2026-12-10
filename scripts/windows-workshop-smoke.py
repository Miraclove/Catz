"""Exercise the desktop workshop with Windows UI Automation and native input."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from PIL import Image, ImageGrab
from pywinauto import Desktop, keyboard, mouse
from pywinauto.uia_defines import NoPatternInterfaceError
import win32api
import win32con
import win32gui
import win32process


def wait_until(attempt, description, timeout=20):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if result := attempt():
            return result
        time.sleep(0.12)
    raise RuntimeError(f"Timed out waiting for {description}")


def window_for(pid, predicate):
    matches = []

    def collect(handle, _):
        if win32gui.IsWindowVisible(handle) and win32process.GetWindowThreadProcessId(handle)[1] == pid:
            if predicate(handle):
                matches.append(handle)

    win32gui.EnumWindows(collect, None)
    return matches[0] if matches else None


def control(view, name, kinds=(), timeout=14):
    names = (name,) if isinstance(name, str) else name

    def find():
        for item in view.descendants():
            info = item.element_info
            if (info.name in names or info.automation_id in names) and (not kinds or info.control_type in kinds):
                return item
        return None

    return wait_until(find, repr(name), timeout)


def click(item):
    try:
        item.iface_scroll_item.ScrollIntoView()
    except NoPatternInterfaceError:
        pass
    item.set_focus()
    item.click_input()


def screenshot(handle, destination):
    ImageGrab.grab(bbox=win32gui.GetWindowRect(handle), include_layered_windows=True).save(destination)


def save_native_dialog(pid, destination, evidence):
    dialog = wait_until(lambda: window_for(pid, lambda win: win32gui.GetClassName(win) == "#32770"), "the Windows Save dialog")
    title = win32gui.GetWindowText(dialog)
    assert title == "保存圣诞贺卡", title
    fields = []

    def collect(handle, _):
        if win32gui.IsWindowVisible(handle) and win32gui.GetClassName(handle) == "Edit":
            if win32gui.GetDlgCtrlID(handle) == 1001:
                fields.append(handle)

    def find_file_name():
        fields.clear()
        win32gui.EnumChildWindows(dialog, collect, None)
        return fields[0] if len(fields) == 1 else None

    file_name = wait_until(find_file_name, "the native file name field")
    edit = Desktop(backend="win32").window(handle=file_name).wrapper_object()
    edit.set_focus()
    keyboard.send_keys("^a")
    keyboard.send_keys(str(destination), with_spaces=True)
    assert edit.window_text() == str(destination), "The Windows file name field did not accept the requested path"
    screenshot(dialog, evidence / "04-windows-save-dialog.png")
    keyboard.send_keys("{ENTER}")
    wait_until(destination.is_file, "the exported PNG")
    with Image.open(destination) as card:
        assert card.format == "PNG" and card.size == (1200, 800), (card.format, card.size)
        card.verify()


def verify_workshop(process, binary, desktop, evidence):
    pet_handle = wait_until(lambda: window_for(process.pid, lambda win: win32gui.GetWindowText(win) == "Catz"), "the native desktop pet")
    pet = desktop.window(handle=pet_handle).wrapper_object()
    subprocess.Popen([str(binary)])
    panel_handle = wait_until(lambda: window_for(process.pid, lambda win: win32gui.GetWindowText(win) == "Catz Settings"), "native Settings")
    panel = desktop.window(handle=panel_handle).wrapper_object()
    trace = evidence / "native-controls.txt"
    try:
        general = control(panel, "General", ("Button", "TabItem"))
        click(general)
        workshop = control(panel, "Christmas workshop", ("CheckBox", "Button"))
        click(workshop)
        open_gift = control(panel, "Open the gift", ("Button",))
        try:
            open_gift.iface_scroll_item.ScrollIntoView()
        except NoPatternInterfaceError:
            open_gift.set_focus()
        screenshot(panel_handle, evidence / "01-settings-english.png")
        print("English Settings shows Christmas workshop and Open the gift.", flush=True)

        # Leave native Settings open while the notification and workshop text switch languages.
        subprocess.run([str(binary), "--notify"], check=True, timeout=10)
        control(pet, "Task finished", timeout=6)
        language = control(panel, ("catz-language", "Language", "语言"), ("ComboBox",))
        click(language)
        keyboard.send_keys("{HOME}{DOWN}{ENTER}")
        control(panel, "拆开礼物", ("Button",))
        control(pet, "任务已完成", timeout=6)
        control(pet, "关闭通知", ("Button",), timeout=6)
        screenshot(panel_handle, evidence / "02-settings-simplified-chinese.png")
        panel_bounds = panel.rectangle()
        mouse.scroll(coords=(panel_bounds.right - 90, panel_bounds.bottom - 90), wheel_dist=-2)

        editor_button = control(panel, "写圣诞贺卡", ("Button",))
        editor_button.invoke()
        control(panel, "圣诞贺卡预览", ("Image",))
        recipient = control(panel, "christmas-card-recipient", ("Edit",))
        recipient.set_focus()
        keyboard.send_keys("Mochi")
        control(panel, "保存圣诞贺卡", ("Button",)).invoke()
        save_native_dialog(process.pid, evidence / "christmas-card.png", evidence)
        control(panel, "已保存圣诞贺卡。")
        print("The localized Windows Save dialog exported a verified 1200 × 800 PNG.", flush=True)

        language = control(panel, ("catz-language", "Language", "语言"), ("ComboBox",))
        click(language)
        keyboard.send_keys("{HOME}{ENTER}")
        control(panel, "Open the gift", ("Button",))
        click(language)
        keyboard.send_keys("{HOME}{DOWN}{ENTER}")
        control(panel, "拆开礼物", ("Button",))

        settings_path = Path(os.environ["APPDATA"]) / "com.miraclove.catz" / "settings.json"
        state = json.loads(settings_path.read_text(encoding="utf-8"))["settings"]
        assert state["christmasTheme"] is True and state["language"] == "zh-CN", "Workshop or language was not saved"
        if state.get("clickThrough", True):
            click(control(panel, ("鼠标穿透", "Mouse passthrough"), ("CheckBox", "Button")))
        close = control(panel, "close-settings", ("Button",))
        close.invoke()
        wait_until(lambda: not win32gui.IsWindowVisible(panel_handle), "closing Settings")
        gift = control(pet, "拆开礼物", ("Button",), timeout=18)
        center = gift.rectangle().mid_point()
        win32api.SetCursorPos((center.x, center.y))
        wait_until(lambda: win32gui.GetAncestor(win32gui.WindowFromPoint((center.x, center.y)), 2) == pet_handle,
                   "the native gift hit region", timeout=5)
        gift.click_input()
        control(pet, "打开下一份礼物", ("Button",))
        screenshot(pet_handle, evidence / "03-gingerbread-gift.png")
        print("The Windows desktop pet accepted a real mouse click on the gift.", flush=True)
        print("Native Windows Settings switched English → Simplified Chinese → English, retranslated an existing notification, accepted scroll and gift input, and exported a 1200 × 800 PNG through the native Save dialog.", flush=True)
    except Exception:
        ImageGrab.grab(include_layered_windows=True).save(evidence / "failure-desktop.png")
        with trace.open("w", encoding="utf-8") as log:
            for name, window in [("desktop pet", pet), ("settings", panel)]:
                print(name, file=log)
                for item in window.descendants():
                    info = item.element_info
                    print(info.control_type, repr(info.name), repr(info.automation_id), file=log)
        raise


def main(binary, evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    ctypes.windll.user32.SetProcessDPIAware()
    env = dict(os.environ, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--force-renderer-accessibility")
    native_log = evidence / "native-process.log"
    with native_log.open("w", encoding="utf-8") as log:
        process = subprocess.Popen([str(binary)], env=env, stdout=log, stderr=log)
        try:
            verify_workshop(process, binary, Desktop(backend="uia"), evidence)
        finally:
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=10)


if __name__ == "__main__":
    main(*(Path(value).resolve() for value in sys.argv[1:]))
