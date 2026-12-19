import UIKit
import VisionKit
import Vision

/// Strichcode-Scanner mit VisionKit (iOS 16, Geräte mit A12 oder neuer). Liefert den ersten erkannten Code.
@available(iOS 16.0, *)
@MainActor
final class NativeScanner: NSObject, DataScannerViewControllerDelegate {
    private var done: ((String?) -> Void)?
    private weak var scanner: DataScannerViewController?

    static var isAvailable: Bool { DataScannerViewController.isSupported && DataScannerViewController.isAvailable }

    func present(from host: UIViewController, symbologies: [VNBarcodeSymbology], done: @escaping (String?) -> Void) {
        self.done = done
        let vc = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: symbologies)], qualityLevel: .balanced,
                                           recognizesMultipleItems: false, isHighFrameRateTrackingEnabled: false, isHighlightingEnabled: true)
        vc.delegate = self
        scanner = vc
        let nav = UINavigationController(rootViewController: vc)
        vc.navigationItem.rightBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target: self, action: #selector(cancel))
        nav.modalPresentationStyle = .fullScreen
        nav.presentationController?.delegate = nil
        host.present(nav, animated: true) { try? vc.startScanning() }
    }

    @objc private func cancel() { finish(nil) }

    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        for item in addedItems {
            if case .barcode(let b) = item, let code = b.payloadStringValue, !code.isEmpty {
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                finish(code)
                return
            }
        }
    }

    private func finish(_ code: String?) {
        guard let cb = done else { return }
        done = nil
        scanner?.stopScanning()
        scanner?.navigationController?.dismiss(animated: true) { cb(code) }
    }
}
