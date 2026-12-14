import ActivityKit
import Foundation

@available(iOS 16.2, *)
struct LumoraTimerAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var phase: String
        var paused: Bool
        var elapsed: Int
        var remaining: Int?
        var startedAt: Date
        var endsAt: Date?

        var title: String {
            if paused { return "Paused" }
            if phase == "break" { return "Study break" }
            if remaining == 0 { return "Time is up" }
            return "Studying"
        }
    }

    var sessionId: String
}
