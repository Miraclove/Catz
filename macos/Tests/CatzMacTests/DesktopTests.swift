import AppKit
import XCTest
@testable import CatzMac

final class DesktopTests: XCTestCase {
    func testKeyFeedbackFiltersSecureInputAndRepeats() {
        XCTAssertNil(KeyFeedback.event(keyCode: 0, repeated: false, secure: true, privateMode: false))
        XCTAssertNil(KeyFeedback.event(keyCode: 0, repeated: false, secure: true, privateMode: true))
        XCTAssertNil(KeyFeedback.event(keyCode: 0, repeated: true, secure: false, privateMode: false))
        guard case .anonymousKey? = KeyFeedback.event(keyCode: 0, repeated: false, secure: false, privateMode: true) else {
            return XCTFail("Privacy mode must discard the physical key and its label.")
        }
        guard case .key(.left, "A")? = KeyFeedback.event(keyCode: 0, repeated: false, secure: false, privateMode: false) else {
            return XCTFail("Normal ANSI keyboard feedback should select the expected paw.")
        }
    }

    func testPassthroughKeepsTheRecoveryButtonInteractive() {
        let face = CGPoint(x: 207, y: 124)
        let leaf = CGPoint(x: CatRenderer.recoveryRect.midX, y: CatRenderer.recoveryRect.midY)
        XCTAssertTrue(CatRenderer.interactive(at: face, passThrough: false))
        XCTAssertFalse(CatRenderer.interactive(at: CGPoint(x: 12, y: 12), passThrough: false))
        XCTAssertFalse(CatRenderer.interactive(at: face, passThrough: true))
        XCTAssertTrue(CatRenderer.interactive(at: leaf, passThrough: true))
    }

    func testNativeRendererLeavesTheDesktopVisibleAroundTheCat() throws {
        let width = Int(CatRenderer.sceneSize.width)
        let height = Int(CatRenderer.sceneSize.height)
        let buffer = try XCTUnwrap(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                            bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
                                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        buffer.translateBy(x: 0, y: CGFloat(height))
        buffer.scaleBy(x: 1, y: -1)
        CatRenderer.drawDesk(pose: PetPose(), in: buffer)
        CatRenderer.drawCat(.black, pose: PetPose(), in: buffer)
        let bytes = try XCTUnwrap(buffer.data).assumingMemoryBound(to: UInt8.self)
        func alpha(_ x: Int, _ y: Int) -> UInt8 { bytes[(y * width + x) * 4 + 3] }
        XCTAssertEqual(alpha(8, 8), 0)
        XCTAssertEqual(alpha(width - 8, height - 8), 0)
        XCTAssertEqual(alpha(207, 150), 255)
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
