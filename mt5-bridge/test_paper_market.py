import unittest
from types import SimpleNamespace
from unittest.mock import Mock

import bridge


class PaperMarketTests(unittest.TestCase):
    def setUp(self):
        bridge._paper_cache.clear()
        bridge._paper_symbols_cache.clear()

    def test_reads_only_available_symbols_and_closed_bars(self):
        mt5 = Mock()
        mt5.symbols_get.return_value = [SimpleNamespace(name="XAUUSD.m"), SimpleNamespace(name="EURUSD")]
        mt5.symbol_info_tick.return_value = SimpleNamespace(bid=2500, ask=2501, time=1700000000)
        mt5.copy_rates_from_pos.return_value = [
            {"time": 1699999000, "open": 2499, "high": 2502, "low": 2498, "close": 2500, "tick_volume": 12}]
        account = SimpleNamespace(login=1, server="test")
        result = bridge.read_paper_market(mt5, account)
        self.assertEqual(set(result), {"XAUUSD", "EURUSD"})
        self.assertEqual(result["XAUUSD"]["broker_symbol"], "XAUUSD.m")
        self.assertEqual(result["XAUUSD"]["candles"]["1h"][0], [1699999000, 2499, 2502, 2498, 2500, 12])
        self.assertTrue(all(call.args[2] == 1 for call in mt5.copy_rates_from_pos.call_args_list))
        count = mt5.copy_rates_from_pos.call_count
        bridge.read_paper_market(mt5, account)
        self.assertEqual(mt5.copy_rates_from_pos.call_count, count)

    def test_missing_market_data_does_not_break_sync(self):
        mt5 = Mock()
        mt5.symbols_get.side_effect = RuntimeError("unavailable")
        self.assertEqual(bridge.read_paper_market(mt5, SimpleNamespace(login=1, server="test")), {})


if __name__ == "__main__":
    unittest.main()
