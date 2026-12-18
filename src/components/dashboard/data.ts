export type Range = "7" | "30" | "90" | "180" | "365" | "730" | "1825";
export const ranges: { value: Range; label: string }[] = [
  { value: "7", label: "Last 7 Days" },
  { value: "30", label: "Last 30 Days" },
  { value: "90", label: "Last 90 Days" },
  { value: "180", label: "Last 180 Days" },
  { value: "365", label: "Last 1 Year" },
  { value: "730", label: "Last 2 Years" },
  { value: "1825", label: "Last 5 Years" },
];

export const equity = [
  { d: "21 Nov", v: 5000 }, { d: "", v: 4985 }, { d: "", v: 4996 }, { d: "22 Nov", v: 5010 },
  { d: "", v: 5052 }, { d: "", v: 5021 }, { d: "23 Nov", v: 5030 }, { d: "", v: 4998 },
  { d: "", v: 4960 }, { d: "24 Nov", v: 4925 }, { d: "", v: 4940 }, { d: "", v: 4905 },
  { d: "25 Nov", v: 4890 }, { d: "", v: 4850 }, { d: "", v: 4842 }, { d: "26 Nov", v: 4830 },
  { d: "", v: 4805 }, { d: "", v: 4790 }, { d: "27 Nov", v: 4757.5 },
];

export const trades = [
  { id: 92, date: "27 Nov, 02:22 PM", symbol: "XAUUSD", type: "Sell", entry: "2,657.40", exit: "2,671.00", qty: "0.10", pnl: -162.01, reason: "SL Hit" },
  { id: 91, date: "27 Nov, 11:40 AM", symbol: "NIFTY", type: "Buy", entry: "24,206.00", exit: "24,240.50", qty: "1", pnl: 34.5, reason: "Pullback Entry" },
  { id: 90, date: "26 Nov, 03:15 PM", symbol: "BTCUSD", type: "Sell", entry: "37,812.50", exit: "37,790.00", qty: "0.01", pnl: 22.5, reason: "Level Rejection" },
  { id: 89, date: "26 Nov, 10:05 AM", symbol: "XAUUSD", type: "Buy", entry: "2,663.10", exit: "2,657.90", qty: "0.10", pnl: -52.0, reason: "News Volatility" },
  { id: 88, date: "25 Nov, 01:18 PM", symbol: "NIFTY", type: "Buy", entry: "24,180.00", exit: "24,221.40", qty: "1", pnl: 41.4, reason: "Trend Continuation" },
];

export const news = [
  { title: "Markets end higher for third straight session", sub: "Nifty closes above 25,700; Sensex gains 312 points.", ago: "2h ago", kind: "market" },
  { title: "Fed signals cautious approach on rates", sub: "Markets react positively to dovish tone.", ago: "3h ago", kind: "fed" },
  { title: "IT stocks lead market rally", sub: "Nifty IT index rises 1.8% today.", ago: "4h ago", kind: "rally" },
] as const;

export type Priority = "High" | "Medium" | "Low";
export const initialTasks: { id: number; title: string; priority: Priority; done: boolean }[] = [
  { id: 1, title: "Review trading performance", priority: "High", done: true },
  { id: 2, title: "Complete journal entries", priority: "Medium", done: true },
  { id: 3, title: "Study trading psychology", priority: "Medium", done: false },
  { id: 4, title: "Backtest breakout strategy", priority: "High", done: true },
  { id: 5, title: "Update risk rules", priority: "Low", done: true },
  { id: 6, title: "Watch NIFTY options tutorial", priority: "Low", done: false },
  { id: 7, title: "Plan next week's watchlist", priority: "Medium", done: false },
];

export const notifications = [
  { id: 1, title: "SL hit on XAUUSD", sub: "Trade #92 closed at −162.01", ago: "12m ago" },
  { id: 2, title: "New tutorial available", sub: "Mastering risk-to-reward", ago: "1h ago" },
  { id: 3, title: "Weekly report ready", sub: "Your 21–27 Nov summary", ago: "5h ago" },
];
