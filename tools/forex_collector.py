"""Collect closed MT5 Forex candles into local SQLite and scanner CSV files."""

import argparse
import csv
import json
import math
import os
import sqlite3
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

FRAMES = {"15m": ("TIMEFRAME_M15", 900000), "1h": ("TIMEFRAME_H1", 3600000),
          "4h": ("TIMEFRAME_H4", 14400000), "1d": ("TIMEFRAME_D1", 86400000)}


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def normalize_rates(rates, now_ms, duration):
    rows = []
    for rate in rates:
        stamp = int(rate["time"]) * 1000
        o, h, low, close, volume = (float(rate[k]) for k in ("open", "high", "low", "close", "tick_volume"))
        if stamp <= 0 or stamp + duration > now_ms:
            continue
        if not all(math.isfinite(n) for n in (o, h, low, close, volume)) or low <= 0 or volume < 0 or h < max(o, close) or low > min(o, close):
            raise ValueError("Invalid candle values.")
        rows.append((stamp, o, h, low, close, volume))
    return sorted({r[0]: r for r in rows}.values())


def open_store(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=15)
    db.executescript("""
      CREATE TABLE IF NOT EXISTS candles (
        symbol TEXT NOT NULL, interval TEXT NOT NULL, open_time INTEGER NOT NULL,
        open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL,
        volume REAL NOT NULL, PRIMARY KEY(symbol,interval,open_time));
      CREATE TABLE IF NOT EXISTS collection_runs (
        id INTEGER PRIMARY KEY, finished_at TEXT NOT NULL, symbol TEXT NOT NULL,
        interval TEXT NOT NULL, rows_written INTEGER NOT NULL, error TEXT);
      CREATE TABLE IF NOT EXISTS forex_candles (
        source TEXT NOT NULL, broker_symbol TEXT NOT NULL, interval TEXT NOT NULL, open_time INTEGER NOT NULL,
        open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume REAL NOT NULL,
        PRIMARY KEY(source,broker_symbol,interval,open_time));
      CREATE TABLE IF NOT EXISTS forex_series (
        symbol TEXT NOT NULL, interval TEXT NOT NULL, source TEXT NOT NULL, broker_symbol TEXT NOT NULL,
        PRIMARY KEY(symbol,interval));
    """)
    return db


def resolve_symbol(mt5, requested):
    """Prefer an exact broker symbol, otherwise accept a unique suffix variant."""
    info = mt5.symbol_info(requested)
    if info is None:
        matches = [s for s in (mt5.symbols_get(group=f"*{requested}*") or [])
                   if s.name.startswith(requested)]
        if len(matches) != 1:
            raise ValueError(f"Symbol {requested} unavailable or ambiguous; specify its exact broker name.")
        info = matches[0]
    if not info.visible and not mt5.symbol_select(info.name, True):
        raise ValueError(f"Could not select broker symbol {info.name}.")
    return info.name


def collect_once(db, mt5, symbols, frames, count, now_ms=None):
    now_ms = int(time.time() * 1000) if now_ms is None else now_ms
    results = []
    if not mt5.initialize(timeout=5000):
        raise RuntimeError(f"MT5 terminal unavailable: {mt5.last_error()}")
    try:
        account = mt5.account_info()
        if account is None or not account.server:
            raise RuntimeError("MT5 broker source unavailable.")
        source = account.server
        for symbol in symbols:
            for frame in frames:
                try:
                    attr, duration = FRAMES[frame]
                    broker_symbol = resolve_symbol(mt5, symbol)
                    rates = mt5.copy_rates_from_pos(broker_symbol, getattr(mt5, attr), 1, count)
                    if rates is None:
                        raise ValueError(f"Rates unavailable for {broker_symbol}: {mt5.last_error()}")
                    rows = normalize_rates(rates, now_ms, duration)
                    if len(rows) < 21:
                        raise ValueError("Fewer than 21 closed candles available.")
                    with db:
                        db.executemany("""INSERT INTO forex_candles VALUES (?,?,?,?,?,?,?,?,?)
                          ON CONFLICT(source,broker_symbol,interval,open_time) DO UPDATE SET
                          open=excluded.open,high=excluded.high,low=excluded.low,
                          close=excluded.close,volume=excluded.volume""",
                          [(source, broker_symbol, frame, *row) for row in rows])
                        db.execute("""INSERT INTO forex_series VALUES (?,?,?,?)
                          ON CONFLICT(symbol,interval) DO UPDATE SET
                          source=excluded.source,broker_symbol=excluded.broker_symbol""",
                          (symbol, frame, source, broker_symbol))
                        db.execute("INSERT INTO collection_runs VALUES (NULL,?,?,?,?,?)", (utc_now(), symbol, frame, len(rows), None))
                    results.append({"symbol": symbol, "brokerSymbol": broker_symbol, "frame": frame, "count": len(rows)})
                except (ValueError, TypeError, KeyError, AttributeError) as error:
                    with db:
                        db.execute("INSERT INTO collection_runs VALUES (NULL,?,?,?,?,?)", (utc_now(), symbol, frame, 0, str(error)))
                    results.append({"symbol": symbol, "frame": frame, "error": str(error)})
    finally:
        mt5.shutdown()
    return results


def export_csv(db, frame, output, symbols):
    """Replace only the explicitly selected generated CSV path."""
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", newline="", encoding="utf-8", dir=output.parent, delete=False) as stream:
            temp = Path(stream.name)
            writer = csv.writer(stream)
            writer.writerow(["symbol", "time", "open", "high", "low", "close", "volume"])
            for symbol in symbols:
                rows = db.execute("""SELECT c.open_time,c.open,c.high,c.low,c.close,c.volume
                  FROM forex_candles c JOIN forex_series s
                    ON c.source=s.source AND c.broker_symbol=s.broker_symbol AND c.interval=s.interval
                  WHERE s.symbol=? AND s.interval=? ORDER BY c.open_time""", (symbol, frame))
                for stamp, *values in rows:
                    writer.writerow([symbol, datetime.fromtimestamp(stamp / 1000, timezone.utc).isoformat(), *values])
        os.replace(temp, output)
    finally:
        if temp and temp.exists():
            temp.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["once", "run", "status", "export"])
    parser.add_argument("--db", default=".market-data/forex.sqlite")
    parser.add_argument("--symbols", nargs="+", default=["EURUSD", "GBPUSD", "USDJPY"])
    parser.add_argument("--frames", nargs="+", choices=list(FRAMES), default=list(FRAMES))
    parser.add_argument("--count", type=int, default=100)
    parser.add_argument("--every", type=int, default=300)
    parser.add_argument("--output-dir", default=".market-data/forex")
    args = parser.parse_args()
    if not 21 <= args.count <= 10000 or args.every < 60:
        parser.error("Use count 21–10000 and every at least 60 seconds.")
    db = open_store(args.db)
    try:
        if args.command == "status":
            print(json.dumps(db.execute("""SELECT s.symbol,s.interval,COUNT(*),MAX(c.open_time)
              FROM forex_series s JOIN forex_candles c ON c.source=s.source
              AND c.broker_symbol=s.broker_symbol AND c.interval=s.interval
              GROUP BY s.symbol,s.interval""").fetchall(), indent=2))
            print(json.dumps(db.execute("SELECT * FROM collection_runs ORDER BY id DESC LIMIT 20").fetchall(), indent=2))
            return
        if args.command == "export":
            for frame in args.frames:
                export_csv(db, frame, Path(args.output_dir) / f"forex-{frame}.csv", args.symbols)
            return
        try:
            import MetaTrader5 as mt5
        except ImportError:
            raise SystemExit("Install the MetaTrader5 Python package on Windows before collecting.")
        while True:
            try:
                results = collect_once(db, mt5, args.symbols, args.frames, args.count)
                for frame in args.frames:
                    if not any(r.get("error") for r in results if r["frame"] == frame):
                        export_csv(db, frame, Path(args.output_dir) / f"forex-{frame}.csv", args.symbols)
                print(json.dumps({"time": utc_now(), "results": results}), flush=True)
                if args.command == "once":
                    if any("error" in r for r in results):
                        raise SystemExit(1)
                    break
            except RuntimeError as error:
                print(str(error), flush=True)
                if args.command == "once":
                    raise SystemExit(1)
            time.sleep(args.every)
    except KeyboardInterrupt:
        print("Collector stopped.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
