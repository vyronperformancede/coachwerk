import CoreLocation
import UserNotifications

/// Studio-Erinnerung: merkt sich den aktuellen Standort als Studio und zeigt beim Ankommen eine Mitteilung
/// („Du bist im Studio – Training starten?“). Höchstens alle 6 Stunden. Der Ort bleibt nur auf dem Gerät.
final class GymReminder: NSObject, CLLocationManagerDelegate {
    static let shared = GymReminder()
    private let manager = CLLocationManager()
    private let regionId = "a1.gym"
    private let textKey = "a1.gym.text"
    private let lastKey = "a1.gym.last"
    private var pending: ((Bool, String?) -> Void)?
    private var radius: Double = 120

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    /// Beim App-Start aufrufen, damit Ortsereignisse auch nach einem Neustart ankommen.
    func start() { _ = manager }

    var enabled: Bool { manager.monitoredRegions.contains { $0.identifier == regionId } }

    func enable(title: String, body: String, radius: Double, done: @escaping (Bool, String?) -> Void) {
        guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { done(false, "unavailable"); return }
        UserDefaults.standard.set(["title": String(title.prefix(80)), "body": String(body.prefix(160))], forKey: textKey)
        self.radius = min(300, max(80, radius))
        pending = done
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestAlwaysAuthorization()
        case .denied, .restricted: finish(false, "denied")
        default: manager.requestLocation()
        }
    }

    func disable() {
        stopRegions()
        UserDefaults.standard.removeObject(forKey: textKey)
    }

    private func stopRegions() {
        for r in manager.monitoredRegions where r.identifier == regionId { manager.stopMonitoring(for: r) }
    }

    private func finish(_ ok: Bool, _ reason: String?) {
        let cb = pending
        pending = nil
        DispatchQueue.main.async { cb?(ok, reason) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard pending != nil else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            manager.requestLocation()
            // Für Ortsereignisse im Hintergrund „Immer“ anfragen (iOS fragt später nach)
            if manager.authorizationStatus == .authorizedWhenInUse { manager.requestAlwaysAuthorization() }
        case .denied, .restricted: finish(false, "denied")
        default: break
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard pending != nil, let loc = locations.last else { return }
        stopRegions()
        let region = CLCircularRegion(center: loc.coordinate, radius: radius, identifier: regionId)
        region.notifyOnEntry = true
        region.notifyOnExit = false
        manager.startMonitoring(for: region)
        finish(true, nil)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if pending != nil { finish(false, "unavailable") }
    }

    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
        guard region.identifier == regionId, let text = UserDefaults.standard.dictionary(forKey: textKey) as? [String: String] else { return }
        let last = UserDefaults.standard.double(forKey: lastKey)
        guard Date().timeIntervalSince1970 - last > 6 * 3600 else { return }
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: lastKey)
        let content = UNMutableNotificationContent()
        content.title = text["title"] ?? "A-I-1"
        content.body = text["body"] ?? ""
        content.sound = .default
        content.userInfo = ["url": "/kunde/training"]
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "a1.gym.\(Int(Date().timeIntervalSince1970))", content: content, trigger: nil))
    }
}
