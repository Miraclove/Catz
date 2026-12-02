import AppKit

@MainActor
final class PetView: NSView {
    var onMove: (() -> Void)?
    var onMenu: ((NSPoint) -> Void)?
    var onRestore: (() -> Void)?
    var onPortrait: (() -> Void)?

    private let model: CatzModel
    private let startedAt = ProcessInfo.processInfo.systemUptime
    private var pose = PetPose()
    private var leftAt = -Double.infinity
    private var rightAt = -Double.infinity
    private var mouseAt = -Double.infinity
    private var bubble: (label: String, expires: Double)?
    private var nextPrivatePaw: Paw = .left
    private var dragAnchor: NSPoint?
    private var dragOrigin: NSPoint?
    private var changedPosition = false
    private var handover: (outgoing: CatProfile, incoming: CatProfile, start: Double)?

    init(model: CatzModel) {
        self.model = model
        super.init(frame: CGRect(origin: .zero, size: CatRenderer.sceneSize))
        setAccessibilityElement(true)
        setAccessibilityRole(.button)
        updateAccessibility()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Use init(model:)") }

    override var isFlipped: Bool { true }
    override var isOpaque: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    func select(_ cat: CatProfile) {
        let current = model.activeCat
        let animated = model.preferences.handoverAnimation && !reducedMotion && model.isVisible
        if animated && cat.id != current.id {
            handover = (current, cat, ProcessInfo.processInfo.systemUptime)
        } else {
            handover = nil
            activate(cat)
        }
    }

    func updateAccessibility() {
        let name = model.activeCat.displayName(language: model.preferences.language)
        let label = model.label("{cat} sits by the keyboard and mouse").replacingOccurrences(of: "{cat}", with: name)
        setAccessibilityLabel(label)
        setAccessibilityHelp(bubble.map { model.label($0.label) })
    }

    private var reducedMotion: Bool {
        model.preferences.reducedMotion || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    private func activate(_ cat: CatProfile) {
        guard model.activeCat != cat else { return }
        model.activate(cat)
        updateAccessibility()
        onPortrait?()
    }

    func finishHandover() {
        if let handover { activate(handover.incoming) }
        handover = nil
    }

    func clearFeedback() {
        leftAt = -.infinity
        rightAt = -.infinity
        mouseAt = -.infinity
        bubble = nil
        updateAccessibility()
        needsDisplay = true
    }

    func receive(_ input: PetInput) {
        let preferences = model.preferences
        guard !preferences.paused else { return }
        let now = ProcessInfo.processInfo.systemUptime
        switch input {
        case let .key(paw, label):
            if paw == .left { leftAt = now } else { rightAt = now }
            if preferences.showKeyBubbles, let label { bubble = (label, now + 1.0) }
        case .anonymousKey:
            if nextPrivatePaw == .left { leftAt = now } else { rightAt = now }
            nextPrivatePaw = nextPrivatePaw == .left ? .right : .left
        case let .click(label):
            mouseAt = now
            if preferences.showKeyBubbles && !preferences.privacyMode { bubble = (label, now + 1.0) }
        case let .scroll(up):
            mouseAt = now
            if preferences.showKeyBubbles && !preferences.privacyMode { bubble = (up ? "↑ Scroll" : "↓ Scroll", now + 1.0) }
        }
        updateAccessibility()
    }

    func showTestReaction() {
        let now = ProcessInfo.processInfo.systemUptime
        leftAt = now
        rightAt = now
        bubble = ("Test notification", now + 5)
        updateAccessibility()
        needsDisplay = true
    }

    func tick(_ now: Double, pointer: NSPoint) {
        guard let window, model.isVisible else { return }
        let point = pointInScene(at: pointer, window: window)
        if dragAnchor == nil {
            let ignore = !CatRenderer.interactive(at: point, passThrough: model.preferences.clickThrough)
            if ignore != window.ignoresMouseEvents { window.ignoresMouseEvents = ignore }
        }

        pose.time = now - startedAt
        pose.reducedMotion = reducedMotion
        let gaze = model.preferences.paused ? .zero : CGPoint(x: limit((point.x - 207) / 220), y: limit((point.y - 125) / 175))
        pose.gaze.x += (gaze.x - pose.gaze.x) * 0.12
        pose.gaze.y += (gaze.y - pose.gaze.y) * 0.12
        pose.leftTap = pulse(now - leftAt, duration: 0.20)
        pose.rightTap = pulse(now - rightAt, duration: 0.20)
        pose.mouseTap = pulse(now - mouseAt, duration: 0.36)

        if let handover {
            let progress = (now - handover.start) / 0.90
            if progress >= 0.50 { activate(handover.incoming) }
            if progress >= 1 || reducedMotion { finishHandover() }
        }
        if let bubble, now >= bubble.expires {
            self.bubble = nil
            updateAccessibility()
        }
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let context = NSGraphicsContext.current?.cgContext else { return }
        context.clear(bounds)
        context.saveGState()
        context.scaleBy(x: bounds.width / CatRenderer.sceneSize.width, y: bounds.height / CatRenderer.sceneSize.height)
        CatRenderer.drawDesk(pose: pose, in: context)
        if let handover {
            let phase = CGFloat(min(1, max(0, (ProcessInfo.processInfo.systemUptime - handover.start) / 0.90)))
            let easing = phase * phase * (3 - 2 * phase)
            CatRenderer.drawCat(handover.outgoing, pose: pose, shift: -103 * easing, opacity: 1 - easing, in: context)
            CatRenderer.drawCat(handover.incoming, pose: pose, shift: 105 * (1 - easing), opacity: easing, in: context)
        } else {
            CatRenderer.drawCat(model.activeCat, pose: pose, in: context)
        }
        if let bubble { drawBubble(model.label(bubble.label), in: context) }
        if model.preferences.clickThrough { drawRecovery(in: context) }
        context.restoreGState()
    }

    override func mouseDown(with event: NSEvent) {
        guard let window else { return }
        let point = NSEvent.mouseLocation
        if model.preferences.clickThrough {
            if CatRenderer.recoveryRect.contains(pointInScene(at: point, window: window)) { onRestore?() }
            return
        }
        if event.modifierFlags.contains(.control) {
            onMenu?(point)
            return
        }
        if !model.inputConnected { receive(.click("Left click")) }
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

    override func accessibilityPerformPress() -> Bool { accessibilityPerformShowMenu() }

    private func pointInScene(at point: NSPoint, window: NSWindow) -> CGPoint {
        let local = convert(window.convertPoint(fromScreen: point), from: nil)
        return CGPoint(x: local.x * CatRenderer.sceneSize.width / bounds.width,
                       y: local.y * CatRenderer.sceneSize.height / bounds.height)
    }

    private func limit(_ value: CGFloat) -> CGFloat { min(1, max(-1, value)) }

    private func pulse(_ elapsed: Double, duration: Double) -> CGFloat {
        guard elapsed >= 0, elapsed < duration else { return 0 }
        return CGFloat(sin(.pi * pow(elapsed / duration, 0.62))) * (reducedMotion ? 0.55 : 1)
    }

    private func drawBubble(_ text: String, in context: CGContext) {
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 12, weight: .semibold), .foregroundColor: NSColor(hex: "#342d26"),
        ]
        let string = text as NSString
        let size = string.size(withAttributes: attributes)
        let rect = CGRect(x: 207 - (size.width + 22) / 2, y: 26, width: size.width + 22, height: 27)
        let path = CatRenderer.rounded(rect, 10)
        CatRenderer.fill(path, NSColor(hex: "#fff8ec"), in: context)
        CatRenderer.stroke(path, NSColor(hex: "#d6cbbb"), width: 1, in: context)
        string.draw(at: CGPoint(x: rect.minX + 11, y: rect.midY - size.height / 2), withAttributes: attributes)
    }

    private func drawRecovery(in context: CGContext) {
        let rect = CatRenderer.recoveryRect
        let path = CatRenderer.rounded(rect, 11)
        CatRenderer.fill(path, NSColor(hex: "#edf2e4"), in: context)
        CatRenderer.stroke(path, NSColor(hex: "#becbb2"), width: 1, in: context)
        let leaf = CGMutablePath()
        leaf.move(to: CGPoint(x: rect.midX - 8, y: rect.midY + 7))
        leaf.addQuadCurve(to: CGPoint(x: rect.midX + 9, y: rect.midY - 9), control: CGPoint(x: rect.midX - 9, y: rect.midY - 10))
        leaf.addQuadCurve(to: CGPoint(x: rect.midX - 8, y: rect.midY + 7), control: CGPoint(x: rect.midX + 10, y: rect.midY + 7))
        CatRenderer.fill(leaf, NSColor(hex: "#66836a"), in: context)
    }
}
