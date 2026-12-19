import Foundation
import HealthKit

/// Gleicht Schlaf, Ruhepuls und HRV im Hintergrund mit der Erholungsampel ab (HealthKit-Hintergrundzustellung).
/// Sendet nur Tageswerte an /api/erholung/apple, authentifiziert mit dem Erholungs-Token des Nutzers.
final class HealthBackground {
    static let shared = HealthBackground()
    private let store = HKHealthStore()
    private var queries: [HKObserverQuery] = []
    private let endpoint = URL(string: "https://a-i-1.de/api/erholung/apple")!
    private let lastKey = "a1.health.lastUpload"

    var lastUpload: Date? { UserDefaults.standard.object(forKey: lastKey) as? Date }

    private var types: [HKSampleType] {
        [HKObjectType.categoryType(forIdentifier: .sleepAnalysis), HKObjectType.quantityType(forIdentifier: .restingHeartRate),
         HKObjectType.quantityType(forIdentifier: .heartRateVariabilitySDNN)].compactMap { $0 }
    }

    func start() {
        guard HKHealthStore.isHealthDataAvailable(), queries.isEmpty, SharedStore.get("healthToken") != nil else { return }
        for type in types {
            store.enableBackgroundDelivery(for: type, frequency: .hourly) { _, _ in }
            let q = HKObserverQuery(sampleType: type, predicate: nil) { [weak self] _, completion, error in
                guard error == nil, let self = self else { completion(); return }
                self.upload(force: false) { completion() }
            }
            queries.append(q)
            store.execute(q)
        }
    }

    func stop() {
        for q in queries { store.stop(q) }
        queries.removeAll()
        store.disableAllBackgroundDelivery { _, _ in }
    }

    /// Höchstens alle 20 Minuten; nach dem Aufwachen kommen mehrere Meldungen kurz hintereinander.
    func upload(force: Bool, done: @escaping () -> Void) {
        guard let tokenData = SharedStore.get("healthToken"), let token = String(data: tokenData, encoding: .utf8) else { done(); return }
        if !force, let last = lastUpload, Date().timeIntervalSince(last) < 20 * 60 { done(); return }
        let cal = Calendar.current
        let now = Date()
        let today = cal.startOfDay(for: now)
        guard let windowStart = cal.date(byAdding: .hour, value: -6, to: today), // gestern 18 Uhr
              let windowEnd = cal.date(byAdding: .hour, value: 14, to: today) else { done(); return }
        let group = DispatchGroup()
        var sleepMinutes: Double?
        var rhr: Double?
        var hrv: Double?

        if let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            group.enter()
            let pred = HKQuery.predicateForSamples(withStart: windowStart, end: windowEnd)
            let q = HKSampleQuery(sampleType: sleepType, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
                let asleep = (samples as? [HKCategorySample] ?? []).filter { Self.isAsleep($0.value) }
                // Überlappende Quellen (Uhr + iPhone) nicht doppelt zählen: Intervalle zusammenführen
                let intervals = asleep.map { ($0.startDate, $0.endDate) }.sorted { $0.0 < $1.0 }
                var total: TimeInterval = 0
                var cur: (Date, Date)?
                for i in intervals {
                    if let c = cur, i.0 <= c.1 { cur = (c.0, max(c.1, i.1)) } else { if let c = cur { total += c.1.timeIntervalSince(c.0) }; cur = i }
                }
                if let c = cur { total += c.1.timeIntervalSince(c.0) }
                if total > 0 { sleepMinutes = total / 60 }
                group.leave()
            }
            store.execute(q)
        }
        if let rhrType = HKObjectType.quantityType(forIdentifier: .restingHeartRate) {
            group.enter()
            let pred = HKQuery.predicateForSamples(withStart: today, end: now)
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
            let q = HKSampleQuery(sampleType: rhrType, predicate: pred, limit: 1, sortDescriptors: [sort]) { _, samples, _ in
                if let s = samples?.first as? HKQuantitySample { rhr = s.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute())) }
                group.leave()
            }
            store.execute(q)
        }
        if let hrvType = HKObjectType.quantityType(forIdentifier: .heartRateVariabilitySDNN) {
            group.enter()
            let pred = HKQuery.predicateForSamples(withStart: windowStart, end: now)
            let q = HKSampleQuery(sampleType: hrvType, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
                let values = (samples as? [HKQuantitySample] ?? []).map { $0.quantity.doubleValue(for: .secondUnit(with: .milli)) }.sorted()
                if !values.isEmpty { hrv = values[values.count / 2] }
                group.leave()
            }
            store.execute(q)
        }

        group.notify(queue: .global()) { [weak self] in
            guard let self = self, sleepMinutes != nil || rhr != nil || hrv != nil else { done(); return }
            let fmt = DateFormatter()
            fmt.calendar = Calendar(identifier: .gregorian)
            fmt.locale = Locale(identifier: "en_US_POSIX")
            fmt.dateFormat = "yyyy-MM-dd"
            var body: [String: Any] = ["date": fmt.string(from: today)]
            if let s = sleepMinutes { body["sleep"] = "\(Int(s.rounded())) min" }
            if let r = rhr { body["restingHr"] = Int(r.rounded()) }
            if let h = hrv { body["hrv"] = Int(h.rounded()) }
            var req = URLRequest(url: self.endpoint)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            req.timeoutInterval = 20
            URLSession.shared.dataTask(with: req) { _, resp, _ in
                let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
                if status == 200 { UserDefaults.standard.set(Date(), forKey: self.lastKey) }
                // Token ungültig oder Erholungsampel aus: Hintergrundabgleich beenden
                if status == 401 || status == 403 { SharedStore.remove("healthToken"); self.stop() }
                done()
            }.resume()
        }
    }

    private static func isAsleep(_ value: Int) -> Bool {
        if #available(iOS 16.0, *) {
            return [HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue, HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                    HKCategoryValueSleepAnalysis.asleepDeep.rawValue, HKCategoryValueSleepAnalysis.asleepREM.rawValue].contains(value)
        }
        return value == HKCategoryValueSleepAnalysis.asleep.rawValue
    }
}
