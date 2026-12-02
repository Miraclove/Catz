import AppKit
import JavaScriptCore

@MainActor
final class DesktopScene {
    static let size = CGSize(width: 564, height: 480)

    private let host: SharedCanvas
    private let canvas: JSValue
    private let scene: JSValue
    private var backingScale = 1.0

    convenience init() throws { try self.init(host: SharedCanvas()) }

    init(host: SharedCanvas) throws {
        self.host = host
        canvas = try host.makeCanvas(width: Int(Self.size.width), height: Int(Self.size.height))
        scene = try host.call(host.evaluate("CatzDesktopRenderer"), "createDesktopScene", [canvas, ["pixelRatio": backingScale]])
    }

    func configure(_ preferences: Preferences, at time: TimeInterval, animate: Bool, reducedMotion: Bool) throws {
        var settings = preferences
        settings.reducedMotion = reducedMotion
        _ = try host.call(scene, "configure", [json(settings), time, animate])
    }

    func draw(elapsed: TimeInterval, time: TimeInterval, delta: TimeInterval, scale: Double) throws -> (String, CGImage) {
        let scale = min(scale, 2.5)
        if backingScale != scale {
            _ = try host.call(scene, "resize", [scale])
            backingScale = scale
        }
        let id = try host.call(scene, "draw", [elapsed, time, delta]).toString()
        let width = Int((Self.size.width * scale).rounded())
        let height = Int((Self.size.height * scale).rounded())
        guard let id, let image = try host.commands(for: canvas).image(width: width, height: height) else {
            throw CanvasFailure.javascript("Could not render the desktop scene")
        }
        return (id, image)
    }

    func receive(_ input: [String: Any], at time: TimeInterval) throws {
        _ = try host.call(scene, "receive", [input, time])
    }

    func hits(_ point: CGPoint) throws -> Bool {
        try host.call(scene, "hits", [point.x, point.y]).toBool()
    }

    func headBounds() throws -> CGRect? {
        guard let bounds = try host.call(scene, "head", []).toDictionary() as? [String: Double],
              let left = bounds["left"], let right = bounds["right"],
              let top = bounds["top"], let bottom = bounds["bottom"] else { return nil }
        return CGRect(x: left, y: top, width: right - left, height: bottom - top)
    }

    func portrait(_ profile: CatProfile, size: CGFloat = 64) throws -> NSImage {
        let pixels = Int((size * 2).rounded())
        let icon = try host.makeCanvas(width: pixels, height: pixels)
        let custom: Any = profile.isBuiltIn ? NSNull() : try json(profile)
        _ = try host.call(scene, "portrait", [icon, profile.id, custom])
        guard let image = try host.commands(for: icon).image(width: pixels, height: pixels) else {
            throw CanvasFailure.javascript("Could not render the desktop portrait")
        }
        return NSImage(cgImage: image, size: CGSize(width: size, height: size))
    }

    func studioPreview(_ profile: CatProfile, angle: String) throws -> NSImage {
        let size = CGSize(width: 380, height: 280)
        let canvas = try host.makeCanvas(width: Int(size.width * 2), height: Int(size.height * 2))
        let function = try host.call(host.evaluate("CatzDesktopRenderer"), "createCatStudioPreview", [canvas])
        _ = try host.call(function, "call", [NSNull(), json(profile), angle])
        guard let image = try host.commands(for: canvas).image(width: Int(size.width * 2), height: Int(size.height * 2)) else {
            throw CanvasFailure.javascript("Could not render the cat preview")
        }
        return NSImage(cgImage: image, size: size)
    }

    private func json<Value: Encodable>(_ value: Value) throws -> Any {
        try JSONSerialization.jsonObject(with: JSONEncoder().encode(value))
    }
}

struct SceneInput {
    private var sequence = 0
    private var pulseID = 0
    private var keys: Set<String> = []
    private var buttons: Set<String> = []
    private var pulses: [[String: Any]] = []
    private var typingUntil: TimeInterval = 0

    mutating func receive(_ event: PetInput, at time: TimeInterval) -> Bool {
        switch event {
        case let .key(code, down):
            if down {
                guard keys.insert(code).inserted else { return false }
                addPulse(code, at: time)
            } else {
                keys.remove(code)
            }
        case .anonymousKey:
            typingUntil = time + 400
        case let .mouse(code, down):
            if down {
                guard buttons.insert(code).inserted else { return false }
                addPulse(code, at: time)
            } else {
                buttons.remove(code)
            }
        case let .scroll(up):
            addPulse(up ? "WheelUp" : "WheelDown", at: time)
        }
        return true
    }

    mutating func clear() {
        keys.removeAll()
        buttons.removeAll()
        pulses.removeAll()
        typingUntil = 0
    }

    mutating func frame(cursor: CGPoint, preferences: Preferences, secure: Bool, time: TimeInterval) -> [String: Any] {
        sequence += 1
        if secure || preferences.paused { clear() }
        let privateMode = preferences.privacyMode || secure || preferences.paused
        let result: [String: Any] = [
            "seq": sequence, "keys": privateMode ? [] : keys.sorted(), "buttons": privateMode ? [] : buttons.sorted(),
            "pulses": privateMode ? [] : pulses,
            "cursor": ["x": cursor.x, "y": cursor.y],
            "privacy": preferences.privacyMode, "systemPrivacy": secure, "paused": preferences.paused,
            "typingActive": !secure && !preferences.paused && time < typingUntil,
        ]
        pulses.removeAll(keepingCapacity: true)
        return result
    }

    private mutating func addPulse(_ code: String, at time: TimeInterval) {
        pulseID += 1
        if pulses.count == 14 { pulses.removeFirst() }
        pulses.append(["id": pulseID, "code": code, "atMs": time])
    }
}
