import ActivityKit
import Capacitor
import Foundation

@objc(LumoraTimerActivity)
final class LumoraTimerActivity: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraTimerActivity"
    let jsName = "LumoraTimerActivity"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)]

    @objc func update(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve()
            return
        }
        Task { @MainActor in
            do {
                try await syncActivity(call.getObject("state"))
                call.resolve()
            } catch {
                call.reject("The study timer Live Activity is unavailable.", "LIVE_ACTIVITY_UNAVAILABLE")
            }
        }
    }

    @available(iOS 16.2, *)
    @MainActor
    private func syncActivity(_ payload: JSObject?) async throws {
        let activities = Activity<LumoraTimerAttributes>.activities
        guard let payload,
              let sessionId = payload["sessionId"] as? String,
              let phase = payload["phase"] as? String,
              let paused = payload["paused"] as? Bool,
              let startedAt = payload["startedAt"] as? Double,
              let elapsed = payload["elapsed"] as? Int,
              ActivityAuthorizationInfo().areActivitiesEnabled else {
            for activity in activities { await activity.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let endsAt = (payload["endsAt"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
        let state = LumoraTimerAttributes.ContentState(
            phase: phase, paused: paused, elapsed: elapsed, remaining: payload["remaining"] as? Int,
            startedAt: Date(timeIntervalSince1970: startedAt / 1000), endsAt: endsAt
        )
        let content = ActivityContent(state: state, staleDate: endsAt)
        for activity in activities where activity.attributes.sessionId != sessionId {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        if let activity = activities.first(where: { $0.attributes.sessionId == sessionId }) {
            await activity.update(content)
        } else {
            _ = try Activity.request(
                attributes: LumoraTimerAttributes(sessionId: sessionId), content: content, pushType: nil
            )
        }
    }
}
