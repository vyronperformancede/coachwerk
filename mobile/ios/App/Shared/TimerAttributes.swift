import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// Live-Aktivität für Satzpause, Intervall-, Lauf- und Fastentimer (Sperrbildschirm und Dynamic Island).
@available(iOS 16.1, *)
struct TimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// Zeile unter dem Titel, z. B. „Satz 3 von 4“ oder „Pause“
        var label: String
        /// Countdown-Ende; nil = Stoppuhr ab `startedAt`
        var endsAt: Date?
        var startedAt: Date?
        var paused: Bool
    }
    /// rest | interval | run | fasting | workout
    var kind: String
    var title: String
}
#endif
