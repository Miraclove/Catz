import AppKit
import SwiftUI

struct CatProfile: Identifiable, Codable, Equatable {
    struct Marking: Codable, Equatable {
        var kind: String?
        var color: String
        var points: [[Double]]
    }

    var id: String
    var name: String
    var fur: String
    var edge: String
    var iris: String
    var whisker: String
    var point: String?
    var legs: String?
    var ears: String?
    var faceMask: String?
    var muzzle: String?
    var chest: String?
    var paws: String?
    var faceMarkings: [Marking]?
    var backMarkings: [Marking]?
    var tabby: Bool = false
    var blaze: Bool = false

    static let black = CatProfile(id: "black", name: "Black Cat", fur: "#19171b", edge: "#333036",
                                  iris: "#e5f672", whisker: "#b4aead")
    static let builtIn = [
        black,
        CatProfile(id: "siamese", name: "Siamese", fur: "#eee2cf", edge: "#6c594a",
                   iris: "#69d1ff", whisker: "#675044", point: "#3d2c22"),
        CatProfile(id: "huangzongzi", name: "Orange Tabby", fur: "#d79754", edge: "#8c603d",
                   iris: "#b7be73", whisker: "#fff5df", tabby: true),
        CatProfile(id: "ragdoll", name: "Ragdoll", fur: "#f3eee6", edge: "#b8aa99",
                   iris: "#7eb7d7", whisker: "#ffffff", point: "#8b7d70", faceMask: "#8b7d70",
                   muzzle: "#fffdf8", chest: "#fffdf8", paws: "#fffdf8", blaze: true),
    ]

    var isBuiltIn: Bool { Self.builtIn.contains { $0.id == id } }

    func displayName(language: String) -> String {
        isBuiltIn ? Labels.text(name, language) : name
    }

}

struct Preferences: Codable, Equatable {
    var language = "en"
    var breed = "black"
    var scale = 1.0
    var reducedMotion = false
    var handoverAnimation = true
    var alwaysOnTop = true
    var clickThrough = false
    var paused = false
    var privacyMode = false
    var showKeyBubbles = true
    var showKeyLabels: Bool?
    var keyboardSound = false
    var mouseSound = false
    var customCats: [CatProfile] = []

    var profiles: [CatProfile] { CatProfile.builtIn + customCats }
    var selectedCat: CatProfile { profiles.first { $0.id == breed } ?? .black }
    var keycapLabels: Bool {
        get { showKeyLabels ?? false }
        set { showKeyLabels = newValue }
    }
}

@MainActor
final class CatzModel: ObservableObject {
    @Published var preferences: Preferences {
        didSet {
            guard preferences != oldValue else { return }
            if let data = try? JSONEncoder().encode(preferences) {
                defaults.set(data, forKey: "preferences")
            }
            didChange?(oldValue)
        }
    }
    @Published private(set) var activeCat: CatProfile
    @Published private(set) var portrait: NSImage
    private(set) var hasActivePortrait = false
    @Published var isVisible = true
    @Published var inputConnected = false

    var didChange: ((Preferences) -> Void)?
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        var loaded = defaults.data(forKey: "preferences")
            .flatMap { try? JSONDecoder().decode(Preferences.self, from: $0) } ?? Preferences()
        loaded.scale = min(1.4, max(0.65, loaded.scale))
        if !Labels.languages.contains(where: { $0.id == loaded.language }) { loaded.language = "en" }
        preferences = loaded
        activeCat = loaded.selectedCat
        portrait = Bundle.main.url(forResource: "Catz", withExtension: "icns")
            .flatMap(NSImage.init(contentsOf:)) ?? NSImage(size: NSSize(width: 64, height: 64))
    }

    func activate(_ cat: CatProfile, portrait: NSImage) {
        activeCat = cat
        self.portrait = portrait
        hasActivePortrait = true
    }

    func save(_ draft: CatProfile) {
        var cat = draft
        let name = cat.name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return }
        cat.name = String(name.prefix(40))
        var next = preferences
        if let index = next.customCats.firstIndex(where: { $0.id == cat.id }) {
            next.customCats[index] = cat
        } else {
            next.customCats.append(cat)
        }
        next.breed = cat.id
        preferences = next
    }

    func label(_ key: String) -> String { Labels.text(key, preferences.language) }
}

enum Labels {
    struct Language: Decodable, Identifiable {
        var id: String
        var label: String
    }

    private struct Catalog: Decodable {
        var languages: [Language]
        var strings: [String: [String: String]]
    }

    private static let catalog = Bundle.main.url(forResource: "Labels", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }
        .flatMap { try? JSONDecoder().decode(Catalog.self, from: $0) }

    static var languages: [Language] { catalog?.languages ?? [.init(id: "en", label: "English")] }

    static func text(_ key: String, _ language: String) -> String {
        catalog?.strings[language]?[key] ?? key
    }
}

extension NSColor {
    convenience init(hex: String) {
        let rgb = UInt32(hex.dropFirst(), radix: 16) ?? 0x19171b
        self.init(srgbRed: CGFloat((rgb >> 16) & 255) / 255,
                  green: CGFloat((rgb >> 8) & 255) / 255,
                  blue: CGFloat(rgb & 255) / 255, alpha: 1)
    }

    var rgbHex: String {
        guard let rgb = usingColorSpace(.sRGB) else { return "#19171b" }
        return String(format: "#%02x%02x%02x", Int((rgb.redComponent * 255).rounded()),
                      Int((rgb.greenComponent * 255).rounded()), Int((rgb.blueComponent * 255).rounded()))
    }

    var luminance: CGFloat {
        let rgb = usingColorSpace(.sRGB) ?? .black
        return rgb.redComponent * 0.213 + rgb.greenComponent * 0.715 + rgb.blueComponent * 0.072
    }

    func mixed(with other: NSColor, by amount: CGFloat) -> NSColor {
        blended(withFraction: amount, of: other) ?? self
    }
}
