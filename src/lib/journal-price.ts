/** Display precision only: retain the original value for calculations and editing. */
export function formatJournalPrice(value:string|number|null|undefined):string {
  if(value===null||value===undefined||String(value).trim()==="")return "";
  const number=Number(value);
  return Number.isFinite(number)?number.toFixed(2):String(value);
}
