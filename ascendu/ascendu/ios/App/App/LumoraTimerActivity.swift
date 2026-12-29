import ActivityKit
import Capacitor
import Foundation
import UIKit

@available(iOS 16.2, *)
@MainActor
final class StudyTimerActivityHost {
    static let shared = StudyTimerActivityHost()

    private struct Command: Codable {
        let sessionId: String
        let sequence: Int
        let action: String
        let at: Double

        var payload: [String: Any] {
            ["sessionId": sessionId, "sequence": sequence, "action": action, "at": at]
        }
    }

    private struct Record: Codable {
        var owner = ""
        var clock: StudyTimerAttributes.ContentState?
        var commands: [Command] = []
        var visible = false
        var presentedSession: String?
    }

    private let file: URL?
    private var record: Record
    private var pending: Task<Void, Never>?
    weak var plugin: LumoraTimerActivity?

    private init() {
        file = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
            .appendingPathComponent("LiveStudyTimer.json")
        if let file, let data = try? Data(contentsOf: file),
           let saved = try? JSONDecoder().decode(Record.self, from: data) {
            record = saved
        } else {
            record = Record()
        }
    }

    @discardableResult
    private func persist() -> Bool {
        guard let file else { return false }
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(record).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return true
        } catch {
            NSLog("Could not persist the Live Activity state: %@", String(describing: error))
            return false
        }
    }

    func scope(_ owner: String) {
        if owner != record.owner || owner.isEmpty {
            record = Record(owner: owner)
            persist()
            updateDisplay()
        }
    }

    func read(owner: String, sessionId: String, hide: Bool) -> [[String: Any]] {
        guard !owner.isEmpty, owner == record.owner, sessionId == record.clock?.sessionId else { return [] }
        if hide {
            // The app may cancel ending this session and show it again.
            record.presentedSession = nil
            record.visible = false
            persist()
            updateDisplay()
        }
        return record.commands.map(\.payload)
    }

    func sync(owner: String, state: StudyTimerAttributes.ContentState?, visible: Bool) -> [[String: Any]] {
        guard !owner.isEmpty, owner == record.owner else { return [] }
        guard var next = state else {
            record = Record(owner: owner)
            persist()
            updateDisplay()
            return []
        }
        if next.sessionId == record.clock?.sessionId {
            let outstanding = record.commands.filter { $0.sequence > next.applied }
            if !outstanding.isEmpty { return outstanding.map(\.payload) }
            next.token = record.clock?.token
            if next == record.clock, visible == record.visible {
                // Foreground resync also checks for changes in system authorization.
                updateDisplay()
                return []
            }
        } else {
            record.presentedSession = nil
        }
        next.token = UUID().uuidString
        record.clock = next
        record.commands = []
        if !visible { record.presentedSession = nil }
        record.visible = visible
        persist()
        updateDisplay()
        return []
    }

    func control(sessionId: String, token: String, resume: Bool) async {
        let now = Date().timeIntervalSince1970 * 1_000
        guard var clock = record.clock, record.visible, clock.sessionId == sessionId, clock.token == token,
              !clock.awaitingNext, clock.paused == resume, now < clock.expiresAt,
              clock.paused || now < clock.controlsUntil, record.commands.count < 128 else { return }
        let previous = record
        let sequence = (record.commands.last?.sequence ?? clock.applied) + 1
        record.commands.append(Command(sessionId: sessionId, sequence: sequence,
                                       action: resume ? "resume" : "pause", at: now))
        if resume {
            let start = now - clock.elapsedMs
            clock.startAt = start
            clock.deadline = clock.totalMs > 0 ? start + clock.totalMs : nil
            clock.controlsUntil = clock.mode == "phase" || clock.mode == "plan"
                ? min(clock.deadline ?? clock.expiresAt, clock.expiresAt) : clock.expiresAt
        } else {
            clock.elapsedMs = max(0, now - (clock.startAt ?? now))
            clock.startAt = nil
            clock.deadline = nil
        }
        clock.paused = !resume
        clock.token = UUID().uuidString
        record.clock = clock
        guard persist() else {
            record = previous
            return
        }
        plugin?.signalAction()
        updateDisplay()
        await pending?.value
    }

    private func updateDisplay() {
        let previous = pending
        pending = Task { @MainActor in
            await previous?.value
            await self.presentLatest()
        }
    }

    private func presentLatest() async {
        let activities = Activity<StudyTimerAttributes>.activities
        let authorized = ActivityAuthorizationInfo().areActivitiesEnabled
        if !authorized, record.presentedSession != nil {
            record.presentedSession = nil
            persist()
        }
        guard record.visible, let clock = record.clock, clock.expiresAt > Date().timeIntervalSince1970 * 1_000,
              authorized else {
            for activity in activities { await activity.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let existing = activities.first { $0.attributes.sessionId == clock.sessionId }
        for activity in activities where activity.id != existing?.id {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        guard record.visible, record.clock?.token == clock.token else { return }
        let staleAt = clock.paused ? clock.expiresAt : min(clock.deadline ?? clock.expiresAt, clock.expiresAt)
        let content = ActivityContent(state: clock, staleDate: Date(timeIntervalSince1970: staleAt / 1_000))
        if let existing {
            await existing.update(content)
        } else if record.presentedSession != clock.sessionId, UIApplication.shared.applicationState == .active {
            do {
                _ = try Activity.request(attributes: StudyTimerAttributes(sessionId: clock.sessionId), content: content, pushType: nil)
                record.presentedSession = clock.sessionId
                persist()
            } catch {
                NSLog("Lumora Live Activity could not start: %@", String(describing: error))
            }
        }
    }
}

@objc(LumoraTimerActivity)
final class LumoraTimerActivity: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraTimerActivity"
    let jsName = "LumoraTimerActivity"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scope", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
    ]

    @MainActor
    func signalAction() { notifyListeners("timerAction", data: [:]) }

    @objc func scope(_ call: CAPPluginCall) {
        Task { @MainActor in
            if #available(iOS 16.2, *) { StudyTimerActivityHost.shared.scope(call.getString("owner") ?? "") }
            call.resolve()
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard #available(iOS 16.2, *) else { call.resolve(["commands": []]); return }
            let result = StudyTimerActivityHost.shared.read(owner: call.getString("owner") ?? "",
                sessionId: call.getString("sessionId") ?? "", hide: call.getBool("hide") ?? false)
            call.resolve(["commands": result])
        }
    }

    @objc func sync(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard #available(iOS 16.2, *) else { call.resolve(["commands": []]); return }
            StudyTimerActivityHost.shared.plugin = self
            do {
                var state: StudyTimerAttributes.ContentState?
                if let data = call.getObject("state") {
                    state = try JSONDecoder().decode(StudyTimerAttributes.ContentState.self,
                        from: JSONSerialization.data(withJSONObject: data))
                }
                let result = StudyTimerActivityHost.shared.sync(owner: call.getString("owner") ?? "",
                    state: state, visible: call.getBool("visible") ?? false)
                call.resolve(["commands": result])
            } catch {
                call.reject("Invalid study timer state", nil, error)
            }
        }
    }
}
