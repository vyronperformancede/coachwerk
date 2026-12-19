import SwiftUI
import WidgetKit

/// Tagesübersicht aus den Daten, die die App beim Öffnen ablegt (SharedStore "widget").
struct TodayData {
    var kcalLeft: Int?
    var kcalTarget: Int?
    var proteinLeft: Int?
    var training: String?
    var recovery: String?
    var habitsDone: Int?
    var habitsTotal: Int?
    var updated: Date?
    var labels: [String: String]

    func label(_ key: String, _ fallback: String) -> String { labels[key] ?? fallback }

    static func load() -> TodayData {
        let d = SharedStore.json("widget") ?? [:]
        func int(_ k: String) -> Int? { (d[k] as? NSNumber).map { $0.intValue } }
        let updated = (d["updated"] as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) }
        return TodayData(kcalLeft: int("kcalLeft"), kcalTarget: int("kcalTarget"), proteinLeft: int("proteinLeft"),
                         training: d["training"] as? String, recovery: d["recovery"] as? String,
                         habitsDone: int("habitsDone"), habitsTotal: int("habitsTotal"), updated: updated,
                         labels: d["labels"] as? [String: String] ?? [:])
    }

    /// Daten von gestern zeigen nichts Falsches an
    var isToday: Bool { updated.map { Calendar.current.isDateInToday($0) } ?? false }
    var hasData: Bool { updated != nil }
}

struct TodayEntry: TimelineEntry {
    let date: Date
    let data: TodayData
}

struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayEntry(date: .now, data: TodayData(kcalLeft: 850, kcalTarget: 2200, proteinLeft: 60, training: "Push", recovery: "green",
                                               habitsDone: 2, habitsTotal: 4, updated: .now, labels: [:]))
    }
    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : TodayEntry(date: .now, data: .load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        // Die App lädt die Widgets bei neuen Daten neu; nach Mitternacht einmal auffrischen, damit „gestern“ verschwindet
        let midnight = Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400)).addingTimeInterval(60)
        completion(Timeline(entries: [TodayEntry(date: .now, data: .load())], policy: .after(midnight)))
    }
}

private let gold = Color(red: 0.83, green: 0.69, blue: 0.36)
/// Fester heller Grauton: der Hintergrund ist immer schwarz, .secondary wäre im hellen Modus fast unsichtbar.
private let muted = Color.white.opacity(0.72)

private func recoveryColor(_ r: String?) -> Color {
    switch r { case "green": return .green; case "yellow": return .yellow; case "red": return .red; default: return .gray }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        switch family {
        case .accessoryInline:
            if let k = d.kcalLeft, d.isToday { Text("\(k) \(d.label(k >= 0 ? "kcalLeft" : "kcalOver", "kcal"))") } else { Text(d.label("open", "A-I-1")) }
        case .accessoryCircular:
            if let k = d.kcalLeft, let target = d.kcalTarget, target > 0, d.isToday {
                Gauge(value: Double(max(0, min(target, target - k))), in: 0...Double(target)) {
                    Text("kcal")
                } currentValueLabel: { Text("\(abs(k))") }
                .gaugeStyle(.accessoryCircularCapacity)
            } else {
                Image(systemName: "flame.fill")
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                if let k = d.kcalLeft, d.isToday { Text("\(abs(k)) \(d.label(k >= 0 ? "kcalLeft" : "kcalOver", "kcal"))").font(.headline) }
                if let t = d.training, d.isToday { Text(t).font(.caption).lineLimit(1) }
                if let done = d.habitsDone, let total = d.habitsTotal, d.isToday { Text("\(d.label("habits", "Habits")) \(done)/\(total)").font(.caption2) }
                if !d.isToday { Text(d.label("open", "A-I-1")).font(.caption) }
            }
        default:
            home(d)
        }
    }

    @ViewBuilder func home(_ d: TodayData) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(d.label("today", "Heute")).font(.caption).bold().foregroundStyle(gold)
                Spacer()
                if d.recovery != nil && d.isToday { Circle().fill(recoveryColor(d.recovery)).frame(width: 10, height: 10) }
            }
            if !d.isToday {
                Spacer()
                Text(d.label("open", "Öffne A-I-1")).font(.footnote).foregroundStyle(muted)
                Spacer()
            } else {
                if let k = d.kcalLeft {
                    Text("\(abs(k))").font(.system(size: family == .systemSmall ? 30 : 34, weight: .bold, design: .rounded)).minimumScaleFactor(0.6)
                    Text(d.label(k >= 0 ? "kcalLeft" : "kcalOver", "kcal")).font(.caption2).foregroundStyle(muted)
                }
                if family != .systemSmall, let p = d.proteinLeft { Text("\(p) \(d.label("protein", "g Protein"))").font(.caption2).foregroundStyle(muted) }
                Spacer(minLength: 0)
                if let t = d.training { Label(t, systemImage: "dumbbell.fill").font(.caption).lineLimit(1) }
                if let done = d.habitsDone, let total = d.habitsTotal {
                    Label("\(done)/\(total)", systemImage: "checkmark.circle").font(.caption2).foregroundStyle(muted)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Today", provider: TodayProvider()) { entry in
            if #available(iOS 17.0, *) {
                TodayWidgetView(entry: entry).environment(\.colorScheme, .dark).containerBackground(for: .widget) { Color.black }
                    .widgetURL(URL(string: "ai1://open/kunde"))
            } else {
                TodayWidgetView(entry: entry).environment(\.colorScheme, .dark).padding().background(Color.black)
                    .widgetURL(URL(string: "ai1://open/kunde"))
            }
        }
        .configurationDisplayName("A-I-1")
        .description(Text("widget.description"))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}
