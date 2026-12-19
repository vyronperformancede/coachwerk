import ActivityKit
import SwiftUI
import WidgetKit

private let gold = Color(red: 0.83, green: 0.69, blue: 0.36)
/// Fester heller Grauton: der Hintergrund ist immer schwarz, .secondary wäre im hellen Modus fast unsichtbar.
private let muted = Color.white.opacity(0.72)

private func icon(_ kind: String) -> String {
    switch kind { case "fasting": return "fork.knife"; case "interval": return "timer"; case "run": return "figure.run"; default: return "dumbbell.fill" }
}

/// Zeit als laufender Countdown bzw. Stoppuhr – das System zählt selbst, ohne Updates der App.
@available(iOS 16.1, *)
struct TimerText: View {
    let state: TimerAttributes.ContentState
    var body: some View {
        if let end = state.endsAt, !state.paused, end > .now {
            Text(timerInterval: Date.now...end, countsDown: true).monospacedDigit()
        } else if let start = state.startedAt, !state.paused {
            Text(start, style: .timer).monospacedDigit()
        } else {
            Text("–").monospacedDigit()
        }
    }
}

@available(iOS 16.1, *)
struct TimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimerAttributes.self) { context in
            HStack(spacing: 12) {
                Image(systemName: icon(context.attributes.kind)).font(.title2).foregroundStyle(gold)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.attributes.title).font(.headline).lineLimit(1)
                    Text(context.state.label).font(.subheadline).foregroundStyle(muted).lineLimit(1)
                }
                Spacer()
                TimerText(state: context.state).font(.system(size: 34, weight: .semibold, design: .rounded)).frame(maxWidth: 140, alignment: .trailing)
            }
            .padding()
            .environment(\.colorScheme, .dark)
            .activityBackgroundTint(Color.black.opacity(0.85))
            .activitySystemActionForegroundColor(gold)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: icon(context.attributes.kind)).font(.title2).foregroundStyle(gold)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerText(state: context.state).font(.title2.weight(.semibold)).frame(maxWidth: 110, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("\(context.attributes.title) · \(context.state.label)").font(.subheadline).lineLimit(1)
                }
            } compactLeading: {
                Image(systemName: icon(context.attributes.kind)).foregroundStyle(gold)
            } compactTrailing: {
                TimerText(state: context.state).frame(maxWidth: 56)
            } minimal: {
                Image(systemName: icon(context.attributes.kind)).foregroundStyle(gold)
            }
        }
    }
}
