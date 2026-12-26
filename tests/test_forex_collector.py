import csv
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from tools.forex_collector import collect_once, export_csv, normalize_rates, open_store, resolve_symbol


def rates():
    return [{"time": 1000 + i * 3600, "open": 10, "high": 12, "low": 9,
             "close": 11, "tick_volume": 5} for i in range(25)]


class FakeMt5:
    TIMEFRAME_H1 = 1
    stopped = False

    def initialize(self, timeout=5000):
        return True

    def symbol_info(self, symbol):
        return SimpleNamespace(name=symbol, visible=True)

    def last_error(self):
        return (-1, "Unavailable")

    def copy_rates_from_pos(self, symbol, frame, pos, count):
        return rates() if symbol == "EURUSD" else None

    def shutdown(self):
        self.stopped = True


class ForexCollectorTest(unittest.TestCase):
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
                self.assertEqual(db.execute("SELECT COUNT(*) FROM candles").fetchone()[0], 25)
                output = Path(folder) / "forex.csv"
                export_csv(db, "1h", output, ["EURUSD"])
                with output.open(encoding="utf-8", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                self.assertEqual(len(rows), 25)
                self.assertEqual(rows[0]["symbol"], "EURUSD")
            finally:
                db.close()


if __name__ == "__main__":
    unittest.main()
