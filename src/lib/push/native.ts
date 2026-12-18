/**
 * Gerätetoken der iOS-App (APNs) werden in `push_subscriptions` neben Web-Push-Abos gespeichert –
 * gleiche Rechte, gleiche Geräteliste, gleicher Versandweg (Outbox). Kennzeichen ist die Pseudo-Adresse
 * unten; sie wird nie aufgerufen. p256dh/auth sind Platzhalter, weil APNs keine Schlüssel braucht.
 */
export const APNS_ENDPOINT_PREFIX = "https://apns.a-i-1.de/device/";
export const APNS_PLACEHOLDER_KEYS = { p256dh: "apns-native-ios-device", auth: "apns-ios" } as const;
export const APNS_TOKEN_PATTERN = /^[0-9a-f]{64,200}$/;

export const isApnsEndpoint = (endpoint: string) => endpoint.startsWith(APNS_ENDPOINT_PREFIX);
export const apnsEndpoint = (token: string) => `${APNS_ENDPOINT_PREFIX}${token.toLowerCase()}`;
export const apnsToken = (endpoint: string) => endpoint.slice(APNS_ENDPOINT_PREFIX.length);
