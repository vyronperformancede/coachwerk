import Foundation
import WatchConnectivity

/// Schickt Tagesübersicht und Live-Puls-Schlüssel an die Apple Watch (letzter Stand, kein Verlauf).
final class WatchBridge: NSObject, WCSessionDelegate {
    static let shared = WatchBridge()
    private var context: [String: Any] = [:]

    func start() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func update(_ values: [String: Any]) {
        for (k, v) in values { context[k] = v }
        push()
    }

    private func push() {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated,
              WCSession.default.isPaired, WCSession.default.isWatchAppInstalled else { return }
        try? WCSession.default.updateApplicationContext(context)
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        if context["token"] == nil, let t = SharedStore.get("healthToken") { context["token"] = String(decoding: t, as: UTF8.self) }
        push()
    }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { WCSession.default.activate() }
    func sessionWatchStateDidChange(_ session: WCSession) { push() }
}
