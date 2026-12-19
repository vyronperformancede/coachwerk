import SwiftUI
import WidgetKit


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
        if family == .systemMedium && d.isToday {
            HStack(alignment: .top, spacing: 14) {
                left(d)
                MacroColumn(d: d).frame(width: 150)
            }
        } else {
            left(d)
        }
    }

    @ViewBuilder func left(_ d: TodayData) -> some View {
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
            TodayWidgetView(entry: entry).a1Background().widgetURL(appURL("/kunde"))
        }
        .configurationDisplayName("A-I-1")
        .description(Text("widget.description"))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}

/// Rechte Hälfte des mittleren Heute-Widgets: Makros als Balken und Wasser
struct MacroColumn: View {
    let d: TodayData
    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            if let p = d.protein { MacroBar(name: d.label("proteinShort", "Protein"), m: p, color: gold) }
            if let c = d.carbs { MacroBar(name: d.label("carbs", "Kohlenhydrate"), m: c, color: .orange) }
            if let f = d.fat { MacroBar(name: d.label("fat", "Fett"), m: f, color: .pink) }
            if let w = d.waterMl {
                MacroBar(name: d.label("water", "Wasser"), m: Macro(eaten: w, target: d.waterGoal), color: waterBlue, valueText: liters(w))
            }
        }
        .frame(maxHeight: .infinity, alignment: .center)
    }
}

struct MacroBar: View {
    let name: String
    let m: Macro
    let color: Color
    var valueText: String? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack {
                Text(name).font(.caption2).foregroundStyle(muted).lineLimit(1)
                Spacer(minLength: 4)
                Text(valueText ?? (m.target.map { "\(m.eaten)/\($0) g" } ?? "\(m.eaten) g")).font(.caption2.monospacedDigit()).lineLimit(1)
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(track)
                    Capsule().fill(color).frame(width: g.size.width * CGFloat(min(1, Double(m.eaten) / Double(max(1, m.target ?? m.eaten)))))
                }
            }.frame(height: 5)
        }
    }
}
