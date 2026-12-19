import AppIntents
import SwiftUI
import WidgetKit

// „Mein A-I-1“: Widget mit frei wählbaren Kacheln (lange drücken → „Widget bearbeiten“). Ab iOS 17.

@available(iOS 17.0, *)
enum TileKind: String, AppEnum {
    case kcal, protein, carbs, fat, water, training, habits, recovery, fasting, weight

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "widget.tile"
    static var caseDisplayRepresentations: [TileKind: DisplayRepresentation] = [
        .kcal: "widget.tile.kcal", .protein: "widget.tile.protein", .carbs: "widget.tile.carbs", .fat: "widget.tile.fat",
        .water: "widget.tile.water", .training: "widget.tile.training", .habits: "widget.tile.habits",
        .recovery: "widget.tile.recovery", .fasting: "widget.tile.fasting", .weight: "widget.tile.weight",
    ]
}

@available(iOS 17.0, *)
struct TilesIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "widget.custom.name"
    static var description = IntentDescription("widget.custom.description")

    @Parameter(title: "widget.tile.1", default: .kcal) var tile1: TileKind
    @Parameter(title: "widget.tile.2", default: .protein) var tile2: TileKind
    @Parameter(title: "widget.tile.3", default: .water) var tile3: TileKind
    @Parameter(title: "widget.tile.4", default: .training) var tile4: TileKind

    var tiles: [TileKind] { [tile1, tile2, tile3, tile4] }
}

@available(iOS 17.0, *)
struct TilesEntry: TimelineEntry {
    let date: Date
    let data: TodayData
    let tiles: [TileKind]
}

@available(iOS 17.0, *)
struct TilesProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> TilesEntry { TilesEntry(date: .now, data: .sample, tiles: [.kcal, .protein, .water, .training]) }
    func snapshot(for configuration: TilesIntent, in context: Context) async -> TilesEntry {
        TilesEntry(date: .now, data: context.isPreview ? .sample : .load(), tiles: configuration.tiles)
    }
    func timeline(for configuration: TilesIntent, in context: Context) async -> Timeline<TilesEntry> {
        let data = TodayData.load()
        // Läuft ein Fasten, jede Viertelstunde neu zeichnen, sonst nach Mitternacht
        let next = data.fastingStart != nil && configuration.tiles.contains(.fasting) ? Date.now.addingTimeInterval(900) : refreshDate()
        return Timeline(entries: [TilesEntry(date: .now, data: data, tiles: configuration.tiles)], policy: .after(next))
    }
}

@available(iOS 17.0, *)
struct TilesWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TilesEntry

    var body: some View {
        let d = entry.data
        if !d.isToday { OpenHint(d: d) } else {
            let count = family == .systemSmall ? 2 : 4
            let tiles = Array(entry.tiles.prefix(count))
            let cols = family == .systemSmall ? 1 : 2
            Grid(horizontalSpacing: 10, verticalSpacing: 10) {
                ForEach(0..<(tiles.count + cols - 1) / cols, id: \.self) { r in
                    GridRow {
                        ForEach(0..<cols, id: \.self) { c in
                            let i = r * cols + c
                            if i < tiles.count { TileView(kind: tiles[i], d: d) } else { Color.clear }
                        }
                    }
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

@available(iOS 17.0, *)
struct TileView: View {
    let kind: TileKind
    let d: TodayData

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Label(title, systemImage: icon).font(.caption2).foregroundStyle(tint).lineLimit(1)
            Spacer(minLength: 0)
            Text(value).font(.system(size: 18, weight: .bold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            if let s = sub { Text(s).font(.system(size: 10)).foregroundStyle(muted).lineLimit(1) }
            if kind == .water { WaterButton().padding(.top, 2) }
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 12).fill(Color.white.opacity(0.07)))
    }

    var title: String {
        switch kind {
        case .kcal: return "kcal"
        case .protein: return d.label("proteinShort", "Protein")
        case .carbs: return d.label("carbs", "Kohlenhydrate")
        case .fat: return d.label("fat", "Fett")
        case .water: return d.label("water", "Wasser")
        case .training: return d.label("training", "Training")
        case .habits: return d.label("habits", "Gewohnheiten")
        case .recovery: return d.label("recovery", "Erholung")
        case .fasting: return d.label("fasting", "Fasten")
        case .weight: return d.label("weight", "Gewicht")
        }
    }

    var icon: String {
        switch kind {
        case .kcal: return "flame.fill"
        case .protein, .carbs, .fat: return "chart.pie.fill"
        case .water: return "drop.fill"
        case .training: return "dumbbell.fill"
        case .habits: return "checkmark.circle"
        case .recovery: return "heart.fill"
        case .fasting: return "timer"
        case .weight: return "scalemass.fill"
        }
    }

    var tint: Color {
        switch kind {
        case .water: return waterBlue
        case .recovery: return recoveryColor(d.recovery)
        default: return gold
        }
    }

    func macro(_ m: Macro?) -> String { m.map { "\($0.eaten) g" } ?? "–" }
    func macroSub(_ m: Macro?) -> String? { m?.target.map { "\(d.label("goal", "Ziel")) \($0) g" } }

    var value: String {
        switch kind {
        case .kcal: return d.kcalLeft.map { fmt(abs($0)) } ?? "–"
        case .protein: return macro(d.protein)
        case .carbs: return macro(d.carbs)
        case .fat: return macro(d.fat)
        case .water: return liters(d.waterMl ?? 0)
        case .training: return d.training ?? "–"
        case .habits: return d.habitsTotal.map { "\(d.habitsDone ?? 0)/\($0)" } ?? "–"
        case .recovery: return d.recovery.map { d.label($0, $0) } ?? "–"
        case .fasting:
            guard let s = d.fastingStart else { return "–" }
            let m = max(0, Int(Date.now.timeIntervalSince(s) / 60))
            return "\(m / 60) h \(m % 60) min"
        case .weight: return d.weightKg.map { String(format: "%.1f kg", $0) } ?? "–"
        }
    }

    var sub: String? {
        switch kind {
        case .kcal: return d.kcalLeft.map { d.label($0 >= 0 ? "kcalLeft" : "kcalOver", "kcal") }
        case .protein: return macroSub(d.protein)
        case .carbs: return macroSub(d.carbs)
        case .fat: return macroSub(d.fat)
        case .water: return nil
        case .training: return d.trainingDetail
        case .habits: return nil
        case .recovery: return d.sleepMin.map { "\(d.label("sleep", "Schlaf")) \($0 / 60) h \($0 % 60) min" }
        case .fasting: return d.fastingHours.map { "\(d.label("goal", "Ziel")) \(Int($0)) h" }
        case .weight: return d.weightDelta.map { String(format: "%+.1f kg", $0) }
        }
    }
}

@available(iOS 17.0, *)
struct CustomWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "A1Custom", intent: TilesIntent.self, provider: TilesProvider()) { entry in
            TilesWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde"))
        }
        .configurationDisplayName(Text("widget.custom.name"))
        .description(Text("widget.custom.description"))
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
