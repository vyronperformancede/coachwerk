import { NextResponse, type NextRequest } from "next/server";
import { stripeConfig, verifyStripeEvent } from "@/lib/stripe";
import { handleStripeEvent } from "@/server/stripe-webhook";

/**
 * Stripe-Webhook (Zahlungsebene A). Signaturprüfung mit Zeitfenster gegen Replay, idempotente Verarbeitung.
 * Live-Events werden abgelehnt, solange Live-Betrieb nicht freigegeben ist.
 */
export async function POST(request: NextRequest) {
  const payload = await request.text();
  if (payload.length > 512 * 1024) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let event;
  try {
    event = verifyStripeEvent(payload, request.headers.get("stripe-signature"));
  } catch (e) {
    const notConfigured = e instanceof Error && e.message === "webhook_not_configured";
    return NextResponse.json({ error: notConfigured ? "not_configured" : "invalid_signature" }, { status: notConfigured ? 503 : 400 });
  }
  if (event.livemode && !stripeConfig().allowLive) return NextResponse.json({ error: "live_mode_disabled" }, { status: 400 });
  try {
    const r = await handleStripeEvent(event);
    return NextResponse.json({ received: true, status: r.status });
  } catch {
    // 500 → Stripe wiederholt die Zustellung (Event bleibt als „failed“ markiert)
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
