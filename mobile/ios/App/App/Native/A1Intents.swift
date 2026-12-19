import AppIntents
import Foundation

/// Siri und Kurzbefehle: „Starte mein Training“, „Trag 500 ml Wasser ein“, „Wie viele Kalorien hab ich noch?“.
/// Sprünge öffnen die passende Seite in der App; die Kalorien-Antwort kommt aus den Widget-Daten (Stand: letztes Öffnen).
private func openInApp(_ path: String) {
    UserDefaults.standard.set(path, forKey: A1BridgeViewController.pendingPathKey)
    NotificationCenter.default.post(name: A1BridgeViewController.openPathNotification, object: path)
}

@available(iOS 16.0, *)
struct StartTrainingIntent: AppIntent {
    static var title: LocalizedStringResource = "intent.startTraining"
    static var description = IntentDescription("intent.startTraining.description")
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        openInApp("/kunde/training?start=heute")
        return .result()
    }
}

@available(iOS 16.0, *)
struct LogWaterIntent: AppIntent {
    static var title: LocalizedStringResource = "intent.logWater"
    static var description = IntentDescription("intent.logWater.description")
    static var openAppWhenRun = true

    @Parameter(title: "intent.logWater.amount", default: 500, inclusiveRange: (50, 2000))
    var milliliters: Int

    @MainActor
    func perform() async throws -> some IntentResult {
        openInApp("/kunde/ernaehrung?wasser=\(milliliters)")
        return .result()
    }
}

@available(iOS 16.0, *)
struct CaloriesLeftIntent: AppIntent {
    static var title: LocalizedStringResource = "intent.caloriesLeft"
    static var description = IntentDescription("intent.caloriesLeft.description")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let data = SharedStore.json("widget") ?? [:]
        let labels = data["labels"] as? [String: String] ?? [:]
        if let left = data["kcalLeft"] as? Double, let tpl = labels["siriKcal"] {
            return .result(dialog: IntentDialog(stringLiteral: tpl.replacingOccurrences(of: "{n}", with: String(Int(left.rounded())))))
        }
        return .result(dialog: IntentDialog(stringLiteral: labels["siriNoData"] ?? String(localized: "intent.caloriesLeft.noData")))
    }
}

@available(iOS 16.0, *)
struct OpenRecoveryIntent: AppIntent {
    static var title: LocalizedStringResource = "intent.recovery"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        openInApp("/kunde/erholung")
        return .result()
    }
}

@available(iOS 16.0, *)
struct A1Shortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: StartTrainingIntent(), phrases: [
            "Starte mein Training in \(.applicationName)", "Training starten mit \(.applicationName)",
            "Start my workout in \(.applicationName)", "\(.applicationName) antrenmanı başlat",
        ], shortTitle: "intent.startTraining", systemImageName: "figure.strengthtraining.traditional")
        AppShortcut(intent: LogWaterIntent(), phrases: [
            "Trag Wasser ein in \(.applicationName)", "Log water in \(.applicationName)", "\(.applicationName) su ekle",
        ], shortTitle: "intent.logWater", systemImageName: "drop.fill")
        AppShortcut(intent: CaloriesLeftIntent(), phrases: [
            "Wie viele Kalorien hab ich noch in \(.applicationName)", "How many calories do I have left in \(.applicationName)",
            "\(.applicationName) kaç kalorim kaldı",
        ], shortTitle: "intent.caloriesLeft", systemImageName: "flame.fill")
        AppShortcut(intent: OpenRecoveryIntent(), phrases: [
            "Wie ist meine Erholung in \(.applicationName)", "Show my recovery in \(.applicationName)", "\(.applicationName) toparlanmamı göster",
        ], shortTitle: "intent.recovery", systemImageName: "heart.fill")
    }
}
