import type { InsightEntry } from "./journal-insights.ts";

type Topic = "quantity" | "session" | "hour" | "strategy" | "symbol" | "summary" | "winrate";
type ChatResult = { text: string; topic?: Topic };
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();

function hourOf(entry: InsightEntry): number | null {
  if (entry.openedAt) {
    const d = new Date(entry.openedAt);
    return Number.isFinite(d.getTime()) ? d.getHours() : null;
  }
  const m = entry.trade.time?.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m || +m[2]>59 || +m[1]>23 || (m[3] && (+m[1]<1 || +m[1]>12))) return null;
  return m[3] ? +m[1]%12 + (m[3].toUpperCase()==="PM" ? 12 : 0) : +m[1];
}

export function answerJournalQuestion(question: string, entries: InsightEntry[], source: "manual" | "mt5",
  currency = "USD", previousTopic?: Topic, now = new Date()): ChatResult {
  const q = normalize(question);
  if (/\b(predict|forecast|tomorrow|future|recommend|should i buy|should i sell)\b/.test(q))
    return {text:"I can summarize past journal records only. I cannot predict prices or recommend trades."};
  const topics: [Topic,RegExp][] = [
    ["quantity",/\b(qty|quantity|quantities|lot|lots|size|sizes)\b/],
    ["session",/\b(session|sessions)\b/], ["hour",/\b(hour|hours|time|timing|range|when)\b/],
    ["strategy",/\b(strategy|strategies|setup|setups|reason|pattern)\b/],
    ["symbol",/\b(symbol|symbols|stock|stocks|instrument)\b/], ["winrate",/\b(win rate|winrate|wins|winning|losses)\b/]
  ];
  const matches=topics.flatMap(([topic,pattern])=>{const match=pattern.exec(q);return match?[{topic,index:match.index}]:[];})
    .sort((a,b)=>a.index-b.index);
  const focus=matches.find(m=>m.topic!=="winrate") || matches[0];
  let topic: Topic | undefined = focus?.topic ||
    (/\b(profit|pnl|p l|performance|summary|trades|count|loss)\b/.test(q) ? "summary" : undefined);
  if (!topic && previousTopic && /^(and |for |what about |how about )/.test(q+" ")) topic=previousTopic;
  if (!topic) return {text:"I can answer questions about recorded P&L, trade counts, win rate, symbols, quantities, sessions, hours and strategies. Try “Which session is most profitable?”"};

  let rows = entries.filter(e=>!e.isSample && Number.isFinite(e.trade.profit) &&
    (source==="mt5" || !!(e.trade.exit || e.trade.exitTime || e.trade.exitPrice || e.trade.profit)));
  let period = "all recorded dates";
  const explicitDate = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (explicitDate) { rows=rows.filter(e=>(e.entryDay||e.date)===explicitDate); period=explicitDate; }
  else if (/\b(today|yesterday)\b/.test(q)) {
    const date=new Date(now); if (/\byesterday\b/.test(q)) date.setDate(date.getDate()-1);
    period=dayKey(date); rows=rows.filter(e=>(e.entryDay||e.date)===period);
  } else if (/\b(this month|last month)\b/.test(q)) {
    const date=new Date(now.getFullYear(),now.getMonth()-(q.includes("last month")?1:0),1);
    period=dayKey(date).slice(0,7); rows=rows.filter(e=>(e.entryDay||e.date).startsWith(period));
  } else if (/\b(this week|last week)\b/.test(q)) {
    const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    start.setDate(start.getDate()-(start.getDay()+6)%7-(q.includes("last week")?7:0));
    const end=new Date(start); end.setDate(end.getDate()+7);
    const first=dayKey(start), until=dayKey(end);
    period=first+" to "+dayKey(new Date(end.getFullYear(),end.getMonth(),end.getDate()-1));
    rows=rows.filter(e=>{const day=e.entryDay||e.date; return day>=first && day<until;});
  } else if (/\b(last|past|previous|this)\s+(\d+\s+)?(days?|weeks?|months?|years?|year)\b/.test(q)) {
    return {topic,text:"Please use an ISO date (YYYY-MM-DD), today, yesterday, this or last week, or this or last month."};
  }
  const symbols=[...new Set(entries.map(e=>e.trade.symbol?.trim().toUpperCase()).filter(Boolean))];
  const selectedSymbols=symbols.filter(s=>(" "+q+" ").includes(" "+normalize(s)+" "));
  const requestedTickers=[...question.matchAll(/\b[A-Z]{2,10}(?:USDT|USD|EUR|INR)\b/g)].map(m=>m[0]);
  if (requestedTickers.some(s=>!symbols.includes(s))) return {topic,text:`No matching recorded symbol for ${requestedTickers.filter(s=>!symbols.includes(s)).join(", ")}.`};
  if (selectedSymbols.length) rows=rows.filter(e=>selectedSymbols.includes(e.trade.symbol.trim().toUpperCase()));
  const sessions=["London","New York","Tokyo"].filter(s=>(" "+q+" ").includes(" "+normalize(s)+" "));
  if (sessions.length) rows=rows.filter(e=>sessions.includes(e.trade.session));
  const side=/\bbuy\b/.test(q) ? "Buy" : /\bsell\b/.test(q) ? "Sell" : undefined;
  if (side) rows=rows.filter(e=>(e.trade as {side?:string}).side===side);
  if (!rows.length) return {topic,text:`No matching closed journal trades for ${period}.`};
  const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:currency||"USD",maximumFractionDigits:2}).format(n);
  const net=rows.reduce((n,e)=>n+e.trade.profit,0), wins=rows.filter(e=>e.trade.profit>0).length;
  const scope=`${period}${selectedSymbols.length ? " · "+selectedSymbols.join(", ") : ""}${sessions.length ? " · "+sessions.join(", ") : ""}${side ? " · "+side : ""}`;
  if (topic==="summary" || topic==="winrate") return {topic,text:`${scope}: ${rows.length} closed trades, net P&L ${money(net)}, ${wins} wins (${(wins/rows.length*100).toFixed(1)}% win rate).`};
  const groups=new Map<string,{count:number;net:number;wins:number}>();
  for (const e of rows) {
    const hour=hourOf(e), t=e.trade;
    const label=topic==="quantity" ? (Number(t.qty)>0 && t.symbol ? `${t.symbol.toUpperCase()} · ${Number(t.qty)}` : "") :
      topic==="session" ? t.session :
      topic==="hour" ? (hour===null ? "" : `${String(hour).padStart(2,"0")}:00–${String((hour+1)%24).padStart(2,"0")}:00`) :
      topic==="strategy" ? (e.strategy?.trim() || t.reason?.trim()) : t.symbol?.trim().toUpperCase();
    if (!label) continue;
    const group=groups.get(label)||{count:0,net:0,wins:0}; group.count++; group.net+=t.profit; group.wins+=Number(t.profit>0); groups.set(label,group);
  }
  if (!groups.size) return {topic,text:`No recorded ${topic} information for ${scope}.`};
  const byWinRate=/\b(win rate|winrate)\b/.test(q);
  const ranked=[...groups].sort((a,b)=>(byWinRate ? b[1].wins/b[1].count-a[1].wins/a[1].count : b[1].net-a[1].net) || b[1].count-a[1].count);
  const worst=/\b(worst|lowest|least|losing)\b/.test(q);
  if(worst) ranked.reverse();
  const details=ranked.slice(0,/\b(compare|all|breakdown)\b/.test(q)?10:1).map(([label,g])=>
    `${label}: ${byWinRate ? (g.wins/g.count*100).toFixed(1)+"% win rate" : money(g.net)} across ${g.count} trade${g.count===1?"":"s"}${g.count<5?" (small sample)":""}`);
  return {topic,text:`${scope}. ${details.join("; ")}. Ranked by ${byWinRate?"win rate":"net P&L"}.`};
}
