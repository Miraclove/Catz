import AppKit

struct PetPose {
    var time: TimeInterval = 0
    var gaze = CGPoint.zero
    var leftTap: CGFloat = 0
    var rightTap: CGFloat = 0
    var mouseTap: CGFloat = 0
    var reducedMotion = false

    var breath: CGFloat { reducedMotion ? 0 : sin(time * 1.85) * 1.7 }
    var blink: CGFloat {
        let phase = time.truncatingRemainder(dividingBy: 4.9)
        guard !reducedMotion, phase > 4.66, phase < 4.87 else { return 1 }
        return max(0.07, abs(phase - 4.765) / 0.105)
    }
}

enum CatRenderer {
    static let sceneSize = CGSize(width: 430, height: 360)
    static let recoveryRect = CGRect(x: 327, y: 240, width: 42, height: 32)

    static func interactive(at point: CGPoint, passThrough: Bool) -> Bool {
        if passThrough { return recoveryRect.contains(point) }
        return CGRect(x: 141, y: 65, width: 128, height: 116).contains(point)
            || CGRect(x: 144, y: 157, width: 130, height: 143).contains(point)
            || CGRect(x: 264, y: 209, width: 79, height: 62).contains(point)
            || CGRect(x: 109, y: 281, width: 262, height: 57).contains(point)
            || CGRect(x: 63, y: 278, width: 49, height: 51).contains(point)
    }

    static func portrait(of profile: CatProfile, size: CGFloat = 64) -> NSImage {
        let image = NSImage(size: CGSize(width: size, height: size), flipped: true) { _ in
            guard let context = NSGraphicsContext.current?.cgContext else { return false }
            context.scaleBy(x: size / 64, y: size / 64)
            let paper = profile.hasDarkFur ? NSColor(hex: "#f5eee1") : NSColor(hex: "#343e38")
            fill(rounded(CGRect(x: 1, y: 1, width: 62, height: 62), 13), paper, in: context)
            context.translateBy(x: 32, y: 34)
            context.scaleBy(x: 0.44, y: 0.44)
            drawHead(profile, pose: PetPose(reducedMotion: true), in: context)
            return true
        }
        image.isTemplate = false
        return image
    }

    static func drawDesk(pose: PetPose, in ctx: CGContext) {
        shade(ellipse(111, 318, 261, 26), center: CGPoint(x: 243, y: 327),
              radius: 121, from: NSColor.black.withAlphaComponent(0.21), to: .clear, in: ctx)
        let casePath = CGMutablePath()
        casePath.move(to: CGPoint(x: 134, y: 283))
        casePath.addLine(to: CGPoint(x: 350, y: 283))
        casePath.addQuadCurve(to: CGPoint(x: 354, y: 286), control: CGPoint(x: 352, y: 283))
        casePath.addLine(to: CGPoint(x: 369, y: 330))
        casePath.addQuadCurve(to: CGPoint(x: 364, y: 337), control: CGPoint(x: 371, y: 337))
        casePath.addLine(to: CGPoint(x: 114, y: 337))
        casePath.addQuadCurve(to: CGPoint(x: 110, y: 330), control: CGPoint(x: 108, y: 337))
        casePath.addLine(to: CGPoint(x: 130, y: 287))
        casePath.addQuadCurve(to: CGPoint(x: 134, y: 283), control: CGPoint(x: 131, y: 283))
        casePath.closeSubpath()
        fill(casePath, NSColor(hex: "#322b30"), in: ctx)
        let counts = [14, 14, 13, 12, 10]
        for (row, count) in counts.enumerated() {
            let y = CGFloat(row)
            let left = 137 - 4 * y
            let width = 209 + 6 * y
            let cell = width / CGFloat(count)
            for key in 0..<count {
                let leftSide = key < count / 2
                let tap = leftSide ? pose.leftTap : pose.rightTap
                let pressed = tap > 0.26 && key == count / 2 + (leftSide ? -2 : 1) && row == 2
                let warmKey = (key == 0 && row == 0) || (row == 4 && key == count - 1)
                let ink = pressed ? "#ca9a50" : warmKey ? "#d7ad75" : ((key + row) % 5 == 0 ? "#e1d9cc" : "#f3eddf")
                let keyY = 287 + y * 8.3 + (pressed ? 1.2 : 0)
                let rect = CGRect(x: left + CGFloat(key) * cell, y: keyY, width: cell - 2.2, height: 6.6)
                fill(rounded(rect.offsetBy(dx: 0, dy: 0.9), 1.6), NSColor(hex: "#8b7d74"), in: ctx)
                fill(rounded(rect, 1.5), NSColor(hex: ink), in: ctx)
            }
        }

        ctx.saveGState()
        ctx.translateBy(x: 88, y: 307)
        ctx.rotate(by: .pi / 8)
        let shell = rounded(CGRect(x: -19, y: -27, width: 38, height: 54), 17)
        fill(shell, NSColor(hex: "#e9e0d0"), in: ctx)
        stroke(shell, NSColor(hex: "#74685e"), width: 1.2, in: ctx)
        let top = rounded(CGRect(x: -17, y: -25, width: 34, height: 38), 14)
        fill(top, NSColor(hex: "#f7f0e4"), in: ctx)
        let split = CGMutablePath()
        split.move(to: CGPoint(x: -17, y: -6))
        split.addQuadCurve(to: CGPoint(x: 17, y: -6), control: CGPoint(x: 0, y: -11))
        stroke(split, NSColor(hex: "#c1b5a5"), width: 0.75, in: ctx)
        fill(rounded(CGRect(x: -3.1, y: -16, width: 6.2, height: 11), 3),
             NSColor(hex: pose.mouseTap > 0.25 ? "#9a6736" : "#c69b60"), in: ctx)
        ctx.restoreGState()
    }

    static func drawCat(_ profile: CatProfile, pose: PetPose, shift: CGFloat = 0,
                        opacity: CGFloat = 1, in ctx: CGContext) {
        ctx.saveGState()
        ctx.setAlpha(opacity)
        ctx.translateBy(x: 207 + shift, y: 124)
        let fur = NSColor(hex: profile.fur)
        let edge = NSColor(hex: profile.edge)
        let tail = CGMutablePath()
        let tip = pose.reducedMotion ? 0 : sin(pose.time * 2.2) * 8
        tail.move(to: CGPoint(x: 37, y: 127))
        tail.addCurve(to: CGPoint(x: 121, y: 96 + tip), control1: CGPoint(x: 77, y: 166), control2: CGPoint(x: 98, y: 102 + tip))
        tail.addCurve(to: CGPoint(x: 132, y: 104 + tip), control1: CGPoint(x: 130, y: 94 + tip), control2: CGPoint(x: 137, y: 98 + tip))
        tail.addCurve(to: CGPoint(x: 39, y: 148), control1: CGPoint(x: 104, y: 109 + tip), control2: CGPoint(x: 89, y: 171))
        tail.closeSubpath()
        fill(tail, NSColor(hex: profile.point ?? profile.fur), in: ctx)
        stroke(tail, edge, width: 1, in: ctx)
        if profile.tabby {
            ctx.saveGState()
            ctx.addPath(tail)
            ctx.clip()
            for n in 0..<4 {
                let x = CGFloat(n) * 12 + 81
                fill(ellipse(x, 104, 8.5, 60), edge.withAlphaComponent(0.52), in: ctx)
            }
            ctx.restoreGState()
        }

        let body = CGMutablePath()
        body.move(to: CGPoint(x: -36, y: 29 + pose.breath))
        body.addCurve(to: CGPoint(x: -55, y: 143), control1: CGPoint(x: -44, y: 55), control2: CGPoint(x: -73, y: 111))
        body.addCurve(to: CGPoint(x: 43, y: 153), control1: CGPoint(x: -54, y: 172), control2: CGPoint(x: 33, y: 170))
        body.addCurve(to: CGPoint(x: 37, y: 25 + pose.breath), control1: CGPoint(x: 67, y: 152), control2: CGPoint(x: 56, y: 89))
        body.closeSubpath()
        shade(body, center: CGPoint(x: -35, y: 69), radius: 117, from: fur.mixed(with: .white, by: 0.08),
              to: fur, in: ctx)
        stroke(body, edge, width: 0.95, in: ctx)

        if profile.tabby || profile.chest != nil {
            ctx.saveGState()
            ctx.addPath(body)
            ctx.clip()
            if profile.tabby {
                for i in 0..<4 {
                    let y = CGFloat(i) * 18 + 58
                    for side in [-1.0, 1.0] {
                        let stripe = CGMutablePath()
                        stripe.move(to: CGPoint(x: side * 64, y: y))
                        stripe.addQuadCurve(to: CGPoint(x: side * 25, y: y + 20), control: CGPoint(x: side * 34, y: y + 5))
                        stripe.addQuadCurve(to: CGPoint(x: side * 64, y: y + 7), control: CGPoint(x: side * 44, y: y + 15))
                        stripe.closeSubpath()
                        fill(stripe, edge.withAlphaComponent(0.5), in: ctx)
                    }
                }
            }
            if let chest = profile.chest {
                let bib = CGMutablePath()
                bib.move(to: CGPoint(x: -16, y: 26))
                bib.addQuadCurve(to: CGPoint(x: 22, y: 58), control: CGPoint(x: 23, y: 25))
                bib.addCurve(to: CGPoint(x: 17, y: 151), control1: CGPoint(x: 39, y: 96), control2: CGPoint(x: 19, y: 115))
                bib.addQuadCurve(to: CGPoint(x: -26, y: 139), control: CGPoint(x: -9, y: 162))
                bib.addCurve(to: CGPoint(x: -16, y: 26), control1: CGPoint(x: -26, y: 102), control2: CGPoint(x: -46, y: 62))
                bib.closeSubpath()
                fill(bib, NSColor(hex: chest), in: ctx)
            }
            ctx.restoreGState()
        }

        let paw = NSColor(hex: profile.paws ?? profile.point ?? profile.fur)
        fill(ellipse(-53, 139, 36, 26), paw, in: ctx)
        fill(ellipse(23, 139, 39, 26), paw, in: ctx)
        let reach = max(0, pose.mouseTap)
        drawForeleg(from: CGPoint(x: -34, y: 67 + pose.breath),
                    to: CGPoint(x: -26 - 84 * reach - 7 * pose.leftTap, y: 157 + 15 * pose.leftTap + 19 * reach),
                    fur: fur, edge: edge, paw: paw, in: ctx)
        drawForeleg(from: CGPoint(x: 35, y: 65 + pose.breath),
                    to: CGPoint(x: 30 + 12 * pose.rightTap, y: 157 + 17 * pose.rightTap),
                    fur: fur, edge: edge, paw: paw, in: ctx)
        ctx.translateBy(x: pose.gaze.x * 6, y: pose.breath + pose.gaze.y * 4)
        ctx.rotate(by: pose.gaze.x * 0.055)
        drawHead(profile, pose: pose, in: ctx)
        ctx.restoreGState()
    }

    private static let headPath: CGPath = {
        let path = CGMutablePath()
        path.move(to: CGPoint(x: -47, y: 36))
        path.addCurve(to: CGPoint(x: -46, y: -17), control1: CGPoint(x: -60, y: 28), control2: CGPoint(x: -59, y: 4))
        path.addCurve(to: CGPoint(x: -38, y: -58), control1: CGPoint(x: -44, y: -29), control2: CGPoint(x: -44, y: -64))
        path.addCurve(to: CGPoint(x: -16, y: -29), control1: CGPoint(x: -31, y: -53), control2: CGPoint(x: -21, y: -41))
        path.addQuadCurve(to: CGPoint(x: 17, y: -30), control: CGPoint(x: 1, y: -36))
        path.addCurve(to: CGPoint(x: 39, y: -59), control1: CGPoint(x: 23, y: -40), control2: CGPoint(x: 36, y: -65))
        path.addCurve(to: CGPoint(x: 47, y: -17), control1: CGPoint(x: 46, y: -55), control2: CGPoint(x: 44, y: -31))
        path.addCurve(to: CGPoint(x: 49, y: 35), control1: CGPoint(x: 59, y: 10), control2: CGPoint(x: 57, y: 28))
        path.addCurve(to: CGPoint(x: -47, y: 36), control1: CGPoint(x: 27, y: 56), control2: CGPoint(x: -29, y: 54))
        path.closeSubpath()
        return path
    }()

    private static func drawHead(_ profile: CatProfile, pose: PetPose, in ctx: CGContext) {
        let fur = NSColor(hex: profile.fur)
        let edge = NSColor(hex: profile.edge)
        shade(headPath, center: CGPoint(x: -29, y: -19), radius: 91,
              from: fur.mixed(with: .white, by: 0.075), to: fur, in: ctx)
        ctx.saveGState()
        ctx.addPath(headPath)
        ctx.clip()
        if let color = profile.faceMask ?? profile.point {
            let mask = NSColor(hex: color)
            shade(headPath, center: CGPoint(x: 1, y: 12), radius: 45, from: mask,
                  to: mask.withAlphaComponent(0), in: ctx)
        }
        if let color = profile.ears ?? profile.point {
            for sign in [-1.0, 1.0] {
                let ear = CGMutablePath()
                ear.move(to: CGPoint(x: sign * 48, y: -64))
                ear.addLine(to: CGPoint(x: sign * 16, y: -37))
                ear.addQuadCurve(to: CGPoint(x: sign * 47, y: -21), control: CGPoint(x: sign * 28, y: -34))
                ear.closeSubpath()
                fill(ear, NSColor(hex: color), in: ctx)
            }
        }
        if profile.tabby {
            for x in [-17.0, 0, 17] {
                let mark = CGMutablePath()
                mark.move(to: CGPoint(x: x - 5, y: -35))
                mark.addQuadCurve(to: CGPoint(x: x * 0.71, y: -8), control: CGPoint(x: x - 1, y: -20))
                mark.addQuadCurve(to: CGPoint(x: x + 4, y: -37), control: CGPoint(x: x + 4, y: -14))
                mark.closeSubpath()
                fill(mark, edge.withAlphaComponent(0.8), in: ctx)
            }
            for side in [-1.0, 1.0] {
                for y in [12.0, 22] {
                    let stripe = CGMutablePath()
                    stripe.move(to: CGPoint(x: side * 57, y: y - 8))
                    stripe.addQuadCurve(to: CGPoint(x: side * 27, y: y + 10), control: CGPoint(x: side * 41, y: y + 4))
                    stripe.addQuadCurve(to: CGPoint(x: side * 57, y: y - 2), control: CGPoint(x: side * 41, y: y + 12))
                    stripe.closeSubpath()
                    fill(stripe, edge.withAlphaComponent(0.62), in: ctx)
                }
            }
        }
        if profile.blaze {
            let blaze = CGMutablePath()
            blaze.move(to: CGPoint(x: 0, y: -29))
            blaze.addCurve(to: CGPoint(x: 22, y: 44), control1: CGPoint(x: 11, y: 0), control2: CGPoint(x: 9, y: 23))
            blaze.addQuadCurve(to: CGPoint(x: -25, y: 40), control: CGPoint(x: 0, y: 51))
            blaze.addCurve(to: CGPoint(x: 0, y: -29), control1: CGPoint(x: -8, y: 21), control2: CGPoint(x: -8, y: -6))
            fill(blaze, NSColor(hex: profile.muzzle ?? "#fff8eb"), in: ctx)
        }
        if let color = profile.muzzle {
            fill(ellipse(-24, 19, 48, 26), NSColor(hex: color), in: ctx)
        }
        ctx.restoreGState()
        stroke(headPath, edge, width: 0.95, in: ctx)

        let iris = NSColor(hex: profile.iris)
        for x in [-21.0, 21] {
            let y = pose.gaze.y * 2
            let h = 25 * pose.blink
            if h < 3 {
                let lid = CGMutablePath()
                lid.move(to: CGPoint(x: x - 11, y: y))
                lid.addQuadCurve(to: CGPoint(x: x + 11, y: y), control: CGPoint(x: x, y: y + 5))
                stroke(lid, iris.mixed(with: edge, by: 0.3), width: 1.4, in: ctx)
                continue
            }
            let eye = ellipse(x - 14, y - h / 2, 28, h)
            shade(eye, center: CGPoint(x: x - 3, y: y - 5), radius: 19,
                  from: iris.mixed(with: .white, by: 0.22), to: iris, in: ctx)
            ctx.saveGState()
            ctx.addPath(eye)
            ctx.clip()
            let pupilX = x + pose.gaze.x * 6.5
            fill(ellipse(pupilX - 4.2, y - h * 0.36, 8.4, h * 0.79), NSColor(hex: "#17151a"), in: ctx)
            fill(ellipse(pupilX - 3.1, y - h * 0.28, 2.1, 2.4), .white.withAlphaComponent(0.68), in: ctx)
            ctx.restoreGState()
        }

        if profile.fur != CatProfile.black.fur || profile.muzzle != nil {
            let nose = CGMutablePath()
            nose.move(to: CGPoint(x: -3.5, y: 16))
            nose.addQuadCurve(to: CGPoint(x: 3.5, y: 16), control: CGPoint(x: 0, y: 13))
            nose.addQuadCurve(to: CGPoint(x: -3.5, y: 16), control: CGPoint(x: 0, y: 22))
            nose.closeSubpath()
            fill(nose, NSColor(hex: "#a6756e"), in: ctx)
        }
        let whiskers = CGMutablePath()
        for side in [-1.0, 1.0] {
            for row in 0..<3 {
                let y = CGFloat(row) * 5 + 17
                whiskers.move(to: CGPoint(x: side * 33, y: y))
                whiskers.addQuadCurve(to: CGPoint(x: side * (61 - abs(CGFloat(row - 1)) * 6), y: y + CGFloat(row - 1) * 4),
                                      control: CGPoint(x: side * 46, y: y + 0.7))
            }
        }
        let ink = NSColor(hex: profile.whisker)
        stroke(whiskers, .black.withAlphaComponent(0.21), width: 1.95, in: ctx)
        stroke(whiskers, ink, width: 1.25, in: ctx)
    }

    private static func drawForeleg(from shoulder: CGPoint, to end: CGPoint, fur: NSColor,
                                    edge: NSColor, paw: NSColor, in ctx: CGContext) {
        let line = CGMutablePath()
        line.move(to: shoulder)
        line.addQuadCurve(to: end, control: CGPoint(x: shoulder.x * 0.58 + end.x * 0.42,
                                                    y: shoulder.y * 0.43 + end.y * 0.57))
        stroke(line, edge.withAlphaComponent(0.44), width: 22.6, in: ctx)
        let upperLeg = line.copy(strokingWithWidth: 20.8, lineCap: .round, lineJoin: .round, miterLimit: 1)
        shade(upperLeg, center: CGPoint(x: shoulder.x - 7, y: shoulder.y - 14), radius: 98,
              from: fur.mixed(with: .white, by: 0.08), to: fur, in: ctx)
        fill(ellipse(end.x - 10.4, end.y - 9, 20.8, 20), paw, in: ctx)
    }

    static func rounded(_ rect: CGRect, _ radius: CGFloat) -> CGPath {
        CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
    }

    private static func ellipse(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat) -> CGPath {
        CGPath(ellipseIn: CGRect(x: x, y: y, width: width, height: height), transform: nil)
    }

    static func fill(_ path: CGPath, _ color: NSColor, in ctx: CGContext) {
        ctx.addPath(path)
        ctx.setFillColor(color.cgColor)
        ctx.fillPath()
    }

    static func stroke(_ path: CGPath, _ color: NSColor, width: CGFloat, in ctx: CGContext) {
        ctx.addPath(path)
        ctx.setStrokeColor(color.cgColor)
        ctx.setLineWidth(width)
        ctx.setLineJoin(.round)
        ctx.setLineCap(.round)
        ctx.strokePath()
    }

    private static func shade(_ path: CGPath, center: CGPoint, radius: CGFloat,
                              from: NSColor, to: NSColor, in ctx: CGContext) {
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let gradient = CGGradient(colorsSpace: space, colors: [from.cgColor, to.cgColor] as CFArray,
                                        locations: [0, 1]) else {
            fill(path, from, in: ctx)
            return
        }
        ctx.saveGState()
        ctx.addPath(path)
        ctx.clip()
        ctx.drawRadialGradient(gradient, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius,
                               options: [.drawsAfterEndLocation])
        ctx.restoreGState()
    }
}
