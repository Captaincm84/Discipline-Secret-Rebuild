import {useDemo} from "@/lib/demo";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "@/lib/supabase";

export type MembershipPlan = "Free" | "Pro" | "Elite";
export type AppRole = "Member" | "Admin";
type AccessValue = { plan: MembershipPlan; role: AppRole };
type AccessState = AccessValue & {
  setPlan: (value: MembershipPlan) => void;
  setRole: (value: AppRole) => void;
  activateTemporaryPlan: (value: MembershipPlan) => void;
  isAdmin: boolean;
  isPreview: boolean;
  isAccessReady: boolean;
};
const AccessContext = createContext<AccessState | null>(null);
const ACCESS_KEY = "discipline-secrets.access-preview.v1";
const TEMP_MEMBERSHIP_KEY = "discipline-secrets.temporary-memberships.v1";
const ALLOW_TEMPORARY_MEMBERSHIP_PREVIEW = import.meta.env.DEV;

function readPreviewAccess(): AccessValue {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCESS_KEY) || "null");
    if (["Free", "Pro", "Elite"].includes(parsed?.plan) && ["Member", "Admin"].includes(parsed?.role)) return parsed;
  } catch { /* Start with the safest preview access when storage is unavailable. */ }
  return { plan: "Free", role: "Member" };
}
function readTemporaryPlan(userId: string): MembershipPlan | null {
  if (!ALLOW_TEMPORARY_MEMBERSHIP_PREVIEW) return null;
  try {
    const memberships = JSON.parse(localStorage.getItem(TEMP_MEMBERSHIP_KEY) || "{}") as Record<string, { plan?: string }>;
    const plan = memberships[userId]?.plan;
    return plan === "Pro" || plan === "Elite" ? plan : null;
  } catch { return null; }
}
function readConnectedAccess(): AccessValue {
  const session = supabaseAuth.readSession();
  if (!session) return { plan: "Free", role: "Member" };
  try {
    const encoded = session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(encoded));
    const role: AppRole = "Member";
    const claimPlan: MembershipPlan = ["Free", "Pro", "Elite"].includes(claims.app_metadata?.membership_plan) ? claims.app_metadata.membership_plan : "Free";
    return { plan: readTemporaryPlan(session.user.id) || claimPlan, role };
  } catch { return { plan: readTemporaryPlan(session.user.id) || "Free", role: "Member" }; }
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const [access, setAccess] = useState<AccessValue>(() => isSupabaseConfigured ? readConnectedAccess() : readPreviewAccess());
  const [isAccessReady, setIsAccessReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    let generation = 0;
    const syncConnectedAccess = async (_event?: Event, silent = false) => {
      const attempt = ++generation;
      const current = () => alive && attempt === generation;
      const session = supabaseAuth.readSession();
      if (!session) {
        if (current()) { setAccess({ plan: "Free", role: "Member" }); setIsAccessReady(true); }
        return;
      }
      if (current() && !silent) setIsAccessReady(false);
      const next = readConnectedAccess();
      if (current() && !silent) setAccess(next);
      try {
        const admin = await supabaseRest<boolean>("rpc/is_admin", { method: "POST", body: "{}" });
        if (current()) setAccess((value) => ({ ...value, role: admin === true ? "Admin" : "Member" }));
      } catch { /* Fail closed: no unverified admin access. */ }
      try {
        const memberships = await supabaseRest<Array<{ plan: MembershipPlan; starts_at: string | null; ends_at: string | null }>>("memberships?select=plan,starts_at,ends_at&user_id=eq." + encodeURIComponent(session.user.id) + "&status=eq.active&order=created_at.desc");
        const activeMembership = memberships.filter((membership) => (!membership.starts_at || new Date(membership.starts_at) <= new Date()) && (!membership.ends_at || new Date(membership.ends_at) > new Date())).sort((a,b) => ["Elite","Pro","Free"].indexOf(a.plan)-["Elite","Pro","Free"].indexOf(b.plan))[0];
        if (current()) setAccess((value) => ({ ...value, plan: activeMembership?.plan || readTemporaryPlan(session.user.id) || "Free" }));
      } catch {
        if (current()) setAccess((value) => ({ ...value, plan: readTemporaryPlan(session.user.id) || value.plan || "Free" }));
      } finally { if (current()) setIsAccessReady(true); }
    };
    window.addEventListener("discipline-auth-changed", syncConnectedAccess);
    const timer = window.setInterval(() => void syncConnectedAccess(undefined, true), 60_000);
    void syncConnectedAccess();
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener("discipline-auth-changed", syncConnectedAccess); };
  }, []);

  const update = (patch: Partial<AccessValue>) => setAccess((current) => {
    if (isSupabaseConfigured) return current;
    const next = { ...current, ...patch };
    try { localStorage.setItem(ACCESS_KEY, JSON.stringify(next)); } catch { /* Current preview remains usable. */ }
    return next;
  });
  const activateTemporaryPlan = (plan: MembershipPlan) => {
    if (!ALLOW_TEMPORARY_MEMBERSHIP_PREVIEW) return;
    if (!isSupabaseConfigured) { update({ plan }); return; }
    const session = supabaseAuth.readSession();
    if (!session || plan === "Free") return;
    try {
      const stored = JSON.parse(localStorage.getItem(TEMP_MEMBERSHIP_KEY) || "{}") as Record<string, unknown>;
      stored[session.user.id] = { plan, activated_at: new Date().toISOString(), preview_only: true };
      localStorage.setItem(TEMP_MEMBERSHIP_KEY, JSON.stringify(stored));
    } catch { /* Keep this account's temporary access in current page state if storage is unavailable. */ }
    setAccess((current) => ({ ...current, plan }));
  };
  const {demo}=useDemo();
  const value = useMemo(() => ({
    ...access,
    plan:demo?"Elite" as MembershipPlan:access.plan,
    setPlan: (plan: MembershipPlan) => update({ plan }),
    setRole: (role: AppRole) => update({ role }),
    activateTemporaryPlan,
    isAdmin: !demo && isSupabaseConfigured && access.role === "Admin",
    isPreview: !isSupabaseConfigured,
    isAccessReady,
  }), [access, isAccessReady,demo]);
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}
export function useAccess() {
  const value = useContext(AccessContext);
  if (!value) throw new Error("useAccess must be used inside AccessProvider");
  return value;
}
