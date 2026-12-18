import { getSignedInUser, json, options, razorpayCredentials } from "../_shared/razorpay.ts";
const planPrices = { Pro: 29900, Elite: 59900 } as const;
type Plan = keyof typeof planPrices;
Deno.serve(async (req) => {
  const preflight = options(req); if (preflight) return preflight;
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const { user, admin } = await getSignedInUser(req);
    const body = await req.json();
    const plan = body.plan as Plan;
    if (plan !== "Pro" && plan !== "Elite") return json({ error: "Select a paid membership plan." }, 400);
    if (body.consent !== true) return json({ error: "Confirm the one-time payment before continuing." }, 400);
    const email = typeof body.billing?.email === "string" ? body.billing.email.trim() : user.email || "";
    const fullName = typeof body.billing?.fullName === "string" ? body.billing.fullName.trim().slice(0, 120) : "";
    if (!email || !fullName) return json({ error: "Billing name and email are required." }, 400);
    const { keyId, basic } = razorpayCredentials();
    const amount = planPrices[plan];
    const receipt = "ds_" + crypto.randomUUID().replaceAll("-", "").slice(0, 28);
    const gatewayResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST", headers: { Authorization: basic, "Content-Type": "application/json" },
      body: JSON.stringify({ amount, currency: "INR", receipt, notes: { user_id: user.id, plan } }),
    });
    const gatewayOrder = await gatewayResponse.json().catch(() => ({}));
    if (!gatewayResponse.ok || !gatewayOrder.id) return json({ error: "Razorpay could not create the checkout order. Please try again." }, 502);
    const { data: membership, error: membershipError } = await admin.from("memberships").insert({
      user_id: user.id, plan, status: "pending", provider_reference: gatewayOrder.id,
    }).select("id").single();
    if (membershipError || !membership) throw membershipError || new Error("Could not create pending membership.");
    const billingDetails = { full_name: fullName, email, phone: String(body.billing?.phone || "").slice(0, 32),
      address: String(body.billing?.address || "").slice(0, 220), city: String(body.billing?.city || "").slice(0, 100),
      state: String(body.billing?.state || "").slice(0, 100), postal: String(body.billing?.postal || "").slice(0, 20),
      country: String(body.billing?.country || "India").slice(0, 80) };
    const { data: payment, error: paymentError } = await admin.from("payments").insert({
      user_id: user.id, membership_id: membership.id, amount: amount / 100, currency: "INR",
      status: "pending", provider: "razorpay", provider_reference: gatewayOrder.id,
      gateway_order_id: gatewayOrder.id, billing_details: billingDetails, receipt_number: receipt,
    }).select("id").single();
    if (paymentError || !payment) {
      await admin.from("memberships").update({ status: "cancelled" }).eq("id", membership.id);
      throw paymentError || new Error("Could not create pending payment.");
    }
    return json({ keyId, orderId: gatewayOrder.id, amount, currency: "INR", plan, membershipId: membership.id, paymentId: payment.id, receipt });
  } catch (error) {
    console.error("Razorpay order creation failed", error);
    const authFailure = error instanceof Error && error.message === "Sign in is required.";
    return json({ error: authFailure ? "Sign in is required." : "Checkout setup failed. Check account and payment gateway configuration." }, authFailure ? 401 : 400);
  }
});
