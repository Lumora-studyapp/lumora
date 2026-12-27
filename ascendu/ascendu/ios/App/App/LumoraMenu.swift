import Capacitor
import SwiftUI
import UIKit

@objc(LumoraMenu)
final class LumoraMenu: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraMenu"
    let jsName = "LumoraMenu"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise)
    ]

    private var overlay: UIViewController?

    @objc func update(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard #available(iOS 26.0, *),
                  let parent = self.bridge?.viewController,
                  let webView = self.bridge?.webView,
                  let json = call.getString("model")?.data(using: .utf8),
                  let model = try? JSONDecoder().decode(MenuModel.self, from: json) else {
                self.removeOverlay()
                call.resolve(["active": false])
                return
            }

            let source = model.anchor
            let anchor = webView.convert(CGRect(x: source.x, y: source.y, width: source.width, height: source.height), to: parent.view)
            let headerBottom = webView.convert(CGPoint(x: 0, y: source.headerBottom), to: parent.view).y
            let safeBounds = parent.view.bounds.inset(by: parent.view.safeAreaInsets)
            guard !safeBounds.isEmpty, !anchor.isEmpty, safeBounds.intersects(anchor) else {
                self.removeOverlay()
                call.resolve(["active": false])
                return
            }

            let controller: MenuOverlay
            if let existing = self.overlay as? MenuOverlay {
                controller = existing
            } else {
                controller = MenuOverlay { [weak self] id in self?.notifyListeners("action", data: ["id": id]) }
                parent.addChild(controller)
                controller.view.frame = parent.view.bounds
                controller.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                parent.view.addSubview(controller.view)
                controller.didMove(toParent: parent)
                self.overlay = controller
            }
            controller.update(model, anchor: anchor, headerBottom: headerBottom, safeBounds: safeBounds)
            call.resolve(["active": true])
        }
    }

    @objc func hide(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.removeOverlay()
            call.resolve()
        }
    }

    private func removeOverlay() {
        guard let overlay else { return }
        overlay.willMove(toParent: nil)
        overlay.view.removeFromSuperview()
        overlay.removeFromParent()
        self.overlay = nil
    }
}

private struct MenuModel: Decodable {
    struct Anchor: Decodable {
        let x, y, width, height, headerBottom: CGFloat
    }

    struct Profile: Decodable {
        let title: String
        let coins, streak: Int
    }

    struct Section: Decodable, Identifiable {
        let title: String
        let rows: [Row]
        var id: String { title }
    }

    struct Row: Decodable, Identifiable {
        let id, title, icon: String
        let subtitle, badge, badgeLabel: String?
        let selected, disabled, overdue, expanded: Bool?
        let children: [Row]?

        var symbol: String {
            switch icon {
            case "focus": "clock"
            case "board": "trophy"
            case "planner": "calendar"
            case "stats": "chart.bar"
            case "customise": "paintpalette"
            case "character": "person.crop.circle"
            case "skins": "tshirt"
            case "achievements": "medal"
            case "sessions": "list.bullet.rectangle"
            case "account": "gearshape"
            case "sound": "speaker.wave.2"
            case "notifications": "bell"
            case "subscriptions", "premium": "sparkle"
            case "privacy": "hand.raised"
            case "feedback": "bubble.left"
            case "onboarding": "play.rectangle"
            case "admin": "slider.horizontal.3"
            case "coins": "circle.badge.plus"
            default: "circle"
            }
        }

        var tint: Color {
            switch icon {
            case "focus": .green
            case "board", "premium", "coins", "achievements": .orange
            case "planner", "sessions", "skins", "sound": .blue
            case "stats", "customise", "character": .purple
            default: .secondary
            }
        }
    }

    struct MotionOption: Decodable, Identifiable {
        let id, title: String
        let selected: Bool
    }

    let anchor: Anchor
    let open, motionDisabled, plannerOverdue: Bool
    let menuLabel: String
    let accountReturnFocus: String?
    let notificationCount: Int
    let profile: Profile
    let shortcuts: [Row]
    let sections: [Section]
    let motionOptions: [MotionOption]
}

@available(iOS 26.0, *)
private final class MenuOverlay: UIViewController {
    private struct Layout {
        let model: MenuModel
        let trigger: CGRect
        let panel: CGRect
        let close: CGRect
    }

    private final class State: ObservableObject {
        @Published var layout: Layout?
    }

    private final class HitRegion: UIView {
        var trigger = CGRect.zero
        var open = false

        override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
            open || trigger.contains(point)
        }
    }

    private let state = State()
    private let send: (String) -> Void

    init(send: @escaping (String) -> Void) {
        self.send = send
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Use init(send:)") }

    override func loadView() {
        view = HitRegion()
        view.backgroundColor = .clear
        let host = UIHostingController(rootView: Surface(state: state, send: send))
        host.view.backgroundColor = .clear
        host.safeAreaRegions = []
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
    }

    func update(_ model: MenuModel, anchor: CGRect, headerBottom: CGFloat, safeBounds: CGRect) {
        guard let region = view as? HitRegion else { return }
        let trigger = CGRect(x: anchor.midX - 22, y: anchor.midY - 22, width: 44, height: 44)
        let width = min(396, max(1, safeBounds.width - 24))
        let left = max(safeBounds.minX + 12, min(anchor.maxX - width, safeBounds.maxX - width - 12))
        let top = max(safeBounds.minY + 8, min(headerBottom + 6, safeBounds.maxY - 140))
        let panel = CGRect(x: left, y: top, width: width, height: max(1, safeBounds.maxY - top - 12))
        let close = CGRect(x: panel.maxX - 56, y: panel.minY + 12, width: 44, height: 44)
        let changed = state.layout?.model.open != model.open
        region.trigger = trigger
        region.open = model.open
        region.accessibilityViewIsModal = model.open
        state.layout = Layout(model: model, trigger: trigger, panel: panel, close: close)
        if changed && UIAccessibility.isVoiceOverRunning {
            UIAccessibility.post(notification: .screenChanged, argument: nil)
        }
    }

    private struct Surface: View {
        @ObservedObject var state: State
        @Environment(\.accessibilityReduceMotion) private var reduceMotion
        @AccessibilityFocusState private var focusedID: String?
        @Namespace private var motionSelection
        let send: (String) -> Void

        var body: some View {
            GeometryReader { _ in
                if let layout = state.layout {
                    let model = layout.model
                    ZStack(alignment: .topLeading) {
                        if model.open {
                            Color.black.opacity(0.20)
                                .contentShape(Rectangle())
                                .onTapGesture { send("close") }
                                .accessibilityHidden(true)
                                .transition(.opacity)

                            panel(model, frame: layout.panel)
                                .transition(.offset(y: -6).combined(with: .opacity))

                            glassButton(label: "Close menu", id: "close") {
                                Image(systemName: "xmark").font(.system(size: 16, weight: .semibold))
                            }
                            .keyboardShortcut(.cancelAction)
                            .position(x: layout.close.midX, y: layout.close.midY)
                            .transition(.opacity)
                        }

                        glassButton(label: model.open ? "Close menu" : model.menuLabel, id: "toggle") {
                            ZStack(alignment: .topTrailing) {
                                glyph(open: model.open).frame(width: 44, height: 44)
                                if !model.open && model.notificationCount > 0 {
                                    Text(model.notificationCount > 9 ? "9+" : "\(model.notificationCount)")
                                        .font(.caption2.weight(.bold)).padding(3)
                                        .foregroundStyle(.white).background(Color.purple, in: Capsule())
                                } else if !model.open && model.plannerOverdue {
                                    Circle().fill(.orange).frame(width: 7, height: 7).padding(4)
                                }
                            }
                        }
                        .position(x: layout.trigger.midX, y: layout.trigger.midY)
                        .accessibilityHidden(model.open)
                    }
                    .animation(animation(model), value: model.open)
                    .onChange(of: model.open, initial: true) { _, open in
                        focusedID = open ? model.accountReturnFocus ?? "close" : "toggle"
                    }
                    .accessibilityAction(.escape) { if model.open { send("close") } }
                }
            }
        }

        private func animation(_ model: MenuModel) -> Animation? {
            model.motionDisabled || reduceMotion ? nil : .easeOut(duration: 0.16)
        }

        private func glyph(open: Bool) -> some View {
            ZStack {
                Capsule().frame(width: 15, height: 1.8)
                    .rotationEffect(.degrees(open ? 45 : 0)).offset(y: open ? 0 : -5)
                Capsule().frame(width: 15, height: 1.8).opacity(open ? 0 : 1)
                Capsule().frame(width: 15, height: 1.8)
                    .rotationEffect(.degrees(open ? -45 : 0)).offset(y: open ? 0 : 5)
            }
        }

        private func glassButton<Label: View>(label: String, id: String, @ViewBuilder content: () -> Label) -> some View {
            Button { send(id) } label: {
                content().frame(width: 44, height: 44).contentShape(Capsule())
            }
            .buttonStyle(.plain)
            .glassEffect(.regular.interactive(), in: .capsule)
            .accessibilityLabel(label)
            .accessibilityFocused($focusedID, equals: id)
        }

        private func panel(_ model: MenuModel, frame: CGRect) -> some View {
            ScrollViewReader { reader in
                VStack(spacing: 0) {
                    Text("Menu").font(.headline).accessibilityAddTraits(.isHeader)
                        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                        .padding(.trailing, 48)
                    Divider()
                    ScrollView {
                        VStack(alignment: .leading, spacing: 8) {
                            Button { send("profile") } label: {
                                HStack {
                                    Text(String(model.profile.title.prefix(1)).uppercased())
                                        .font(.headline).padding(12)
                                        .background(.purple.opacity(0.19), in: Circle())
                                        .accessibilityHidden(true)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(model.profile.title).font(.headline)
                                        HStack(spacing: 4) {
                                            Text("🪙")
                                            Text(model.profile.coins.formatted()).monospacedDigit()
                                                .contentTransition(.numericText())
                                                .animation(animation(model), value: model.profile.coins)
                                            Text("· 🔥 \(model.profile.streak) \(model.profile.streak == 1 ? "day" : "days")")
                                        }.font(.caption)
                                        Text("View study profile").font(.caption.weight(.semibold))
                                    }
                                    Spacer(minLength: 0)
                                }.padding(8).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)

                            ForEach(model.shortcuts) { row in menuRow(row) }
                            ForEach(model.sections) { section in
                                Divider()
                                Text(section.title).font(.caption.weight(.semibold)).accessibilityAddTraits(.isHeader)
                                ForEach(section.rows) { row in
                                    menuRow(row)
                                    if row.expanded == true, let children = row.children {
                                        VStack(spacing: 2) {
                                            ForEach(children) { child in menuRow(child).id(child.id) }
                                        }
                                        .padding(.leading, 12)
                                        .transition(.opacity.combined(with: .offset(y: -4)))
                                    }
                                }
                                .animation(animation(model), value: section.rows.map { $0.expanded })
                            }

                            Divider()
                            Text("Animations").font(.subheadline.weight(.semibold))
                            Text("Reduce motion and background effects").font(.caption)
                            HStack(spacing: 4) {
                                ForEach(model.motionOptions) { option in
                                    Button { send(option.id) } label: {
                                        Text(option.title).font(.subheadline.weight(.semibold))
                                            .frame(maxWidth: .infinity, minHeight: 44)
                                            .background {
                                                if option.selected {
                                                    Capsule().fill(.purple.opacity(0.19))
                                                        .matchedGeometryEffect(id: "selection", in: motionSelection)
                                                }
                                            }
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityAddTraits(option.selected ? .isSelected : [])
                                }
                            }
                            .animation(animation(model), value: model.motionOptions.first(where: \.selected)?.id)
                            Button(role: .destructive) { send("signout") } label: {
                                Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
                                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            }
                            .buttonStyle(.plain)
                        }.padding(.vertical, 8)
                    }
                }
                .padding(12)
                .onChange(of: model.accountReturnFocus, initial: true) { _, target in
                    if let target {
                        reader.scrollTo(target)
                        focusedID = target
                    }
                }
            }
            .frame(width: frame.width)
            .frame(maxHeight: frame.height)
            .containerShape(.rect(cornerRadius: 24))
            .glassEffect(.regular, in: .rect(cornerRadius: 24))
            .offset(x: frame.minX, y: frame.minY)
        }

        private func menuRow(_ row: MenuModel.Row) -> some View {
            Button { send(row.id) } label: {
                HStack(spacing: 10) {
                    Image(systemName: row.symbol).foregroundStyle(row.tint).frame(width: 23)
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(row.title).font(.subheadline.weight(.semibold))
                        if let subtitle = row.subtitle { Text(subtitle).font(.caption).foregroundStyle(.primary) }
                    }
                    Spacer(minLength: 2)
                    if let expanded = row.expanded {
                        Image(systemName: expanded ? "minus" : "plus").accessibilityHidden(true)
                    }
                    if row.overdue == true {
                        Circle().fill(.orange).frame(width: 7, height: 7).accessibilityLabel("Overdue tasks")
                    }
                    if let badge = row.badge {
                        Text(badge).font(.caption.weight(.bold)).padding(5)
                            .background(.purple.opacity(0.20), in: Capsule())
                            .accessibilityLabel("\(badge) \(row.badgeLabel ?? "")")
                    }
                }
                .padding(.horizontal, 8).padding(.vertical, 5).frame(minHeight: 44)
                .background {
                    if row.selected == true {
                        ConcentricRectangle().fill(.purple.opacity(0.20))
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(row.disabled == true)
            .accessibilityAddTraits(row.selected == true ? .isSelected : [])
            .accessibilityValue(row.expanded.map { $0 ? "Expanded" : "Collapsed" } ?? "")
            .accessibilityFocused($focusedID, equals: row.id)
        }
    }
}
