import Foundation
import HealthKit

/// Training auf der Watch: Puls live, Dauer, Kalorien. Mit Live-Puls-Schlüssel geht der Puls alle 10 Sekunden
/// an A-I-1 (für den Coach). Das fertige Training landet in Apple Health und kommt so auch in A-I-1 an.
@MainActor
final class WorkoutManager: NSObject, ObservableObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    @Published var running = false
    @Published var bpm: Int?
    @Published var kcal: Int = 0
    @Published var startedAt: Date?
    @Published var liveShared = false

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var lastSent = Date.distantPast
    private let endpoint = URL(string: "https://a-i-1.de/api/live-puls")!

    func start(kind: HKWorkoutActivityType) {
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        let read: Set<HKObjectType> = [HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned)]
        store.requestAuthorization(toShare: share, read: read) { [weak self] ok, _ in
            guard ok else { return }
            Task { @MainActor in self?.begin(kind: kind) }
        }
    }

    private func begin(kind: HKWorkoutActivityType) {
        let config = HKWorkoutConfiguration()
        config.activityType = kind
        config.locationType = kind == .running ? .outdoor : .indoor
        guard let session = try? HKWorkoutSession(healthStore: store, configuration: config) else { return }
        let builder = session.associatedWorkoutBuilder()
        builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: config)
        session.delegate = self
        builder.delegate = self
        self.session = session
        self.builder = builder
        let now = Date()
        session.startActivity(with: now)
        builder.beginCollection(withStart: now) { _, _ in }
        startedAt = now
        running = true
        bpm = nil
        kcal = 0
    }

    func end() {
        session?.end()
        running = false
        post(["end": true])
    }

    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {
        guard toState == .ended else { return }
        Task { @MainActor in
            self.builder?.endCollection(withEnd: date) { [weak self] _, _ in
                self?.builder?.finishWorkout { _, _ in }
            }
        }
    }

    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        Task { @MainActor in self.running = false }
    }

    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        let hr = workoutBuilder.statistics(for: HKQuantityType(.heartRate))?.mostRecentQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
        let energy = workoutBuilder.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie())
        Task { @MainActor in
            if let hr = hr { self.bpm = Int(hr.rounded()); self.sendPulse() }
            if let energy = energy { self.kcal = Int(energy.rounded()) }
        }
    }

    private func sendPulse() {
        guard let bpm = bpm, Date().timeIntervalSince(lastSent) >= 10 else { return }
        lastSent = Date()
        var body: [String: Any] = ["bpm": bpm]
        if let s = startedAt { body["startedAt"] = ISO8601DateFormatter().string(from: s) }
        post(body)
    }

    private func post(_ body: [String: Any]) {
        guard let token = WatchModel.shared.token, let data = try? JSONSerialization.data(withJSONObject: body) else { liveShared = false; return }
        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = data
        req.timeoutInterval = 8
        URLSession.shared.dataTask(with: req) { [weak self] _, resp, _ in
            let ok = (resp as? HTTPURLResponse)?.statusCode == 200
            Task { @MainActor in self?.liveShared = ok }
        }.resume()
    }
}
