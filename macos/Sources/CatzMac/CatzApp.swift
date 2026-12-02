import AppKit
import SwiftUI

@main
struct CatzMac {
    @MainActor
    static func main() {
        let app = NSApplication.shared
        let delegate = CatzAppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(delegate) { app.run() }
    }
}

@MainActor
final class CatzAppDelegate: NSObject, NSApplicationDelegate {
    private final class PetPanel: NSPanel {
        override var canBecomeKey: Bool { true }
        override var canBecomeMain: Bool { false }
    }

    private final class SettingsPanel: NSPanel {
        override var canBecomeKey: Bool { true }
        override var canBecomeMain: Bool { true }
    }

    private let model = CatzModel()
    private lazy var input = DesktopInput(model: model)
    private lazy var petView = PetView(model: model)
    private lazy var menu = PetMenu(model: model)
    private var petPanel: NSPanel?
    private var settingsPanel: SettingsPanel?
    private var statusItem: NSStatusItem?
    private var timer: Timer?
    private var permissionTimer: Timer?
    private lazy var keyboardSound = sound(named: "keyboard-mx-clear")
    private lazy var mouseSound = sound(named: "mouse-crisp")

    func applicationDidFinishLaunching(_ notification: Notification) {
        createPet()
        createStatusItem()
        updatePortrait()
        menu.perform = { [weak self] in self?.perform($0) }
        input.onInput = { [weak self] in self?.receive($0) }
        model.didChange = { [weak self] in self?.settingsChanged(from: $0) }
        input.startIfAuthorized()

        let frameTimer = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.petView.tick(ProcessInfo.processInfo.systemUptime, pointer: NSEvent.mouseLocation)
            }
        }
        RunLoop.main.add(frameTimer, forMode: .common)
        timer = frameTimer

        let permissionCheck = Timer(timeInterval: 2, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.input.startIfAuthorized() }
        }
        RunLoop.main.add(permissionCheck, forMode: .common)
        permissionTimer = permissionCheck

        if CommandLine.arguments.contains("--settings") { showSettings() }
    }

    func applicationWillTerminate(_ notification: Notification) {
        input.stop()
        timer?.invalidate()
        permissionTimer?.invalidate()
        rememberPosition()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        setVisible(true)
        showSettings()
        return true
    }

    func applicationDidChangeScreenParameters(_ notification: Notification) {
        guard let panel = petPanel, !Self.isVisibleOnScreen(panel.frame) else { return }
        placePet(reset: true)
    }

    private func createPet() {
        let panel = PetPanel(contentRect: NSRect(origin: .zero, size: scaledPetSize),
                             styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        panel.title = "Catz"
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.animationBehavior = .none
        panel.hidesOnDeactivate = false
        panel.becomesKeyOnlyIfNeeded = true
        panel.isReleasedWhenClosed = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        panel.ignoresMouseEvents = true
        panel.level = model.preferences.alwaysOnTop ? .floating : .normal
        panel.contentView = petView
        petView.onMove = { [weak self] in self?.rememberPosition() }
        petView.onMenu = { [weak self] point in self?.menu.open(at: point, belowStatusItem: false) }
        petView.onRestore = { [weak self] in self?.model.preferences.clickThrough = false }
        petView.onPortrait = { [weak self] in self?.updatePortrait() }
        petPanel = panel
        placePet(reset: false)
        panel.orderFrontRegardless()
    }

    private func createStatusItem() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.target = self
        item.button?.action = #selector(showStatusMenu(_:))
        item.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])
        statusItem = item
    }

    @objc private func showStatusMenu(_ sender: NSStatusBarButton) {
        guard let window = sender.window else { return }
        let rect = window.convertToScreen(sender.convert(sender.bounds, to: nil))
        menu.open(at: NSPoint(x: rect.maxX, y: rect.minY - 4), belowStatusItem: true)
    }

    private func updatePortrait() {
        statusItem?.button?.image = CatRenderer.portrait(of: model.activeCat, size: 20)
        NSApp.applicationIconImage = model.portrait
        updateLabels()
    }

    private func updateLabels() {
        let name = model.activeCat.displayName(language: model.preferences.language)
        statusItem?.button?.toolTip = "Catz · \(name)"
        statusItem?.button?.setAccessibilityLabel("Catz · \(name)")
        settingsPanel?.title = model.label("Catz settings")
        petView.updateAccessibility()
    }

    private func settingsChanged(from old: Preferences) {
        let next = model.preferences
        if next.selectedCat != old.selectedCat { petView.select(next.selectedCat) }
        if next.reducedMotion || !next.handoverAnimation { petView.finishHandover() }
        if next.language != old.language { updateLabels() }
        if next.scale != old.scale, let panel = petPanel {
            let size = scaledPetSize
            panel.setFrame(NSRect(x: panel.frame.maxX - size.width, y: panel.frame.minY,
                                  width: size.width, height: size.height), display: true)
            if !Self.isVisibleOnScreen(panel.frame) { placePet(reset: true) }
            rememberPosition()
        }
        petPanel?.level = next.alwaysOnTop ? .floating : .normal
        if next.paused != old.paused {
            if next.paused { input.stop() } else { input.startIfAuthorized() }
        }
        if next.paused != old.paused || next.privacyMode != old.privacyMode || !next.showKeyBubbles {
            petView.clearFeedback()
        }
    }

    private func perform(_ action: MenuAction) {
        switch action {
        case .settings: showSettings()
        case .pause: model.preferences.paused.toggle()
        case .privacy: model.preferences.privacyMode.toggle()
        case .visibility: setVisible(!model.isVisible)
        case .quit: NSApp.terminate(nil)
        }
    }

    private func showSettings() {
        let panel: SettingsPanel
        if let existing = settingsPanel {
            panel = existing
        } else {
            let area = (petPanel?.screen ?? NSScreen.main)?.visibleFrame
            let size = NSSize(width: min(area?.width ?? 782, 782), height: min(area?.height ?? 588, 588))
            panel = SettingsPanel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless],
                                  backing: .buffered, defer: true)
            panel.title = model.label("Catz settings")
            panel.isOpaque = false
            panel.backgroundColor = .clear
            panel.hasShadow = true
            panel.level = .floating
            panel.isMovableByWindowBackground = true
            panel.isReleasedWhenClosed = false
            panel.contentView = NSHostingView(rootView: CatzSettingsView(model: model, close: { [weak panel] in
                panel?.orderOut(nil)
            }, locate: { [weak self] in
                self?.placePet(reset: true)
                self?.setVisible(true)
            }, requestPermission: { [weak self] in self?.input.requestPermission() }, test: { [weak self] in
                self?.setVisible(true)
                self?.petView.showTestReaction()
            }))
            panel.center()
            settingsPanel = panel
        }
        NSApp.activate(ignoringOtherApps: true)
        panel.makeKeyAndOrderFront(nil)
    }

    private func setVisible(_ visible: Bool) {
        guard model.isVisible != visible else { return }
        model.isVisible = visible
        if visible {
            petPanel?.orderFrontRegardless()
        } else {
            petView.finishHandover()
            petView.clearFeedback()
            petPanel?.orderOut(nil)
        }
    }

    private var scaledPetSize: NSSize {
        NSSize(width: CatRenderer.sceneSize.width * model.preferences.scale,
               height: CatRenderer.sceneSize.height * model.preferences.scale)
    }

    private func placePet(reset: Bool) {
        guard let panel = petPanel else { return }
        if !reset, let saved = UserDefaults.standard.array(forKey: "petOrigin") as? [Double], saved.count == 2 {
            let origin = NSPoint(x: saved[0], y: saved[1])
            if Self.isVisibleOnScreen(NSRect(origin: origin, size: panel.frame.size)) {
                panel.setFrameOrigin(origin)
                return
            }
        }
        if let area = (panel.screen ?? NSScreen.main)?.visibleFrame {
            panel.setFrameOrigin(NSPoint(x: area.maxX - panel.frame.width - 18, y: area.minY + 16))
            rememberPosition()
        }
    }

    private static func isVisibleOnScreen(_ rect: NSRect) -> Bool {
        NSScreen.screens.contains {
            let overlap = $0.visibleFrame.intersection(rect)
            return overlap.width >= min(110, rect.width) && overlap.height >= min(115, rect.height)
        }
    }

    private func rememberPosition() {
        guard let origin = petPanel?.frame.origin else { return }
        UserDefaults.standard.set([Double(origin.x), Double(origin.y)], forKey: "petOrigin")
    }

    private func receive(_ event: PetInput) {
        guard model.isVisible else { return }
        petView.receive(event)
        guard !model.preferences.privacyMode else { return }
        switch event {
        case .key where model.preferences.keyboardSound:
            keyboardSound?.stop()
            keyboardSound?.play()
        case .click where model.preferences.mouseSound:
            mouseSound?.stop()
            mouseSound?.play()
        default: break
        }
    }

    private func sound(named name: String) -> NSSound? {
        Bundle.main.url(forResource: name, withExtension: "wav").flatMap { NSSound(contentsOf: $0, byReference: true) }
    }
}
