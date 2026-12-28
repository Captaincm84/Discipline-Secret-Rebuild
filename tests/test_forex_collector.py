import csv
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

from tools.forex_collector import backfill, collect_once, coverage, export_csv, normalize_rates, open_store, resolve_symbol


def rates():
    return [{"time": 1000 + i * 3600, "open": 10, "high": 12, "low": 9,
             "close": 11, "tick_volume": 5} for i in range(25)]


class FakeMt5:
    TIMEFRAME_H1 = 1
    stopped = False

    def initialize(self, *args, timeout=5000):
        return True

    def account_info(self):
        return SimpleNamespace(server="Broker-A")

    def symbol_info(self, symbol):
        return SimpleNamespace(name=symbol, visible=True)

    def last_error(self):
        return (-1, "Unavailable")

    def copy_rates_from_pos(self, symbol, frame, pos, count):
        return rates() if symbol == "EURUSD" else None

    def shutdown(self):
        self.stopped = True


class ForexCollectorTest(unittest.TestCase):
    def test_backfill_chunks_deduplicates_and_excludes_open_candles(self):
        now = datetime(2026, 12, 26, tzinfo=timezone.utc)

        class HistoryMt5(FakeMt5):
            calls = 0

            def copy_rates_range(self, symbol, frame, start, end):
                self.calls += 1
                rows = []
                stamp = start
                while stamp <= end:
                    rows.append({"time": int(stamp.timestamp()), "open": 10, "high": 12,
                                 "low": 9, "close": 11, "tick_volume": 5})
                    stamp += timedelta(hours=1)
                return rows

        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as folder:
            db = open_store(Path(folder) / "forex.sqlite")
            try:
                mt5 = HistoryMt5()
                for _ in range(2):
                    result = backfill(db, mt5, ["EURUSD"], ["1h"], 3, 1, now)
                    self.assertEqual(result[0]["count"], 72)
                self.assertEqual(mt5.calls, 6)
                self.assertEqual(db.execute("SELECT COUNT(*) FROM forex_candles").fetchone()[0], 72)
                report = coverage(db)
                self.assertEqual(report[0]["count"], 72)
                self.assertLess(report[0]["first"], report[0]["last"])
                self.assertTrue(mt5.stopped)
            finally:
                db.close()

    def test_failed_backfill_keeps_existing_series(self):
        class FailedHistory(FakeMt5):
            def copy_rates_range(self, symbol, frame, start, end):
                return None

        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as folder:
            db = open_store(Path(folder) / "forex.sqlite")
            try:
                collect_once(db, FakeMt5(), ["EURUSD"], ["1h"], 100, 100000000)
                result = backfill(db, FailedHistory(), ["EURUSD"], ["1h"], 3, 1)
                self.assertIn("error", result[0])
                self.assertEqual(db.execute("SELECT COUNT(*) FROM forex_candles").fetchone()[0], 25)
                self.assertEqual(db.execute("SELECT source FROM forex_series").fetchone()[0], "Broker-A")
            finally:
                db.close()

    def test_broker_suffix_and_ambiguity(self):
        class Broker:
            names = ["EURUSDm"]

            def symbol_info(self, symbol):
                return None

            def symbols_get(self, group):
                return [SimpleNamespace(name=name, visible=True) for name in self.names]

        broker = Broker()
        self.assertEqual(resolve_symbol(broker, "EURUSD"), "EURUSDm")
        broker.names = ["EURUSDm", "EURUSDpro"]
        with self.assertRaises(ValueError):
            resolve_symbol(broker, "EURUSD")

    def test_closed_validation_and_deduplication(self):
        rows = normalize_rates(rates() + rates()[:1], 100000000, 3600000)
        self.assertEqual(len(rows), 25)
        self.assertEqual(len(normalize_rates(rates(), 4600000, 3600000)), 1)
        bad = rates()
        bad[0]["low"] = -1
        with self.assertRaises(ValueError):
            normalize_rates(bad, 100000000, 3600000)

    def test_collection_is_idempotent_and_exports_scanner_csv(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as folder:
            db = open_store(Path(folder) / "forex.sqlite")
            mt5 = FakeMt5()
            try:
                for _ in range(2):
                    result = collect_once(db, mt5, ["EURUSD", "MISSING"], ["1h"], 100, 100000000)
                self.assertTrue(mt5.stopped)
                self.assertIn("error", result[1])
                self.assertEqual(db.execute("SELECT COUNT(*) FROM forex_candles").fetchone()[0], 25)
                output = Path(folder) / "forex.csv"
                export_csv(db, "1h", output, ["EURUSD"])
                with output.open(encoding="utf-8", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                self.assertEqual(len(rows), 25)
                self.assertEqual(rows[0]["symbol"], "EURUSD")
            finally:
                db.close()

    def test_broker_sources_do_not_mix_in_exports(self):
        class OtherBroker(FakeMt5):
            def account_info(self):
                return SimpleNamespace(server="Broker-B")

            def copy_rates_from_pos(self, symbol, frame, pos, count):
                return [{**r, "open": 20, "high": 22, "low": 19, "close": 21} for r in rates()]

        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as folder:
            db = open_store(Path(folder) / "forex.sqlite")
            try:
                collect_once(db, FakeMt5(), ["EURUSD"], ["1h"], 100, 100000000)
                collect_once(db, OtherBroker(), ["EURUSD"], ["1h"], 100, 100000000)
                output = Path(folder) / "export.csv"
                export_csv(db, "1h", output, ["EURUSD"])
                with output.open(encoding="utf-8", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                self.assertEqual(len(rows), 25)
                self.assertEqual({float(r["close"]) for r in rows}, {21})
                self.assertEqual(db.execute("SELECT COUNT(DISTINCT source) FROM forex_candles").fetchone()[0], 2)
            finally:
                db.close()


if __name__ == "__main__":
    unittest.main()
