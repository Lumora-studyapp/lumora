import ActivityKit
import SwiftUI
import WidgetKit

@main
struct LumoraLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LumoraTimerAttributes.self) { context in
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Lumora").font(.caption.weight(.semibold))
                    Text(context.isStale ? "Time is up" : context.state.title).font(.headline)
                }
                Spacer()
                TimerReadout(state: context.state, stale: context.isStale)
                    .font(.title2.weight(.semibold))
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 15)
            .activityBackgroundTint(Color(red: 0.16, green: 0.09, blue: 0.23))
            .activitySystemActionForegroundColor(.white)
            .foregroundStyle(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Lumora", systemImage: "book")
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerReadout(state: context.state, stale: context.isStale)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(context.isStale ? "Time is up" : context.state.title)
                }
            } compactLeading: {
                Image(systemName: "book")
            } compactTrailing: {
                TimerReadout(state: context.state, stale: context.isStale)
            } minimal: {
                Image(systemName: "book")
            }
        }
    }
}

private struct TimerReadout: View {
    let state: LumoraTimerAttributes.ContentState
    let stale: Bool

    var body: some View {
        Group {
            if stale || state.remaining == 0 {
                Text("0:00")
            } else if state.paused {
                let value = state.remaining ?? state.elapsed
                Text(String(format: "%d:%02d", value / 60, value % 60))
            } else if let end = state.endsAt {
                Text(timerInterval: state.startedAt...end, countsDown: true, showsHours: true)
            } else {
                Text(state.startedAt, style: .timer)
            }
        }
        .monospacedDigit()
    }
}
