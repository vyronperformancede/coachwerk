import { NextResponse, type NextRequest } from "next/server";
import { connectConfig, stripeConfig, verifyStripeEvent } from "@/lib/stripe";
import { handleConnectEvent } from "@/server/stripe-connect-webhook";

/**
 * Stripe-Connect-Webhook (Zahlungsebene B). Eigener Endpunkt und eigenes Signing-Secret (Events aus verbundenen Konten).
 * Signaturprüfung mit Zeitfenster, Idempotenz, Live-Events abgelehnt, solange Live nicht freigegeben ist.
 */
export async function POST(request: NextRequest) {
  const payload = await request.text();
  if (payload.length > 512 * 1024) return NextResponse.json({ error: "too_large" }, { status: 413 });
  if (!connectConfig().webhookConfigured) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  let event;
  try {
    event = verifyStripeEvent(payload, request.headers.get("stripe-signature"), process.env.STRIPE_CONNECT_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }
  if (event.livemode && !stripeConfig().allowLive) return NextResponse.json({ error: "live_mode_disabled" }, { status: 400 });
  try {
    const r = await handleConnectEvent(event);
    return NextResponse.json({ received: true, status: r.status });
  } catch {
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
