import AVFoundation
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
        CAPPluginMethod(name: "chooseWeeklyGoal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chooseSound", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateSoundSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideSoundSettings", returnType: CAPPluginReturnPromise)
    ]

    private var overlay: UIViewController?
    private var soundSettings: UIViewController?

    private var goalCall: CAPPluginCall?
    private var soundCall: CAPPluginCall?

    @objc func updateSoundSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController,
                  parent.viewIfLoaded?.window != nil, parent.presentedViewController == nil,
                  let data = call.getString("model")?.data(using: .utf8),
                  let model = try? JSONDecoder().decode(SoundSettingsModel.self, from: data) else {
                self.removeSoundSettings()
                call.resolve(["active": false])
                return
            }
            if let host = self.soundSettings as? UIHostingController<NativeSoundSettings> {
                host.rootView.state.model = model
            } else {
                let sheet = NativeSoundSettings(state: SoundSettingsState(model)) { [weak self] id, value in
                    var data: [String: Any] = ["id": id]
                    if let value { data["value"] = value }
                    self?.notifyListeners("soundSettingsAction", data: data)
                }
                let host = UIHostingController(rootView: sheet)
                host.view.backgroundColor = .clear
                host.view.accessibilityViewIsModal = true
                parent.addChild(host)
                host.view.frame = parent.view.bounds
                host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                parent.view.addSubview(host.view)
                host.didMove(toParent: parent)
                self.soundSettings = host
            }
            call.resolve(["active": true])
        }
    }

    @objc func hideSoundSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.removeSoundSettings()
            call.resolve()
        }
    }

    private func removeSoundSettings() {
        guard let host = soundSettings else { return }
        (host as? UIHostingController<NativeSoundSettings>)?.rootView.state.stopPreview()
        host.willMove(toParent: nil)
        host.view.removeFromSuperview()
        host.removeFromParent()
        soundSettings = nil
    }

    @objc func chooseSound(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, let webView = self.bridge?.webView,
                  parent.viewIfLoaded?.window != nil, parent.presentedViewController == nil,
                  self.soundCall == nil, self.goalCall == nil,
                  let title = call.getString("title"), !title.isEmpty, title.count <= 80,
                  let options = call.getArray("options", String.self), (1...8).contains(options.count),
                  options.allSatisfy({ !$0.isEmpty && $0.count <= 40 }),
                  let selected = call.getInt("selected"), options.indices.contains(selected),
                  let x = call.getDouble("x"), let y = call.getDouble("y"),
                  let width = call.getDouble("width"), let height = call.getDouble("height"),
                  [x, y, width, height].allSatisfy({ $0.isFinite }) else {
                call.resolve(["available": false])
                return
            }

            if #available(iOS 26.0, *) {
                let picker = SoundGlassPicker(title: title, options: options, selected: selected,
                                              motionDisabled: call.getBool("motionDisabled") ?? false) { [weak self] index in
                    guard let self else { return }
                    self.bridge?.viewController?.dismiss(animated: !UIAccessibility.isReduceMotionEnabled) {
                        self.finishSound(index)
                    }
                }
                let host = UIHostingController(rootView: picker)
                host.modalPresentationStyle = .overFullScreen
                host.view.backgroundColor = .clear
                host.view.accessibilityViewIsModal = true
                self.soundCall = call
                parent.present(host, animated: !UIAccessibility.isReduceMotionEnabled)
                return
            }

            let sheet = UIAlertController(title: title, message: nil, preferredStyle: .actionSheet)
            for (index, option) in options.enumerated() {
                let label = index == selected ? "\(option) (current)" : option
                sheet.addAction(UIAlertAction(title: label, style: .default) { [weak self] _ in
                    self?.finishSound(index)
                })
            }
            sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
                self?.finishSound(nil)
            })
            if let popover = sheet.popoverPresentationController {
                let bounds = parent.view.bounds
                let anchor = webView.convert(CGRect(x: x, y: y, width: width, height: height), to: parent.view)
                let visibleAnchor = anchor.intersection(bounds)
                popover.sourceView = parent.view
                popover.sourceRect = visibleAnchor.isEmpty
                    ? CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
                    : visibleAnchor
                popover.delegate = self
            }
            sheet.presentationController?.delegate = self
            self.soundCall = call
            parent.present(sheet, animated: !UIAccessibility.isReduceMotionEnabled)
        }
    }

    private func finishSound(_ index: Int?) {
        let call = soundCall
        soundCall = nil
        if let index { call?.resolve(["index": index]) }
        else { call?.resolve() }
    }

    @objc func chooseWeeklyGoal(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, parent.viewIfLoaded?.window != nil,
                  parent.presentedViewController == nil, self.goalCall == nil, self.soundCall == nil,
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
        finishSound(nil)
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        finishGoal(nil)
        finishSound(nil)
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
private final class MenuOverlay: UIViewController, UIGestureRecognizerDelegate {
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
        let swipeBack = UIPanGestureRecognizer(target: self, action: #selector(returnToFocus(_:)))
        swipeBack.delegate = self
        swipeBack.maximumNumberOfTouches = 1
        swipeBack.cancelsTouchesInView = false
        view.addGestureRecognizer(swipeBack)
        let host = UIHostingController(rootView: Surface(state: state, send: send))
        host.view.backgroundColor = .clear
        host.safeAreaRegions = []
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
    }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard state.layout?.model.open == true, let pan = gestureRecognizer as? UIPanGestureRecognizer else { return false }
        let velocity = pan.velocity(in: view)
        return velocity.x > 1.5 * abs(velocity.y)
    }

    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer,
                           shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool {
        true
    }

    @objc private func returnToFocus(_ gesture: UIPanGestureRecognizer) {
        guard gesture.state == .ended, state.layout?.model.open == true else { return }
        let delta = gesture.translation(in: view)
        if delta.x >= 72 && delta.x >= 1.5 * abs(delta.y) { send("focus") }
    }

    func update(_ model: MenuModel, anchor: CGRect, safeBounds: CGRect) {
        guard let region = view as? HitRegion else { return }
        let trigger = CGRect(x: anchor.midX - 22, y: anchor.midY - 22, width: 44, height: 44)
        let panel = safeBounds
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
                                .transition(.move(edge: .trailing))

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
            model.motionDisabled || reduceMotion ? nil : .smooth(duration: 0.38, extraBounce: 0.08)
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

        @ViewBuilder
        private func glassButton<Label: View>(label: String, id: String, @ViewBuilder content: () -> Label) -> some View {
            let button = Button { send(id) } label: {
                content().frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(LumoraMenuPressStyle(motionDisabled: state.layout?.model.motionDisabled ?? false))
            .accessibilityLabel(label)
            .accessibilityFocused($focusedID, equals: id)
            if id == "toggle" { button }
            else { button.glassEffect(.regular.interactive(), in: .capsule) }
        }

        private func panel(_ model: MenuModel, frame: CGRect) -> some View {
            ScrollViewReader { reader in
                VStack(spacing: 0) {
                    Text("Menu").font(.title3.bold()).accessibilityAddTraits(.isHeader)
                        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                        .padding(.trailing, 48)
                    Divider()
                    ScrollView {
                        VStack(alignment: .leading, spacing: 8) {
                            Button { send("profile") } label: {
                                HStack {
                                    Text(String(model.profile.title.prefix(1)).uppercased())
                                        .font(.headline).padding(12)
                                        .background(Color.primary.opacity(0.08), in: Circle())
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
                            .buttonStyle(LumoraMenuPressStyle(motionDisabled: model.motionDisabled))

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
                                                    Capsule().fill(Color.primary.opacity(0.12))
                                                        .matchedGeometryEffect(id: "selection", in: motionSelection)
                                                }
                                            }
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(LumoraMenuPressStyle(motionDisabled: model.motionDisabled))
                                    .accessibilityAddTraits(option.selected ? .isSelected : [])
                                }
                            }
                            .animation(animation(model), value: model.motionOptions.first(where: \.selected)?.id)
                            Button(role: .destructive) { send("signout") } label: {
                                Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
                                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            }
                            .buttonStyle(LumoraMenuPressStyle(motionDisabled: model.motionDisabled))
                        }.padding(.vertical, 8)
                    }
                    .scrollIndicators(.hidden)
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
            .frame(height: frame.height)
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
                            .background(Color.primary.opacity(0.12), in: Capsule())
                            .accessibilityLabel("\(badge) \(row.badgeLabel ?? "")")
                    }
                }
                .padding(.horizontal, 8).padding(.vertical, 5).frame(minHeight: 44)
                .background {
                    if row.selected == true {
                        RoundedRectangle(cornerRadius: 12).fill(Color.primary.opacity(0.12))
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(LumoraMenuPressStyle(motionDisabled: state.layout?.model.motionDisabled ?? false))
            .disabled(row.disabled == true)
            .accessibilityAddTraits(row.selected == true ? .isSelected : [])
            .accessibilityValue(row.expanded.map { $0 ? "Expanded" : "Collapsed" } ?? "")
            .accessibilityFocused($focusedID, equals: row.id)
        }
    }
}


private struct LumoraMenuPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var motionDisabled = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion && !motionDisabled ? 0.97 : 1)
            .animation(reduceMotion || motionDisabled ? nil : .easeOut(duration: 0.1),
                       value: configuration.isPressed)
    }
}

@available(iOS 26.0, *)
private struct SoundGlassPicker: View {
    let title: String
    let options: [String]
    let selected: Int
    let motionDisabled: Bool
    let finish: (Int?) -> Void
    @State private var isClosing = false

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(0.22).ignoresSafeArea()
                .onTapGesture { close(nil) }
                .accessibilityHidden(true)
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    Text(title)
                        .font(.headline)
                        .accessibilityAddTraits(.isHeader)
                        .padding(.horizontal, 12)
                    ForEach(options.indices, id: \.self) { index in
                        Button { close(index) } label: {
                            HStack {
                                Text(options[index])
                                Spacer()
                                if index == selected {
                                    Image(systemName: "checkmark").accessibilityHidden(true)
                                }
                            }
                            .padding(.horizontal, 12)
                            .frame(minHeight: 44)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(LumoraMenuPressStyle(motionDisabled: motionDisabled))
                        .accessibilityAddTraits(index == selected ? .isSelected : [])
                    }
                    Button("Cancel") { close(nil) }
                        .buttonStyle(LumoraMenuPressStyle(motionDisabled: motionDisabled))
                        .fontWeight(.semibold)
                        .frame(minHeight: 44)
                        .padding(.horizontal, 12)
                }
                .padding(12)
            }
            .scrollBounceBehavior(.basedOnSize)
            .frame(maxWidth: 400, maxHeight: CGFloat(105 + options.count * 48))
            .glassEffect(.regular, in: .rect(cornerRadius: 24))
            .padding(16)
            .accessibilityAction(.escape) { close(nil) }
        }
    }

    private func close(_ index: Int?) {
        guard !isClosing else { return }
        isClosing = true
        finish(index)
    }
}

private struct SoundSettingsModel: Decodable {
    struct Preview: Decodable {
        let file: String?
        let notes: [Double]?
        let spacing, duration, gain: Double?

        func makePlayer() throws -> AVAudioPlayer? {
            if let file {
                let allowed = ["confirm.wav", "water-drop.wav", "sparkle.wav", "achievement.wav"]
                guard allowed.contains(file), let url = Bundle.main.url(forResource: file, withExtension: nil) else { return nil }
                return try AVAudioPlayer(contentsOf: url)
            }
            guard let notes, !notes.isEmpty, notes.count <= 4,
                  notes.allSatisfy({ (100...3000).contains($0) }),
                  let spacing, (0...1).contains(spacing), let duration, (0.1...1).contains(duration),
                  let gain, (0.01...0.2).contains(gain) else { return nil }
            let sampleRate = 24_000
            let count = Int((spacing * Double(notes.count - 1) + duration + 0.04) * Double(sampleRate))
            var data = Data()
            func append<T: FixedWidthInteger>(_ value: T) {
                var littleEndian = value.littleEndian
                withUnsafeBytes(of: &littleEndian) { data.append(contentsOf: $0) }
            }
            data.append(contentsOf: "RIFF".utf8)
            append(UInt32(36 + count * 2))
            data.append(contentsOf: "WAVEfmt ".utf8)
            append(UInt32(16))
            append(UInt16(1)) // PCM
            append(UInt16(1)) // Mono
            append(UInt32(sampleRate))
            append(UInt32(sampleRate * 2))
            append(UInt16(2))
            append(UInt16(16))
            data.append(contentsOf: "data".utf8)
            append(UInt32(count * 2))

            for index in 0..<count {
                let time = Double(index) / Double(sampleRate)
                var sample = 0.0
                for (noteIndex, frequency) in notes.enumerated() {
                    let age = time - Double(noteIndex) * spacing
                    guard age >= 0, age <= duration + 0.03 else { continue }
                    let envelope: Double
                    if age < 0.025 {
                        envelope = gain * age / 0.025
                    } else if age <= duration {
                        envelope = gain * pow(0.0001 / gain, (age - 0.025) / (duration - 0.025))
                    } else {
                        envelope = 0.0001 * (duration + 0.03 - age) / 0.03
                    }
                    // The single-note web cue bends gently upward during its attack.
                    let bendTime = min(age, 0.08)
                    let bendRate = log(1.04) / 0.08
                    let cycles = notes.count == 1
                        ? frequency * (expm1(bendRate * bendTime) / bendRate + 1.04 * (age - bendTime))
                        : frequency * age
                    sample += sin(2 * .pi * cycles) * envelope
                }
                append(Int16(max(-1, min(1, sample)) * Double(Int16.max)))
            }
            return try AVAudioPlayer(data: data)
        }
    }

    struct Option: Decodable, Identifiable {
        let id, label: String
    }

    struct Row: Decodable, Identifiable {
        let id, label, selection: String
        let options: [Option]
        let checked: Bool?
        let disabled, previewDisabled: Bool
        let preview: Preview?
    }

    let enabled, rulerSounds, premium, saving, motionDisabled: Bool
    let volume: Double
    let ambience, status: String
    let themeAccent: String?
    let ambienceOptions: [Option]
    let events, alerts: [Row]
}

private final class SoundSettingsState: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published var model: SoundSettingsModel {
        didSet {
            if let id = playingRow {
                let before = (oldValue.events + oldValue.alerts).first { $0.id == id }
                let after = (model.events + model.alerts).first { $0.id == id }
                if after?.previewDisabled != false || before?.selection != after?.selection {
                    stopPreview()
                } else if after?.checked != nil {
                    player?.volume = Float(model.volume / 100)
                }
            }
            if let id = previewError,
               (oldValue.events + oldValue.alerts).first(where: { $0.id == id })?.selection !=
               (model.events + model.alerts).first(where: { $0.id == id })?.selection {
                previewError = nil
            }
        }
    }
    @Published private(set) var playingRow: String?
    @Published private(set) var previewError: String?
    private var player: AVAudioPlayer?

    init(_ model: SoundSettingsModel) { self.model = model; super.init() }

    func stopPreview() {
        player?.stop()
        player = nil
        playingRow = nil
    }

    func togglePreview(_ row: SoundSettingsModel.Row) {
        let wasPlaying = playingRow == row.id
        stopPreview()
        previewError = nil
        guard !wasPlaying, !row.previewDisabled else { return }
        do {
            guard let next = try row.preview?.makePlayer() else { previewError = row.id; return }
            next.volume = row.checked == nil ? 1 : Float(model.volume / 100)
            next.delegate = self
            player = next
            if next.play() { playingRow = row.id }
            else { stopPreview(); previewError = row.id }
        } catch { previewError = row.id }
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        DispatchQueue.main.async {
            guard self.player === player else { return }
            if !flag { self.previewError = self.playingRow }
            self.stopPreview()
        }
    }

    func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        audioPlayerDidFinishPlaying(player, successfully: false)
    }
}

private struct NativeSoundSettings: View {
    @ObservedObject var state: SoundSettingsState
    @AccessibilityFocusState private var titleFocused: Bool
    let send: (String, Any?) -> Void

    private var model: SoundSettingsModel { state.model }
    private var action: Color { themeColor(base: 0x181722, weight: 0.55) }
    private var surface: Color { themeColor(base: 0xf9f8fa, weight: 0.12) }
    private var card: Color { themeColor(base: 0xffffff, weight: 0.05) }
    private var line: Color { themeColor(base: 0xedeaf0, weight: 0.24) }

    private func themeColor(base: UInt32, weight: Double) -> Color {
        let hex = model.themeAccent ?? "#9473ad"
        let accent = UInt32(hex.dropFirst(), radix: 16) ?? 0x9473ad
        func channel(_ shift: Int) -> Double {
            let start = Double((base >> shift) & 255)
            let end = Double((accent >> shift) & 255)
            return (start + (end - start) * weight) / 255
        }
        return Color(red: channel(16), green: channel(8), blue: channel(0))
    }

    var body: some View {
        ZStack {
            Color.black.opacity(0.24).ignoresSafeArea()
                .onTapGesture { close() }
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Button { close() } label: {
                        Image(systemName: "arrow.left")
                            .font(.subheadline.weight(.semibold))
                            .frame(width: 44, height: 44)
                            .foregroundStyle(action)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .opacity(model.saving ? 0.52 : 1)
                    .accessibilityLabel("Back to menu")
                    .disabled(model.saving)
                    Text("Sound & Audio").font(.title3.bold())
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityFocused($titleFocused)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(surface)
                separator
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        soundGroup("Sound effects") {
                            settingToggle("Enable sound effects", id: "enabled", value: model.enabled, disabled: model.saving)
                                .padding(.horizontal, 12)
                            separator
                            VStack(alignment: .leading, spacing: 0) {
                                HStack {
                                    Text("Sound effects volume")
                                    Spacer()
                                    Text("\(Int(model.volume))%").monospacedDigit()
                                        .foregroundStyle(action)
                                        .accessibilityHidden(true)
                                }
                                Slider(value: Binding(get: { model.volume }, set: { send("volume", $0.rounded()) }),
                                       in: 0...100, step: 1)
                                    .frame(minHeight: 44)
                                    .accessibilityLabel("Sound effects volume")
                                    .accessibilityValue("\(Int(model.volume)) percent")
                                    .disabled(!model.enabled || model.saving)
                            }
                            .padding(.horizontal, 12)
                            .padding(.top, 8)
                            separator
                            settingToggle("Scroller sounds", id: "rulerSounds", value: model.rulerSounds,
                                          disabled: !model.enabled || model.saving)
                                .padding(.horizontal, 12)
                        }

                        soundGroup("Study sounds") {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Background noises")
                                ambienceControl
                            }
                            .padding(.horizontal, 12)
                            .padding(.top, 10)
                            .padding(.bottom, 6)
                            if !model.premium {
                                separator
                                Text("Background noises during study are a Premium feature.")
                                    .font(.footnote)
                                    .foregroundStyle(.secondary)
                                    .padding(12)
                            }
                        }

                        soundGroup("Event sounds") { soundRows(model.events) }
                        if !model.alerts.isEmpty {
                            soundGroup("Notification sounds") { soundRows(model.alerts) }
                        }
                    }
                    .padding(.vertical, 12)
                    .padding(.horizontal, 14)
                }
                separator
                VStack(alignment: .leading, spacing: 8) {
                    if !model.status.isEmpty {
                        Text(model.status).font(.footnote)
                    }
                    Button { send("save", nil) } label: {
                        Text(model.saving ? "Saving…" : "Save sound settings")
                            .font(.subheadline.weight(.semibold))
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .padding(.horizontal, 10)
                            .foregroundStyle(.white)
                            .background(action, in: RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .opacity(model.saving ? 0.55 : 1)
                    .disabled(model.saving)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 12)
            }
            .frame(maxWidth: 520)
            .background(surface)
            .clipShape(RoundedRectangle(cornerRadius: 26))
            .overlay {
                RoundedRectangle(cornerRadius: 26).strokeBorder(line)
                    .allowsHitTesting(false)
            }
            .shadow(color: .black.opacity(0.2), radius: 22, y: 10)
            .foregroundStyle(Color(red: 0.12, green: 0.10, blue: 0.16))
            .tint(action)
            .environment(\.colorScheme, .light)
            .padding(12)
            .accessibilityAction(.escape) { close() }
        }
        .onAppear { titleFocused = true }
    }

    private var separator: some View {
        Rectangle().fill(line).frame(height: 1).accessibilityHidden(true)
    }

    @ViewBuilder
    private var ambienceControl: some View {
        if model.premium {
            toneMenu("Background noises", id: "ambience", value: model.ambience,
                     options: model.ambienceOptions, disabled: model.saving)
        } else {
            Button("View Premium") { send("premium", nil) }
                .foregroundStyle(action)
                .frame(minHeight: 44)
                .disabled(model.saving)
        }
    }

    private func soundGroup<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(action)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 0, content: content)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(card, in: RoundedRectangle(cornerRadius: 16))
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .overlay {
                    RoundedRectangle(cornerRadius: 16).strokeBorder(line)
                        .allowsHitTesting(false)
                }
        }
    }

    private func settingToggle(_ label: String, id: String, value: Bool, disabled: Bool) -> some View {
        Toggle(label, isOn: Binding(get: { value }, set: { send(id, $0) }))
            .frame(minHeight: 48)
            .disabled(disabled)
    }

    private func soundRows(_ rows: [SoundSettingsModel.Row]) -> some View {
        ForEach(rows) { row in
            if row.id != rows.first?.id { separator }
            VStack(alignment: .leading, spacing: 4) {
                if let checked = row.checked {
                    settingToggle(row.label, id: row.id, value: checked, disabled: row.disabled)
                } else {
                    Text(row.label).padding(.top, 8)
                }
                HStack(spacing: 8) {
                    toneMenu(row.label, id: row.id + "-tone", value: row.selection,
                             options: row.options, disabled: row.disabled)
                    Button { state.togglePreview(row) } label: {
                        Image(systemName: state.playingRow == row.id ? "stop.fill" : "play.fill")
                            .font(.subheadline)
                            .frame(width: 44, height: 44)
                            .foregroundStyle(action)
                            .background(surface, in: RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(LumoraMenuPressStyle(motionDisabled: model.motionDisabled))
                    .accessibilityLabel(state.playingRow == row.id ? "Stop preview" : "Preview \(row.label.lowercased())")
                    .disabled(row.previewDisabled)
                    .opacity(row.previewDisabled ? 0.52 : 1)
                }
                if state.previewError == row.id {
                    Text("Couldn’t play this preview.").font(.caption).foregroundStyle(action)
                }
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 10)
        }
    }

    private func toneMenu(_ label: String, id: String, value: String,
                          options: [SoundSettingsModel.Option], disabled: Bool) -> some View {
        Menu {
            Picker(label, selection: Binding(get: { value }, set: { send(id, $0) })) {
                ForEach(options) { option in Text(option.label).tag(option.id) }
            }
        } label: {
            HStack(spacing: 8) {
                Text(options.first { $0.id == value }?.label ?? label)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Image(systemName: "chevron.down").font(.caption.weight(.semibold))
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(action)
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .frame(minHeight: 44)
            .background(surface, in: RoundedRectangle(cornerRadius: 10))
        }
        .accessibilityLabel(label)
        .accessibilityValue(options.first { $0.id == value }?.label ?? "")
        .disabled(disabled)
    }

    private func close() {
        if !model.saving { send("close", nil) }
    }
}
