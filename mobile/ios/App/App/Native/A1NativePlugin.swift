import Foundation
import UIKit
import AVFoundation
import Capacitor
import Vision
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit
#endif

/// App-eigene Funktionen für die Webseite: Widgets, Live-Aktivitäten, Sprachansagen, Haptik und
/// Apple-Health-Hintergrundabgleich. Aufruf aus dem Web über window.Capacitor.Plugins.A1Native.
@objc(A1NativePlugin)
public class A1NativePlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "A1NativePlugin"
    public let jsName = "A1Native"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setWidgetData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearWidgetData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setWidgetToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startActivity", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateActivity", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endActivity", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanBarcode", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setGymReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearGymReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gymReminderStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBackgroundSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearBackgroundSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backgroundSyncStatus", returnType: CAPPluginReturnPromise),
    ]

    private let synth = AVSpeechSynthesizer()

    override public func load() {
        synth.delegate = self
    }

    /// Welche Fähigkeiten diese App-Version hat (ältere Versionen kennen das Plugin nicht).
    @objc func info(_ call: CAPPluginCall) {
        Task { @MainActor in
            var liveActivities = false
            #if canImport(ActivityKit)
            if #available(iOS 16.1, *) { liveActivities = ActivityAuthorizationInfo().areActivitiesEnabled }
            #endif
            var scanner = false
            if #available(iOS 16.0, *) { scanner = NativeScanner.isAvailable }
            call.resolve(["version": 3, "widgets": true, "liveActivities": liveActivities, "speech": true, "backgroundHealth": true,
                          "scanner": scanner, "gym": true,
                          "widgetActions": true, "widgetOwner": (SharedStore.json("widgetToken")?["owner"] as? String) ?? ""])
        }
    }

    // MARK: Widgets

    @objc func setWidgetData(_ call: CAPPluginCall) {
        guard let data = call.getObject("data"), JSONSerialization.isValidJSONObject(data),
              let json = try? JSONSerialization.data(withJSONObject: data), json.count < 16_000 else {
            call.reject("invalid"); return
        }
        SharedStore.set(json, for: "widget")
        WidgetCenter.shared.reloadAllTimelines()
        WatchBridge.shared.update(["widgetJson": json])
        call.resolve()
    }

    /// Schlüssel für Knöpfe im Widget (Wasser, Gewohnheiten); gehört zu genau einem Kundenkonto.
    @objc func setWidgetToken(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), token.hasPrefix("wgt_"), token.count == 47,
              let owner = call.getString("owner"), owner.count == 36,
              let json = try? JSONSerialization.data(withJSONObject: ["token": token, "owner": owner]) else {
            call.reject("invalid"); return
        }
        SharedStore.set(json, for: "widgetToken")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func clearWidgetData(_ call: CAPPluginCall) {
        SharedStore.remove("widget")
        SharedStore.remove("widgetToken")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    // MARK: Live-Aktivitäten

    private func date(_ call: CAPPluginCall, _ key: String) -> Date? {
        guard let ms = call.getDouble(key), ms > 0 else { return nil }
        return Date(timeIntervalSince1970: ms / 1000)
    }

    @objc func startActivity(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["id": NSNull()]); return }
            // Immer nur eine Timer-Aktivität gleichzeitig
            for a in Activity<TimerAttributes>.activities { Task { await a.end(dismissalPolicy: .immediate) } }
            let attrs = TimerAttributes(kind: call.getString("kind") ?? "rest", title: String((call.getString("title") ?? "A-I-1").prefix(60)))
            let state = TimerAttributes.ContentState(label: String((call.getString("label") ?? "").prefix(80)), endsAt: date(call, "endsAt"),
                                                     startedAt: date(call, "startedAt"), paused: call.getBool("paused") ?? false)
            do {
                let activity = try Activity.request(attributes: attrs, contentState: state, pushType: nil)
                call.resolve(["id": activity.id])
            } catch {
                call.resolve(["id": NSNull()])
            }
            return
        }
        #endif
        call.resolve(["id": NSNull()])
    }

    @objc func updateActivity(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            let id = call.getString("id")
            let state = TimerAttributes.ContentState(label: String((call.getString("label") ?? "").prefix(80)), endsAt: date(call, "endsAt"),
                                                     startedAt: date(call, "startedAt"), paused: call.getBool("paused") ?? false)
            for a in Activity<TimerAttributes>.activities where id == nil || a.id == id {
                Task { await a.update(using: state) }
            }
        }
        #endif
        call.resolve()
    }

    @objc func endActivity(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            let id = call.getString("id")
            let kind = call.getString("kind")
            for a in Activity<TimerAttributes>.activities where (id == nil || a.id == id) && (kind == nil || a.attributes.kind == kind) {
                Task { await a.end(dismissalPolicy: .immediate) }
            }
        }
        #endif
        call.resolve()
    }

    // MARK: Sprachansagen (AirPods/Lautsprecher, Musik wird kurz leiser)

    @objc func speak(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), !text.isEmpty, text.count <= 300 else { call.reject("invalid"); return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
        try? session.setActive(true)
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: call.getString("lang") ?? "de-DE")
        u.rate = Float(call.getDouble("rate") ?? Double(AVSpeechUtteranceDefaultSpeechRate))
        DispatchQueue.main.async { self.synth.speak(u) }
        call.resolve()
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        if !synthesizer.isSpeaking { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }

    @objc func haptic(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            switch call.getString("style") ?? "success" {
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "light": UIImpactFeedbackGenerator(style: .light).impactOccurred()
            case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
            default: UINotificationFeedbackGenerator().notificationOccurred(.success)
            }
        }
        call.resolve()
    }

    // MARK: Strichcode-Scanner (VisionKit)

    private var activeScanner: AnyObject?

    @objc func scanBarcode(_ call: CAPPluginCall) {
        let names = call.getArray("symbologies", String.self) ?? ["ean13", "ean8", "upce"]
        let map: [String: VNBarcodeSymbology] = ["ean13": .ean13, "ean8": .ean8, "upce": .upce, "qr": .qr]
        let symbologies = names.compactMap { map[$0] }
        Task { @MainActor [weak self] in
            guard #available(iOS 16.0, *), NativeScanner.isAvailable else { call.reject("unsupported"); return }
            guard let self = self, let host = self.bridge?.viewController else { call.reject("unavailable"); return }
            let scanner = NativeScanner()
            self.activeScanner = scanner
            scanner.present(from: host, symbologies: symbologies.isEmpty ? [.ean13, .ean8, .upce] : symbologies) { [weak self] code in
                self?.activeScanner = nil
                if let code = code { call.resolve(["code": code]) } else { call.resolve(["cancelled": true]) }
            }
        }
    }

    // MARK: Studio-Erinnerung (Ort bleibt auf dem Gerät)

    @objc func setGymReminder(_ call: CAPPluginCall) {
        guard let title = call.getString("title"), let body = call.getString("body") else { call.reject("invalid"); return }
        GymReminder.shared.enable(title: title, body: body, radius: call.getDouble("radius") ?? 120) { ok, reason in
            var r: [String: Any] = ["ok": ok]
            if let reason = reason { r["reason"] = reason }
            call.resolve(r)
        }
    }

    @objc func clearGymReminder(_ call: CAPPluginCall) {
        GymReminder.shared.disable()
        call.resolve()
    }

    @objc func gymReminderStatus(_ call: CAPPluginCall) {
        call.resolve(["enabled": GymReminder.shared.enabled])
    }

    // MARK: Apple Health im Hintergrund (Erholungsampel)

    @objc func setBackgroundSync(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), token.hasPrefix("rcv_"), token.count < 200 else { call.reject("invalid"); return }
        SharedStore.set(Data(token.utf8), for: "healthToken")
        HealthBackground.shared.start()
        WatchBridge.shared.update(["token": token])
        call.resolve()
    }

    @objc func clearBackgroundSync(_ call: CAPPluginCall) {
        SharedStore.remove("healthToken")
        HealthBackground.shared.stop()
        WatchBridge.shared.update(["token": ""])
        call.resolve()
    }

    @objc func backgroundSyncStatus(_ call: CAPPluginCall) {
        call.resolve(["enabled": SharedStore.get("healthToken") != nil, "lastUpload": HealthBackground.shared.lastUpload?.timeIntervalSince1970 ?? NSNull()])
    }
}
