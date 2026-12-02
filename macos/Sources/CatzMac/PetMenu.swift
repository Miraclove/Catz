import AppKit
import SwiftUI

enum MenuAction: CaseIterable {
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
    func symbol(_ model: CatzModel) -> String {
        switch self {
        case .settings: "slider.horizontal.3"
        case .pause: model.preferences.paused ? "play" : "pause"
        case .privacy: "shield"
        case .visibility: model.isVisible ? "eye.slash" : "eye"
        case .quit: "power"
        }
    }
}

@MainActor
private final class MenuSelection: ObservableObject {
    @Published var action: MenuAction?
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

    private let model: CatzModel
    private let selection = MenuSelection()
    private let size = NSSize(width: 234, height: 257)
    private let panel: Panel
    private var outsideClick: Any?
    var perform: ((MenuAction) -> Void)?

    init(model: CatzModel) {
        self.model = model
        panel = Panel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless, .nonactivatingPanel],
                      backing: .buffered, defer: true)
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
        panel.contentView = NSHostingView(rootView: MenuCard(model: model, selection: selection) { [weak self] action in
            self?.choose(action)
        })
    }

    func open(at anchor: NSPoint, belowStatusItem: Bool) {
        let screen = NSScreen.screens.first { $0.frame.contains(anchor) } ?? NSScreen.main
        guard let area = screen?.visibleFrame else { return }
        selection.action = nil
        var x = belowStatusItem ? anchor.x - size.width : anchor.x + 8
        if !belowStatusItem && x + size.width > area.maxX { x = anchor.x - size.width - 8 }
        let y = anchor.y - (belowStatusItem ? size.height : size.height / 2)
        let origin = NSPoint(x: min(max(area.minX + 4, x), area.maxX - size.width - 4),
                             y: min(max(area.minY + 4, y), area.maxY - size.height - 4))
        panel.title = model.label("Settings")
        panel.setFrame(NSRect(origin: origin, size: size), display: true)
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
        let actions = MenuAction.allCases
        let index = selection.action.flatMap { actions.firstIndex(of: $0) }
        switch code {
        case 53, 48: close()
        case 36, 76: choose(selection.action ?? .settings)
        case 125: selection.action = actions[((index ?? -1) + 1) % actions.count]
        case 126: selection.action = actions[((index ?? 0) - 1 + actions.count) % actions.count]
        case 115: selection.action = actions.first
        case 119: selection.action = actions.last
        default: return false
        }
        return true
    }
}

private struct MenuCard: View {
    @ObservedObject var model: CatzModel
    @ObservedObject var selection: MenuSelection
    var choose: (MenuAction) -> Void

    private var coat: CatProfile { model.activeCat }
    private var ink: Color { Color(nsColor: NSColor(hex: coat.hasDarkFur ? "#f9f3ee" : "#28222a")) }
    private var paper: NSColor {
        NSColor(hex: coat.hasDarkFur ? "#302b32" : "#fffaf3").mixed(with: NSColor(hex: coat.fur), by: 0.23)
    }
    private var accent: NSColor {
        NSColor(hex: coat.hasDarkFur ? "#fff8ec" : "#191e22").mixed(with: NSColor(hex: coat.iris),
                                                                            by: coat.hasDarkFur ? 0.70 : 0.33)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Image(nsImage: model.portrait).resizable().frame(width: 36, height: 36).accessibilityHidden(true)
                Text(verbatim: coat.displayName(language: model.preferences.language))
                    .font(.system(size: 14, weight: .bold)).lineLimit(2)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .frame(height: 57)
            .background(LinearGradient(colors: [Color(nsColor: paper.mixed(with: accent, by: 0.17)), Color(nsColor: paper)],
                                       startPoint: .topLeading, endPoint: .bottomTrailing))
            divider
            VStack(spacing: 0) {
                ForEach(MenuAction.allCases, id: \.self) { action in
                    if action == .quit { divider.padding(.horizontal, 7).padding(.vertical, 4) }
                    row(action)
                }
            }
            .padding(5)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .foregroundStyle(ink)
        .background(Color(nsColor: paper))
        .clipShape(RoundedRectangle(cornerRadius: 17))
        .overlay(RoundedRectangle(cornerRadius: 17).strokeBorder(ink.opacity(0.16), lineWidth: 1).allowsHitTesting(false))
        .accessibilityElement(children: .contain)
    }

    private var divider: some View { Rectangle().fill(ink.opacity(0.10)).frame(height: 1) }

    private func row(_ action: MenuAction) -> some View {
        let selected = selection.action == action
        let color = action == .quit ? Color(nsColor: NSColor(hex: coat.hasDarkFur ? "#f3c6b8" : "#854538")) : ink
        return Button { choose(action) } label: {
            HStack(spacing: 9) {
                Image(systemName: action.symbol(model))
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(action == .quit ? color : Color(nsColor: accent))
                    .frame(width: 25, height: 24)
                    .background {
                        if action == .settings { RoundedRectangle(cornerRadius: 7).fill(Color(nsColor: accent).opacity(0.14)) }
                    }
                    .accessibilityHidden(true)
                Text(verbatim: action.title(model)).font(.system(size: 13, weight: .medium)).lineLimit(2)
                Spacer(minLength: 0)
                if action == .privacy && model.preferences.privacyMode {
                    Image(systemName: "checkmark").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(Color(nsColor: accent)).accessibilityHidden(true)
                }
            }
            .padding(.horizontal, 8)
            .frame(height: 35)
            .contentShape(Rectangle())
            .foregroundStyle(color)
            .background(RoundedRectangle(cornerRadius: 9).fill(Color(nsColor: accent).opacity(selected ? 0.19 : 0)))
        }
        .buttonStyle(.plain)
        .onHover { hovered in
            if hovered { selection.action = action }
            else if selection.action == action { selection.action = nil }
        }
    }
}
