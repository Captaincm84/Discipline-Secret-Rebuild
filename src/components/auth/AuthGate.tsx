import { parseDashboardRoute } from "@/lib/page-routing";
import { BrandLogo } from "@/components/BrandLogo";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Activity, ArrowLeft, Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured, supabaseAuth, type SupabaseSession } from "@/lib/supabase";
import { TaskAlarms } from "@/components/todo/TaskAlarms";
import { LandingPage } from "@/components/landing/LandingPage";
import { useAccess } from "@/components/access/AccessContext";
import { useDemo } from "@/lib/demo";
import { emptyJournalDay, JOURNAL_CHANGED_EVENT, JOURNAL_STORAGE_KEY, localDateKey, readJournalStore, sampleClearedForUser } from "@/lib/journal-store";

type Mode = "signin" | "signup" | "reset" | "new-password";
let googleSignInInFlight: Promise<SupabaseSession> | null = null;

export function AuthGate({ children }: { children: ReactNode }) {
  const {demo,setDemo}=useDemo();
  const { plan, isAccessReady } = useAccess();
  const [session, setSession] = useState<SupabaseSession | null>(() => isSupabaseConfigured ? supabaseAuth.readSession() : null);
  const [mode, setMode] = useState<Mode>(() => window.location.hash.includes("type=recovery") ? "new-password" : "signin");
  const [view,setView]=useState<"home"|"auth"|"dashboard">(()=>{const url=new URL(window.location.href);return url.searchParams.has("code")||url.searchParams.has("error")||url.hash.includes("access_token")||url.hash.includes("type=recovery")?"auth":parseDashboardRoute(url.hash)&&supabaseAuth.readSession()?"dashboard":"home";});
  const goHome=()=>{setView("home");window.history.replaceState({},document.title,window.location.pathname);};
  const goDashboard=()=>{setView("dashboard");window.history.replaceState({},document.title,window.location.pathname+"#dashboard");};
  const openAuth=(next:Mode)=>{setMode(next);setError("");setNotice("");setView("auth");};
  useEffect(()=>{
    const sync=()=>{
      if(parseDashboardRoute(window.location.hash)&&supabaseAuth.readSession())setView("dashboard");
      else if(["","#top","#features","#how-it-helps"].includes(window.location.hash))setView("home");
    };
    window.addEventListener("popstate",sync);return()=>window.removeEventListener("popstate",sync);
  },[]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [fundPromptOpen, setFundPromptOpen] = useState(false);
  const [initialBalance, setInitialBalance] = useState("");

  useEffect(() => {
    if (demo || view !== "dashboard" || !session || !isAccessReady || plan !== "Free" || !sampleClearedForUser(session.user.id)) { setFundPromptOpen(false); return; }
    const saved = readJournalStore().days[localDateKey()]?.initialBalance;
    if (Number(saved) > 0) { setFundPromptOpen(false); return; }
    setInitialBalance("");
    setFundPromptOpen(true);
  }, [session?.user.id, plan, isAccessReady, view, demo]);

  const saveInitialBalance = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(initialBalance);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const store = readJournalStore();
    const date = localDateKey();
    const day = store.days[date] || emptyJournalDay();
    const next = { ...store, days: { ...store.days, [date]: { ...day, initialBalance: String(amount) } } };
    try { localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(next)); } catch { setError("Initial balance could not be saved in this browser."); return; }
    window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT));
    window.dispatchEvent(new Event("discipline-go-home"));
    setFundPromptOpen(false);
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    const handleAuthChange = () => {const next=supabaseAuth.readSession();setSession(next);if(!next){setDemo(false);goHome();}};
    const handleStorage=(event:StorageEvent)=>{if(event.key==="discipline-secrets.supabase-session.v1"||event.key===null)window.dispatchEvent(new Event("discipline-auth-changed"));};
    window.addEventListener("storage",handleStorage);
    const handlePublicHome=()=>goHome();
    window.addEventListener("discipline-public-home",handlePublicHome);
    const handleOpenAuth = (event: Event) => {
      if (supabaseAuth.readSession()) return;
      const requestedMode = (event as CustomEvent<{ mode?: "signin" | "signup" }>).detail?.mode || "signin";
      void supabaseAuth.signOut().catch(() => undefined).finally(() => {
        if (!alive) return;
        setSession(null); setMode(requestedMode); setError(""); setNotice(""); setView("auth");
      });
    };
    window.addEventListener("discipline-auth-changed", handleAuthChange);
    window.addEventListener("discipline-open-auth", handleOpenAuth);
    const callbackUrl = new URL(window.location.href);
    const oauthError = callbackUrl.searchParams.get("error_description") || callbackUrl.searchParams.get("error");
    const authCode = callbackUrl.searchParams.get("code");
    if (oauthError) {
      setError(decodeURIComponent(oauthError.replace(/\+/g, " ")));
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (authCode) {
      googleSignInInFlight ??= supabaseAuth.exchangeGoogleCode(authCode);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (googleSignInInFlight) {
      setBusy(true);
      void googleSignInInFlight.then((nextSession) => {
        if (!alive) return;
        setSession(nextSession); goDashboard(); setMode("signin"); setError(""); window.dispatchEvent(new Event("discipline-auth-changed"));
      }).catch((cause) => { if (alive) { setError(cause instanceof Error ? cause.message : "Google sign-in could not be completed."); setMode("signin"); } })
        .finally(() => { googleSignInInFlight = null; if (alive) setBusy(false); });
    }
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token");
    if (accessToken) {
      const recovery = hash.get("type") === "recovery";
      if (recovery) setMode("new-password");
      void supabaseAuth.getUser(accessToken).then((user) => {
        if (!alive) return;
        const session: SupabaseSession = { access_token: accessToken, refresh_token: hash.get("refresh_token") || "", expires_at: Number(hash.get("expires_at") || Math.floor(Date.now()/1000) + Number(hash.get("expires_in") || 3600)), user };
        supabaseAuth.storeSession(session); setSession(session); if(!recovery)goDashboard(); window.dispatchEvent(new Event("discipline-auth-changed"));
      }).catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Could not complete sign-in."); });
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }
    const current = supabaseAuth.readSession();
    if (current?.expires_at && current.expires_at * 1000 < Date.now()) supabaseAuth.refresh(current).then(next=>{if(alive&&supabaseAuth.readSession()?.access_token===next.access_token)setSession(next);}).catch(() => { if(alive&&supabaseAuth.readSession()?.refresh_token===current.refresh_token){supabaseAuth.storeSession(null);setSession(null);window.dispatchEvent(new Event("discipline-auth-changed"));} });
    return () => { alive = false; window.removeEventListener("storage",handleStorage); window.removeEventListener("discipline-auth-changed", handleAuthChange); window.removeEventListener("discipline-open-auth", handleOpenAuth); window.removeEventListener("discipline-public-home",handlePublicHome); };
  }, []);

  if (!isSupabaseConfigured) return <>{children}{!demo&&<div className="fixed bottom-4 right-4 z-50 max-w-xs rounded-lg border border-warning/30 bg-card p-3 text-xs shadow-xl"><div className="flex items-center gap-2 font-semibold text-warning"><ShieldCheck className="size-4"/>Supabase not connected</div><p className="mt-1 text-muted-foreground">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable account sign-in and server data.</p></div>}</>;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "reset") { await supabaseAuth.requestPasswordReset(email); setNotice("Password reset link sent. Check your email."); }
      else if (mode === "new-password") { const token = session?.access_token; if (!token) throw new Error("Open the password reset link from your email again."); await supabaseAuth.updatePassword(password, token); supabaseAuth.storeSession(null); setSession(null); setNotice("Password updated. You can sign in now."); setMode("signin"); setPassword(""); }
      else if (mode === "signup") { const result = await supabaseAuth.signUp(email, password, displayName); if ("access_token" in result) { setSession(result as SupabaseSession); goDashboard(); window.dispatchEvent(new Event("discipline-auth-changed")); } else setNotice("Account created. Check your email to confirm, then sign in."); }
      else { setSession(await supabaseAuth.signIn(email, password)); goDashboard(); window.dispatchEvent(new Event("discipline-auth-changed")); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  if(view==="home" && mode!=="new-password") return <><LandingPage signedIn={!!session} onPrimary={()=>session?goDashboard():openAuth("signup")} onSignIn={()=>openAuth("signin")}/>{session&&<TaskAlarms/>}</>;
  if (session && mode !== "new-password") return <>{children}{fundPromptOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="fund-prompt-title" className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-2xl sm:p-6"><div className="mb-4 flex size-11 items-center justify-center rounded-lg bg-info/10 text-info"><Activity className="size-5"/></div><h2 id="fund-prompt-title" className="text-lg font-semibold">Set your starting balance</h2><p className="mt-1 text-sm text-muted-foreground">Enter your trading fund or initial balance for today. Dashboard and Analytics will use it with your Journal entries.</p><form onSubmit={saveInitialBalance} className="mt-5 space-y-3"><label className="block space-y-1.5 text-xs font-medium"><span>Fund / Initial Balance</span><input autoFocus required min="0.01" step="0.01" type="number" inputMode="decimal" value={initialBalance} onChange={(event)=>setInitialBalance(event.target.value)} placeholder="e.g. 50000" className="w-full rounded-md border border-input bg-background px-3 py-3 text-base outline-none focus:border-primary focus:ring-1 focus:ring-primary"/></label><button disabled={!Number.isFinite(Number(initialBalance)) || Number(initialBalance) <= 0} className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">Save and open Dashboard</button></form><p className="mt-3 text-[11px] text-muted-foreground">Saved locally for today's Journal date. You can change it later in Journal.</p></section></div>}</>;

  const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary";
  const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : mode === "new-password" ? "Choose a new password" : "Welcome back";
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 py-8 text-foreground"><section className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl sm:p-6"><button onClick={goHome} className="mb-4 text-xs text-info hover:underline">Back to Home</button><div className="mb-5 space-y-3"><BrandLogo/><h1 className="text-lg font-semibold">{title}</h1></div>{(mode === "signin" || mode === "signup") && <><button type="button" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{await supabaseAuth.signInWithGoogle();}catch(cause){setError(cause instanceof Error?cause.message:"Google sign-in failed.");}finally{setBusy(false);}}} className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium hover:bg-surface-alt disabled:opacity-60"><span aria-hidden="true" className="font-bold text-base">G</span>Continue with Google</button><div className="my-3 flex items-center gap-3 text-[10px] uppercase tracking-wide text-muted-foreground"><span className="h-px flex-1 bg-border"/>or continue with email<span className="h-px flex-1 bg-border"/></div></>}<form onSubmit={handleSubmit} className="space-y-3">{mode === "signup" && <label className="block space-y-1.5 text-xs font-medium">Display name<input required autoComplete="name" className={inputClass} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}{mode !== "new-password" && <label className="block space-y-1.5 text-xs font-medium">Email<input required type="email" autoComplete="email" className={inputClass} value={email} onChange={e=>setEmail(e.target.value)}/></label>}{mode !== "reset" && <label className="block space-y-1.5 text-xs font-medium">{mode === "new-password" ? "New password" : "Password"}<span className="relative block"><input required minLength={8} type={showPassword?"text":"password"} autoComplete={mode === "signup"||mode === "new-password"?"new-password":"current-password"} className={`${inputClass} pr-10`} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)} className="absolute inset-y-0 right-2 text-muted-foreground">{showPassword?<EyeOff className="size-4"/>:<Eye className="size-4"/>}</button></span></label>}<button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-60">{busy&&<LoaderCircle className="size-4 animate-spin"/>}{mode==="signup"?"Create account":mode==="reset"?"Send reset link":mode==="new-password"?"Update password":"Sign in"}</button></form>{error&&<p role="alert" className="mt-3 rounded-md border border-loss/30 bg-loss/10 p-2.5 text-xs text-loss">{error}</p>}{notice&&<p role="status" className="mt-3 rounded-md border border-info/30 bg-info/10 p-2.5 text-xs text-info">{notice}</p>}<div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-info">{mode==="signin"&&<><button onClick={()=>{setMode("reset");setNotice("");setError("");}}>Forgot password?</button><button onClick={()=>{setMode("signup");setNotice("");setError("");}}>Create account</button></>}{mode!=="signin"&&mode!=="new-password"&&<button onClick={()=>{setMode("signin");setNotice("");setError("");}}>Back to sign in</button>}</div></section><button type="button" onClick={goHome} aria-label="Back to Home" className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm text-info hover:bg-card"><ArrowLeft className="size-4"/>Home</button></main>;
}
