"""Run the native workshop in an isolated Windows build job."""
import ctypes
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.request import urlopen

from PIL import Image, ImageGrab
from playwright.sync_api import expect, sync_playwright
import win32api
import win32con
import win32gui
import win32process


def wait_until(attempt, description, timeout=25):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if result := attempt():
            return result
        time.sleep(0.15)
    raise RuntimeError(f"Timed out waiting for {description}")


def window_for(pid, predicate):
    matches = []

    def collect(handle, _):
        if win32gui.IsWindowVisible(handle) and win32process.GetWindowThreadProcessId(handle)[1] == pid:
            if predicate(handle):
                matches.append(handle)

    win32gui.EnumWindows(collect, None)
    return matches[0] if matches else None


def observe_input(pet, event):
    pet.wait_for_function(
        """async (key) => {
          const {input} = await window.__TAURI_INTERNALS__.invoke('get_state');
          return input.pulses.some(({code}) => code === key);
        }""", arg=event, timeout=4_000,
    )


def click_pet_gift(pet, pid):
    gift = pet.locator("#workshop-gift")
    expect(gift).to_have_attribute("aria-label", "拆开礼物")
    expect(gift).to_be_visible(timeout=10_000)
    handle = wait_until(lambda: window_for(pid, lambda win: win32gui.GetWindowText(win) == "Catz"), "the native pet window")
    left, top = win32gui.ClientToScreen(handle, (0, 0))
    box = gift.bounding_box()
    scale = pet.evaluate("devicePixelRatio")
    win32api.SetCursorPos((round(left + (box["x"] + box["width"] / 2) * scale),
                           round(top + (box["y"] + box["height"] / 2) * scale)))
    wait_until(lambda: win32gui.GetAncestor(win32gui.WindowFromPoint(win32api.GetCursorPos()), 2) == handle,
               "the gift hit region to receive Windows mouse input", timeout=5)
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    win32api.mouse_event(win32con.MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
    observe_input(pet, "MouseLeft")
    expect(gift).to_have_attribute("aria-label", "打开下一份礼物", timeout=10_000)


def save_native_dialog(pid, destination, evidence):
    dialog = wait_until(lambda: window_for(pid, lambda win: win32gui.GetClassName(win) == "#32770"), "the Windows Save dialog")
    title = win32gui.GetWindowText(dialog)
    assert title == "保存圣诞贺卡", title
    ImageGrab.grab(include_layered_windows=True).save(evidence / "04-windows-save-dialog.png")
    fields = []

    def collect(handle, _):
        if win32gui.IsWindowVisible(handle) and win32gui.GetClassName(handle) == "Edit":
            if win32gui.GetDlgCtrlID(handle) == 1001:
                fields.append(handle)

    win32gui.EnumChildWindows(dialog, collect, None)
    assert len(fields) == 1, "Could not identify the dialog's file name field"
    win32gui.SendMessage(fields[0], win32con.WM_SETTEXT, 0, str(destination))
    win32gui.SendMessage(win32gui.GetDlgItem(dialog, win32con.IDOK), win32con.BM_CLICK, 0, 0)
    wait_until(destination.is_file, "the exported PNG")
    with Image.open(destination) as card:
        assert card.format == "PNG" and card.size == (1200, 800), (card.format, card.size)
        card.verify()


def main(binary, evidence):
    evidence.mkdir(parents=True, exist_ok=True)
    ctypes.windll.user32.SetProcessDPIAware()
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    endpoint = f"http://127.0.0.1:{port}"
    env = dict(os.environ, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=f"--remote-debugging-port={port} --remote-debugging-address=127.0.0.1")
    process = subprocess.Popen([str(binary)], env=env)

    def debug_server():
        if process.poll() is not None:
            raise RuntimeError(f"Catz exited with {process.returncode}")
        try:
            with urlopen(f"{endpoint}/json/version", timeout=1) as response:
                return json.load(response).get("webSocketDebuggerUrl")
        except OSError:
            return None

    try:
        with sync_playwright() as driver:
            browser = driver.chromium.connect_over_cdp(wait_until(debug_server, "native WebView2 startup"))
            pet = wait_until(lambda: next((p for c in browser.contexts for p in c.pages if "settings.html" not in p.url and "tauri.localhost" in p.url), None), "the Catz pet view")
            expect(pet.locator("#workshop-gift")).to_be_attached()
            subprocess.Popen([str(binary)], env=env)
            def settings_view():
                for page in pet.context.pages:
                    if "settings.html" in page.url:
                        return page
                # Let Playwright dispatch the WebView target event between checks.
                pet.wait_for_timeout(150)
                return None

            panel = wait_until(settings_view, "native Catz Settings")
            panel.set_default_timeout(10_000)
            workshop = panel.locator('[data-setting="christmasTheme"]')
            layout = panel.locator("#keyboard-layout")
            expect(panel.get_by_text("Christmas workshop", exact=True).first).to_be_visible()
            expect(workshop).to_have_attribute("aria-checked", "false")
            workshop.scroll_into_view_if_needed()
            panel.screenshot(path=evidence / "01-settings-english.png")

            panel.locator('[data-page="input"]').click()
            panel.locator("#keyboard-layout-advanced summary").click()
            layout.select_option("de-de")
            panel.locator('[data-page="general"]').click()
            workshop.click()
            expect(workshop).to_have_attribute("aria-checked", "true")
            expect(panel.locator("#workshop-open-gift")).to_have_text("Open the gift")

            subprocess.run([str(binary), "--notify"], env=env, check=True, timeout=10)
            notice = pet.locator(".pet-notification").last
            expect(notice.get_by_text("Task finished", exact=True)).to_be_visible()
            panel.locator("#catz-language").select_option("zh-CN")
            expect(panel.locator("#workshop-open-gift")).to_have_text("拆开礼物")
            expect(notice.get_by_text("任务已完成", exact=True)).to_be_visible()
            expect(notice.locator(".pet-notification-close")).to_have_attribute("aria-label", "关闭通知")
            win32api.mouse_event(win32con.MOUSEEVENTF_WHEEL, 0, 0, 120, 0)
            observe_input(pet, "WheelUp")
            panel.locator("#catz-language").select_option("en")
            expect(notice.get_by_text("Task finished", exact=True)).to_be_visible()
            panel.locator("#catz-language").select_option("zh-CN")
            expect(panel.locator("#workshop-open-gift")).to_have_text("拆开礼物")
            workshop.scroll_into_view_if_needed()
            panel.screenshot(path=evidence / "02-settings-simplified-chinese.png")

            click_through = panel.locator('[data-setting="clickThrough"]')
            if click_through.get_attribute("aria-checked") == "true":
                click_through.click()
            expect(click_through).to_have_attribute("aria-checked", "false")
            click_pet_gift(pet, process.pid)
            ImageGrab.grab(include_layered_windows=True).save(evidence / "03-gingerbread-gift.png")
            panel.bring_to_front()
            panel.locator("#workshop-save-card").click()
            expect(panel.get_by_role("img", name="圣诞贺卡预览")).to_be_visible()
            panel.locator("#christmas-card-recipient").fill("Mochi")
            panel.locator("#christmas-card-greeting").fill("祝你节日快乐！")
            panel.locator(".christmas-card-editor__save").click()
            save_native_dialog(process.pid, evidence / "christmas-card.png", evidence)
            expect(panel.locator("#workshop-feedback")).to_have_text("已保存圣诞贺卡。")

            panel.locator("#catz-language").select_option("en")
            expect(panel.locator("#workshop-open-gift")).to_have_text("Open the gift")
            panel.locator('[data-page="input"]').click()
            expect(layout).to_have_value("de-de")
            print("Windows native Settings, live English and Simplified Chinese, existing notification, gift click, keyboard override, and 1200×800 PNG export passed.", flush=True)
    finally:
        if process.poll() is None:
            process.terminate()
            process.wait(timeout=10)


if __name__ == "__main__":
    main(*(Path(value).resolve() for value in sys.argv[1:]))
