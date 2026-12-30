import { useCallback, useEffect, useState } from "react";
import { isSupabaseConfigured, supabaseRest, supabaseContentUrl, supabaseUpload } from "./supabase";
import { contentError, type ContentItem, type ContentPage, type ContentFiles } from "./cms-model";

const CHANGED = "discipline-content-changed";
export const contentChanged = () => window.dispatchEvent(new Event(CHANGED));
export async function uploadContentFiles(item: ContentItem, files: ContentFiles, progress: (text: string) => void) {
  const next = { ...item };
  for (const kind of ["cover", "media", "document"] as const) {
    const file = files[kind]; if (!file) continue;
    progress(`Uploading ${kind === "media" ? "video" : kind === "document" ? "PDF" : "image"}…`);
    next[`${kind}_path`] = await supabaseUpload("cms-media", file, `cms/${item.id}`);
  }
  return next;
}
export async function saveContent(item: ContentItem, existing: boolean) {
  const error = contentError(item, {}, item.status === "published"); if (error) throw Error(error);
  const { created_at, updated_at, ...fields } = item;
  const rows = await supabaseRest<ContentItem[]>(existing ? `site_content?id=eq.${item.id}&updated_at=eq.${encodeURIComponent(updated_at)}` : "site_content", {
    method: existing ? "PATCH" : "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(fields),
  });
  if (!rows?.length) throw Error("This item changed in another window. Reload the content list and edit the latest version.");
  contentChanged(); return rows[0];
}
export function useContent(page: ContentPage, manage = false) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    window.addEventListener(CHANGED, reload); window.addEventListener("focus", reload);
    return () => { window.removeEventListener(CHANGED, reload); window.removeEventListener("focus", reload); };
  }, [reload]);
  useEffect(() => {
    if (!isSupabaseConfigured) { setItems([]); setLoading(false); return; }
    const controller = new AbortController(); setLoading(true); setError(""); setItems([]);
    // Fetch in pages so the manager never silently hides older items at the API row limit.
    (async () => {
      const all: ContentItem[] = [];
      for (let offset = 0; ; offset += 100) {
        const rows = await supabaseRest<ContentItem[]>(`site_content?select=*&page=eq.${encodeURIComponent(page)}${manage ? "" : "&status=eq.published"}&order=created_at.desc,id.desc&limit=100&offset=${offset}`, { signal: controller.signal });
        all.push(...rows); if (rows.length < 100) break;
      }
      if (!controller.signal.aborted) setItems(all);
    })().catch(() => { if (!controller.signal.aborted) setError("Content could not be loaded. Please try Reload."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, manage, version]);
  return { items, error, loading, reload };
}
export function useContentAsset(path: string) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true; setUrl(""); setError("");
    if (path) supabaseContentUrl(path).then(value => { if (active) setUrl(value); }).catch(() => { if (active) setError("File unavailable. Please retry."); });
    const timer = path ? window.setInterval(() => setVersion(v => v + 1), 10 * 60 * 1000) : undefined;
    return () => { active = false; window.clearInterval(timer); };
  }, [path, version]);
  return { url, error, retry: () => setVersion(v => v + 1) };
}
