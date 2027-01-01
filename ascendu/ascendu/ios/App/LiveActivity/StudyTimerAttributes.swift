import ActivityKit
import Foundation

@available(iOS 16.2, *)
struct StudyTimerAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let sessionId: String
        let subject: String
        let phase: String
        let mode: String
        let round: Int
        let rounds: Int
        var startAt: Double?
        var deadline: Double?
        var elapsedMs: Double
        let totalMs: Double
        var paused: Bool
        let awaitingNext: Bool
        let expiresAt: Double
        var controlsUntil: Double
        let applied: Int
        var token: String? = nil
        var themeAccent: String? = nil

        var title: String {
            if awaitingNext { return "Next round ready" }
            return paused ? "Paused · \(phase)" : phase
        }

        var timerEnd: Date? { deadline.map { Date(timeIntervalSince1970: $0 / 1_000) } }
        var timerStart: Date? { startAt.map { Date(timeIntervalSince1970: $0 / 1_000) } }
    }
    let sessionId: String
}
