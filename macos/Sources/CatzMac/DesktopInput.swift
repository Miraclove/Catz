import AppKit
import Carbon

enum Paw { case left, right }

enum PetInput {
    case key(Paw, String?)
    case anonymousKey
    case click(String)
    case scroll(up: Bool)
}

enum KeyFeedback {
    // Labels describe the ANSI key cap. Catz never reads composed text from another app.
    private static let labels: [Int64: String] = [
        0: "A", 1: "S", 2: "D", 3: "F", 4: "H", 5: "G", 6: "Z", 7: "X", 8: "C", 9: "V",
        11: "B", 12: "Q", 13: "W", 14: "E", 15: "R", 16: "Y", 17: "T", 18: "1", 19: "2",
        20: "3", 21: "4", 22: "6", 23: "5", 24: "=", 25: "9", 26: "7", 27: "−", 28: "8",
        29: "0", 30: "]", 31: "O", 32: "U", 33: "[", 34: "I", 35: "P", 36: "↵", 37: "L",
        38: "J", 39: "’", 40: "K", 41: ";", 42: "\\", 43: ",", 44: "/", 45: "N", 46: "M",
        47: ".", 48: "⇥", 49: "Space", 50: "`", 51: "⌫", 53: "esc", 123: "←", 124: "→", 125: "↓", 126: "↑",
    ]
    private static let left: Set<Int64> = [0, 1, 2, 3, 5, 6, 7, 8, 9, 12, 13, 14, 15, 17, 18, 19, 20, 21, 23, 48, 50, 53]

    static func event(keyCode: Int64, repeated: Bool, secure: Bool, privateMode: Bool) -> PetInput? {
        guard !repeated, !secure else { return nil }
        if privateMode { return .anonymousKey }
        return .key(left.contains(keyCode) ? .left : .right, labels[keyCode])
    }
}

@MainActor
final class DesktopInput {
    private weak var model: CatzModel?
    private var tap: CFMachPort?
    private var runLoopSource: CFRunLoopSource?
    var onInput: ((PetInput) -> Void)?

    init(model: CatzModel) { self.model = model }

    func startIfAuthorized() {
        guard let model, !model.preferences.paused else { return }
        if tap != nil {
            if CGPreflightListenEventAccess() { return }
            stop()
        }
        guard CGPreflightListenEventAccess() else { return }
        let types: [CGEventType] = [.keyDown, .leftMouseDown, .rightMouseDown, .otherMouseDown, .scrollWheel]
        let mask = types.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
        let handle = Unmanaged.passUnretained(self).toOpaque()
        guard let port = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap,
                                           options: .listenOnly, eventsOfInterest: mask, callback: { _, type, event, info in
            if let info {
                // The source below is attached to this application's main run loop.
                MainActor.assumeIsolated {
                    Unmanaged<DesktopInput>.fromOpaque(info).takeUnretainedValue().receive(type, event)
                }
            }
            return Unmanaged.passUnretained(event)
        }, userInfo: handle), let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, port, 0) else { return }
        tap = port
        runLoopSource = source
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
        model.inputConnected = true
    }

    func stop() {
        if let tap { CFMachPortInvalidate(tap) }
        if let runLoopSource { CFRunLoopRemoveSource(CFRunLoopGetMain(), runLoopSource, .commonModes) }
        tap = nil
        runLoopSource = nil
        model?.inputConnected = false
    }

    func requestPermission() {
        if CGRequestListenEventAccess() { startIfAuthorized() }
        else if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent") {
            NSWorkspace.shared.open(url)
        }
    }

    private func receive(_ type: CGEventType, _ event: CGEvent) {
        guard let model, !model.preferences.paused else { return }
        switch type {
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
        case .keyDown:
            let privateMode = model.preferences.privacyMode
            let secure = IsSecureEventInputEnabled()
            let keyCode = privateMode || secure ? 0 : event.getIntegerValueField(.keyboardEventKeycode)
            if let input = KeyFeedback.event(keyCode: keyCode, repeated: event.getIntegerValueField(.keyboardEventAutorepeat) != 0,
                                             secure: secure, privateMode: privateMode) {
                onInput?(input)
            }
        case .leftMouseDown: onInput?(.click("Left click"))
        case .rightMouseDown: onInput?(.click("Right click"))
        case .otherMouseDown: onInput?(.click("Middle click"))
        case .scrollWheel:
            let delta = event.getIntegerValueField(.scrollWheelEventDeltaAxis1)
            if delta != 0 { onInput?(.scroll(up: delta > 0)) }
        default: break
        }
    }
}
