import AppKit
import CoreText
import JavaScriptCore

enum CanvasFailure: LocalizedError {
    case javascript(String)
    case missingResource(String)

    var errorDescription: String? {
        switch self {
        case let .javascript(message): return message
        case let .missingResource(name): return "Missing Catz renderer resource: \(name)"
        }
    }
}

@MainActor
final class SharedCanvas {
    private let realm: JSContext

    convenience init() throws {
        func source(_ name: String) throws -> String {
            guard let url = Bundle.main.url(forResource: name, withExtension: "js") else {
                throw CanvasFailure.missingResource(name)
            }
            return try String(contentsOf: url, encoding: .utf8)
        }
        try self.init(adapter: source("CanvasAdapter"), renderer: source("DesktopRenderer"))
    }

    init(adapter: String, renderer: String) throws {
        guard let realm = JSContext() else { throw CanvasFailure.javascript("Could not create the Catz drawing context") }
        self.realm = realm
        let measureText: @convention(block) (String, String) -> Double = { font, text in
            CanvasText(font: font, text: text).width
        }
        realm.setObject(measureText, forKeyedSubscript: "catzMeasureText" as NSString)
        _ = try evaluate(adapter)
        _ = try evaluate(renderer)
        _ = try evaluate("globalThis.catzTakeCommands = canvas => JSON.stringify(canvas.getContext('2d').takeCommands());")
    }

    func evaluate(_ source: String) throws -> JSValue {
        realm.exception = nil
        let value = realm.evaluateScript(source)
        return try result(value)
    }

    func call(_ object: JSValue, _ method: String, _ arguments: [Any]) throws -> JSValue {
        realm.exception = nil
        let value = object.invokeMethod(method, withArguments: arguments)
        return try result(value)
    }

    func commands(for canvas: JSValue) throws -> CanvasFrame {
        let value = try call(realm.globalObject, "catzTakeCommands", [canvas])
        guard let json = value.toString() else {
            throw CanvasFailure.javascript("Catz did not return a canvas frame")
        }
        return try JSONDecoder().decode(CanvasFrame.self, from: Data(json.utf8))
    }

    func makeCanvas(width: Int, height: Int) throws -> JSValue {
        try call(realm.globalObject, "catzMakeCanvas", [width, height])
    }

    private func result(_ value: JSValue?) throws -> JSValue {
        if let error = realm.exception {
            throw CanvasFailure.javascript(error.toString() ?? "Catz rendering failed")
        }
        guard let value else { throw CanvasFailure.javascript("Catz did not return a drawing result") }
        return value
    }
}

struct CanvasFrame: Decodable {
    private let commands: [CanvasCommand]

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        commands = try container.decode([CanvasCommand].self)
    }

    func draw(in context: CGContext) {
        for command in commands { command.draw(in: context) }
    }

    func image(width: Int, height: Int) -> CGImage? {
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                      space: CanvasColor.space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        context.translateBy(x: 0, y: CGFloat(height))
        context.scaleBy(x: 1, y: -1)
        draw(in: context)
        return context.makeImage()
    }
}

private struct CanvasCommand: Decodable {
    enum Kind: String, Decodable { case save, restore, clear, clip, fill, stroke, text }

    var kind: Kind
    var parts: [CanvasPathPart]?
    var values: [CGFloat]?
    var transform: [CGFloat]?
    var style: CanvasStyle?
    var external: Bool?
    var furShadow: Bool?
    var rule: String?
    var text: String?

    func draw(in context: CGContext) {
        switch kind {
        case .save: context.saveGState()
        case .restore: context.restoreGState()
        case .clear:
            guard let values else { return }
            context.saveGState()
            context.concatenate(canvasTransform(transform))
            context.clear(canvasRect(values))
            context.restoreGState()
        case .clip, .fill, .stroke:
            guard let parts else { return }
            let matrix = canvasTransform(transform)
            let path = CGMutablePath()
            for part in parts { part.add(to: path, transform: external == true ? matrix : .identity) }
            let fillRule: CGPathFillRule = rule == "evenodd" ? .evenOdd : .winding
            if kind == .clip {
                context.addPath(path)
                context.clip(using: fillRule)
            } else if let style {
                context.saveGState()
                style.apply(to: context, fullShadowOpacity: furShadow == true)
                if kind == .stroke {
                    var undo = matrix.inverted()
                    context.concatenate(matrix)
                    context.addPath(path.copy(using: &undo) ?? path)
                    switch style.strokeStyle {
                    case let .color(color):
                        context.setStrokeColor(CanvasColor.parse(color))
                        context.strokePath()
                    case let .gradient(gradient):
                        context.replacePathWithStrokedPath()
                        context.clip()
                        gradient.draw(in: context)
                    }
                } else {
                    context.addPath(path)
                    switch style.fillStyle {
                    case let .color(color):
                        context.setFillColor(CanvasColor.parse(color))
                        context.fillPath(using: fillRule)
                    case let .gradient(gradient):
                        context.clip(using: fillRule)
                        context.concatenate(matrix)
                        gradient.draw(in: context)
                    }
                }
                context.restoreGState()
            }
        case .text:
            guard let style, let values, let text, case let .color(color) = style.fillStyle else { return }
            context.saveGState()
            style.apply(to: context)
            context.concatenate(canvasTransform(transform))
            CanvasText(font: style.font, text: text, color: CanvasColor.parse(color))
                .draw(at: canvasPoint(values, 0), alignment: style.textAlign, baseline: style.textBaseline, in: context)
            context.restoreGState()
        }
    }
}

private struct CanvasPathPart: Decodable {
    enum Kind: String, Decodable {
        case moveTo, lineTo, bezierCurveTo, quadraticCurveTo, arc, arcTo, ellipse, rect, roundRect, closePath, addPath
    }
    var kind: Kind
    var values: [CGFloat]?
    var transform: [CGFloat]?
    var parts: [CanvasPathPart]?

    func add(to path: CGMutablePath, transform base: CGAffineTransform) {
        let matrix = canvasTransform(transform).concatenating(base)
        let values = values ?? []
        switch kind {
        case .moveTo:
            path.move(to: canvasPoint(values, 0), transform: matrix)
        case .lineTo:
            path.addLine(to: canvasPoint(values, 0), transform: matrix)
        case .bezierCurveTo:
            path.addCurve(to: canvasPoint(values, 4), control1: canvasPoint(values, 0),
                          control2: canvasPoint(values, 2), transform: matrix)
        case .quadraticCurveTo:
            path.addQuadCurve(to: canvasPoint(values, 2), control: canvasPoint(values, 0), transform: matrix)
        case .closePath:
            path.closeSubpath()
        case .rect:
            path.addRect(canvasRect(values), transform: matrix)
        case .roundRect:
            let rect = canvasRect(values)
            let radius = min(values[4], rect.width / 2, rect.height / 2)
            path.addRoundedRect(in: rect, cornerWidth: radius, cornerHeight: radius, transform: matrix)
        case .arcTo:
            path.addArc(tangent1End: canvasPoint(values, 0), tangent2End: canvasPoint(values, 2), radius: values[4],
                        transform: matrix)
        case .arc:
            addArc(to: path, center: canvasPoint(values, 0), radius: values[2], start: values[3], end: values[4],
                   anticlockwise: values.count > 5 && values[5] != 0, transform: matrix)
        case .ellipse:
            let ellipse = CGAffineTransform(translationX: values[0], y: values[1])
                .rotated(by: values[4]).scaledBy(x: values[2], y: values[3]).concatenating(matrix)
            addArc(to: path, center: .zero, radius: 1, start: values[5], end: values[6],
                   anticlockwise: values.count > 7 && values[7] != 0, transform: ellipse)
        case .addPath:
            let subpath = CGMutablePath()
            for part in parts ?? [] { part.add(to: subpath, transform: matrix) }
            path.addPath(subpath)
        }
    }

    private func addArc(to path: CGMutablePath, center: CGPoint, radius: CGFloat, start: CGFloat, end: CGFloat,
                        anticlockwise: Bool, transform: CGAffineTransform) {
        let turn = CGFloat.pi * 2
        var delta = end - start
        if anticlockwise {
            delta = delta <= -turn ? -turn : delta.truncatingRemainder(dividingBy: turn)
            if delta > 0 { delta -= turn }
        } else {
            delta = delta >= turn ? turn : delta.truncatingRemainder(dividingBy: turn)
            if delta < 0 { delta += turn }
        }
        path.addRelativeArc(center: center, radius: radius, startAngle: start, delta: delta, transform: transform)
    }
}

private struct CanvasStyle: Decodable {
    var fillStyle: CanvasPaint
    var strokeStyle: CanvasPaint
    var lineWidth: CGFloat
    var lineJoin: String
    var lineCap: String
    var globalAlpha: CGFloat
    var shadowColor: String
    var shadowBlur: CGFloat
    var shadowOffsetX: CGFloat
    var shadowOffsetY: CGFloat
    var font: String
    var textAlign: String
    var textBaseline: String

    func apply(to context: CGContext, fullShadowOpacity: Bool = false) {
        context.setAlpha(fullShadowOpacity ? 1 : globalAlpha)
        context.setLineWidth(lineWidth)
        context.setLineJoin(lineJoin == "round" ? .round : lineJoin == "bevel" ? .bevel : .miter)
        context.setLineCap(lineCap == "round" ? .round : lineCap == "square" ? .square : .butt)
        let color = CanvasColor.parse(shadowColor)
        if color.alpha > 0, shadowBlur > 0 || shadowOffsetX != 0 || shadowOffsetY != 0 {
            context.setShadow(offset: CGSize(width: shadowOffsetX, height: shadowOffsetY), blur: shadowBlur, color: color)
        }
    }
}

private enum CanvasPaint: Decodable {
    case color(String)
    case gradient(CanvasGradient)

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let color = try? container.decode(String.self) {
            self = .color(color)
        } else {
            self = .gradient(try container.decode(CanvasGradient.self))
        }
    }
}

private struct CanvasGradient: Decodable {
    struct Stop: Decodable {
        var offset: CGFloat
        var color: String
    }
    var kind: String
    var values: [CGFloat]
    var stops: [Stop]

    func draw(in context: CGContext) {
        let stops = stops.enumerated().sorted {
            $0.element.offset == $1.element.offset ? $0.offset < $1.offset : $0.element.offset < $1.element.offset
        }.map(\.element)
        let colors = stops.map { CanvasColor.parse($0.color) }
        guard !colors.isEmpty, let gradient = CGGradient(colorsSpace: CanvasColor.space, colors: colors as CFArray,
                                                        locations: stops.map(\.offset)) else { return }
        let options: CGGradientDrawingOptions = [.drawsBeforeStartLocation, .drawsAfterEndLocation]
        if kind == "linear" {
            context.drawLinearGradient(gradient, start: canvasPoint(values, 0), end: canvasPoint(values, 2), options: options)
        } else {
            context.drawRadialGradient(gradient, startCenter: canvasPoint(values, 0), startRadius: values[2],
                                       endCenter: canvasPoint(values, 3), endRadius: values[5], options: options)
        }
    }
}

private enum CanvasColor {
    static let space = CGColorSpace(name: CGColorSpace.sRGB)!

    static func parse(_ value: String) -> CGColor {
        if value.hasPrefix("#") {
            var hex = String(value.dropFirst())
            if hex.count == 3 || hex.count == 4 { hex = hex.map { "\($0)\($0)" }.joined() }
            if hex.count == 6 { hex += "ff" }
            if let rgba = UInt32(hex, radix: 16), hex.count == 8 {
                return make(CGFloat((rgba >> 24) & 255) / 255, CGFloat((rgba >> 16) & 255) / 255,
                            CGFloat((rgba >> 8) & 255) / 255, CGFloat(rgba & 255) / 255)
            }
        }
        if value.hasPrefix("rgb"), let start = value.firstIndex(of: "("), let end = value.lastIndex(of: ")") {
            let parts = value[value.index(after: start)..<end].split { " ,/".contains($0) }
            if parts.count == 3 || parts.count == 4 {
                func component(_ index: Int, _ scale: CGFloat) -> CGFloat {
                    let part = parts[index]
                    if part.hasSuffix("%") { return CGFloat(Double(part.dropLast()) ?? 0) / 100 }
                    return CGFloat(Double(part) ?? 0) / scale
                }
                return make(component(0, 255), component(1, 255), component(2, 255),
                            parts.count == 4 ? component(3, 1) : 1)
            }
        }
        return make(0, 0, 0, value == "transparent" ? 0 : 1)
    }

    private static func make(_ red: CGFloat, _ green: CGFloat, _ blue: CGFloat, _ alpha: CGFloat) -> CGColor {
        CGColor(colorSpace: space, components: [red, green, blue, alpha])!
    }
}

private struct CanvasText {
    private let font: NSFont
    private let line: CTLine
    var width: Double { CTLineGetTypographicBounds(line, nil, nil, nil) }

    init(font css: String, text: String, color: CGColor = CGColor(gray: 0, alpha: 1)) {
        let fields = css.split(separator: " ")
        let size = fields.first { $0.hasSuffix("px") }.flatMap { Double($0.dropLast(2)) } ?? 10
        let semibold = fields.first == "600"
        if css.contains("Georgia"), let georgia = NSFont(name: semibold ? "Georgia-Bold" : "Georgia", size: CGFloat(size)) {
            font = georgia
        } else {
            font = NSFont.systemFont(ofSize: CGFloat(size), weight: semibold ? .semibold : .regular)
        }
        let string = NSAttributedString(string: text, attributes: [
            kCTFontAttributeName as NSAttributedString.Key: font,
            kCTForegroundColorAttributeName as NSAttributedString.Key: color,
        ])
        line = CTLineCreateWithAttributedString(string)
    }

    func draw(at point: CGPoint, alignment: String, baseline: String, in context: CGContext) {
        let x = alignment == "center" ? point.x - CGFloat(width) / 2 : point.x
        let y = baseline == "middle" ? point.y + (font.ascender + font.descender) / 2 : point.y
        context.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        context.textPosition = CGPoint(x: x, y: y)
        CTLineDraw(line, context)
    }
}

private func canvasTransform(_ values: [CGFloat]?) -> CGAffineTransform {
    guard let values else { return .identity }
    return CGAffineTransform(a: values[0], b: values[1], c: values[2], d: values[3], tx: values[4], ty: values[5])
}

private func canvasPoint(_ values: [CGFloat], _ index: Int) -> CGPoint {
    CGPoint(x: values[index], y: values[index + 1])
}

private func canvasRect(_ values: [CGFloat]) -> CGRect {
    CGRect(x: values[0], y: values[1], width: values[2], height: values[3])
}
