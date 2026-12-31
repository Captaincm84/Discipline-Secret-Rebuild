import {signOutLocally} from "./local-signout";
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const SESSION_KEY = "discipline-secrets.supabase-session.v1";
const PKCE_VERIFIER_KEY = "discipline-secrets.oauth-code-verifier.v1";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export type SupabaseUser = { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> };
export type SupabaseSession = { access_token: string; refresh_token: string; expires_at?: number; user: SupabaseUser };

function readSession(): SupabaseSession | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null") as SupabaseSession | null;
    return session?.access_token && session.user?.id ? session : null;
  } catch { return null; }
}

function storeSession(session: SupabaseSession | null) {
  try { if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(SESSION_KEY); } catch { /* Auth remains available for the current page session. */ }
}

async function authRequest<T>(path: string, body?: unknown, token?: string, signal?:AbortSignal): Promise<T> {
  const response = await fetch(`${supabaseUrl}/auth/v1${path}`, {
    signal,
    method: body === undefined ? "GET" : "POST",
    headers: { apikey: supabaseAnonKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.msg || result.message || result.error_description || result.error || "Authentication request failed.");
  if (result && typeof result === "object" && "access_token" in result && !("expires_at" in result)) {
    result.expires_at = Math.floor(Date.now() / 1000) + Number(result.expires_in || 3600);
  }
  return result as T;
}

let refreshing: { token: string; promise: Promise<SupabaseSession> } | null = null;

export const supabaseAuth = {
  readSession,
  storeSession,
  async signIn(email: string, password: string) {
    const session = await authRequest<SupabaseSession>("/token?grant_type=password", { email, password });
    storeSession(session); return session;
  },
  async signInWithGoogle() {
    const bytes = crypto.getRandomValues(new Uint8Array(64));
    const verifier = btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
    sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
    const query = new URLSearchParams({ provider: "google", prompt: "select_account", redirect_to: window.location.origin, apikey: supabaseAnonKey, code_challenge: challenge, code_challenge_method: "s256" });
    window.location.assign(`${supabaseUrl}/auth/v1/authorize?${query}`);
  },
  async exchangeGoogleCode(code: string) {
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
    if (!verifier) throw new Error("Google sign-in could not be completed because its secure verification key is missing. Restart sign-in in this same browser tab.");
    const session = await authRequest<SupabaseSession>("/token?grant_type=pkce", { auth_code: code, code_verifier: verifier });
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    storeSession(session);
    return session;
  },
  async getUser(accessToken: string) {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${accessToken}` } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.msg || result.message || "Could not read the signed-in account.");
    return result as SupabaseUser;
  },
  async signUp(email: string, password: string, displayName: string) {
    const result = await authRequest<SupabaseSession | { user?: SupabaseUser }>("/signup", { email, password, data: { display_name: displayName } });
    if ("access_token" in result && result.access_token) storeSession(result as SupabaseSession);
    return result;
  },
  async requestPasswordReset(email: string) {
    return authRequest<void>(`/recover?redirect_to=${encodeURIComponent(window.location.origin)}`, { email });
  },
  async updatePassword(password: string, accessToken: string) {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, { method: "PUT", headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.msg || result.message || "Password could not be updated.");
    return result as SupabaseUser;
  },
  async signOut() {
    const session = readSession();
    return signOutLocally(session,()=>storeSession(null),()=>window.dispatchEvent(new Event("discipline-auth-changed")),
      (current,signal)=>authRequest<void>("/logout?scope=local",{},current.access_token,signal));
  },
  async refresh(session: SupabaseSession) {
    const current = readSession();
    if (!current || current.user.id !== session.user.id) throw new Error("Your sign-in changed. Please retry.");
    if (current.refresh_token !== session.refresh_token) return current;
    if (refreshing?.token === session.refresh_token) return refreshing.promise;
    const promise = authRequest<SupabaseSession>("/token?grant_type=refresh_token", { refresh_token: session.refresh_token }).then((renewed) => {
      const latest = readSession();
      if (!latest || latest.refresh_token !== session.refresh_token || latest.user.id !== session.user.id) throw new Error("Your sign-in changed. Please retry.");
      storeSession(renewed);
      return renewed;
    });
    refreshing = { token: session.refresh_token, promise };
    try { return await promise; }
    finally { if (refreshing?.promise === promise) refreshing = null; }
  },
};

export async function supabaseRest<T>(table: string, init: RequestInit = {}): Promise<T> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  let session = readSession();
  if (!session) throw new Error("Sign in to access saved account data.");
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) session = await supabaseAuth.refresh(session);
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}`, { ...init, headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || "Could not load account data.");
  return result as T;
}

export async function supabaseUpload(bucket: "profile-media" | "journal-attachments" | "cms-media", file: File, folder: string) {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  let session = readSession();
  if (!session) throw new Error("Sign in to upload a file.");
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) session = await supabaseAuth.refresh(session);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const objectPath = `${session.user.id}/${folder.replace(/^\/+|\/+$/g, "")}/${crypto.randomUUID()}-${safeName}`;
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${objectPath.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": file.type || "application/octet-stream", "x-upsert": "false" },
    body: file,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "File upload failed.");
  return objectPath;
}

export async function supabaseFunction<T>(functionName: string, body: unknown): Promise<T> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  let session = readSession();
  if (!session) throw new Error("Sign in to continue.");
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) session = await supabaseAuth.refresh(session);
  const response = await fetch(`${supabaseUrl}/functions/v1/${encodeURIComponent(functionName)}`, {
    method: "POST",
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || result.message || "Server request failed.");
  return result as T;
}

// Private CMS assets are authorized by the same signed-in account and Storage RLS.
export async function supabaseContentUrl(path: string, download = false) {
  let session = readSession();
  if (!session) throw new Error("Sign in to view this content.");
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) session = await supabaseAuth.refresh(session);
  const response = await fetch(`${supabaseUrl}/storage/v1/object/sign/cms-media/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 900 }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.signedURL) throw new Error(result.message || "This file is not available. Try again shortly.");
  const url = new URL(`${supabaseUrl}/storage/v1/${String(result.signedURL).replace(/^\/+/, "")}`);
  if (download) url.searchParams.set("download", "ebook.pdf");
  return url.href;
}
