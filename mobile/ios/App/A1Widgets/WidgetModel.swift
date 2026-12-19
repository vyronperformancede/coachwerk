import SwiftUI
import WidgetKit

/// Tagesübersicht aus den Daten, die die App beim Öffnen ablegt (SharedStore "widget").
/// Alle Widgets lesen dieselben Daten; Knöpfe (iOS 17) ändern sie sofort lokal und senden die Änderung an den Server.
struct Macro { var eaten: Int; var target: Int? }
struct HabitItem: Identifiable { var id: String; var title: String; var done: Bool }

struct TodayData {
    var kcalLeft: Int?
    var kcalTarget: Int?
    var proteinLeft: Int?
    var training: String?
    var trainingDetail: String?
    var recovery: String?
    var habitsDone: Int?
    var habitsTotal: Int?
    var protein: Macro?
    var carbs: Macro?
    var fat: Macro?
    var waterMl: Int?
    var waterTarget: Int?
    var sleepMin: Int?
    var rhr: Int?
    var hrv: Int?
    var fastingStart: Date?
    var fastingHours: Double?
    var weightKg: Double?
    var weightDelta: Double?
    var habits: [HabitItem] = []
    var updated: Date?
    var labels: [String: String]

    func label(_ key: String, _ fallback: String) -> String { labels[key] ?? fallback }

    static func load() -> TodayData {
        let d = SharedStore.json("widget") ?? [:]
        func int(_ v: Any?) -> Int? { (v as? NSNumber).map { $0.intValue } }
        func dbl(_ v: Any?) -> Double? { (v as? NSNumber).map { $0.doubleValue } }
        func macro(_ v: Any?) -> Macro? {
            guard let a = v as? [Any], a.count == 2, let e = int(a[0]) else { return nil }
            return Macro(eaten: e, target: int(a[1]))
        }
        let updated = dbl(d["updated"]).map { Date(timeIntervalSince1970: $0 / 1000) }
        let macros = d["macros"] as? [String: Any]
        let water = d["water"] as? [String: Any]
        let rec = d["recoveryDetail"] as? [String: Any]
        let fast = d["fasting"] as? [String: Any]
        let weight = d["weight"] as? [String: Any]
        let habits = (d["habits"] as? [[String: Any]] ?? []).compactMap { h -> HabitItem? in
            guard let id = h["id"] as? String, let t = h["t"] as? String else { return nil }
            return HabitItem(id: id, title: t, done: (h["done"] as? Bool) ?? false)
        }
        return TodayData(
            kcalLeft: int(d["kcalLeft"]), kcalTarget: int(d["kcalTarget"]), proteinLeft: int(d["proteinLeft"]),
            training: d["training"] as? String, trainingDetail: d["trainingDetail"] as? String, recovery: d["recovery"] as? String,
            habitsDone: int(d["habitsDone"]), habitsTotal: int(d["habitsTotal"]),
            protein: macro(macros?["p"]), carbs: macro(macros?["c"]), fat: macro(macros?["f"]),
            waterMl: int(water?["ml"]), waterTarget: int(water?["target"]),
            sleepMin: int(rec?["sleep"]), rhr: int(rec?["rhr"]), hrv: int(rec?["hrv"]),
            fastingStart: dbl(fast?["start"]).map { Date(timeIntervalSince1970: $0 / 1000) }, fastingHours: dbl(fast?["hours"]),
            weightKg: dbl(weight?["kg"]), weightDelta: dbl(weight?["delta"]),
            habits: habits, updated: updated, labels: d["labels"] as? [String: String] ?? [:])
    }

    /// Daten von gestern zeigen nichts Falsches an
    var isToday: Bool { updated.map { Calendar.current.isDateInToday($0) } ?? false }
    var hasData: Bool { updated != nil }
    var waterGoal: Int { waterTarget ?? 2500 }

    static let sample = TodayData(
        kcalLeft: 850, kcalTarget: 2200, proteinLeft: 60, training: "Push", trainingDetail: "6 Übungen", recovery: "green",
        habitsDone: 2, habitsTotal: 4, protein: Macro(eaten: 95, target: 155), carbs: Macro(eaten: 160, target: 240), fat: Macro(eaten: 45, target: 70),
        waterMl: 1500, waterTarget: 2500, sleepMin: 445, rhr: 54, hrv: 62, fastingStart: nil, fastingHours: nil, weightKg: 78.4, weightDelta: -0.6,
        habits: [HabitItem(id: "a", title: "10 Min. Dehnen", done: true), HabitItem(id: "b", title: "8.000 Schritte", done: true),
                 HabitItem(id: "c", title: "Kein Zucker", done: false), HabitItem(id: "d", title: "Lesen", done: false)],
        updated: .now, labels: [:])
}

/// Lokale Änderung nach einem Knopfdruck im Widget (bis die App die echten Werte neu ablegt).
enum WidgetStore {
    static func mutate(_ change: (inout [String: Any]) -> Void) {
        guard var d = SharedStore.json("widget") else { return }
        change(&d)
        if JSONSerialization.isValidJSONObject(d), let json = try? JSONSerialization.data(withJSONObject: d) {
            SharedStore.set(json, for: "widget")
        }
    }

    static func addWater(_ ml: Int) {
        mutate { d in
            var w = d["water"] as? [String: Any] ?? [:]
            w["ml"] = min(20_000, ((w["ml"] as? NSNumber)?.intValue ?? 0) + ml)
            d["water"] = w
        }
    }

    static func setHabit(_ id: String, done: Bool) {
        mutate { d in
            guard var list = d["habits"] as? [[String: Any]] else { return }
            for i in list.indices where list[i]["id"] as? String == id { list[i]["done"] = done }
            d["habits"] = list
            d["habitsDone"] = list.filter { ($0["done"] as? Bool) == true }.count
        }
    }
}

/// Sendet einen Widget-Knopfdruck an a-i-1.de (Schlüssel aus dem Schlüsselbund, nur Hash liegt auf dem Server).
enum WidgetAPI {
    static var hasToken: Bool { SharedStore.json("widgetToken")?["token"] is String }

    static func send(_ body: [String: Any]) async -> Bool {
        guard let token = SharedStore.json("widgetToken")?["token"] as? String,
              let url = URL(string: "https://a-i-1.de/api/widget-aktion"),
              let data = try? JSONSerialization.data(withJSONObject: body) else { return false }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = data
        guard let (_, resp) = try? await URLSession.shared.data(for: req) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }
}

struct TodayEntry: TimelineEntry {
    let date: Date
    let data: TodayData
}

struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry { TodayEntry(date: .now, data: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : TodayEntry(date: .now, data: .load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        completion(Timeline(entries: [TodayEntry(date: .now, data: .load())], policy: .after(refreshDate())))
    }
}

/// Die App lädt die Widgets bei neuen Daten neu; nach Mitternacht einmal auffrischen, damit „gestern“ verschwindet
func refreshDate() -> Date {
    Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400)).addingTimeInterval(60)
}

let gold = Color(red: 0.83, green: 0.69, blue: 0.36)
/// Fester heller Grauton: der Hintergrund ist immer schwarz, .secondary wäre im hellen Modus fast unsichtbar.
let muted = Color.white.opacity(0.72)
let track = Color.white.opacity(0.14)
let waterBlue = Color(red: 0.35, green: 0.67, blue: 1.0)

func recoveryColor(_ r: String?) -> Color {
    switch r { case "green": return .green; case "yellow": return .yellow; case "red": return .red; default: return .gray }
}

func appURL(_ path: String) -> URL { URL(string: "ai1://open\(path)")! }

func fmt(_ n: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    return f.string(from: NSNumber(value: n)) ?? "\(n)"
}

func liters(_ ml: Int) -> String {
    let f = NumberFormatter()
    f.minimumFractionDigits = 1
    f.maximumFractionDigits = 1
    return (f.string(from: NSNumber(value: Double(ml) / 1000)) ?? "\(ml)") + " L"
}

extension View {
    /// Schwarzer Hintergrund in allen Darstellungen, Texte immer hell
    @ViewBuilder func a1Background() -> some View {
        if #available(iOS 17.0, *) {
            self.environment(\.colorScheme, .dark).containerBackground(for: .widget) { Color.black }
        } else {
            self.environment(\.colorScheme, .dark).padding().background(Color.black)
        }
    }
}

/// Ring mit Fortschritt 0…1 (über 1 = voll)
struct Ring: View {
    var progress: Double
    var color: Color
    var width: CGFloat = 6
    var body: some View {
        ZStack {
            Circle().stroke(track, lineWidth: width)
            Circle().trim(from: 0, to: max(0.001, min(1, progress)))
                .stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

/// Hinweis, wenn die App heute noch nicht geöffnet wurde
struct OpenHint: View {
    let d: TodayData
    var body: some View {
        VStack(alignment: .leading) {
            Spacer()
            Text(d.label("open", "Öffne A-I-1")).font(.footnote).foregroundStyle(muted)
            Spacer()
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}
