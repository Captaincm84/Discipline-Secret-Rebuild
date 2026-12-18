import { getSignedInUser, hmacHex, json, options, razorpayCredentials, safeEqualHex } from "../_shared/razorpay.ts";
Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const { user, admin } = await getSignedInUser(req);
    const body = await req.json();
    const orderId = String(body.razorpay_order_id || ""), paymentId = String(body.razorpay_payment_id || ""), signature = String(body.razorpay_signature || "");
    if (!orderId.startsWith("order_") || !paymentId.startsWith("pay_") || !signature) return json({ error: "Payment verification data is incomplete." }, 400);
    const { data: record, error: lookupError } = await admin.from("payments").select("id,user_id,membership_id,amount,currency,status").eq("gateway_order_id", orderId).eq("user_id", user.id).maybeSingle();
    if (lookupError || !record) return json({ error: "Checkout order was not found for this account." }, 404);
    const { keySecret, basic } = razorpayCredentials();
    if (!safeEqualHex(signature, await hmacHex(keySecret, orderId + "|" + paymentId))) return json({ error: "Payment signature could not be verified." }, 400);
    const response = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId), { headers: { Authorization: basic } });
    const gatewayPayment = await response.json().catch(() => ({}));
    if (!response.ok || gatewayPayment.order_id !== orderId || gatewayPayment.status !== "captured" ||
        gatewayPayment.amount !== Math.round(Number(record.amount) * 100) || gatewayPayment.currency !== record.currency) {
      return json({ error: "Payment is not captured or its order details do not match." }, 409);
    }
    const { data: finalMembership, error: activationError } = await admin.rpc("confirm_razorpay_membership", { p_order_id: orderId, p_payment_id: paymentId });
    if (activationError || !finalMembership) throw activationError || new Error("Membership activation failed.");
    return json({ verified: true, membership: finalMembership });
  } catch (error) {
    console.error("Razorpay verification failed", error);
    const authFailure = error instanceof Error && error.message === "Sign in is required.";
    return json({ error: authFailure ? "Sign in is required." : "Payment could not be verified. If funds were deducted, membership will update after Razorpay confirmation." }, authFailure ? 401 : 400);
  }
});
