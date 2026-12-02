import AppKit
import XCTest
@testable import CatzMac

final class DesktopTests: XCTestCase {
    func testKeyboardFrameKeepsOnlyThePhysicalKeyAndFiltersSecureInput() {
        XCTAssertNil(KeyFeedback.event(keyCode: 0, down: true, secure: true, privateMode: false))
        XCTAssertNil(KeyFeedback.event(keyCode: 0, down: true, secure: true, privateMode: true))
        XCTAssertEqual(KeyFeedback.event(keyCode: 0, down: true, secure: false, privateMode: true), .anonymousKey)
        XCTAssertEqual(KeyFeedback.event(keyCode: 0, down: true, secure: false, privateMode: false),
                       .key("KeyA", down: true))

        var events = SceneInput()
        XCTAssertTrue(events.receive(.key("KeyF", down: true), at: 999))
        XCTAssertFalse(events.receive(.key("KeyF", down: true), at: 1_000))
        let first = events.frame(cursor: .zero, preferences: Preferences(), secure: false, time: 1_000)
        XCTAssertEqual(first["keys"] as? [String], ["KeyF"])
        XCTAssertEqual((first["pulses"] as? [[String: Any]])?.count, 1)
        let blocked = events.frame(cursor: .zero, preferences: Preferences(), secure: true, time: 1_001)
        XCTAssertEqual(blocked["keys"] as? [String], [])
        XCTAssertEqual((blocked["pulses"] as? [[String: Any]])?.count, 0)
    }

    @MainActor
    func testSharedRendererRetainsTransparencyAndChangesActivePortraitAtHandover() async throws {
        guard let renderer = ProcessInfo.processInfo.environment["CATZ_DESKTOP_RENDERER"] else {
            throw XCTSkip("Set CATZ_DESKTOP_RENDERER to the bundle produced by build-renderer.mjs")
        }
        let support = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("support")
        let adapter = try String(contentsOf: support.appendingPathComponent("CanvasAdapter.js"), encoding: .utf8)
        let bundle = try String(contentsOfFile: renderer, encoding: .utf8)
        let scene = try DesktopScene(host: SharedCanvas(adapter: adapter, renderer: bundle))
        var settings = Preferences()
        try scene.configure(settings, at: 0, animate: false, reducedMotion: false)
        let (initial, first) = try scene.draw(elapsed: 20, time: 10_020, delta: 0.02, scale: 1)
        XCTAssertEqual(initial, "black")
        let pixels = try XCTUnwrap(first.dataProvider?.data) as Data
        func alpha(_ x: Int, _ y: Int) -> UInt8 { pixels[y * first.bytesPerRow + x * 4 + 3] }
        XCTAssertEqual(alpha(8, 8), 0)
        XCTAssertEqual(alpha(first.width - 8, first.height - 8), 0)
        XCTAssertEqual(alpha(230, 210), 255)
        XCTAssertTrue(try scene.hits(CGPoint(x: 230, y: 210)))
        XCTAssertFalse(try scene.hits(CGPoint(x: 12, y: 12)))

        settings.breed = "ragdoll"
        try scene.configure(settings, at: 40, animate: true, reducedMotion: false)
        let (resident, _) = try scene.draw(elapsed: 1_040, time: 11_040, delta: 0.02, scale: 1)
        let (visitor, _) = try scene.draw(elapsed: 8_140, time: 18_140, delta: 0.02, scale: 1)
        XCTAssertEqual(resident, "black")
        XCTAssertEqual(visitor, "ragdoll")
        XCTAssertNotEqual(try scene.portrait(.black).tiffRepresentation,
                          try scene.portrait(settings.selectedCat).tiffRepresentation)
        let views = try ["front", "side", "back"].map {
            try XCTUnwrap(scene.studioPreview(settings.selectedCat, angle: $0).tiffRepresentation)
        }
        XCTAssertEqual(Set(views).count, 3)
    }

    @MainActor
    func testSavingACustomCatPreservesItsNameAndAppearanceAcrossLaunches() async throws {
        let suite = "CatzTests.\(UUID())"
        let store = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { store.removePersistentDomain(forName: suite) }
        let model = CatzModel(defaults: store)
        var profile = CatProfile.black
        profile.id = "custom-test"
        profile.name = "布丁 Mochi"
        profile.iris = "#6acaff"
        profile.blaze = true
        model.save(profile)
        profile.fur = "#375651"
        model.save(profile)

        let reopened = CatzModel(defaults: store)
        XCTAssertEqual(reopened.preferences.customCats, [profile])
        XCTAssertEqual(reopened.activeCat, profile)
        XCTAssertEqual(reopened.activeCat.displayName(language: "fr"), "布丁 Mochi")
    }
}
