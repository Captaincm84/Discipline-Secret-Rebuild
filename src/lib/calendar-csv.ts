import type { MarketEvent } from "./market-events.ts";

export function parseCalendarCsv(text: string): MarketEvent[] {
  const rows: string[][]=[];
  let row: string[]=[], cell="", quoted=false;
  const input=text.replace(/^\uFEFF/,"");
  for (let i=0;i<input.length;i++) {
    const ch=input[i];
    if (ch==='"') { if (quoted && input[i+1]==='"') { cell+='"'; i++; } else quoted=!quoted; }
    else if (!quoted && ch===",") { row.push(cell.trim()); cell=""; }
    else if (!quoted && (ch==="\n" || ch==="\r")) { if (ch==="\r" && input[i+1]==="\n") i++; row.push(cell.trim()); if(row.some(Boolean)) rows.push(row); row=[]; cell=""; }
    else cell+=ch;
  }
  if (quoted) throw Error("Unclosed CSV quote.");
  row.push(cell.trim()); if(row.some(Boolean)) rows.push(row);
  const headers=(rows.shift() || []).map(s=>s.toLowerCase());
  if (["title","time","impact","kind"].some(h=>!headers.includes(h)) || !rows.length || rows.length>500) throw Error("Use title,time,impact,kind and 1–500 rows.");
  return rows.map((r,i)=>{
    const get=(h:string)=>r[headers.indexOf(h)] || "";
    const title=get("title"), time=get("time"), impact=get("impact"), kind=get("kind");
    if (!title || !/(Z|[+-]\d\d:\d\d)$/i.test(time) || !Number.isFinite(Date.parse(time)) || !["Low","Medium","High"].includes(impact) || !["News","Calendar"].includes(kind)) throw Error(`Invalid event on row ${i+2}. Use an ISO time with timezone.`);
    return {id:`csv-${i}-${time}`,title,time:new Date(time).toISOString(),impact:impact as MarketEvent["impact"],kind:kind as MarketEvent["kind"]};
  });
}
