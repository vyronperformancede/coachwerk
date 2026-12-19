import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                .onOpenURL { url in
                    // Widgets: ai1://open/<pfad> öffnet die Seite in der App
                    if url.scheme == "ai1", url.host == "open" {
                        let base = url.path.isEmpty ? "/kunde" : url.path
                        let path = url.query.map { "\(base)?\($0)" } ?? base
                        UserDefaults.standard.set(path, forKey: A1BridgeViewController.pendingPathKey)
                        NotificationCenter.default.post(name: A1BridgeViewController.openPathNotification, object: path)
                        return
                    }
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
