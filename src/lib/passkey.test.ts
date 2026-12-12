import { describe, expect, it } from "vitest";
import { passkeyDeviceName, passkeyDoneHref, passkeyErrorKey } from "./passkey";

describe("passkey helpers", () => {
  it("builds the completion link", () => {
    expect(passkeyDoneHref()).toBe("/auth/passkey");
    expect(passkeyDoneHref("/kunde?x=1")).toBe("/auth/passkey?next=%2Fkunde%3Fx%3D1");
  });
  it("names common devices", () => {
    expect(passkeyDeviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("iPhone · Safari");
    expect(passkeyDeviceName("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36")).toBe("Android · Chrome");
    expect(passkeyDeviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0")).toBe("Windows · Edge");
    expect(passkeyDeviceName("")).toBe("Passkey");
  });
  it("maps errors", () => {
    expect(passkeyErrorKey({ code: "ERROR_CEREMONY_ABORTED" })).toBe("cancelled");
    expect(passkeyErrorKey({ code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: { name: "NotAllowedError" } })).toBe("cancelled");
    expect(passkeyErrorKey({ code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" })).toBe("duplicate");
    expect(passkeyErrorKey({ message: "Browser does not support WebAuthn" })).toBe("unsupported");
    expect(passkeyErrorKey({ message: "webauthn_verification_failed" })).toBe("failed");
    expect(passkeyErrorKey(null)).toBe("failed");
  });
});
