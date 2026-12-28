import { useMemo } from "react";
import { journalInsights, type InsightGroup } from "@/lib/journal-insights";
import { useJournalReport } from "@/lib/journal-report";

export function JournalInsights() {
  const report = useJournalReport();
  const insights = useMemo(()=>journalInsights(report.entries, report.source), [report.entries, report.source]);
  const money = (n: number) => new Intl.NumberFormat("en-IN", { style:"currency", currency:report.currency || "USD", maximumFractionDigits:2 }).format(n);
  const best = (groups: InsightGroup[]) => groups.find(g=>g.net > 0);
  const describe = (g?: InsightGroup) => g
    ? `${g.label} · ${money(g.net)} · ${g.count} trades${g.sufficient ? "" : " · small sample"}`
    : "No positive recorded result.";
  const highlights: [string, InsightGroup[]][] = [
    ["Most profitable QTY", insights.quantities],
    ["Most profitable session", insights.sessions],
    ["Most profitable hour range", insights.hours],
    ["Most profitable strategy", insights.patterns],
  ];
  return <ul className="mt-2 space-y-1.5 text-sm">
    {highlights.map(([label, groups])=><li key={label} className="flex flex-wrap gap-x-2">
      <span className="font-medium">{label}</span><span className="text-muted-foreground">{describe(best(groups))}</span>
    </li>)}
  </ul>;
}
