export function relativeStrengthIndex(closes: number[], period = 14): Array<number | null> {
  if (!Number.isInteger(period) || period < 2 || closes.some(value => !Number.isFinite(value) || value <= 0)) {
    throw Error("RSI needs positive prices and a whole period of at least 2.");
  }
  const result: Array<number | null> = Array(closes.length).fill(null);
  if (closes.length <= period) return result;
  let gains = 0, losses = 0;
  for (let index = 1; index <= period; index++) {
    const change = closes[index] - closes[index - 1];
    if (change >= 0) gains += change; else losses -= change;
  }
  let averageGain = gains / period, averageLoss = losses / period;
  const value = () => averageLoss === 0 ? (averageGain === 0 ? 50 : 100) : 100 - 100 / (1 + averageGain / averageLoss);
  result[period] = value();
  for (let index = period + 1; index < closes.length; index++) {
    const change = closes[index] - closes[index - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
    result[index] = value();
  }
  return result;
}

export function stochasticRsi(closes: number[], rsiPeriod = 14, stochPeriod = 14, smoothK = 3, smoothD = 3) {
  for (const period of [stochPeriod, smoothK, smoothD]) {
    if (!Number.isInteger(period) || period < 1) throw Error("Stochastic RSI periods must be positive whole numbers.");
  }
  const rsi = relativeStrengthIndex(closes, rsiPeriod);
  const raw: Array<number | null> = Array(closes.length).fill(null);
  for (let index = rsiPeriod + stochPeriod - 1; index < closes.length; index++) {
    const window = rsi.slice(index - stochPeriod + 1, index + 1);
    if (window.some(value => value === null)) continue;
    const values = window as number[];
    const low = Math.min(...values), high = Math.max(...values);
    raw[index] = high === low ? 50 : ((rsi[index]! - low) / (high - low)) * 100;
  }
  const average = (series: Array<number | null>, end: number, length: number) => {
    const window = series.slice(end - length + 1, end + 1);
    return window.length === length && window.every(value => value !== null)
      ? (window as number[]).reduce((sum, value) => sum + value, 0) / length
      : null;
  };
  const k = raw.map((_, index) => average(raw, index, smoothK));
  const d = raw.map((_, index) => average(k, index, smoothD));
  return { rsi, k, d };
}
