export const CONTENT_PAGES = ["Tutorials", "E-Book Store", "Blog"] as const;
export type ContentPage = typeof CONTENT_PAGES[number];
export type ContentStatus = "draft" | "published" | "archived";
export type ContentItem = {
  id: string; page: ContentPage; title: string; subtitle: string; caption: string;
  body: string; category: string; placement: "start" | "end"; media_type: "image" | "video";
  cover_path: string; media_path: string; document_path: string;
  price: number; checkout_url: string; button_label: string; status: ContentStatus;
  created_at: string; updated_at: string;
};
export type ContentFiles = { cover?: File; media?: File; document?: File };
export const contentCategories: Record<ContentPage, string[]> = {
  Tutorials: ["Beginner", "Strategy", "Price Action", "Risk & Psychology", "Tools & Setup"],
  "E-Book Store": ["Discipline", "Strategy", "Psychology", "Risk Management", "Journal"],
  Blog: ["Trading Psychology", "Discipline", "Emotional Control", "Strategy Development"],
};
export function blankContent(page: ContentPage): ContentItem {
  return { id: crypto.randomUUID(), page, title: "", subtitle: "", caption: "", body: "",
    category: contentCategories[page][0], placement: "start", media_type: "image", cover_path: "", media_path: "",
    document_path: "", price: 0, checkout_url: "", button_label: "", status: "draft", created_at: "", updated_at: "" };
}
export function contentButton(item: Pick<ContentItem, "page" | "media_type" | "price"> & {button_label?: string}) {
  if (item.button_label?.trim()) return item.button_label.trim();
  if (item.page === "Blog") return "Read article";
  if (item.page === "Tutorials") return item.media_type === "video" ? "Watch tutorial" : "View tutorial";
  return item.price > 0 ? "Buy e-book" : "Download e-book";
}
export function contentFileError(file: Pick<File,"type"|"size">, kind: keyof ContentFiles) {
  const allowed = kind === "media" ? ["video/mp4", "video/webm"] : kind === "document" ? ["application/pdf"] : ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const limit = kind === "media" ? 50 : kind === "document" ? 20 : 5;
  if (!allowed.includes(file.type)) return kind === "media" ? "Choose an MP4 or WebM video." : kind === "document" ? "Choose a PDF file." : "Choose a PNG, JPEG, WebP or GIF image.";
  if (!file.size || file.size > limit * 1024 * 1024) return `Choose a file between 1 byte and ${limit} MB.`;
  return "";
}
export function contentError(item: ContentItem, files: ContentFiles = {}, publishing = false) {
  if (!CONTENT_PAGES.includes(item.page)) return "Choose a page.";
  if (!item.title.trim()) return "Enter a title.";
  if (item.placement && !["start","end"].includes(item.placement)) return "Choose At start or At End.";
  if ((item.button_label || "").length > 60) return "Keep the page button text under 61 characters.";
  if (item.title.trim().length > 200 || item.subtitle.length > 200 || item.caption.length > 1000 || item.body.length > 100000) return "Some text is too long. Please shorten it.";
  if (!Number.isFinite(item.price) || item.price < 0 || item.price > 1000000) return "Enter a price between 0 and 1,000,000 INR.";
  if (item.page !== "E-Book Store" && item.price !== 0) return "Only e-books can have a price.";
  if (item.media_type === "video" && item.page !== "Tutorials") return "Video uploads are available for Tutorials only.";
  if (item.checkout_url && !/^https:\/\/[^\s]+$/i.test(item.checkout_url)) return "Use a complete HTTPS checkout link.";
  for (const [kind, file] of Object.entries(files)) {
    const error = contentFileError(file, kind as keyof ContentFiles); if (error) return error;
  }
  if (publishing) {
    if (!item.caption.trim()) return "Add a caption before publishing.";
    if (item.media_type === "video" ? !item.media_path && !files.media : !item.cover_path && !files.cover) return item.media_type === "video" ? "Upload the tutorial video before publishing." : "Upload an image before publishing.";
    if (item.page === "Blog" && !item.body.trim()) return "Add the article text before publishing.";
    if (item.page === "E-Book Store" && item.price > 0 && !item.checkout_url) return "Add your payment and delivery checkout link for this paid e-book.";
    if (item.page === "E-Book Store" && item.price === 0 && !item.document_path && !files.document) return "Upload the PDF for this free e-book.";
  }
  return "";
}

export function positionedContent(items:ContentItem[],position:"start"|"end"){
  return items.filter(item=>(item.placement||"start")===position).sort((a,b)=>{
    const order=(a.updated_at||a.created_at).localeCompare(b.updated_at||b.created_at)||a.id.localeCompare(b.id);
    return position==="start"?-order:order;
  });
}
