import { getAdminClient, hmacHex, json, options, safeEqualHex } from "../_shared/razorpay.ts";

const credentials = () => {
  const keyId = Deno.env.get("RAZORPAY_KEY_ID") || "";
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
  const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") || "";
  if (!keyId || !keySecret || !webhookSecret) throw new Error("Razorpay webhook secrets are not configured.");
  return { keyId, keySecret, webhookSecret };
};

Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const eventId = req.headers.get("x-razorpay-event-id") || "";
    const { keyId, keySecret, webhookSecret } = credentials();
    if (!eventId || !safeEqualHex(signature, await hmacHex(webhookSecret, rawBody))) return json({ error: "Webhook signature or event ID is invalid." }, 400);
    const body = JSON.parse(rawBody);
    const eventType = String(body.event || "");
    if (!new Set(["payment.captured", "payment.failed"]).has(eventType)) return json({ received: true, ignored: true });
    const entity = body.payload?.payment?.entity;
    const paymentId = String(entity?.id || "");
    const orderId = String(entity?.order_id || "");
    if (!paymentId.startsWith("pay_") || !orderId.startsWith("order_")) return json({ error: "Webhook payment details are incomplete." }, 400);
    const admin = getAdminClient();
    const { data: previous, error: duplicateCheckError } = await admin.from("payment_webhook_events").select("event_id").eq("provider", "razorpay").eq("event_id", eventId).maybeSingle();
    if (duplicateCheckError) throw duplicateCheckError;
    if (previous) return json({ received: true, duplicate: true });
    const { data: record, error: lookupError } = await admin.from("payments").select("id,user_id,membership_id,amount,currency,status,gateway_payment_id").eq("gateway_order_id", orderId).maybeSingle();
    if (lookupError || !record) throw lookupError || new Error("Payment order was not found.");
    const gatewayResponse = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId), {
      headers: { Authorization: "Basic " + btoa(keyId + ":" + keySecret) },
    });
    const gatewayPayment = await gatewayResponse.json().catch(() => ({}));
    if (!gatewayResponse.ok || gatewayPayment.order_id !== orderId || gatewayPayment.amount !== Math.round(Number(record.amount) * 100) || gatewayPayment.currency !== record.currency) {
      return json({ error: "Gateway payment details do not match the recorded order." }, 409);
    }
    if (eventType === "payment.captured") {
      if (gatewayPayment.status !== "captured") return json({ error: "Payment is not captured." }, 409);
      const { error } = await admin.rpc("confirm_razorpay_membership", { p_order_id: orderId, p_payment_id: paymentId });
      if (error) throw error;
    } else if (record.status !== "succeeded") {
      const { error } = await admin.from("payments").update({ status: "failed", gateway_payment_id: paymentId,
        failure_code: String(entity?.error_code || "payment_failed").slice(0, 120),
        failure_description: String(entity?.error_description || entity?.error_reason || "Payment failed").slice(0, 500) }).eq("id", record.id).eq("status", "pending");
      if (error) throw error;
      await admin.from("memberships").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", record.membership_id).eq("status", "pending");
    }
    const { error: eventError } = await admin.from("payment_webhook_events").insert({ provider: "razorpay", event_id: eventId, event_type: eventType });
    if (eventError && eventError.code !== "23505") throw eventError;
    return json({ received: true });
  } catch (error) {
    console.error("Razorpay webhook processing failed", error);
    return json({ error: "Webhook could not be processed; Razorpay may retry delivery." }, 500);
  }
});
