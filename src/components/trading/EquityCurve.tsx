export function EquityCurve({points}: {points:{time:string;equity:number}[]}) {
  if (points.length<2) return null;
  const min=Math.min(...points.map(p=>p.equity)), max=Math.max(...points.map(p=>p.equity));
  const span=max-min || Math.max(1,max*0.01);
  const y=(v:number)=>190-(v-min)/span*160;
  const path=points.map((p,i)=>`${i===0 ? "M" : "L"}${(12+i/(points.length-1)*620).toFixed(2)},${y(p.equity).toFixed(2)}`).join(" ");
  return <div className="space-y-2"><h3 className="text-sm font-medium">Equity Curve</h3>
    <svg viewBox="0 0 740 210" className="w-full" role="img" aria-label="Simulated equity over time">
      {[0,0.5,1].map(f=>{const value=min+span*f;return <g key={f}><line x1="12" x2="632" y1={y(value)} y2={y(value)} stroke="currentColor" opacity="0.15"/><text x="640" y={y(value)+4} fontSize="11" fill="currentColor">{value.toLocaleString(undefined,{maximumFractionDigits:2})}</text></g>;})}
      <path d={path} fill="none" stroke="#20b887" strokeWidth="2.5" strokeLinejoin="round"/>
    </svg>
    <p className="text-xs text-muted-foreground">{new Date(points[0].time).toLocaleString()} – {new Date(points[points.length-1].time).toLocaleString()} · Quote currency</p>
  </div>;
}
