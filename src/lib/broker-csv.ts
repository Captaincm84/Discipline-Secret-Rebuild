import { emptyJournalDay, type JournalStoreData, type JournalTrade } from "./journal-store.ts";

export const CSV_TEMPLATE = "date,time,symbol,side,quantity,entry_price,stop_loss,take_profit,pnl,exit_price,exit_time\n";
type CsvTrade = { date: string; trade: JournalTrade };

function table(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && ch === ",") { row.push(cell.trim()); cell = ""; }
    else if (!quoted && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (quoted) throw Error("CSV contains an unclosed quote.");
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
export function parseBrokerCsv(text: string, broker: string): CsvTrade[] {
  const rows = table(text.replace(/^\uFEFF/, ""));
  const headers = rows.shift()?.map(v => v.toLowerCase().replace(/[ -]+/g, "_")) || [];
  const required = ["date", "symbol", "side", "quantity", "pnl"];
  if (required.some(key => !headers.includes(key))) throw Error("CSV must contain date, symbol, side, quantity and pnl columns. Use the template.");
  if (!rows.length || rows.length > 5000) throw Error("Import 1 to 5,000 closed trades per file.");
  return rows.map((row, i) => {
    const get = (key: string) => row[headers.indexOf(key)] || "";
    const date = get("date"), symbol = get("symbol"), side = get("side").toLowerCase(), qty = get("quantity"), pnl = get("pnl");
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
    if (!validDate || !symbol || !["buy","sell"].includes(side) || !qty || !Number.isFinite(Number(qty)) || Number(qty) <= 0 || !pnl || !Number.isFinite(Number(pnl)))
      throw Error(`Invalid closed trade on row ${i + 2}. Use YYYY-MM-DD, Buy/Sell, positive quantity and numeric P&L.`);
    const rawTime = get("entry_time") || get("time");
    const rawExitTime=get("exit_time");
    const exitPrice=get("exit_price");
    if(exitPrice && (!Number.isFinite(Number(exitPrice)) || Number(exitPrice)<=0))throw Error(`Invalid exit_price on row ${i+2}.`);
    const displayTime=(raw:string,field:string)=>{
      if(!raw) return "";
      const m=raw.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
      if(m)return `${String(Number(m[1])%12||12).padStart(2,"0")}:${m[2]} ${Number(m[1])<12?"AM":"PM"}`;
      const twelve=raw.match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i);
      if(twelve)return `${twelve[1].padStart(2,"0")}:${twelve[2]} ${twelve[3].toUpperCase()}`;
      throw Error(`Invalid ${field} on row ${i+2}. Use HH:mm or hh:mm AM/PM.`);
    };
    const time=displayTime(rawTime,"entry_time");
    const exitTime=displayTime(rawExitTime,"exit_time");
    const hash = Array.from(JSON.stringify([broker, row, i])).reduce((v,c)=>Math.imul(v^c.charCodeAt(0),16777619)>>>0,2166136261);
    return { date, trade: { id: -(hash + 1), symbol, side: side === "buy" ? "Buy" : "Sell", qty, time, exitTime, entry: get("entry_price"), exitPrice, sl: get("stop_loss"), tp: get("take_profit"), profit: Number(pnl), reason: get("reason"), confirmation: get("confirmation"), correction: get("correction"), session: get("session"), exit: get("exit_type") } };
  });
}
export function appendBrokerCsv(store: JournalStoreData, rows: CsvTrade[]) {
  const days = { ...store.days }; let imported = 0;
  for (const {date, trade} of rows) {
    const day = days[date] || emptyJournalDay();
    if (day.isSample) throw Error("Clear sample data before importing trades for that date.");
    if (day.rows.some(row => row.id === trade.id)) continue;
    days[date] = { ...day, rows: [...day.rows, trade] }; imported++;
  }
  return { store: { ...store, days }, imported };
}
