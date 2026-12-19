import AppIntents
import WidgetKit

// Knöpfe in Widgets (iOS 17): ändern die Anzeige sofort und senden die Änderung an a-i-1.de.
// Klappt das Senden nicht (kein Netz, App nach dem Update noch nicht geöffnet), wird die Anzeige zurückgenommen.

@available(iOS 17.0, *)
struct AddWaterIntent: AppIntent {
    static var title: LocalizedStringResource = "widget.intent.water"
    static var isDiscoverable = false

    @Parameter(title: "ml") var ml: Int

    init() { ml = 250 }
    init(ml: Int) { self.ml = ml }

    func perform() async throws -> some IntentResult {
        WidgetStore.addWater(ml)
        if !(await WidgetAPI.send(["kind": "water", "ml": ml])) { WidgetStore.addWater(-ml) }
        return .result()
    }
}

@available(iOS 17.0, *)
struct ToggleHabitIntent: AppIntent {
    static var title: LocalizedStringResource = "widget.intent.habit"
    static var isDiscoverable = false

    @Parameter(title: "id") var id: String
    @Parameter(title: "done") var done: Bool

    init() { id = ""; done = true }
    init(id: String, done: Bool) { self.id = id; self.done = done }

    func perform() async throws -> some IntentResult {
        WidgetStore.setHabit(id, done: done)
        if !(await WidgetAPI.send(["kind": "habit", "id": id, "done": done])) { WidgetStore.setHabit(id, done: !done) }
        return .result()
    }
}
