import AppKit
import SwiftUI

enum MenuAction: Hashable {
    case settings, pause, privacy, visibility, quit

    @MainActor
    func title(_ model: CatzModel) -> String {
        switch self {
        case .settings: model.label("Settings")
        case .pause: model.label(model.preferences.paused ? "Resume input sync" : "Pause input sync")
        case .privacy: model.label("Privacy mode")
        case .visibility: model.label(model.isVisible ? "Hide cat" : "Show cat")
        case .quit: model.label("Quit Catz")
        }
    }

    @MainActor
    func glyph(_ model: CatzModel) -> String {
        switch self {
        case .settings: "settings"
        case .pause: model.preferences.paused ? "resume" : "pause"
        case .privacy: "privacy"
        case .visibility: model.isVisible ? "toggle" : "show"
        case .quit: "quit"
        }
    }
}

@MainActor
fileprivate final class MenuSelection: ObservableObject {
    @Published var focused: MenuAction?
    @Published var hovered: MenuAction?
}

@MainActor
final class PetMenu: NSObject, NSWindowDelegate {
    private final class Panel: NSPanel {
        var onKey: ((UInt16) -> Bool)?
        override var canBecomeKey: Bool { true }
        override var canBecomeMain: Bool { false }

        override func sendEvent(_ event: NSEvent) {
            if event.type == .keyDown, onKey?(event.keyCode) == true { return }
            super.sendEvent(event)
        }
    }

    private static let width: CGFloat = 214
    private static let petEntries: [MenuAction?] = [.settings, .pause, .privacy, .visibility, nil, .quit]
    private static let trayEntries: [MenuAction?] = [.visibility, .settings, nil, .pause, .privacy, nil, .quit]

    private let model: CatzModel
    private let selection = MenuSelection()
    private let panel: Panel
    private var entries = PetMenu.petEntries
    private var outsideClick: Any?
    var perform: ((MenuAction) -> Void)?

    init(model: CatzModel) {
        self.model = model
        panel = Panel(contentRect: CGRect(x: 0, y: 0, width: Self.width, height: 248),
                      styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        super.init()
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.level = .popUpMenu
        panel.collectionBehavior = [.transient, .fullScreenAuxiliary]
        panel.animationBehavior = .none
        panel.isReleasedWhenClosed = false
        panel.delegate = self
        panel.onKey = { [weak self] code in self?.handleKey(code) ?? false }
    }

    func open(at anchor: NSPoint, belowStatusItem: Bool, stage: CGRect? = nil, catFace: CGRect? = nil) {
        let screen = NSScreen.screens.first { $0.frame.contains(anchor) } ?? NSScreen.main
        guard let screenArea = screen?.visibleFrame else { return }
        entries = belowStatusItem ? Self.trayEntries : Self.petEntries
        selection.focused = nil
        selection.hovered = nil
        let content = NSHostingView(rootView: MenuCard(model: model, selection: selection, entries: entries) { [weak self] action in
            self?.choose(action)
        })
        let size = NSSize(width: Self.width, height: content.fittingSize.height.rounded(.up))
        let inset: CGFloat = belowStatusItem ? 4 : 8
        let area = (stage?.intersection(screenArea) ?? screenArea).insetBy(dx: inset, dy: inset)
        guard size.width <= area.width, size.height <= area.height else { return }
        var origin: CGPoint
        if belowStatusItem {
            origin = CGPoint(x: anchor.x - size.width / 2, y: anchor.y - size.height)
        } else {
            let face = catFace.flatMap { $0.insetBy(dx: -3, dy: -3).contains(anchor) ? $0 : nil }
            let after = max(anchor.x, face?.maxX ?? anchor.x) + inset
            let before = min(anchor.x, face?.minX ?? anchor.x) - size.width - inset
            let below = anchor.y - size.height - inset
            origin = CGPoint(x: after + size.width <= area.maxX ? after : before,
                             y: below >= area.minY ? below : anchor.y + inset)
        }
        origin.x = min(max(area.minX, origin.x), area.maxX - size.width)
        origin.y = min(max(area.minY, origin.y), area.maxY - size.height)
        content.frame = CGRect(origin: .zero, size: size)
        panel.contentView = content
        panel.title = model.label("Settings")
        panel.setFrame(CGRect(origin: origin, size: size), display: true)
        panel.makeKeyAndOrderFront(nil)
        if outsideClick == nil {
            outsideClick = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
                Task { @MainActor in self?.close() }
            }
        }
    }

    func close() {
        if let outsideClick {
            NSEvent.removeMonitor(outsideClick)
            self.outsideClick = nil
        }
        panel.orderOut(nil)
    }

    func windowDidResignKey(_ notification: Notification) { close() }

    private func choose(_ action: MenuAction) {
        close()
        perform?(action)
    }

    private func handleKey(_ code: UInt16) -> Bool {
        let actions = entries.compactMap { $0 }
        let index = selection.focused.flatMap { actions.firstIndex(of: $0) }
        switch code {
        case 53, 48: close()
        case 36, 76:
            if let action = selection.focused { choose(action) }
        case 125: selection.focused = actions[((index ?? -1) + 1) % actions.count]
        case 126: selection.focused = actions[((index ?? 0) - 1 + actions.count) % actions.count]
        case 115: selection.focused = actions.first
        case 119: selection.focused = actions.last
        default: return false
        }
        return true
    }
}

@MainActor
private struct MenuCard: View {
    @ObservedObject var model: CatzModel
    @ObservedObject fileprivate var selection: MenuSelection
    var entries: [MenuAction?]
    var choose: (MenuAction) -> Void

    private var theme: MenuTheme { MenuTheme(coat: model.activeCat) }

    var body: some View {
        VStack(spacing: 0) {
            header
            VStack(spacing: 0) {
                ForEach(entries.indices, id: \.self) { index in
                    if let action = entries[index] {
                        row(action, first: index == 0)
                    } else {
                        divider.padding(.horizontal, 8).padding(.vertical, 4)
                    }
                }
            }
            .padding(5)
        }
        .padding(1)
        .frame(width: 214)
        .fixedSize(horizontal: false, vertical: true)
        .foregroundStyle(theme.ink)
        .background(theme.paper)
        .clipShape(RoundedRectangle(cornerRadius: 17))
        .overlay(RoundedRectangle(cornerRadius: 17).strokeBorder(theme.line, lineWidth: 1).allowsHitTesting(false))
        .accessibilityElement(children: .contain)
    }

    private var header: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Image(nsImage: model.portrait).resizable().frame(width: 38, height: 38)
                    .shadow(color: Color(nsColor: NSColor(hex: "#251916")).opacity(0.188), radius: 2, x: 0, y: 2)
                    .accessibilityHidden(true)
                Text(verbatim: model.activeCat.displayName(language: model.preferences.language))
                    .font(.custom("AvenirNext-Bold", size: 14)).lineLimit(2)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .frame(height: 56)
            .background {
                GeometryReader { proxy in
                    let radians = 125.0 * Double.pi / 180
                    let dx = CGFloat(sin(radians)), dy = CGFloat(-cos(radians))
                    let width = proxy.size.width, height = proxy.size.height
                    let half = (width * abs(dx) + height * abs(dy)) / 2
                    LinearGradient(stops: [.init(color: theme.accentFill, location: 0), .init(color: theme.tint, location: 0.75)],
                                   startPoint: UnitPoint(x: 0.5 - dx * half / width, y: 0.5 - dy * half / height),
                                   endPoint: UnitPoint(x: 0.5 + dx * half / width, y: 0.5 + dy * half / height))
                }
            }
            divider
        }
    }

    private var divider: some View { Rectangle().fill(theme.line).frame(height: 1) }

    private func row(_ action: MenuAction, first: Bool) -> some View {
        let focused = selection.focused == action
        let hovered = selection.hovered == action
        let titleColor = action == .quit ? theme.quit : theme.ink
        let glyphColor = action == .quit ? theme.quit : theme.accent
        return Button { choose(action) } label: {
            HStack(spacing: 8) {
                MenuGlyph(name: action.glyph(model)).stroke(glyphColor, style: MenuGlyph.stroke(size: 16))
                    .frame(width: 16, height: 16)
                    .frame(width: 25, height: 25)
                    .background(RoundedRectangle(cornerRadius: 7).fill(first ? theme.accentFill : .clear))
                    .accessibilityHidden(true)
                Text(verbatim: action.title(model)).font(.custom("AvenirNext-Medium", size: 13))
                    .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if action == .privacy && model.preferences.privacyMode {
                    MenuGlyph(name: "check").stroke(theme.accent, style: MenuGlyph.stroke(size: 12))
                        .frame(width: 12, height: 12).frame(width: 16, height: 16)
                        .background(Circle().fill(theme.accentFill))
                        .accessibilityHidden(true)
                }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .frame(minHeight: 34)
            .contentShape(Rectangle())
            .foregroundStyle(titleColor)
            .background(RoundedRectangle(cornerRadius: 9).fill(focused || hovered ? theme.hover : .clear))
            .overlay(RoundedRectangle(cornerRadius: 9).strokeBorder(focused ? theme.accent : .clear, lineWidth: 2)
                .allowsHitTesting(false))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(action == .privacy && model.preferences.privacyMode ? .isSelected : [])
        .onHover { hovering in
            if hovering { selection.hovered = action }
            else if selection.hovered == action { selection.hovered = nil }
        }
    }
}

private struct MenuGlyph: Shape {
    struct Segment: Decodable {
        let command: String
        let points: [CGFloat]
    }
    var name: String

    private static let catalog: [String: [Segment]] =
        Bundle.main.url(forResource: "MenuGlyphs", withExtension: "json")
            .flatMap { try? Data(contentsOf: $0) }
            .flatMap { try? JSONDecoder().decode([String: [Segment]].self, from: $0) } ?? [:]

    static func stroke(size: CGFloat) -> StrokeStyle {
        StrokeStyle(lineWidth: 1.65 * size / 24, lineCap: .round, lineJoin: .round)
    }

    func path(in rect: CGRect) -> Path {
        Path { path in
            for part in Self.catalog[name] ?? [] {
                func point(_ index: Int) -> CGPoint {
                    CGPoint(x: rect.minX + part.points[index] * rect.width / 24,
                            y: rect.minY + part.points[index + 1] * rect.height / 24)
                }
                switch part.command {
                case "M": path.move(to: point(0))
                case "L": path.addLine(to: point(0))
                case "C": path.addCurve(to: point(4), control1: point(0), control2: point(2))
                case "Q": path.addQuadCurve(to: point(2), control: point(0))
                case "Z": path.closeSubpath()
                default: break
                }
            }
        }
    }
}

private struct MenuTheme {
    let ink: Color
    let quit: Color
    let paper: Color
    let tint: Color
    let line: Color
    let accent: Color
    let accentFill: Color
    let hover: Color

    init(coat: CatProfile) {
        let dark = NSColor(hex: coat.fur).luminance * 255 < 110
        let base = NSColor(hex: dark ? "#302b32" : "#fffaf3")
        let fur = NSColor(hex: coat.fur)
        let iris = NSColor(hex: coat.iris)
        func mix(_ from: NSColor, _ to: NSColor, _ amount: CGFloat) -> Color {
            Color(nsColor: NSColor(hex: from.mixed(with: to, by: amount).rgbHex))
        }
        ink = Color(nsColor: NSColor(hex: dark ? "#f9f3ee" : "#28222a"))
        quit = Color(nsColor: NSColor(hex: dark ? "#f3c6b8" : "#854538"))
        paper = mix(base, fur, dark ? 0.3 : 0.13)
        tint = mix(base, fur, dark ? 0.5 : 0.33)
        line = mix(base, NSColor(hex: coat.edge), dark ? 0.58 : 0.31)
        accent = mix(NSColor(hex: dark ? "#fff8ec" : "#191e22"), iris, dark ? 0.72 : 0.33)
        accentFill = mix(base, iris, dark ? 0.16 : 0.28)
        hover = mix(base, iris, dark ? 0.22 : 0.23)
    }
}
