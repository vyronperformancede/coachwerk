import { nativePlugin } from "./bridge";

/** Capacitor-Plugin „PushNotifications“ (nur in der iOS-App). */
type Listener = { remove: () => Promise<void> };
export type NativePushPlugin = {
  checkPermissions(): Promise<{ receive: "prompt" | "prompt-with-rationale" | "granted" | "denied" }>;
  requestPermissions(): Promise<{ receive: "prompt" | "prompt-with-rationale" | "granted" | "denied" }>;
  register(): Promise<void>;
  unregister(): Promise<void>;
  addListener(event: "registration", cb: (t: { value: string }) => void): Promise<Listener>;
  addListener(event: "registrationError", cb: (e: { error: string }) => void): Promise<Listener>;
  addListener(event: "pushNotificationActionPerformed", cb: (a: { notification: { data?: Record<string, unknown> } }) => void): Promise<Listener>;
};

export const NATIVE_PUSH_TOKEN_KEY = "ai1.apns.token";
export const nativePush = () => nativePlugin<NativePushPlugin>("PushNotifications");

/** Bei APNs registrieren und den Gerätetoken liefern (Hex). */
export async function obtainNativePushToken(p: NativePushPlugin): Promise<string> {
  const listeners: Listener[] = [];
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 15_000);
      void p.addListener("registration", (t) => { clearTimeout(timer); resolve(t.value); }).then((l) => listeners.push(l));
      void p.addListener("registrationError", (e) => { clearTimeout(timer); reject(new Error(e.error)); }).then((l) => listeners.push(l));
      void p.register().catch((e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error("register")); });
    });
  } finally {
    for (const l of listeners) void l.remove();
  }
}
