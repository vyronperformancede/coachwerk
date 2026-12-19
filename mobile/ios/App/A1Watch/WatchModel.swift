import Foundation
import WatchConnectivity

/// Daten vom iPhone (Tagesübersicht, Texte, Live-Puls-Schlüssel) über WatchConnectivity.
@MainActor
final class WatchModel: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = WatchModel()

    @Published var kcalLeft: Int?
    @Published var training: String?
    @Published var recovery: String?
    @Published var habitsDone: Int?
    @Published var habitsTotal: Int?
    @Published var updated: Date?
    @Published var labels: [String: String] = [:]
    @Published private(set) var token: String?

    private let storeKey = "a1.watch.context"

    override init() {
        super.init()
        if let saved = UserDefaults.standard.dictionary(forKey: storeKey) { apply(saved) }
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    func label(_ key: String, _ fallback: String) -> String { labels[key] ?? fallback }
    var isToday: Bool { updated.map { Calendar.current.isDateInToday($0) } ?? false }

    private func apply(_ ctx: [String: Any]) {
        if let raw = ctx["widgetJson"] as? Data, let w = (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any] {
            kcalLeft = (w["kcalLeft"] as? NSNumber)?.intValue
            training = w["training"] as? String
            recovery = w["recovery"] as? String
            habitsDone = (w["habitsDone"] as? NSNumber)?.intValue
            habitsTotal = (w["habitsTotal"] as? NSNumber)?.intValue
            updated = (w["updated"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) }
            labels = w["labels"] as? [String: String] ?? [:]
        }
        if ctx.keys.contains("token") { token = ctx["token"] as? String }
    }

    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        let ctx = session.receivedApplicationContext
        Task { @MainActor in if !ctx.isEmpty { self.receive(ctx) } }
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        Task { @MainActor in self.receive(applicationContext) }
    }

    private func receive(_ ctx: [String: Any]) {
        var merged = UserDefaults.standard.dictionary(forKey: storeKey) ?? [:]
        for (k, v) in ctx { merged[k] = v }
        if let t = ctx["token"] as? String, t.isEmpty { merged.removeValue(forKey: "token") }
        UserDefaults.standard.set(merged, forKey: storeKey)
        apply(merged)
        if (ctx["token"] as? String)?.isEmpty == true { token = nil }
    }
}
