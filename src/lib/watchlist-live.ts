export type WatchMarket="India"|"US Stocks"|"Forex"|"Crypto";
export type SymbolSuggestion={symbol:string;name:string};
const catalog:Record<WatchMarket,[string,string][]>= {
 India:[["RELIANCE.NS","Reliance Industries"],["SBIN.NS","State Bank of India"],["TCS.NS","Tata Consultancy Services"],["TATAMOTORS.NS","Tata Motors"],["HDFCBANK.NS","HDFC Bank"],["ICICIBANK.NS","ICICI Bank"],["INFY.NS","Infosys"],["ITC.NS","ITC"],["LT.NS","Larsen & Toubro"],["BHARTIARTL.NS","Bharti Airtel"],["AXISBANK.NS","Axis Bank"],["WIPRO.NS","Wipro"],["MARUTI.NS","Maruti Suzuki"],["SUNPHARMA.NS","Sun Pharma"],["BAJFINANCE.NS","Bajaj Finance"]],
 "US Stocks":[["AAPL","Apple"],["NVDA","NVIDIA"],["TSLA","Tesla"],["MSFT","Microsoft"],["AMZN","Amazon"],["GOOGL","Alphabet Google"],["META","Meta Platforms"],["AMD","Advanced Micro Devices"],["NFLX","Netflix"],["SPY","SPDR S&P 500 ETF"]],
 Forex:[["XAUUSD","Gold / US Dollar"],["XAGUSD","Silver / US Dollar"],["EURUSD","Euro / US Dollar"],["GBPUSD","Pound / US Dollar"],["USDJPY","US Dollar / Yen"],["AUDUSD","Australian Dollar / US Dollar"],["USDCAD","US Dollar / Canadian Dollar"],["USDCHF","US Dollar / Swiss Franc"],["NZDUSD","New Zealand Dollar / US Dollar"]],
 Crypto:[["BTCUSDT","Bitcoin"],["ETHUSDT","Ethereum"],["SOLUSDT","Solana"],["BNBUSDT","BNB"],["XRPUSDT","XRP"],["DOGEUSDT","Dogecoin"],["ADAUSDT","Cardano"],["AVAXUSDT","Avalanche"],["LINKUSDT","Chainlink"]]
};
export function localSymbolSuggestions(market:WatchMarket,query:string):SymbolSuggestion[]{return catalog[market].filter(([symbol,name])=>(symbol+" "+name).toLowerCase().includes(query.trim().toLowerCase())).map(([symbol,name])=>({symbol,name})).slice(0,8);}
export function parseCryptoTick(message:unknown,allowed:string[]){
 const payload=message as {data?:unknown};const d=(payload?.data||payload) as Record<string,unknown>;
 if(!d||typeof d.s!=="string"||!allowed.includes(d.s)||![d.c,d.p,d.P,d.v,d.E].every(x=>x!==null&&x!==undefined&&Number.isFinite(Number(x)))||Number(d.c)<=0||!Number.isFinite(new Date(Number(d.E)).getTime()))return null;
 return {symbol:d.s,market:"Crypto" as const,last:Number(d.c),change:Number(d.p),percent:Number(d.P),volume:Number(d.v),at:new Date(Number(d.E)).toISOString(),source:"Binance · live stream"};
}

export function formatWatchNumber(value?:number|null){return value===undefined||value===null||!Number.isFinite(value)?"—":value.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});}
export function formatWatchVolume(value?:number|null){return value===undefined||value===null||!Number.isFinite(value)?"—":Intl.NumberFormat("en",{notation:"compact",minimumFractionDigits:2,maximumFractionDigits:2}).format(value);}

export function formatWatchPrice(value:number|null|undefined,market:WatchMarket,symbol:string){
 if(market!=="Forex")return formatWatchNumber(value);
 if(value===null||value===undefined||!Number.isFinite(value))return "—";
 const digits=/^(XAU|XAG)/i.test(symbol)?2:/JPY/i.test(symbol)?3:5;
 return value.toLocaleString("en-IN",{minimumFractionDigits:digits,maximumFractionDigits:digits});
}
