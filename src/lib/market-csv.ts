export function parseMarketRows(input:string):string[][] {
  let text=input.replace(/^\uFEFF/,"").trim();
  if (!text) return [];
  let separator="";
  const directive=/^sep=([,;\t])\r?\n/i.exec(text);
  if (directive) {separator=directive[1];text=text.slice(directive[0].length);}
  const first=text.split(/\r?\n/,1)[0] || "";
  if (!separator) {
    // Count delimiters outside quoted cells.
    const counts:Record<string,number>={",":0,";":0,"\t":0};
    let quoted=false;
    for (let i=0;i<first.length;i++) {
      if (first[i]==='"') {if (quoted && first[i+1]==='"') i++; else quoted=!quoted;}
      else if (!quoted && first[i] in counts) counts[first[i]]++;
    }
    separator=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
  }
  const rows:string[][]=[]; let row:string[]=[], cell="", quoted=false;
  for (let i=0;i<text.length;i++) {
    const ch=text[i];
    if (ch==='"') {
      if (quoted && text[i+1]==='"') {cell+='"';i++;}
      else quoted=!quoted;
    } else if (!quoted && ch===separator) {row.push(cell.trim());cell="";}
    else if (!quoted && (ch==="\n" || ch==="\r")) {
      if (ch==="\r" && text[i+1]==="\n") i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
      row=[];cell="";
      if (rows.length>100001) throw Error("Provide at most 100,000 candle rows.");
    } else cell+=ch;
  }
  if (quoted) throw Error("CSV has an unclosed quote.");
  row.push(cell.trim());if (row.some(Boolean)) rows.push(row);
  // Some spreadsheet exports quote the entire comma-separated line.
  if (rows[0]?.length===1 && rows[0][0].toLowerCase().replace(/\s/g,"")==="symbol,time,open,high,low,close,volume")
    return rows.map(r=>r.length===1?r[0].split(",").map(v=>v.trim()):r);
  return rows;
}

export async function readMarketCsvFile(file:File) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (bytes[0]===0xff && bytes[1]===0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0]===0xfe && bytes[1]===0xff) return new TextDecoder("utf-16be").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes);
}
