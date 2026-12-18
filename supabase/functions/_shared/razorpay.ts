import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-razorpay-signature, x-razorpay-event-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
export function options(req: Request) { return req.method === "OPTIONS" ? new Response("ok", { headers: corsHeaders }) : null; }
function readNamedKey(name: string, key: string) {
  try { return JSON.parse(Deno.env.get(name) || "{}")[key] || ""; } catch { return ""; }
}
export function getAdminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || readNamedKey("SUPABASE_SECRET_KEYS", "default");
  if (!url || !secret) throw new Error("Supabase server secrets are not configured.");
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function getSignedInUser(req: Request): Promise<{ user: User; admin: SupabaseClient }> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sign in is required.");
  const url = Deno.env.get("SUPABASE_URL") || "";
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY") || readNamedKey("SUPABASE_PUBLISHABLE_KEYS", "default");
  if (!url || !publicKey) throw new Error("Supabase auth is not configured.");
  const authClient = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) throw new Error("Your session is invalid or expired.");
  return { user: data.user, admin: getAdminClient() };
}
export function razorpayCredentials() {
  const keyId = Deno.env.get("RAZORPAY_KEY_ID") || "";
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
  if (!keyId || !keySecret) throw new Error("Razorpay test credentials have not been configured.");
  return { keyId, keySecret, basic: "Basic " + btoa(keyId + ":" + keySecret) };
}
export async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return [...bytes].map((part) => part.toString(16).padStart(2, "0")).join("");
}
export function safeEqualHex(a: string, b: string) {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export function addMembershipMonth(date = new Date()) {
  const next = new Date(date); next.setMonth(next.getMonth() + 1); return next;
}
