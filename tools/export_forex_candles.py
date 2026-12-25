"""Export closed Forex candles from an existing MT5 terminal to scanner CSV."""
import argparse
import csv
from datetime import datetime, timezone


def candle_rows(symbol, rates):
    return [(symbol, datetime.fromtimestamp(int(r['time']), timezone.utc).isoformat(),
             r['open'], r['high'], r['low'], r['close'], r['tick_volume']) for r in rates]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--symbols', nargs='+', default=['EURUSD', 'GBPUSD', 'USDJPY'])
    parser.add_argument('--timeframe', choices=['15m', '1h', '4h', '1d'], default='1h')
    parser.add_argument('--count', type=int, default=100)
    parser.add_argument('--output', default='forex-candles.csv')
    args = parser.parse_args()
    if not 21 <= args.count <= 10000:
        parser.error('--count must be between 21 and 10000')
    try:
        import MetaTrader5 as mt5
    except ImportError:
        raise SystemExit('The MetaTrader5 Python package is required on Windows.')
    if not mt5.initialize():
        raise SystemExit(f'MT5 terminal unavailable: {mt5.last_error()}')
    try:
        timeframe = {'15m': mt5.TIMEFRAME_M15, '1h': mt5.TIMEFRAME_H1,
                     '4h': mt5.TIMEFRAME_H4, '1d': mt5.TIMEFRAME_D1}[args.timeframe]
        rows = []
        for symbol in args.symbols:
            rates = mt5.copy_rates_from_pos(symbol, timeframe, 1, args.count)
            if rates is None or len(rates) < 21:
                raise SystemExit(f'Not enough candles for {symbol}. Check the symbol name in your terminal.')
            rows.extend(candle_rows(symbol, rates))
        with open(args.output, 'w', newline='', encoding='utf-8') as stream:
            writer = csv.writer(stream)
            writer.writerow(['symbol', 'time', 'open', 'high', 'low', 'close', 'volume'])
            writer.writerows(rows)
        print(f'Exported {len(rows)} closed candles to {args.output}. Volume is tick volume.')
    finally:
        mt5.shutdown()


if __name__ == '__main__':
    main()
