import SwiftUI
import WidgetKit

// Weitere fertige Widgets: Kalorien & Makros, Training heute, Wasser, Gewohnheiten, Erholung.
// Alle lesen dieselben Tagesdaten (TodayProvider). Knöpfe im Widget gibt es ab iOS 17.

// MARK: Kalorien & Makros

struct MacrosWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        if !d.isToday { OpenHint(d: d) } else {
            switch family {
            case .systemSmall:
                VStack(spacing: 6) {
                    kcalRing(d).frame(width: 92, height: 92)
                    if let p = d.protein { Text("\(p.eaten)/\(p.target.map(String.init) ?? "–") g \(d.label("proteinShort", "Protein"))").font(.caption2).foregroundStyle(muted).lineLimit(1).minimumScaleFactor(0.7) }
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            default:
                HStack(spacing: 16) {
                    kcalRing(d).frame(width: 110, height: 110)
                    MacroColumn(d: TodayData(protein: d.protein, carbs: d.carbs, fat: d.fat, labels: d.labels))
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }

    @ViewBuilder func kcalRing(_ d: TodayData) -> some View {
        let target = d.kcalTarget ?? 0
        let left = d.kcalLeft ?? 0
        ZStack {
            Ring(progress: target > 0 ? Double(target - left) / Double(target) : 0, color: left >= 0 ? gold : .red, width: 9)
            VStack(spacing: 0) {
                Text(d.kcalLeft.map { fmt(abs($0)) } ?? "–").font(.system(size: 22, weight: .bold, design: .rounded)).minimumScaleFactor(0.6).lineLimit(1)
                Text(d.label(left >= 0 ? "kcalLeft" : "kcalOver", "kcal")).font(.system(size: 9)).foregroundStyle(muted).lineLimit(1)
            }.padding(10)
        }
    }
}

struct MacrosWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Macros", provider: TodayProvider()) { entry in
            MacrosWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde/ernaehrung"))
        }
        .configurationDisplayName(Text("widget.macros.name"))
        .description(Text("widget.macros.description"))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: Training heute

struct TrainingWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label(d.label("training", "Training"), systemImage: "dumbbell.fill").font(.caption2)
                Text(d.isToday ? (d.training ?? d.label("noTraining", "–")) : d.label("open", "A-I-1")).font(.headline).lineLimit(1)
                if d.isToday, let x = d.trainingDetail { Text(x).font(.caption2).lineLimit(1) }
            }
        default:
            if !d.isToday { OpenHint(d: d) } else {
                VStack(alignment: .leading, spacing: 4) {
                    Label(d.label("training", "Training"), systemImage: "dumbbell.fill").font(.caption).bold().foregroundStyle(gold)
                    Spacer(minLength: 0)
                    Text(d.training ?? d.label("noTraining", "Kein Training geplant")).font(.title3).bold().lineLimit(2).minimumScaleFactor(0.7)
                    if let x = d.trainingDetail { Text(x).font(.caption).foregroundStyle(muted) }
                    Spacer(minLength: 0)
                    if family == .systemMedium, d.trainingDetail != nil {
                        Link(destination: appURL("/kunde/training?start=heute")) {
                            Label(d.label("start", "Starten"), systemImage: "play.fill").font(.subheadline.bold())
                                .padding(.horizontal, 14).padding(.vertical, 7)
                                .background(Capsule().fill(gold)).foregroundStyle(.black)
                        }
                    }
                }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            }
        }
    }
}

struct TrainingWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Training", provider: TodayProvider()) { entry in
            TrainingWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde/training?start=heute"))
        }
        .configurationDisplayName(Text("widget.training.name"))
        .description(Text("widget.training.description"))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: Wasser

struct WaterWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        let ml = d.isToday ? (d.waterMl ?? 0) : 0
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(min(ml, d.waterGoal)), in: 0...Double(d.waterGoal)) {
                Image(systemName: "drop.fill")
            } currentValueLabel: { Text(String(format: "%.1f", Double(ml) / 1000)) }
            .gaugeStyle(.accessoryCircularCapacity)
        default:
            VStack(spacing: 6) {
                HStack {
                    Label(d.label("water", "Wasser"), systemImage: "drop.fill").font(.caption).bold().foregroundStyle(waterBlue)
                    Spacer()
                }
                ZStack {
                    Ring(progress: Double(ml) / Double(d.waterGoal), color: waterBlue, width: 7)
                    VStack(spacing: 0) {
                        Text(liters(ml)).font(.system(size: 17, weight: .bold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.7)
                        Text("/ \(liters(d.waterGoal))").font(.system(size: 9)).foregroundStyle(muted)
                    }
                }.frame(width: 70, height: 70)
                WaterButton()
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

/// +250 ml: ab iOS 17 direkt im Widget, sonst öffnet es die App und trägt dort ein
struct WaterButton: View {
    var body: some View {
        let label = Text("+250 ml").font(.caption.bold()).padding(.horizontal, 12).padding(.vertical, 5)
            .background(Capsule().fill(waterBlue.opacity(0.25))).foregroundStyle(.white)
        if #available(iOS 17.0, *) {
            Button(intent: AddWaterIntent(ml: 250)) { label }.buttonStyle(.plain)
        } else {
            Link(destination: appURL("/kunde/ernaehrung?wasser=250")) { label }
        }
    }
}

struct WaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Water", provider: TodayProvider()) { entry in
            WaterWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde/ernaehrung"))
        }
        .configurationDisplayName(Text("widget.water.name"))
        .description(Text("widget.water.description"))
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: Gewohnheiten

struct HabitsWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        if !d.isToday { OpenHint(d: d) } else {
            let max = family == .systemLarge ? 6 : 3
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Label(d.label("habits", "Gewohnheiten"), systemImage: "checkmark.circle").font(.caption).bold().foregroundStyle(gold)
                    Spacer()
                    if let done = d.habitsDone, let total = d.habitsTotal { Text("\(done)/\(total)").font(.caption.monospacedDigit()).foregroundStyle(muted) }
                }
                if d.habits.isEmpty {
                    Spacer()
                    Text(d.label("noHabits", "Heute keine Gewohnheiten")).font(.footnote).foregroundStyle(muted)
                    Spacer()
                } else {
                    ForEach(d.habits.prefix(max)) { h in HabitRow(h: h) }
                    Spacer(minLength: 0)
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

struct HabitRow: View {
    let h: HabitItem
    var body: some View {
        let row = HStack(spacing: 8) {
            Image(systemName: h.done ? "checkmark.circle.fill" : "circle").foregroundStyle(h.done ? gold : muted).font(.body)
            Text(h.title).font(.subheadline).lineLimit(1).strikethrough(h.done, color: muted).foregroundStyle(h.done ? muted : .white)
            Spacer(minLength: 0)
        }
        if #available(iOS 17.0, *) {
            Button(intent: ToggleHabitIntent(id: h.id, done: !h.done)) { row }.buttonStyle(.plain)
        } else {
            Link(destination: appURL("/kunde/gewohnheiten")) { row }
        }
    }
}

struct HabitsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Habits", provider: TodayProvider()) { entry in
            HabitsWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde/gewohnheiten"))
        }
        .configurationDisplayName(Text("widget.habits.name"))
        .description(Text("widget.habits.description"))
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: Erholung

struct RecoveryWidgetView: View {
    let entry: TodayEntry

    var body: some View {
        let d = entry.data
        if !d.isToday { OpenHint(d: d) } else {
            VStack(alignment: .leading, spacing: 5) {
                Text(d.label("recovery", "Erholung")).font(.caption).bold().foregroundStyle(gold)
                HStack(spacing: 8) {
                    Circle().fill(recoveryColor(d.recovery)).frame(width: 22, height: 22)
                    Text(d.recovery.map { d.label($0, $0) } ?? "–").font(.title3).bold()
                }
                Spacer(minLength: 0)
                if let s = d.sleepMin { stat(d.label("sleep", "Schlaf"), "\(s / 60) h \(s % 60) min") }
                if let r = d.rhr { stat(d.label("rhr", "Ruhepuls"), "\(r) bpm") }
                if let h = d.hrv { stat(d.label("hrv", "HRV"), "\(h) ms") }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    func stat(_ k: String, _ v: String) -> some View {
        HStack { Text(k).foregroundStyle(muted); Spacer(minLength: 4); Text(v).monospacedDigit() }.font(.caption2).lineLimit(1)
    }
}

struct RecoveryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "A1Recovery", provider: TodayProvider()) { entry in
            RecoveryWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde/erholung"))
        }
        .configurationDisplayName(Text("widget.recovery.name"))
        .description(Text("widget.recovery.description"))
        .supportedFamilies([.systemSmall])
    }
}
