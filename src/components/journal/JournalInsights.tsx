import { useMemo } from "react";
import { journalInsights, type InsightGroup } from "@/lib/journal-insights";
import { useJournalReport } from "@/lib/journal-report";

export function JournalInsights() {
  const report = useJournalReport();
  const insights = useMemo(()=>journalInsights(report.entries, report.source), [report.entries, report.source]);
  const money = (n: number) => new Intl.NumberFormat("en-IN", { style:"currency", currency:report.currency || "USD", maximumFractionDigits:2 }).format(n);
  const consistent = (g: InsightGroup) => g.sufficient && g.net > 0 && g.winningDays / g.days >= .6;
  const best = (groups: InsightGroup[]) => groups.find(g=>g.sufficient && g.net > 0);
  const strongest = (groups: InsightGroup[]) => groups.filter(consistent).sort((a,b)=>
    b.winningDays/b.days - a.winningDays/a.days || b.days-a.days || b.net-a.net)[0];
  const describe = (g?: InsightGroup) => g ? `${g.label} · ${money(g.net)} across ${g.count} trades and ${g.days} days` : "Insufficient evidence of a positive pattern.";
  const groupTable = (groups: InsightGroup[]) => groups.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs">
    <thead className="text-muted-foreground"><tr><th className="py-2">Group</th><th>Trades</th><th>Net P&L</th><th>Profitable days</th><th>Evidence</th></tr></thead>
    <tbody>{groups.map(g=><tr key={g.label} className="border-t border-border"><td className="py-2 pr-3">{g.label}</td><td>{g.count}</td><td className={g.net<0?"text-loss":g.net>0?"text-profit":""}>{money(g.net)}</td><td>{g.winningDays}/{g.days}</td><td>{g.sufficient ? "Observed" : "Small sample"}</td></tr>)}</tbody>
  </table></div> : <p className="text-xs text-muted-foreground">No recorded values available.</p>;
  const bySymbol = new Map<string, InsightGroup[]>();
  for (const group of insights.quantities) {
    const symbol = group.label.split(" · ")[0];
    bySymbol.set(symbol, [...(bySymbol.get(symbol) || []), group]);
  }
  const comparisons = [...bySymbol].flatMap(([symbol, groups]) => {
    const eligible = groups.filter(g=>g.sufficient).sort((a,b)=>Number(a.label.split(" · ")[1])-Number(b.label.split(" · ")[1]));
    if (eligible.length < 2) return [];
    const low = eligible[0], high = eligible[eligible.length-1];
    return [`${symbol}: smaller quantity ${low.label.split(" · ")[1]} averaged ${money(low.average)} per trade; larger ${high.label.split(" · ")[1]} averaged ${money(high.average)}.`];
  });
  return <section className="mt-4 space-y-4 rounded-lg border border-border bg-background p-4">
    <div><h3 className="font-semibold">Journal performance insights</h3><p className="mt-1 text-xs text-muted-foreground">Based on {insights.count} recorded closed trades. Sample entries are excluded. Time ranges use the journal's local clock.</p></div>
    <div className="grid gap-3 md:grid-cols-2">
      {[
        ["Highest-profit session", describe(best(insights.sessions))],
        ["Most profitable hour", describe(best(insights.hours))],
        ["Consistent session", describe(strongest(insights.sessions))],
        ["Recurring profitable setup", describe(strongest(insights.patterns))],
        ["Highest-profit quantity", describe(best(insights.quantities))],
        ["Most consistent quantity", describe(strongest(insights.quantities))],
      ].map(([title, text])=><article key={title} className="rounded-md border border-border p-3"><h4 className="text-sm font-semibold">{title}</h4><p className="mt-1 text-xs text-muted-foreground">{text}</p></article>)}
    </div>
    {comparisons.length>0 && <div><h4 className="text-sm font-semibold">Quantity comparison</h4><ul className="mt-1 list-disc space-y-1 pl-5 text-xs">{comparisons.map(c=><li key={c}>{c}</li>)}</ul></div>}
    {(best(insights.sessions) || best(insights.hours) || strongest(insights.patterns)) && <div>
      <h4 className="text-sm font-semibold">What to review</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        {best(insights.sessions) && <li>Review the entries from {best(insights.sessions)!.label} and compare their setups with other sessions.</li>}
        {best(insights.hours) && <li>Compare the conditions recorded during {best(insights.hours)!.label} with less profitable hours.</li>}
        {strongest(insights.patterns) && <li>Inspect the {strongest(insights.patterns)!.label} trades across profitable and losing days before relying on the pattern.</li>}
      </ul>
    </div>}
    {([["Sessions",insights.sessions],["Local hours",insights.hours],["Quantity by symbol",insights.quantities],["Recorded setups",insights.patterns]] as const).map(([title,groups])=><details key={title} className="rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">{title}</summary>{groupTable(groups)}</details>)}
    <p className="text-xs text-muted-foreground">Highlights require at least 5 trades over 3 days. Consistency means positive net P&L and at least 60% profitable days. Review the underlying trades before changing a routine. Quantity comparisons use the same symbol; market conditions and risk can differ.</p>
  </section>;
}
