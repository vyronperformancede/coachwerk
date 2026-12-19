import SwiftUI
import HealthKit

private let gold = Color(red: 0.83, green: 0.69, blue: 0.36)

struct TodayView: View {
    @EnvironmentObject var model: WatchModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text(model.label("today", "Heute")).font(.headline).foregroundStyle(gold)
                if !model.isToday {
                    Text(model.label("open", "Öffne A-I-1 auf dem iPhone")).font(.footnote).foregroundStyle(.secondary)
                } else {
                    if let k = model.kcalLeft {
                        Text("\(abs(k))").font(.system(size: 40, weight: .bold, design: .rounded))
                        Text(model.label(k >= 0 ? "kcalLeft" : "kcalOver", "kcal")).font(.footnote).foregroundStyle(.secondary)
                    }
                    if let t = model.training { Label(t, systemImage: "dumbbell.fill").font(.footnote) }
                    if let r = model.recovery {
                        Label(model.label(r, r), systemImage: "heart.fill").font(.footnote)
                            .foregroundStyle(r == "green" ? .green : r == "yellow" ? .yellow : .red)
                    }
                    if let d = model.habitsDone, let t = model.habitsTotal {
                        Label("\(model.label("habits", "Gewohnheiten")) \(d)/\(t)", systemImage: "checkmark.circle").font(.footnote)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct WorkoutView: View {
    @EnvironmentObject var workout: WorkoutManager
    @EnvironmentObject var model: WatchModel

    var body: some View {
        VStack(spacing: 6) {
            if workout.running {
                if let s = workout.startedAt { Text(s, style: .timer).font(.system(size: 30, weight: .semibold, design: .rounded)).monospacedDigit() }
                HStack {
                    Image(systemName: "heart.fill").foregroundStyle(.red)
                    Text(workout.bpm.map { "\($0)" } ?? "--").font(.title2.weight(.bold)).monospacedDigit()
                    Text("bpm").font(.footnote).foregroundStyle(.secondary)
                }
                Text("\(workout.kcal) kcal").font(.footnote).foregroundStyle(.secondary)
                if workout.liveShared { Label("Live", systemImage: "dot.radiowaves.left.and.right").font(.caption2).foregroundStyle(gold) }
                Button(role: .destructive) { workout.end() } label: { Label(model.label("watchEnd", "Beenden"), systemImage: "stop.fill") }
            } else {
                Text(model.label("training", "Training")).font(.headline).foregroundStyle(gold)
                Button { workout.start(kind: .traditionalStrengthTraining) } label: { Label(model.label("watchStrength", "Kraft"), systemImage: "dumbbell.fill") }
                Button { workout.start(kind: .running) } label: { Label(model.label("watchRun", "Laufen"), systemImage: "figure.run") }
                Button { workout.start(kind: .highIntensityIntervalTraining) } label: { Label("HIIT", systemImage: "timer") }
            }
        }
    }
}
