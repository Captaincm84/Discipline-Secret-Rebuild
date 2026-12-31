import { AdminPostDelete } from "./AdminPostControls";
import { useDemo } from "@/lib/demo";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CirclePlay, ImageIcon } from "lucide-react";
import { contentButton, positionedContent, type ContentItem, type ContentPage } from "@/lib/cms-model";
import { useContent, useContentAsset } from "@/lib/cms";
import { supabaseContentUrl } from "@/lib/supabase";

export function ContentCover({ item }: { item: ContentItem }) {
  const { url, error, retry } = useContentAsset(item.cover_path);
  return <div className={`relative flex items-center justify-center overflow-hidden bg-primary/10 ${item.page === "E-Book Store" ? "aspect-[4/3]" : "aspect-video"}`}>
    {url ? <img src={url} alt={item.title} className={`h-full w-full ${item.page === "E-Book Store" ? "object-contain" : "object-cover"}`} loading="lazy"/> : item.media_type === "video" ? <CirclePlay className="size-12 text-info"/> : <ImageIcon className="size-10 text-muted-foreground"/>}
    {error && <button onClick={retry} className="absolute bottom-2 rounded bg-background/90 px-2 py-1 text-xs">Reload image</button>}
  </div>;
}
export function ContentDetail({ item, onClose, preview = false }: { item: ContentItem; onClose: () => void; preview?: boolean }) {
  const { url, error, retry } = useContentAsset(item.media_type === "video" ? item.media_path : item.cover_path);
  const [downloadError, setDownloadError] = useState("");
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true); setDownloadError("");
    try {
      const link = await supabaseContentUrl(item.document_path, true);
      // Start only after the user's explicit download click; private paid PDFs remain admin-only.
      const anchor = document.createElement("a"); anchor.href = link; anchor.download = ""; anchor.rel = "noreferrer"; anchor.click();
    } catch { setDownloadError("The PDF could not be opened. Please try again."); }
    finally { setBusy(false); }
  };
  return <article className={`mx-auto space-y-4 ${item.page === "E-Book Store" ? "max-w-2xl" : "max-w-4xl"}`}>
    <button onClick={onClose} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"><ArrowLeft className="size-4"/>Back{preview ? " to editor" : ` to ${item.page}`}</button>
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {url && (item.media_type === "video" ? <video key={url} src={url} controls playsInline preload="metadata" className="max-h-[65vh] w-full bg-black"/> : <img src={url} alt={item.title} className={item.page === "E-Book Store" ? "mx-auto max-h-64 max-w-full object-contain" : "max-h-[60vh] w-full object-contain"}/>)}
      {error && <p role="alert" className="p-4 text-sm text-loss">{error} <button onClick={retry} className="underline">Retry</button></p>}
      <div className="space-y-4 p-4 sm:p-6">
        {preview && <p className="text-xs text-warning">Admin preview · {item.status}</p>}
        <p className="text-xs text-info">{item.category}</p><h2 className="text-2xl font-semibold">{item.title}</h2>
        {item.subtitle && <p className="text-lg font-medium">{item.subtitle}</p>}
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.caption}</p>
        {item.body && <div className="whitespace-pre-wrap text-sm leading-7">{item.body}</div>}
        {item.page === "E-Book Store" && <div className="space-y-3 border-t border-border pt-4">
          <p className="text-lg font-semibold text-info">{item.price > 0 ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(item.price) : "Free"}</p>
          {item.price > 0 ? item.checkout_url ? <a href={item.checkout_url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{contentButton(item)} ↗</a> : <p className="text-xs text-muted-foreground">Add a checkout link before publishing.</p> : <button disabled={busy || !item.document_path} onClick={()=>void download()} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Opening…" : contentButton(item)}</button>}
          {item.price > 0 && <p className="text-xs text-muted-foreground">Payment and delivery are handled at the checkout link.</p>}
          {downloadError && <p role="alert" className="text-sm text-loss">{downloadError}</p>}
        </div>}
      </div>
    </div>
  </article>;
}
function PublishedCard({ item, open }: { item: ContentItem; open: () => void }) {
  return <article className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
    <ContentCover item={item}/><div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
      <p className="text-[11px] text-info">{item.category}</p><h3 className="text-sm font-semibold">{item.title}</h3>
      {item.subtitle && <p className="text-xs font-medium">{item.subtitle}</p>}
      <p className="line-clamp-3 text-xs leading-5 text-muted-foreground">{item.caption}</p>
      {item.page === "E-Book Store" && <p className="text-sm font-semibold text-info">{item.price ? `₹${item.price.toLocaleString("en-IN")}` : "Free"}</p>}
      <button onClick={open} className="mt-auto inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><BookOpen className="size-3.5"/>{contentButton(item)}</button>
      <AdminPostDelete page={item.page} title={item.title} item={item}/>
    </div>
  </article>;
}
function PublishedContentList({ page, search = "", category = "", position = "start" }: { page: ContentPage; search?: string; category?: string; position?: "start"|"end" }) {
  const { items, loading, error, reload } = useContent(page);
  const [selected, setSelected] = useState<ContentItem | null>(null);
  useEffect(() => { setSelected(null); }, [page, search, category]);
  useEffect(() => { if (!loading && selected) setSelected(items.find(row=>row.id===selected.id) || null); }, [items, loading]);
  if (selected) return <ContentDetail item={selected} onClose={()=>setSelected(null)}/>;
  if (error && !items.length) return <p className="text-xs text-muted-foreground">Published content is temporarily unavailable. <button onClick={reload} className="underline">Reload</button></p>;
  if (loading && !items.length) return <p role="status" className="text-xs text-muted-foreground">Loading published content…</p>;
  const filtered = positionedContent(items,position).filter(item=>(!category || item.category===category) && `${item.title} ${item.subtitle} ${item.caption}`.toLowerCase().includes(search.toLowerCase()));
  if (!filtered.length) return null;
  return <section aria-label={`Published ${page} · ${position}`} className="space-y-3"><h2 className="text-lg font-semibold">{position==="end"?"More publications":page === "E-Book Store" ? "E-book catalog" : "Latest publications"}</h2><div className={page === "E-Book Store" ? "grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-6" : page === "Blog" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>{filtered.map(item=><PublishedCard key={item.id} item={item} open={()=>setSelected(item)}/>)}</div></section>;
}

export function PublishedContent(props: { page: ContentPage; search?: string; category?: string; position?: "start"|"end" }) {
  const { demo } = useDemo();
  return demo ? null : <PublishedContentList {...props}/>;
}
