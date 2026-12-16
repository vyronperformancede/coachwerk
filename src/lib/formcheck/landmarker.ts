/**
 * Lädt den MediaPipe Pose Landmarker (Apache-2.0) im Browser. Laufzeit (WebAssembly) und Modell liegen selbst gehostet
 * unter /vendor/mediapipe-<version> – keine Anfrage an Google-Server, kein Upload von Bildern.
 * Hinweis: Die Bibliothek enthält eine Nutzungsstatistik an odml.pa.googleapis.com; die CSP (connect-src) blockiert sie.
 */
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

export const MEDIAPIPE_VERSION = "1.4.0";
export const MEDIAPIPE_BASE = `/vendor/mediapipe-${MEDIAPIPE_VERSION}`;
export const POSE_MODEL_PATH = `${MEDIAPIPE_BASE}/pose_landmarker_lite.task`;

let loading: Promise<PoseLandmarker> | null = null;

export function formCheckSupported(): boolean {
  return typeof window !== "undefined" && typeof WebAssembly !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Einmal je Seite laden; GPU (WebGL) bevorzugt, sonst CPU. */
export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  loading ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_BASE);
    const create = (delegate: "GPU" | "CPU") =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL_PATH, delegate },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try {
      return await create("GPU");
    } catch {
      return await create("CPU");
    }
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
