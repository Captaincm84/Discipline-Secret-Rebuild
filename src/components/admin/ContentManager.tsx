import { useState, type FormEvent } from "react";
import { Check, LoaderCircle, Plus } from "lucide-react";
import { CONTENT_PAGES, blankContent, contentButton, contentCategories, contentError, contentFileError, type ContentFiles, type ContentItem, type ContentPage } from "@/lib/cms-model";
import { saveContent, uploadContentFiles, useContent } from "@/lib/cms";
import { isSupabaseConfigured } from "@/lib/supabase";
import { ContentDetail } from "@/components/content/PublishedContent";

const field = "block w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-primary";
export function ContentManager() {
  const [page, setPage] = useState<ContentPage>("Tutorials");
  const [draft, setDraft] = useState(()=>blankContent("Tutorials"));
  const [files, setFiles] = useState<ContentFiles>({});
  const [existing, setExisting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [nextAction, setNextAction] = useState<null | (()=>void)>(null);
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [preview, setPreview] = useState(false);
  const { items, error: loadError, loading, reload } = useContent(page, true);
  const change = (patch: Partial<ContentItem>) => { setDraft(value=>({...value,...patch})); setDirty(true); setError(""); setMessage(""); };
  const reset = (nextPage: ContentPage, item?: ContentItem) => {
    setPage(nextPage); setDraft(item || blankContent(nextPage)); setExisting(Boolean(item)); setFiles({}); setDirty(false); setError(""); setMessage(""); setPreview(false); setFileKey(v=>v+1);
  };
  const navigate = (action:()=>void) => { if (dirty) setNextAction(()=>action); else action(); };
  const selectFile = (kind: keyof ContentFiles, file?: File) => {
    setError(""); if (!file) return;
    const problem = contentFileError(file, kind); if (problem) { setError(problem); return; }
    setFiles(value=>({...value,[kind]:file})); setDirty(true); setMessage("");
  };
  const removeFile = (kind: keyof ContentFiles) => {
    setFiles(value=>({...value,[kind]:undefined}));
    change({[`${kind}_path`]:""}); setFileKey(v=>v+1);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy) return;
    const publish = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "publish";
    const status = publish ? "published" : draft.status === "published" ? "published" : "draft";
    const next = {...draft, title:draft.title.trim(), price:page === "E-Book Store" ? draft.price : 0, status} as ContentItem;
    const problem = contentError(next, files, status === "published");
    if (problem) { setError(problem); return; }
    setError(""); setMessage(""); setBusy("Saving…");
    try {
      const uploaded = await uploadContentFiles(next, files, setBusy);
      setDraft(uploaded); setFiles({}); setFileKey(v=>v+1);
      const saved = await saveContent(uploaded, existing);
      setDraft(saved); setExisting(true); setDirty(false); setMessage(saved.status === "published" ? `Published to ${saved.page}.` : "Draft saved. It is visible only to admins.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Content could not be saved."); }
    finally { setBusy(""); }
  };
  const changeStatus = async (status: "draft" | "archived") => {
    if (!existing || busy) return;
    if (dirty) { setError("Save your changes or reload this item before changing its status."); return; }
    setBusy("Updating…"); setError(""); setMessage("");
    try { const saved = await saveContent({...draft,status}, true); setDraft(saved); setMessage(status === "draft" ? "Unpublished. Saved as a draft." : "Archived. You can restore it from the list."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to change status."); }
    finally { setBusy(""); }
  };
  if (preview) return <ContentDetail item={draft} onClose={()=>setPreview(false)} preview/>;
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Content Manager</h2><p className="mt-1 text-xs text-muted-foreground">Choose a page, add your content, then save a draft or publish.</p></div><button disabled={!!busy} onClick={()=>navigate(()=>reset(page))} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50"><Plus className="size-4"/>New item</button></div>
      {!isSupabaseConfigured && <p className="mb-4 text-xs text-warning">Connect Supabase to save and publish. This preview does not publish content.</p>}
      <form onSubmit={event=>void submit(event)}>
        <fieldset disabled={!!busy} className="grid min-w-0 gap-4 disabled:opacity-70 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium">Page<select aria-label="Content page" value={page} onChange={e=>{const next=e.target.value as ContentPage;navigate(()=>reset(next));}} className={field}>{CONTENT_PAGES.map(value=><option key={value}>{value}</option>)}</select></label>
          {page === "Tutorials" ? <label className="space-y-1.5 text-xs font-medium">Post type<select aria-label="Post type" value={draft.media_type} onChange={e=>{change({media_type:e.target.value as "image"|"video",media_path:""});setFiles(value=>({...value,media:undefined}));}} className={field}><option value="image">Image post</option><option value="video">Video upload</option></select></label> : <div className="self-end rounded-md bg-background px-3 py-2.5 text-xs text-muted-foreground">{page === "Blog" ? "Image article" : "E-book cover & PDF"}</div>}
          <label className="space-y-1.5 text-xs font-medium">Title<input aria-label="Title" required maxLength={200} value={draft.title} onChange={e=>change({title:e.target.value})} className={field}/></label>
          <label className="space-y-1.5 text-xs font-medium">Mini title <span className="text-muted-foreground">(optional)</span><input aria-label="Mini title" maxLength={200} value={draft.subtitle} onChange={e=>change({subtitle:e.target.value})} className={field}/></label>
          <label className="space-y-1.5 text-xs font-medium sm:col-span-2">Caption<textarea aria-label="Caption" maxLength={1000} rows={3} value={draft.caption} onChange={e=>change({caption:e.target.value})} className={field}/></label>
          <label className="space-y-1.5 text-xs font-medium">Category<select aria-label="Category" value={draft.category} onChange={e=>change({category:e.target.value})} className={field}>{contentCategories[page].map(value=><option key={value}>{value}</option>)}</select></label>
          <div className="self-end rounded-md bg-background px-3 py-2.5 text-xs"><span className="text-muted-foreground">Page button: </span><b>{contentButton(draft)}</b></div>
          <label className="min-w-0 space-y-1.5 text-xs font-medium">{draft.media_type === "video" ? "Cover image (optional)" : page === "E-Book Store" ? "Book cover" : "Post image"}<input key={`cover-${fileKey}`} aria-label="Content image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>selectFile("cover",e.target.files?.[0])} className={`${field} text-xs`}/><span className="block text-[11px] text-muted-foreground">PNG, JPEG, WebP or GIF · up to 5 MB</span>{(files.cover || draft.cover_path) && <span className="block break-all text-[11px] text-profit">{files.cover?.name || "Saved image attached"}<button type="button" onClick={()=>removeFile("cover")} className="ml-2 text-loss underline">Remove image</button></span>}</label>
          {page === "Tutorials" && draft.media_type === "video" && <label className="min-w-0 space-y-1.5 text-xs font-medium">Tutorial video<input key={`video-${fileKey}`} aria-label="Tutorial video" type="file" accept="video/mp4,video/webm" onChange={e=>selectFile("media",e.target.files?.[0])} className={`${field} text-xs`}/><span className="block text-[11px] text-muted-foreground">MP4 or WebM · up to 50 MB</span>{(files.media || draft.media_path) && <span className="block break-all text-[11px] text-profit">{files.media?.name || "Saved video attached"}<button type="button" onClick={()=>removeFile("media")} className="ml-2 text-loss underline">Remove video</button></span>}</label>}
          {page === "E-Book Store" && <>
            <label className="space-y-1.5 text-xs font-medium">Price (INR)<input aria-label="Price (INR)" type="number" min="0" max="1000000" step="0.01" required value={Number.isNaN(draft.price)?"":draft.price} onChange={e=>change({price:e.target.value === "" ? NaN : Number(e.target.value)})} className={field}/><span className="block text-[11px] text-muted-foreground">Use 0 for a free e-book.</span></label>
            {draft.price > 0 && <label className="space-y-1.5 text-xs font-medium sm:col-span-2">Payment & delivery link<input aria-label="Payment and delivery link" type="url" placeholder="https://…" maxLength={2000} value={draft.checkout_url} onChange={e=>change({checkout_url:e.target.value})} className={field}/><span className="block text-[11px] text-muted-foreground">Your checkout page must handle payment and deliver the paid e-book.</span></label>}
            <label className="min-w-0 space-y-1.5 text-xs font-medium">E-book PDF {draft.price > 0 && "(optional, admin copy)"}<input key={`pdf-${fileKey}`} aria-label="E-book PDF" type="file" accept="application/pdf" onChange={e=>selectFile("document",e.target.files?.[0])} className={`${field} text-xs`}/><span className="block text-[11px] text-muted-foreground">PDF · up to 20 MB{draft.price > 0 ? " · Kept private" : " · Required for free downloads"}</span>{(files.document || draft.document_path) && <span className="block break-all text-[11px] text-profit">{files.document?.name || "Saved PDF attached"}<button type="button" onClick={()=>removeFile("document")} className="ml-2 text-loss underline">Remove PDF</button></span>}</label>
          </>}
          <label className="space-y-1.5 text-xs font-medium sm:col-span-2">{page === "Blog" ? "Article text" : "Full description"}<textarea aria-label={page === "Blog" ? "Article text" : "Full description"} rows={7} maxLength={100000} value={draft.body} onChange={e=>change({body:e.target.value})} className={field}/><span className="text-[11px] text-muted-foreground">Plain text. Line breaks are preserved.</span></label>
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 sm:col-span-2">
            <span className="mr-auto text-xs capitalize text-muted-foreground">{existing?draft.status:"New draft"}</span>
            {existing && <button type="button" disabled={dirty} title={dirty?"Save changes before previewing":"Preview saved content"} onClick={()=>setPreview(true)} className="rounded-md border border-border px-3 py-2 text-xs">Preview saved item</button>}
            <button disabled={!isSupabaseConfigured} type="submit" value="draft" className="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50">{draft.status === "published" ? "Save changes" : "Save draft"}</button>
            {draft.status !== "published" && <button disabled={!isSupabaseConfigured} type="submit" value="publish" className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">Publish to {page}</button>}
            {existing && draft.status === "published" && <button type="button" onClick={()=>void changeStatus("draft")} className="rounded-md border border-border px-3 py-2 text-xs">Unpublish</button>}
            {existing && draft.status !== "archived" && <button type="button" onClick={()=>void changeStatus("archived")} className="rounded-md border border-border px-3 py-2 text-xs text-warning">Archive</button>}
          </div>
        </fieldset>
      </form>
      {busy && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-info"><LoaderCircle className="size-4 animate-spin"/>{busy}</p>}
      {error && <p role="alert" className="mt-4 rounded-md bg-loss/10 p-3 text-sm text-loss">{error}</p>}
      {message && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-profit"><Check className="size-4"/>{message}</p>}
    </section>
    <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Manage {page}</h3><button disabled={loading || !!busy} onClick={reload} className="rounded-md border border-border px-3 py-1.5 text-xs">Reload</button></div>
      {loadError && <p role="alert" className="mt-3 text-sm text-loss">{loadError}</p>}
      {loading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p> : !items.length ? <p className="mt-3 text-sm text-muted-foreground">No saved content on this page yet.</p> : <ul className="mt-3 divide-y divide-border">{items.map(item=><li key={item.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.title}</p><p className="text-xs capitalize text-muted-foreground">{item.status} · {item.media_type}{item.page === "E-Book Store" ? ` · ₹${item.price}` : ""}</p></div><button disabled={!!busy} onClick={()=>navigate(()=>reset(page,item))} className="shrink-0 rounded-md border border-border px-3 py-2 text-xs">{item.status === "archived" ? "Restore / edit" : "Edit"}</button></li>)}</ul>}
    </section>
    {nextAction && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-label="Unsaved content" className="w-full max-w-sm rounded-xl border border-border bg-card p-5"><h3 className="font-semibold">Discard unsaved changes?</h3><p className="mt-2 text-sm text-muted-foreground">Save this item first if you want to keep your changes.</p><div className="mt-5 flex justify-end gap-2"><button onClick={()=>setNextAction(null)} className="rounded-md border border-border px-3 py-2 text-sm">Keep editing</button><button onClick={()=>{nextAction();setNextAction(null);}} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Discard changes</button></div></section></div>}
  </div>;
}
