import UIKit
import Capacitor

/// Capacitor-Ansicht mit dem app-eigenen Plugin „A1Native“ und Sprungzielen aus Siri-Kurzbefehlen.
class A1BridgeViewController: CAPBridgeViewController {
    static let openPathNotification = Notification.Name("A1OpenPath")
    static let pendingPathKey = "a1.pendingPath"
    static let origin = "https://a-i-1.de"

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(A1NativePlugin())
        NotificationCenter.default.addObserver(self, selector: #selector(openPathNote(_:)), name: Self.openPathNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if let path = UserDefaults.standard.string(forKey: Self.pendingPathKey) {
            UserDefaults.standard.removeObject(forKey: Self.pendingPathKey)
            open(path: path)
        }
    }

    @objc private func openPathNote(_ note: Notification) {
        guard let path = note.object as? String else { return }
        UserDefaults.standard.removeObject(forKey: Self.pendingPathKey)
        open(path: path)
    }

    /// Nur Pfade dieser Seite, nie fremde Adressen.
    func open(path: String) {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), let url = URL(string: Self.origin + path) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.webView?.load(URLRequest(url: url))
        }
    }
}
