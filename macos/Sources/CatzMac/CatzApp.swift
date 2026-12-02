import AppKit
import SwiftUI
import OSLog

@main
struct CatzMac {
    @MainActor
    static func main() {
        let scene: DesktopScene
        do {
            scene = try DesktopScene()
        } catch {
            Logger(subsystem: "com.miraclove.catz.swift-preview", category: "renderer")
                .error("Could not start Catz: \(error.localizedDescription, privacy: .public)")
            return
        }
        let app = NSApplication.shared
        let delegate = CatzAppDelegate(scene: scene)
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
    private let scene: DesktopScene
    private lazy var input = DesktopInput(model: model)
    private lazy var petView = PetView(model: model, scene: scene)
    private lazy var menu = PetMenu(model: model)
    private var petPanel: NSPanel?
    private var settingsPanel: SettingsPanel?
    private var statusItem: NSStatusItem?
    private var timer: Timer?
    private var permissionTimer: Timer?
    private lazy var keyboardSound = sound(named: "keyboard-mx-clear")
    private lazy var mouseSound = sound(named: "mouse-crisp")

    init(scene: DesktopScene) { self.scene = scene }

    func applicationDidFinishLaunching(_ notification: Notification) {
        createPet()
        createStatusItem()
        updatePortrait()
        menu.perform = { [weak self] in self?.perform($0) }
        input.onInput = { [weak self] in self?.receive($0) }
        input.onDisconnect = { [weak self] in self?.petView.clearFeedback() }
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
        let panel = PetPanel(contentRect: NSRect(origin: .zero, size: DesktopScene.size),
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
        petView.onMenu = { [weak self, weak panel] point in
            guard let self, let panel else { return }
            menu.open(at: point, belowStatusItem: false, stage: panel.frame, catFace: petView.menuFaceOnScreen())
        }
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
        menu.open(at: NSPoint(x: rect.midX, y: rect.minY - 4), belowStatusItem: true)
    }

    private func updatePortrait() {
        if let icon = model.portrait.copy() as? NSImage {
            icon.size = NSSize(width: 20, height: 20)
            statusItem?.button?.image = icon
        }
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
        petView.configure()
        if next.language != old.language { updateLabels() }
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
            let size = NSSize(width: min(area?.width ?? 800, 800), height: min(area?.height ?? 600, 600))
            panel = SettingsPanel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless],
                                  backing: .buffered, defer: true)
            panel.title = model.label("Catz settings")
            panel.isOpaque = false
            panel.backgroundColor = .clear
            panel.hasShadow = true
            panel.level = .floating
            panel.isMovableByWindowBackground = true
            panel.isReleasedWhenClosed = false
            panel.contentView = NSHostingView(rootView: CatzSettingsView(model: model, preview: { [weak self] profile, angle in
                guard let self else { return NSImage(size: .zero) }
                return (try? scene.studioPreview(profile, angle: angle)) ?? model.portrait
            }, close: { [weak panel] in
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
            petView.configure(animate: false)
            petView.clearFeedback()
            petPanel?.orderOut(nil)
        }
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
            let frame = (panel.screen ?? NSScreen.main)?.frame ?? area
            panel.setFrameOrigin(NSPoint(x: frame.maxX - panel.frame.width - 24, y: frame.minY + 24))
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
        guard model.isVisible, petView.receive(event), !model.preferences.privacyMode else { return }
        switch event {
        case .key(_, down: true) where model.preferences.keyboardSound:
            keyboardSound?.stop()
            keyboardSound?.play()
        case .mouse(_, down: true) where model.preferences.mouseSound:
            mouseSound?.stop()
            mouseSound?.play()
        default: break
        }
    }

    private func sound(named name: String) -> NSSound? {
        Bundle.main.url(forResource: name, withExtension: "wav").flatMap { NSSound(contentsOf: $0, byReference: true) }
    }
}
