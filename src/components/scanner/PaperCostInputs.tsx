export type PaperCostFields={fee:string;slippage:string};
export const initialPaperCostFields:PaperCostFields={fee:"0",slippage:"0"};
export function paperCostsFromFields(fields:PaperCostFields) {
  const feeBps=fields.fee.trim()?Number(fields.fee):NaN, slippageBps=fields.slippage.trim()?Number(fields.slippage):NaN;
  if (![feeBps,slippageBps].every(n=>Number.isFinite(n)&&n>=0&&n<1000)) throw Error("Costs must be between 0 and 999 bps.");
  return {feeBps,slippageBps};
}
export function PaperCostInputs({value,onChange}:{value:PaperCostFields;onChange:(value:PaperCostFields)=>void}) {
  return <div className="grid gap-2 sm:grid-cols-2">
    {([["fee","Fee per fill (bps)"],["slippage","Adverse slippage (bps)"]] as const).map(([key,label])=><label className="text-sm" key={key}>{label}
      <input className="block w-full rounded-md border border-border bg-background px-3 py-2" type="number" min="0" max="999" step="any" value={value[key]} onChange={e=>onChange({...value,[key]:e.target.value})}/>
    </label>)}
  </div>;
}
