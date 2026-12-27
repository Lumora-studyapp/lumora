import Capacitor
import SwiftUI
import UIKit

@objc(LumoraMenu)
final class LumoraMenu: CAPPlugin, CAPBridgedPlugin, UIPopoverPresentationControllerDelegate {
    let identifier = "LumoraMenu"
    let jsName = "LumoraMenu"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hide", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chooseWeeklyGoal", returnType: CAPPluginReturnPromise)
    ]

    private var overlay: UIViewController?

    private var goalCall: CAPPluginCall?

    @objc func chooseWeeklyGoal(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, parent.viewIfLoaded?.window != nil,
                  parent.presentedViewController == nil, self.goalCall == nil,
                  let current = call.getInt("hours"),
                  let options = call.getArray("options", Int.self), (1...8).contains(options.count),
                  options.allSatisfy({ (1...168).contains($0) }), options.contains(current) else {
                call.resolve(["available": false])
                return
            }

            let sheet = UIAlertController(title: "Weekly focus per person", message: nil, preferredStyle: .actionSheet)
            for hours in options {
                let title = "\(hours) hours" + (hours == current ? " (current)" : "")
                sheet.addAction(UIAlertAction(title: title, style: .default) { [weak self] _ in
                    self?.finishGoal(hours)
                })
            }
            sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
                self?.finishGoal(nil)
            })
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = parent.view
                popover.sourceRect = CGRect(x: parent.view.bounds.midX, y: parent.view.bounds.midY, width: 1, height: 1)
                popover.permittedArrowDirections = []
                popover.delegate = self
            }
            sheet.presentationController?.delegate = self
            self.goalCall = call
            parent.present(sheet, animated: !UIAccessibility.isReduceMotionEnabled)
        }
    }

    func popoverPresentationControllerDidDismissPopover(_ popoverPresentationController: UIPopoverPresentationController) {
        finishGoal(nil)
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        finishGoal(nil)
    }

    private func finishGoal(_ hours: Int?) {
        let call = goalCall
        goalCall = nil
        if let hours { call?.resolve(["hours": hours]) }
        else { call?.resolve() }
    }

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
            controller.update(model, anchor: anchor, safeBounds: safeBounds)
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
        var primary: Bool { id == "timer" || id == "leaderboard" }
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

    func update(_ model: MenuModel, anchor: CGRect, safeBounds: CGRect) {
        guard let region = view as? HitRegion else { return }
        let trigger = CGRect(x: anchor.midX - 22, y: anchor.midY - 22, width: 44, height: 44)
        let width = min(440, safeBounds.width)
        let height = min(safeBounds.height * 0.84, 720)
        let panel = CGRect(x: safeBounds.midX - width / 2, y: safeBounds.maxY - height, width: width, height: height)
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
                                .transition(.offset(y: 12).combined(with: .opacity))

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
                        .opacity(model.open ? 0 : 1)
                        .allowsHitTesting(!model.open)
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
                    Capsule().fill(.secondary.opacity(0.6)).frame(width: 34, height: 4)
                        .accessibilityHidden(true)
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
                        Text(row.title).font(row.primary ? .body.weight(.bold) : .subheadline.weight(.semibold))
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
                    if row.selected == true || row.primary {
                        ConcentricRectangle().fill(.purple.opacity(row.selected == true ? 0.25 : 0.11))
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
