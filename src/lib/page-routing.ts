export const DASHBOARD_PAGES = ["Dashboard","Journal","Analytics","Charts","Watchlist","Papertrading","AI Analysis","News","Daily Tracker","Mind Reset","Membership","Tutorials","E-Book Store","Blog","Settings","Help & Support","Admin Dashboard"] as const;
export type DashboardRoutePage = typeof DASHBOARD_PAGES[number];
export type DashboardRoute = {page:DashboardRoutePage;tab?:string;content?:string};
const slug = (page:string) => page.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"");
export function parseDashboardRoute(hash:string):DashboardRoute|null {
  const [path,query=""]=hash.split("?");
  if(path!=="#dashboard"&&!path.startsWith("#dashboard/"))return null;
  const name=path.slice("#dashboard/".length);
  const page=path==="#dashboard"?"Dashboard":DASHBOARD_PAGES.find(value=>slug(value)===name);
  if(!page)return null;
  const params=new URLSearchParams(query),tab=params.get("tab"),content=params.get("content");
  return {page,...(tab&&tab.length<=80?{tab}:{}),...(content&&content.length<=80?{content}:{})};
}
export function dashboardHash(route:DashboardRoute){
  const params=new URLSearchParams();if(route.tab)params.set("tab",route.tab);if(route.content)params.set("content",route.content);
  return `#dashboard${route.page==="Dashboard"?"":`/${slug(route.page)}`}${params.size?`?${params}`:""}`;
}
export function dashboardHistoryAction(current:DashboardRoutePage,next:DashboardRoutePage,isBase:boolean){
  if(next==="Dashboard"&&current!=="Dashboard"&&!isBase)return "back";
  return current==="Dashboard"&&next!=="Dashboard"&&isBase?"push":"replace";
}
