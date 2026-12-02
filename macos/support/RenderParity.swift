// Developer-only comparison with the Canvas 2D renderer used in released Catz.
// Built separately by render-parity.sh. Never included in the Swift app.
import AppKit
import ImageIO
import UniformTypeIdentifiers
import WebKit

@main
struct RenderParity {
    @MainActor
    static func main() async throws {
        let arguments = CommandLine.arguments
        guard arguments.count >= 5 else { throw TestFailure("Pass the adapter, bundle, fixtures, and output directory") }
        let adapter = try String(contentsOfFile: arguments[1], encoding: .utf8)
        let renderer = try String(contentsOfFile: arguments[2], encoding: .utf8)
        let fixtures = try String(contentsOfFile: arguments[3], encoding: .utf8)
        let output = URL(fileURLWithPath: arguments[4], isDirectory: true)
        let reference = try ProcessInfo.processInfo.environment["CATZ_REFERENCE_RENDERER"].map {
            try String(contentsOfFile: $0, encoding: .utf8)
        } ?? renderer
        try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let web = BrowserCanvas()
        try await web.loadScripts(reference, fixtures)
        let native = try SharedCanvas(adapter: adapter, renderer: renderer)
        _ = try native.evaluate(fixtures)
        let selectors = arguments.dropFirst(5).filter { $0 != "--report-only" }
        let fixturesToRun = (try native.evaluate("catzParityCases").toArray() as? [String] ?? []).filter {
            selectors.isEmpty || selectors.contains($0)
        }
        guard !fixturesToRun.isEmpty else { throw TestFailure("No matching Catz parity fixtures") }

        var exact = 0
        var total = 0
        for fixture in fixturesToRun {
            for ratio in [1, 2] {
                let baseline = try await web.render(fixture, ratio: ratio)
                let result = try native.call(native.evaluate("globalThis"), "catzParityFixture",
                                             [fixture, ratio, native.evaluate("catzMakeCanvas")])
                guard let canvas = result.forProperty("canvas"), let id = result.forProperty("activeBreed")?.toString(),
                      let size = canvas.forProperty("width")?.toInt32(), let height = canvas.forProperty("height")?.toInt32(),
                      let nativeImage = try native.commands(for: canvas).image(width: Int(size), height: Int(height))
                else { throw TestFailure("Could not render \(fixture) in Swift") }
                guard id == baseline.breed else {
                    throw TestFailure("Canvas browser and Swift selected different cats for \(fixture)")
                }

                let prefix = output.appendingPathComponent("\(fixture)-\(ratio)x").path
                try write(baseline.image, to: URL(fileURLWithPath: prefix + "-reference.png"))
                try write(nativeImage, to: URL(fileURLWithPath: prefix + "-swift.png"))
                let delta = try PixelDelta(reference: baseline.image, candidate: nativeImage)
                total += 1
                if delta.exact { exact += 1 }
                print("\(fixture) \(ratio)x \(id) \(delta)")
            }
        }
        print("Pixel-identical frames \(exact)/\(total)")
        if exact != total && !arguments.contains("--report-only") { exit(EXIT_FAILURE) }
    }

    private static func write(_ image: CGImage, to url: URL) throws {
        guard let writer = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            throw TestFailure("Could not open \(url.lastPathComponent)")
        }
        CGImageDestinationAddImage(writer, image, nil)
        guard CGImageDestinationFinalize(writer) else { throw TestFailure("Could not write \(url.lastPathComponent)") }
    }
}

@MainActor
private final class BrowserCanvas: NSObject, WKNavigationDelegate {
    private let view: WKWebView
    private var didLoad: CheckedContinuation<Void, Error>?

    override init() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        view = WKWebView(frame: CGRect(x: 0, y: 0, width: 564, height: 480), configuration: configuration)
        super.init()
        view.navigationDelegate = self
    }

    func loadScripts(_ renderer: String, _ fixtures: String) async throws {
        try await withCheckedThrowingContinuation { continuation in
            didLoad = continuation
            view.loadHTMLString("<!doctype html><meta charset=utf-8><title>Catz Canvas parity</title><body></body>", baseURL: nil)
        }
        _ = try await view.evaluateJavaScript(renderer + "\n" + fixtures + "\nvoid 0")
    }

    func render(_ fixture: String, ratio: Int) async throws -> (image: CGImage, breed: String) {
        let result = try await view.callAsyncJavaScript("""
            const makeCanvas = (width, height) => {
                const surface = document.createElement("canvas");
                surface.width = width;
                surface.height = height;
                return surface;
            };
            const output = catzParityFixture(fixture, ratio, makeCanvas);
            return { image: output.canvas.toDataURL("image/png"), breed: output.activeBreed };
            """, arguments: ["fixture": fixture, "ratio": ratio], contentWorld: .page)
        guard let result = result as? [String: String], let url = result["image"], let breed = result["breed"],
              let bytes = Data(base64Encoded: String(url.dropFirst("data:image/png;base64,".count))),
              let source = CGImageSourceCreateWithData(bytes as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
        else { throw TestFailure("Could not read the reference for \(fixture)") }
        return (image, breed)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        didLoad?.resume()
        didLoad = nil
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        didLoad?.resume(throwing: error)
        didLoad = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        self.webView(webView, didFail: navigation, withError: error)
    }
}

private struct PixelDelta: CustomStringConvertible {
    let visible: Int
    let different: Int
    let mean: Double
    let mask: Int
    var exact: Bool { different == 0 }
    var description: String {
        String(format: "%d/%d pixels differ, %.2f mean absolute RGBA difference, %d mask changes at alpha 128",
               different, visible, mean, mask)
    }

    init(reference: CGImage, candidate: CGImage) throws {
        guard reference.width == candidate.width, reference.height == candidate.height else {
            throw TestFailure("Canvas and Swift frames have different dimensions")
        }
        let expected = try Self.pixels(reference)
        let actual = try Self.pixels(candidate)
        var visible = 0
        var different = 0
        var mask = 0
        var difference = 0
        for offset in stride(from: 0, to: expected.count, by: 4) {
            let alpha = offset + 3
            if expected[alpha] == 0 && actual[alpha] == 0 { continue }
            visible += 1
            if (expected[alpha] >= 128) != (actual[alpha] >= 128) { mask += 1 }
            var error = 0
            for channel in offset...alpha {
                error += abs(Int(expected[channel]) - Int(actual[channel]))
            }
            if error > 0 { different += 1 }
            difference += error
        }
        self.visible = visible
        self.different = different
        self.mask = mask
        mean = visible > 0 ? Double(difference) / (4 * Double(visible)) : 0
    }

    private static func pixels(_ image: CGImage) throws -> [UInt8] {
        var rgba = [UInt8](repeating: 0, count: image.width * image.height * 4)
        let rendered = rgba.withUnsafeMutableBytes { storage in
            guard let color = CGColorSpace(name: CGColorSpace.sRGB),
                  let context = CGContext(data: storage.baseAddress, width: image.width, height: image.height,
                                          bitsPerComponent: 8, bytesPerRow: image.width * 4, space: color,
                                          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
            else { return false }
            context.setBlendMode(.copy)
            context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
            return true
        }
        guard rendered else { throw TestFailure("Could not normalize a Catz frame to sRGB") }
        return rgba
    }
}

private struct TestFailure: LocalizedError {
    let message: String
    var errorDescription: String? { message }
    init(_ message: String) { self.message = message }
}
