import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

@main
struct StudyTimerWidgetBundle: WidgetBundle {
    var body: some Widget { StudyTimerWidget() }
}

struct StudyTimerWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: StudyTimerAttributes.self) { context in
            VStack(alignment: .leading, spacing: 9) {
                HStack(alignment: .firstTextBaseline) {
                    Text(context.state.subject).font(.headline).lineLimit(1)
                    Spacer()
                    clock(context)
                }
                HStack {
                    status(context)
                    Spacer()
                    controls(context)
                }
                progress(context.state)
            }
            .padding(16)
            .foregroundStyle(.white)
            .activityBackgroundTint(Color(red: 0.17, green: 0.11, blue: 0.25))
            .widgetURL(openURL(context.state))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.state.subject).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) { clock(context) }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 7) {
                        HStack {
                            status(context)
                            Spacer()
                            controls(context)
                        }
                        progress(context.state)
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.paused ? "pause.circle.fill" : context.state.phase == "Break" ? "cup.and.saucer.fill" : "timer")
                    .foregroundStyle(tint)
                    .accessibilityLabel(context.state.title)
            } compactTrailing: {
                clock(context).frame(maxWidth: 55)
            } minimal: {
                Image(systemName: context.state.paused ? "pause.fill" : "timer").foregroundStyle(tint)
            }
            .widgetURL(openURL(context.state))
            .keylineTint(tint)
        }
    }

    private let tint = Color(red: 0.80, green: 0.68, blue: 1)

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

    @ViewBuilder
    private func progress(_ state: StudyTimerAttributes.ContentState) -> some View {
        if state.totalMs > 0 {
            if !state.paused, let start = state.timerStart, let end = state.timerEnd, end > start {
                ProgressView(timerInterval: start...end, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                    .tint(tint)
                    .accessibilityLabel("Timer progress")
            } else {
                ProgressView(value: min(1, state.elapsedMs / state.totalMs)).tint(tint)
                    .accessibilityLabel("Timer progress")
            }
        }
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
        .foregroundStyle(.secondary)
    }

    @ViewBuilder
    private func controls(_ context: ActivityViewContext<StudyTimerAttributes>) -> some View {
        let state = context.state
        if #available(iOS 17.0, *), let token = state.token, !state.awaitingNext,
           !context.isStale || (state.mode == "countdown" && Date().timeIntervalSince1970 * 1_000 < state.expiresAt) {
            Button(intent: StudyTimerIntent(sessionId: state.sessionId, token: token, resume: state.paused)) {
                Label(state.paused ? "Resume" : "Pause", systemImage: state.paused ? "play.fill" : "pause.fill")
                    .font(.caption.weight(.semibold))
            }
            .tint(tint)
        } else if let url = openURL(state) {
            Link("Open Lumora", destination: url).font(.caption.weight(.semibold)).foregroundStyle(tint)
        }
    }
}
