import AppKit
import Carbon

enum PetInput: Equatable {
    case key(String, down: Bool)
    case anonymousKey
    case mouse(String, down: Bool)
    case scroll(up: Bool)
}

enum KeyFeedback {
    // Matches the physical key identifiers sent by the existing desktop host.
    private static let codes: [Int64: String] = [
        0: "KeyA", 1: "KeyS", 2: "KeyD", 3: "KeyF", 4: "KeyH", 5: "KeyG",
        6: "KeyZ", 7: "KeyX", 8: "KeyC", 9: "KeyV", 11: "KeyB", 12: "KeyQ",
        13: "KeyW", 14: "KeyE", 15: "KeyR", 16: "KeyY", 17: "KeyT", 18: "Digit1",
        19: "Digit2", 20: "Digit3", 21: "Digit4", 22: "Digit6", 23: "Digit5", 24: "Equal",
        25: "Digit9", 26: "Digit7", 27: "Minus", 28: "Digit8", 29: "Digit0", 30: "BracketRight",
        31: "KeyO", 32: "KeyU", 33: "BracketLeft", 34: "KeyI", 35: "KeyP", 36: "Enter",
        37: "KeyL", 38: "KeyJ", 39: "Quote", 40: "KeyK", 41: "Semicolon", 42: "Backslash",
        43: "Comma", 44: "Slash", 45: "KeyN", 46: "KeyM", 47: "Period", 48: "Tab",
        49: "Space", 50: "Backquote", 51: "Backspace", 53: "Escape", 54: "MetaRight", 55: "MetaLeft",
        56: "ShiftLeft", 57: "CapsLock", 58: "AltLeft", 59: "ControlLeft", 60: "ShiftRight", 61: "AltRight",
        62: "ControlRight", 96: "F5", 97: "F6", 98: "F7", 99: "F3", 100: "F8",
        101: "F9", 103: "F11", 109: "F10", 111: "F12", 118: "F4", 120: "F2",
        122: "F1", 123: "ArrowLeft", 124: "ArrowRight", 125: "ArrowDown", 126: "ArrowUp",
    ]
    private static let modifierMasks: [Int64: UInt64] = [
        54: 0x10, 55: 0x08, 56: 0x02, 57: CGEventFlags.maskAlphaShift.rawValue, 58: 0x20, 59: 0x01,
        60: 0x04, 61: 0x40, 62: 0x2000,
    ]

    static func event(keyCode: Int64, down: Bool, secure: Bool, privateMode: Bool) -> PetInput? {
        guard !secure else { return nil }
        if privateMode { return down ? .anonymousKey : nil }
        return codes[keyCode].map { .key($0, down: down) }
    }

    static func modifierIsDown(keyCode: Int64, flags: CGEventFlags) -> Bool? {
        modifierMasks[keyCode].map { flags.rawValue & $0 != 0 }
    }
}

@MainActor
final class DesktopInput {
    private weak var model: CatzModel?
    private var tap: CFMachPort?
    private var runLoopSource: CFRunLoopSource?
    var onInput: ((PetInput) -> Void)?
    var onDisconnect: (() -> Void)?

    init(model: CatzModel) { self.model = model }

    func startIfAuthorized() {
        guard let model, !model.preferences.paused else { return }
        if tap != nil {
            if CGPreflightListenEventAccess() { return }
            stop()
        }
        guard CGPreflightListenEventAccess() else { return }
        let types: [CGEventType] = [.keyDown, .keyUp, .flagsChanged, .leftMouseDown, .leftMouseUp, .rightMouseDown,
                                    .rightMouseUp, .otherMouseDown, .otherMouseUp, .scrollWheel]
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
        onDisconnect?()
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
        case .keyDown, .keyUp, .flagsChanged:
            guard !IsSecureEventInputEnabled() else { return }
            if model.preferences.privacyMode {
                if type == .keyDown { onInput?(.anonymousKey) }
                return
            }
            let code = event.getIntegerValueField(.keyboardEventKeycode)
            let down: Bool
            if type == .flagsChanged {
                guard let pressed = KeyFeedback.modifierIsDown(keyCode: code, flags: event.flags) else { return }
                down = pressed
            } else {
                down = type == .keyDown
            }
            if let input = KeyFeedback.event(keyCode: code, down: down, secure: false, privateMode: false) {
                onInput?(input)
            }
        case .leftMouseDown, .leftMouseUp: onInput?(.mouse("MouseLeft", down: type == .leftMouseDown))
        case .rightMouseDown, .rightMouseUp: onInput?(.mouse("MouseRight", down: type == .rightMouseDown))
        case .otherMouseDown, .otherMouseUp:
            if event.getIntegerValueField(.mouseEventButtonNumber) == 2 {
                onInput?(.mouse("MouseMiddle", down: type == .otherMouseDown))
            }
        case .scrollWheel:
            let delta = event.getIntegerValueField(.scrollWheelEventPointDeltaAxis1)
            if delta != 0 { onInput?(.scroll(up: delta > 0)) }
        default: break
        }
    }
}
