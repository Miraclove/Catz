import AppKit
import Carbon
import OSLog

@MainActor
final class PetView: NSView {
    var onMove: (() -> Void)?
    var onMenu: ((NSPoint) -> Void)?
    var onRestore: (() -> Void)?
    var onPortrait: (() -> Void)?

    private let model: CatzModel
    private let scene: DesktopScene
    private let startedAt = ProcessInfo.processInfo.systemUptime
    private var lastFrame: TimeInterval?
    private var displayedImage: NSImage?
    private var input = SceneInput()
    private var notificationUntil: TimeInterval?
    private var dragAnchor: NSPoint?
    private var dragOrigin: NSPoint?
    private var changedPosition = false
    private var drawingErrorReported = false
    private var systemReducedMotion = false

    init(model: CatzModel, scene: DesktopScene) {
        self.model = model
        self.scene = scene
        super.init(frame: CGRect(origin: .zero, size: DesktopScene.size))
        setAccessibilityElement(true)
        setAccessibilityRole(.button)
        configure(animate: false)
        updateAccessibility()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Use init(model:scene:)") }

    override var isFlipped: Bool { true }
    override var isOpaque: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    func configure(animate: Bool = true) {
        let now = ProcessInfo.processInfo.systemUptime
        systemReducedMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        do {
            try scene.configure(model.preferences, at: (now - startedAt) * 1_000,
                                animate: animate && model.isVisible,
                                reducedMotion: model.preferences.reducedMotion || systemReducedMotion)
        } catch {
            report(error)
        }
    }

    func updateAccessibility() {
        let name = model.activeCat.displayName(language: model.preferences.language)
        let label = model.label("{cat} sits by the keyboard and mouse").replacingOccurrences(of: "{cat}", with: name)
        setAccessibilityLabel(label)
        setAccessibilityHelp(notificationUntil.map { _ in model.label("Test notification") })
    }

    func clearFeedback() { input.clear() }

    @discardableResult
    func receive(_ event: PetInput) -> Bool {
        guard !model.preferences.paused else { return false }
        return input.receive(event, at: Date().timeIntervalSince1970 * 1_000)
    }

    func showTestReaction() {
        notificationUntil = ProcessInfo.processInfo.systemUptime + 5
        updateAccessibility()
        needsDisplay = true
    }

    func tick(_ now: TimeInterval, pointer: NSPoint) {
        guard let window, model.isVisible else {
            lastFrame = nil
            return
        }
        if systemReducedMotion != NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { configure() }
        let local = pointInScene(at: pointer, window: window)
        let time = Date().timeIntervalSince1970 * 1_000
        let delta = lastFrame.map { now - $0 } ?? 1.0 / 60
        lastFrame = now
        do {
            let preferences = model.preferences
            try scene.receive(input.frame(cursor: local, preferences: preferences,
                                          secure: IsSecureEventInputEnabled(), time: time), at: time)
            let (breed, image) = try scene.draw(elapsed: (now - startedAt) * 1_000, time: time, delta: delta,
                                                scale: window.backingScaleFactor)
            displayedImage = NSImage(cgImage: image, size: DesktopScene.size)
            let cat = preferences.profiles.first { $0.id == breed } ?? .black
            if model.activeCat != cat || !model.hasActivePortrait {
                model.activate(cat, portrait: try scene.portrait(cat))
                updateAccessibility()
                onPortrait?()
            }

            if dragAnchor == nil {
                let interactive = try preferences.clickThrough ? recoveryRect.contains(local) : scene.hits(local)
                if window.ignoresMouseEvents == interactive { window.ignoresMouseEvents = !interactive }
            }
        } catch {
            report(error)
        }
        if let notificationUntil, now >= notificationUntil {
            self.notificationUntil = nil
            updateAccessibility()
        }
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.clear.setFill()
        dirtyRect.fill(using: .copy)
        displayedImage?.draw(in: bounds, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        if notificationUntil != nil { drawNotification() }
        if model.preferences.clickThrough { drawRecovery() }
    }

    override func mouseDown(with event: NSEvent) {
        guard let window else { return }
        let point = NSEvent.mouseLocation
        if model.preferences.clickThrough {
            if recoveryRect.contains(pointInScene(at: point, window: window)) { onRestore?() }
            return
        }
        if event.modifierFlags.contains(.control) {
            onMenu?(point)
            return
        }
        if !model.inputConnected { receive(.mouse("MouseLeft", down: true)) }
        dragAnchor = point
        dragOrigin = window.frame.origin
        changedPosition = false
    }

    override func mouseDragged(with event: NSEvent) {
        guard let dragAnchor, let dragOrigin, let window else { return }
        let point = NSEvent.mouseLocation
        let dx = point.x - dragAnchor.x
        let dy = point.y - dragAnchor.y
        guard changedPosition || hypot(dx, dy) > 4 else { return }
        changedPosition = true
        window.setFrameOrigin(NSPoint(x: dragOrigin.x + dx, y: dragOrigin.y + dy))
    }

    override func mouseUp(with event: NSEvent) {
        if !model.inputConnected { receive(.mouse("MouseLeft", down: false)) }
        if changedPosition { onMove?() }
        dragAnchor = nil
        dragOrigin = nil
        changedPosition = false
    }

    override func rightMouseDown(with event: NSEvent) {
        if !model.preferences.clickThrough { onMenu?(NSEvent.mouseLocation) }
    }

    override func accessibilityPerformShowMenu() -> Bool {
        guard let window, let onMenu else { return false }
        let center = convert(NSPoint(x: bounds.midX, y: bounds.midY), to: nil)
        onMenu(window.convertPoint(toScreen: center))
        return true
    }

    override func accessibilityPerformPress() -> Bool {
        if model.preferences.clickThrough, let onRestore {
            onRestore()
            return true
        }
        return accessibilityPerformShowMenu()
    }

    func menuFaceOnScreen() -> CGRect? {
        guard let window, let face = try? scene.headBounds() else { return nil }
        return window.convertToScreen(convert(face, to: nil))
    }

    private func pointInScene(at pointer: NSPoint, window: NSWindow) -> CGPoint {
        convert(window.convertPoint(fromScreen: pointer), from: nil)
    }

    private var recoveryRect: CGRect {
        let width = (model.label("Restore") as NSString).size(withAttributes: recoveryText).width
        return CGRect(x: 15, y: bounds.maxY - 49, width: width.rounded(.up) + 39, height: 34)
    }

    private var recoveryText: [NSAttributedString.Key: Any] {
        [.font: NSFont.systemFont(ofSize: 11, weight: .bold), .foregroundColor: NSColor(hex: "#4f6b55")]
    }

    private func drawRecovery() {
        let rect = recoveryRect
        let path = NSBezierPath(roundedRect: rect.insetBy(dx: 0.5, dy: 0.5), xRadius: 11, yRadius: 11)
        NSColor(hex: "#f3f8ed").withAlphaComponent(0.88).setFill()
        path.fill()
        NSColor(hex: "#614e39").withAlphaComponent(0.13).setStroke()
        path.stroke()
        NSImage(systemSymbolName: "leaf", accessibilityDescription: nil)?.draw(in: CGRect(x: rect.minX + 8, y: rect.midY - 7.5,
                                                                                          width: 15, height: 15))
        (model.label("Restore") as NSString).draw(at: CGPoint(x: rect.minX + 28, y: rect.midY - 7), withAttributes: recoveryText)
    }

    private func drawNotification() {
        let message = model.label("Test notification") as NSString
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 12, weight: .semibold), .foregroundColor: NSColor(hex: "#342d26"),
        ]
        let textSize = message.size(withAttributes: attributes)
        let rect = CGRect(x: 230 - (textSize.width + 22) / 2, y: 64, width: textSize.width + 22, height: 27)
        let path = NSBezierPath(roundedRect: rect, xRadius: 10, yRadius: 10)
        NSColor(hex: "#fff8ec").setFill()
        path.fill()
        NSColor(hex: "#d6cbbb").setStroke()
        path.stroke()
        message.draw(at: CGPoint(x: rect.minX + 11, y: rect.midY - textSize.height / 2), withAttributes: attributes)
    }

    private func report(_ error: Error) {
        guard !drawingErrorReported else { return }
        drawingErrorReported = true
        Logger(subsystem: "com.miraclove.catz.swift-preview", category: "renderer")
            .error("Catz drawing failed: \(error.localizedDescription, privacy: .public)")
    }
}
