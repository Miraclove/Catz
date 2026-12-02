import SwiftUI

@MainActor
struct CatzSettingsView: View {
    @ObservedObject var model: CatzModel
    var close: () -> Void
    var locate: () -> Void
    var requestPermission: () -> Void
    var test: () -> Void

    private enum Page: String, CaseIterable {
        case general = "General"
        case input = "Input Sync"
        case cat = "Add Your Cat"
        case privacy = "Privacy & Permissions"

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

    private let ink = Color(red: 0.19, green: 0.16, blue: 0.13)
    private let muted = Color(red: 0.38, green: 0.33, blue: 0.28)
    private let line = Color(red: 0.44, green: 0.35, blue: 0.25).opacity(0.14)
    private let sage = Color(red: 0.31, green: 0.42, blue: 0.33)
    private let paper = Color(red: 0.98, green: 0.96, blue: 0.92)

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(verbatim: model.label("Settings")).font(.system(size: 16, weight: .bold))
                Spacer()
                Button(action: close) {
                    Image(systemName: "xmark").font(.system(size: 12, weight: .semibold))
                        .frame(width: 32, height: 32)
                        .background(RoundedRectangle(cornerRadius: 10).fill(.white.opacity(0.54)))
                }
                .buttonStyle(.plain)
                .keyboardShortcut(.cancelAction)
                .accessibilityLabel(Text(verbatim: model.label("Close settings")))
            }
            .padding(.horizontal, 21)
            .frame(height: 53)
            .background(Color(red: 0.94, green: 0.91, blue: 0.86))
            rule
            HStack(spacing: 0) {
                sidebar
                line.frame(width: 1)
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        Text(verbatim: model.label(page.rawValue)).font(.system(size: 31, weight: .bold, design: .serif))
                            .accessibilityAddTraits(.isHeader)
                        switch page {
                        case .general: general
                        case .input: input
                        case .cat: editor
                        case .privacy: privacy
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 28)
                    .padding(.vertical, 24)
                }
                .id(page)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .foregroundStyle(ink)
        .tint(sage)
        .background(paper)
        .clipShape(RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(line, lineWidth: 1).allowsHitTesting(false))
        .preferredColorScheme(.light)
    }

    private var sidebar: some View {
        VStack(alignment: .leading, spacing: 5) {
            ForEach(Page.allCases, id: \.self) { item in
                Button {
                    page = item
                } label: {
                    HStack(spacing: 9) {
                        Image(systemName: item.symbol).frame(width: 18).accessibilityHidden(true)
                        Text(verbatim: model.label(item.rawValue)).lineLimit(2).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .font(.system(size: 13, weight: .semibold))
                    .padding(.horizontal, 10)
                    .frame(height: 40)
                    .contentShape(Rectangle())
                    .foregroundStyle(page == item ? sage : muted)
                    .background(RoundedRectangle(cornerRadius: 11).fill(.white.opacity(page == item ? 0.73 : 0)))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(page == item ? .isSelected : [])
            }
            Spacer()
            rule
            Text(verbatim: model.label("Language"))
                .font(.system(size: 10, weight: .semibold)).foregroundStyle(muted)
            Picker(selection: $model.preferences.language) {
                ForEach(Labels.languages) { language in
                    Text(verbatim: language.label).tag(language.id)
                }
            } label: { Text(verbatim: model.label("Language")) }
            .labelsHidden()
            .padding(.bottom, 15)
        }
        .padding(13)
        .frame(width: 191)
        .background(LinearGradient(colors: [Color(red: 0.94, green: 0.91, blue: 0.85), Color(red: 0.91, green: 0.88, blue: 0.81)],
                                   startPoint: .top, endPoint: .bottom))
    }

    private var general: some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle("Appearance & motion")
            group {
                HStack(spacing: 12) {
                    Image(nsImage: model.portrait).resizable().frame(width: 45, height: 45).accessibilityHidden(true)
                    Picker(selection: $model.preferences.breed) {
                        ForEach(model.preferences.profiles) { profile in
                            Text(verbatim: profile.displayName(language: model.preferences.language)).tag(profile.id)
                        }
                    } label: { Text(verbatim: model.label("Cat breed")) }
                }
                .padding(13)
                rule
                HStack(spacing: 12) {
                    Text(verbatim: model.label("Desktop pet size"))
                    Spacer(minLength: 4)
                    Slider(value: $model.preferences.scale, in: 0.65...1.5, step: 0.05) {
                        Text(verbatim: model.label("Desktop pet size"))
                    }
                    .labelsHidden().frame(maxWidth: 152)
                    Text(model.preferences.scale, format: .percent.precision(.fractionLength(0)))
                        .monospacedDigit().foregroundStyle(muted).frame(width: 42, alignment: .trailing)
                }
                .padding(13)
                rule
                toggle("Reduce motion", $model.preferences.reducedMotion)
                rule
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
                HStack(spacing: 15) {
                    Image(nsImage: CatRenderer.portrait(of: draft, size: 90)).resizable().frame(width: 69, height: 69)
                        .accessibilityLabel(Text(verbatim: model.label("Cat preview")))
                    TextField(model.label("Cat name"), text: $draft.name).textFieldStyle(.roundedBorder)
                }
                .padding(13)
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
        Text(verbatim: model.label(key)).font(.system(size: 13, weight: .bold)).foregroundStyle(muted)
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
        .toggleStyle(.switch)
        .accessibilityLabel(Text(verbatim: model.label(key)))
        .padding(13)
    }

    private var rule: some View { Rectangle().fill(line).frame(height: 1) }

    private func group<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 0, content: content)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 15).fill(.white.opacity(0.65)))
            .overlay(RoundedRectangle(cornerRadius: 15).strokeBorder(line, lineWidth: 1).allowsHitTesting(false))
    }
}
