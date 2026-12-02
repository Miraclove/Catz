import SwiftUI

@MainActor
struct CatzSettingsView: View {
    @ObservedObject var model: CatzModel
    var preview: (CatProfile, String) -> NSImage
    var close: () -> Void
    var locate: () -> Void
    var requestPermission: () -> Void
    var test: () -> Void

    private enum Page: String, CaseIterable {
        case general = "General"
        case input = "Input Sync"
        case privacy = "Privacy & Permissions"
        case cat = "Add Your Cat"

        var symbol: String {
            switch self {
            case .general: "slider.horizontal.3"
            case .input: "keyboard"
            case .cat: "sparkles"
            case .privacy: "shield"
            }
        }
    }

    @State private var page: Page = .general
    @State private var draft: CatProfile = Self.newCat()
    @State private var angle = "front"

    private let ink = Color(nsColor: NSColor(hex: "#342d26"))
    private let muted = Color(nsColor: NSColor(hex: "#6b5d4e"))
    private let line = Color(nsColor: NSColor(hex: "#5c4934")).opacity(0.11)
    private let sage = Color(nsColor: NSColor(hex: "#49644d"))
    private let paper = Color(nsColor: NSColor(hex: "#fbf7ee"))

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(verbatim: model.label("Settings")).font(.custom("AvenirNext-DemiBold", size: 14))
                Spacer()
                Button(action: close) {
                    Image(systemName: "xmark").font(.system(size: 12, weight: .semibold))
                        .frame(width: 34, height: 34)
                        .background(RoundedRectangle(cornerRadius: 11).fill(paper))
                        .overlay(RoundedRectangle(cornerRadius: 11).strokeBorder(line))
                }
                .buttonStyle(.plain)
                .keyboardShortcut(.cancelAction)
                .accessibilityLabel(Text(verbatim: model.label("Close settings")))
            }
            .padding(.leading, 24)
            .padding(.trailing, 12)
            .frame(height: 48)
            .background(Color(nsColor: NSColor(hex: "#f2ebdf")))
            rule
            HStack(spacing: 0) {
                sidebar
                line.frame(width: 1)
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        Text(verbatim: model.label(page.rawValue)).font(.custom("IowanOldStyle-Bold", size: 30)).tracking(-0.75)
                            .accessibilityAddTraits(.isHeader)
                        switch page {
                        case .general: general
                        case .input: input
                        case .cat: editor
                        case .privacy: privacy
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 34)
                    .padding(.top, 23)
                    .padding(.bottom, 20)
                }
                .id(page)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .foregroundStyle(ink)
        .font(.custom("AvenirNext-DemiBold", size: 13))
        .tint(sage)
        .background(paper)
        .clipShape(RoundedRectangle(cornerRadius: 18))
        .preferredColorScheme(.light)
    }

    private var sidebar: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(Page.allCases, id: \.self) { item in
                Button {
                    page = item
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: item.symbol).frame(width: 17).accessibilityHidden(true)
                        Text(verbatim: model.label(item.rawValue)).lineLimit(2).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .font(.custom("AvenirNext-DemiBold", size: 12.5))
                    .padding(.horizontal, 11)
                    .frame(minHeight: 37)
                    .contentShape(Rectangle())
                    .foregroundStyle(page == item ? sage : muted)
                    .background(RoundedRectangle(cornerRadius: 11).fill(Color(nsColor: NSColor(hex: "#fffdf7"))
                        .opacity(page == item ? 0.86 : 0)))
                    .overlay(RoundedRectangle(cornerRadius: 11).strokeBorder(page == item ? sage.opacity(0.16) : .clear))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(page == item ? .isSelected : [])
            }
            Spacer()
            VStack(alignment: .leading, spacing: 5) {
                rule
                Text(verbatim: model.label("Language").uppercased())
                    .font(.custom("AvenirNext-Bold", size: 9)).tracking(0.72).foregroundStyle(muted).padding(.top, 7)
                Picker(selection: $model.preferences.language) {
                    ForEach(Labels.languages) { language in
                        Text(verbatim: language.label).tag(language.id)
                    }
                } label: { Text(verbatim: model.label("Language")) }
                .labelsHidden()
            }
            .padding(.horizontal, 14)
            .padding(.bottom, 8)
            rule
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Catz").font(.custom("AvenirNext-Bold", size: 11))
                    Text(verbatim: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
                        .font(.custom("AvenirNext-Regular", size: 9.5)).monospacedDigit()
                        .foregroundStyle(muted)
                }
                Spacer()
                Button { NSApp.terminate(nil) } label: {
                    Image(systemName: "power").frame(width: 30, height: 30)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(verbatim: model.label("Quit Catz")))
            }
            .padding(.leading, 10)
            .padding(.trailing, 4)
            .padding(.top, 10)
        }
        .padding(.horizontal, 14)
        .padding(.top, 17)
        .padding(.bottom, 16)
        .frame(width: 211)
        .background(LinearGradient(colors: [Color(nsColor: NSColor(hex: "#f2ebdd")), Color(nsColor: NSColor(hex: "#ece2d2"))],
                                   startPoint: .top, endPoint: .bottom))
    }

    private var general: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Appearance & motion")
            group {
                HStack(spacing: 12) {
                    Image(nsImage: model.portrait).resizable().frame(width: 25, height: 25).accessibilityHidden(true)
                    Picker(selection: $model.preferences.breed) {
                        ForEach(model.preferences.profiles) { profile in
                            Text(verbatim: profile.displayName(language: model.preferences.language)).tag(profile.id)
                        }
                    } label: { Text(verbatim: model.label("Cat breed")) }
                }
                .padding(.horizontal, 16).frame(minHeight: 46)
                rule
                HStack(spacing: 12) {
                    Text(verbatim: model.label("Desktop pet size"))
                    Spacer(minLength: 4)
                    Slider(value: $model.preferences.scale, in: 0.65...1.4, step: 0.05) {
                        Text(verbatim: model.label("Desktop pet size"))
                    }
                    .labelsHidden().frame(maxWidth: 152)
                    Text(model.preferences.scale, format: .percent.precision(.fractionLength(0)))
                        .monospacedDigit().foregroundStyle(muted).frame(width: 42, alignment: .trailing)
                }
                .padding(.horizontal, 16).frame(minHeight: 46)
                rule
                toggle("Reduce motion", $model.preferences.reducedMotion)
            }
            group {
                toggle("Handover animation", $model.preferences.handoverAnimation)
            }

            sectionTitle("Desktop window")
            group {
                toggle("Always on top", $model.preferences.alwaysOnTop)
                rule
                toggle("Mouse passthrough", $model.preferences.clickThrough,
                       note: "Lets the mouse reach windows behind the cat. Click the leaf to restore interaction.")
                rule
                HStack {
                    Text(verbatim: model.label("Cat position"))
                    Spacer()
                    Button(action: locate) { Text(verbatim: model.label("Find my cat")) }
                }
                .padding(13)
            }
        }
    }

    private var input: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Global keyboard & mouse")
            group {
                VStack(alignment: .leading, spacing: 8) {
                    Text(verbatim: model.label(connectionMessage)).font(.system(size: 13)).foregroundStyle(muted)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack {
                        if !model.inputConnected {
                            Button(action: requestPermission) { Text(verbatim: model.label("Enable Input Monitoring")) }
                        }
                        Button(action: test) { Text(verbatim: model.label("Test notification")) }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(13)
                rule
                toggle("Pause input sync", $model.preferences.paused)
            }
            sectionTitle("Keyboard feedback")
            group {
                toggle("Key bubbles", $model.preferences.showKeyBubbles)
                toggle("Keycap labels", $model.preferences.keycapLabels)
                rule
                toggle("Keyboard clicks", $model.preferences.keyboardSound)
                rule
                toggle("Mouse clicks", $model.preferences.mouseSound)
            }
        }
    }

    private var connectionMessage: String {
        if model.preferences.paused { return "Sync is paused. The cat will not react to input." }
        return model.inputConnected ? "The cat is following your keyboard and mouse."
            : "Open Privacy & Security → Input Monitoring, enable Catz, then reopen as prompted."
    }

    private var privacy: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Privacy")
            group {
                toggle("Privacy mode", $model.preferences.privacyMode,
                       note: model.preferences.privacyMode ? "Privacy mode is on. Typing shows only anonymous paw taps." : nil)
                rule
                Text(verbatim: model.label("Keyboard and mouse state is processed in memory only. When secure input is active, the cat pauses keyboard feedback."))
                    .font(.system(size: 12)).foregroundStyle(muted).padding(13)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            sectionTitle("System permissions")
            group {
                HStack {
                    Text(verbatim: model.label("Input Monitoring"))
                    Spacer()
                    Button(action: requestPermission) { Text(verbatim: model.label("Enable Input Monitoring")) }
                    .disabled(model.inputConnected)
                }
                .padding(13)
            }
        }
    }

    private var editor: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !model.preferences.customCats.isEmpty {
                let existing = model.preferences.customCats
                Picker(selection: Binding(get: { existing.contains { $0.id == draft.id } ? draft.id : "" }, set: { id in
                    draft = existing.first { $0.id == id } ?? Self.newCat()
                })) {
                    Text(verbatim: model.label("New cat")).tag("")
                    ForEach(existing) { cat in Text(verbatim: cat.name).tag(cat.id) }
                } label: { Text(verbatim: model.label("Saved cats")) }
            }
            group {
                catViewer.padding(12)
                TextField(model.label("Cat name"), text: $draft.name).textFieldStyle(.roundedBorder).padding(13)
                rule
                ColorPicker(selection: color(\.fur), supportsOpacity: false) { Text(verbatim: model.label("Coat")) }.padding(13)
                rule
                ColorPicker(selection: color(\.iris), supportsOpacity: false) { Text(verbatim: model.label("Eyes")) }.padding(13)
                rule
                toggle("Blaze", $draft.blaze)
            }
            Button { model.save(draft); page = .general } label: {
                Text(verbatim: model.label(model.preferences.customCats.contains { $0.id == draft.id } ? "Save changes" : "Add cat"))
            }
            .buttonStyle(.borderedProminent)
            .disabled(draft.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
    }

    private var catViewer: some View {
        VStack(spacing: 10) {
            Image(nsImage: preview(draft, angle)).resizable().scaledToFit().frame(maxWidth: .infinity)
                .frame(height: 234)
                .background(RadialGradient(colors: [Color(nsColor: NSColor(hex: "#fffdf8")),
                                                     Color(nsColor: NSColor(hex: "#f0ebdf"))],
                                           center: UnitPoint(x: 0.5, y: 0.24), startRadius: 0, endRadius: 260))
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(line))
                .accessibilityLabel(Text(verbatim: model.label("Cat preview")))
            HStack(spacing: 3) {
                ForEach(["Front", "Side", "Back"], id: \.self) { view in
                    let selected = angle == view.lowercased()
                    Button { angle = view.lowercased() } label: {
                        Text(verbatim: model.label(view)).font(.custom("AvenirNext-DemiBold", size: 12))
                            .frame(width: 72).padding(.vertical, 6)
                            .foregroundStyle(selected ? sage : muted)
                            .background(RoundedRectangle(cornerRadius: 7).fill(selected ? paper : .clear))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                }
            }
            .padding(3)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color(nsColor: NSColor(hex: "#ede9de"))))
            .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(line))
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text(verbatim: model.label("Preview angle")))
        }
    }

    private static func newCat() -> CatProfile {
        CatProfile(id: "custom-\(UUID().uuidString)", name: "", fur: "#665958", edge: "#474043",
                   iris: "#86bace", whisker: "#f1e8da", muzzle: "#eee1cb", chest: "#eee1cb", paws: "#eee1cb")
    }

    private func color(_ key: WritableKeyPath<CatProfile, String>) -> Binding<Color> {
        Binding(get: { Color(nsColor: NSColor(hex: draft[keyPath: key])) }, set: { value in
            draft[keyPath: key] = NSColor(value).rgbHex
            if key == \.fur { draft.edge = NSColor(hex: draft.fur).mixed(with: .black, by: 0.25).rgbHex }
        })
    }

    private func sectionTitle(_ key: String) -> some View {
        Text(verbatim: model.label(key)).font(.custom("AvenirNext-DemiBold", size: 12)).foregroundStyle(muted)
            .accessibilityAddTraits(.isHeader)
    }

    private func toggle(_ key: String, _ value: Binding<Bool>, note: String? = nil) -> some View {
        Toggle(isOn: value) {
            VStack(alignment: .leading, spacing: 3) {
                Text(verbatim: model.label(key))
                if let note {
                    Text(verbatim: model.label(note)).font(.system(size: 11)).foregroundStyle(muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .toggleStyle(SettingsSwitch(reducedMotion: model.preferences.reducedMotion))
        .accessibilityLabel(Text(verbatim: model.label(key)))
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(minHeight: 46)
    }

    private var rule: some View { Rectangle().fill(line).frame(height: 1) }

    private func group<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 0, content: content)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 16).fill(Color(nsColor: NSColor(hex: "#fffdf8"))))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(line, lineWidth: 1).allowsHitTesting(false))
    }
}

private struct SettingsSwitch: ToggleStyle {
    var reducedMotion: Bool
    @Environment(\.accessibilityReduceMotion) private var systemReducedMotion

    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 16) {
            configuration.label
            Button {
                withAnimation(reducedMotion || systemReducedMotion ? nil : .easeInOut(duration: 0.2)) {
                    configuration.isOn.toggle()
                }
            } label: {
                Capsule()
                    .fill(Color(nsColor: NSColor(hex: configuration.isOn ? "#708d6d" : "#dfd5c7")))
                    .frame(width: 43, height: 25)
                    .overlay {
                        Capsule().strokeBorder(Color(nsColor: NSColor(hex: "#5c4934")).opacity(0.1))
                    }
                    .overlay(alignment: configuration.isOn ? .trailing : .leading) {
                        Circle().fill(Color(nsColor: NSColor(hex: "#fffdf8")))
                            .frame(width: 17, height: 17)
                            .shadow(color: .black.opacity(0.20), radius: 2, y: 1)
                            .padding(.horizontal, 4)
                    }
            }
            .buttonStyle(.plain)
        }
        .accessibilityRepresentation {
            Toggle(isOn: configuration.$isOn) { configuration.label }.toggleStyle(.switch)
        }
    }
}
