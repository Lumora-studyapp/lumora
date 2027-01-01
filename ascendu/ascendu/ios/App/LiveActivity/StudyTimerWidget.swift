import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct StudyTimerWidgetBundle: WidgetBundle {
    var body: some Widget { StudyTimerWidget() }
}

struct StudyTimerWidget: Widget {
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: StudyTimerAttributes.self) { context in
            ringLayout(context, ringSize: 78)
                .padding(16)
                .foregroundStyle(.white)
                .activityBackgroundTint(palette(context.state).surface)
                .widgetURL(openURL(context.state))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    ringLayout(context, ringSize: 64)
                        .padding(.horizontal, 6)
                }
            } compactLeading: {
                Image(systemName: context.state.paused ? "pause.circle.fill" : context.state.phase == "Break" ? "cup.and.saucer.fill" : "timer")
                    .foregroundStyle(palette(context.state).accent)
                    .accessibilityLabel(context.state.title)
            } compactTrailing: {
                clock(context).frame(maxWidth: 55)
            } minimal: {
                Image(systemName: context.state.paused ? "pause.fill" : "timer")
                    .foregroundStyle(palette(context.state).accent)
                    .accessibilityLabel(context.state.title)
            }
            .widgetURL(openURL(context.state))
            .keylineTint(palette(context.state).accent)
        }
    }

    private func palette(_ state: StudyTimerAttributes.ContentState) -> (accent: Color, surface: Color) {
        guard let hex = state.themeAccent, hex.count == 7, hex.first == "#",
              let rgb = UInt32(hex.dropFirst(), radix: 16) else {
            return (Color(red: 0.80, green: 0.68, blue: 1), Color(red: 0.17, green: 0.11, blue: 0.25))
        }
        let r = Double((rgb >> 16) & 255) / 255
        let g = Double((rgb >> 8) & 255) / 255
        let b = Double(rgb & 255) / 255
        // Keep the system's black Island and the tinted card readable even for very dark themes.
        return (
            Color(red: 0.64 + r * 0.36, green: 0.64 + g * 0.36, blue: 0.64 + b * 0.36),
            Color(red: 0.07 + r * 0.20, green: 0.07 + g * 0.20, blue: 0.07 + b * 0.20)
        )
    }

    private func openURL(_ state: StudyTimerAttributes.ContentState) -> URL? {
        var url = URLComponents()
        url.scheme = "lumora-study-timer"
        url.host = "open"
        url.queryItems = [URLQueryItem(name: "session", value: state.sessionId)]
        return url.url
    }

    @ViewBuilder
    private func clock(_ context: ActivityViewContext<StudyTimerAttributes>) -> some View {
        let state = context.state
        Group {
            if !state.paused, let start = state.timerStart {
                if state.mode == "countdown", context.isStale, let end = state.timerEnd, end <= Date() {
                    Text(end, style: .timer)
                } else if let end = state.timerEnd, end > start {
                    Text(timerInterval: start...end, countsDown: true, showsHours: true)
                } else {
                    Text(start, style: .timer)
                }
            } else {
                let time = state.totalMs > 0 ? max(0, state.totalMs - state.elapsedMs) : state.elapsedMs
                let seconds = Int(ceil(time / 1_000))
                Text(seconds >= 3600 ? String(format: "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60) :
                    String(format: "%d:%02d", seconds / 60, seconds % 60))
            }
        }
        .font(.system(.headline, design: .monospaced, weight: .semibold))
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.65)
    }

    private func ringLayout(_ context: ActivityViewContext<StudyTimerAttributes>, ringSize: CGFloat) -> some View {
        HStack(spacing: 10) {
            ZStack {
                progressRing(context.state)
                clock(context)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 7)
            }
            .frame(width: ringSize, height: ringSize)

            VStack(alignment: .leading, spacing: 4) {
                Text(context.state.subject).font(.headline).lineLimit(1)
                status(context).lineLimit(2)
                encouragement(context)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            controls(context).fixedSize(horizontal: true, vertical: false)
        }
    }

    @ViewBuilder
    private func encouragement(_ context: ActivityViewContext<StudyTimerAttributes>) -> some View {
        let state = context.state
        if state.phase == "Focus", !context.isStale, !state.awaitingNext {
            if !state.paused, let start = state.timerStart {
                TimelineView(.periodic(from: start, by: 300)) { tick in
                    encouragementText(elapsed: tick.date.timeIntervalSince(start))
                }
            } else {
                encouragementText(elapsed: state.elapsedMs / 1_000)
            }
        }
    }

    private func encouragementText(elapsed: TimeInterval) -> some View {
        let messages = ["Keep it up!", "One step at a time.", "You’re making progress."]
        let index = Int(max(0, elapsed) / 300) % messages.count
        return Text(messages[index]).font(.caption2).foregroundStyle(.white.opacity(0.82)).lineLimit(1)
    }

    @ViewBuilder
    private func progressRing(_ state: StudyTimerAttributes.ContentState) -> some View {
        let accent = palette(state).accent
        if state.totalMs <= 0 {
            Circle().strokeBorder(accent.opacity(0.28), lineWidth: 4)
                .accessibilityHidden(true)
        } else if !state.paused, let start = state.timerStart, let end = state.timerEnd, end > start {
            TimelineView(.periodic(from: start, by: 15)) { tick in
                ring(tick.date.timeIntervalSince(start) / end.timeIntervalSince(start), accent: accent)
            }
        } else {
            ring(state.elapsedMs / state.totalMs, accent: accent)
        }
    }

    private func ring(_ fraction: Double, accent: Color) -> some View {
        let progress = min(1, max(0, fraction))
        return ZStack {
            Circle().strokeBorder(accent.opacity(0.28), lineWidth: 4)
            if progress > 0 {
                Circle().inset(by: 2).trim(from: 0, to: CGFloat(progress))
                    .stroke(accent, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Timer progress")
        .accessibilityValue(Text(progress, format: .percent.precision(.fractionLength(0))))
    }

    private func status(_ context: ActivityViewContext<StudyTimerAttributes>) -> some View {
        let state = context.state
        return VStack(alignment: .leading, spacing: 3) {
            if context.isStale && state.mode == "countdown" && Date().timeIntervalSince1970 * 1_000 < state.expiresAt {
                Text("Goal reached · Overtime")
            } else {
                Text(context.isStale ? "Open Lumora for the current timer" : state.title)
            }
            if state.mode == "plan" && !context.isStale {
                Text("Full plan · Round \(state.round) of \(state.rounds)")
            }
        }
        .font(.caption)
        .foregroundStyle(.white.opacity(0.84))
    }

    private func actionLabel(_ title: String, symbol: String) -> some View {
        Label(title, systemImage: symbol)
            .font(.caption.weight(.bold))
            .lineLimit(1)
            .foregroundStyle(Color(red: 0.09, green: 0.08, blue: 0.13))
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .background(.white, in: Capsule())
            .contentShape(Capsule())
    }

    @ViewBuilder
    private func controls(_ context: ActivityViewContext<StudyTimerAttributes>) -> some View {
        let state = context.state
        let now = Date().timeIntervalSince1970 * 1_000
        if #available(iOS 17.0, *), let token = state.token, !state.awaitingNext,
           now < state.expiresAt, state.paused || now < state.controlsUntil,
           !context.isStale || state.mode == "countdown" {
            let button = Button(intent: StudyTimerIntent(sessionId: state.sessionId, token: token, resume: state.paused)) {
                actionLabel(state.paused ? "Resume" : "Pause", symbol: state.paused ? "play.fill" : "pause.fill")
            }
            if #available(iOS 26.0, *), !reduceTransparency {
                button.buttonStyle(.plain).glassEffect(.regular.interactive(), in: .capsule)
            } else {
                button.buttonStyle(.plain)
            }
        } else if let url = openURL(state) {
            Link(destination: url) { actionLabel("Open Lumora", symbol: "arrow.up.right") }
        }
    }
}
