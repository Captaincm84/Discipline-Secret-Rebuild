import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

import bridge


class HistoryWindowTest(unittest.TestCase):
    def test_clock_offset_requires_multiple_fresh_quotes(self):
        fake = SimpleNamespace(symbols_get=lambda:[SimpleNamespace(name=s,visible=True) for s in ("A","B","C")],symbol_info_tick=lambda name:SimpleNamespace(time=17201))
        with patch("bridge.time.time",return_value=10000):
            self.assertEqual(bridge.detect_clock_offset(fake),7200)
        fake.symbols_get=lambda:[SimpleNamespace(name="A",visible=True)]
        with patch("bridge.time.time",return_value=10000):
            self.assertIsNone(bridge.detect_clock_offset(fake))

    def test_final_deal_levels_take_precedence_over_opening_order(self):
        mt5 = SimpleNamespace(DEAL_ENTRY_IN=0, DEAL_ENTRY_OUT=1, DEAL_ENTRY_OUT_BY=3,
                              DEAL_ENTRY_INOUT=2, DEAL_TYPE_BUY=0, DEAL_TYPE_SELL=1,
                              DEAL_REASON_SL=4, DEAL_REASON_TP=5)
        opened = SimpleNamespace(ticket=1, order=11, position_id=7, entry=0, type=0,
                                 volume=1, price=100, time=1000, symbol="TEST", sl=90, tp=120)
        closed = SimpleNamespace(ticket=2, order=12, position_id=7, entry=1, type=1,
                                 volume=1, price=96, time=1100, symbol="TEST", reason=4, sl=97, tp=125)
        rows = bridge.closed_position_rows(mt5, (opened, closed), set(),
                                          SimpleNamespace(login=1, server="test"), {})
        self.assertEqual(rows[0]["stop_loss"], 97)
        self.assertEqual(rows[0]["take_profit"], 125)
        self.assertEqual(rows[0]["exit_type"], "Stop Loss Hit")

    def test_recent_trade_on_a_broker_clock_ahead_of_utc(self):
        now = datetime(2026, 12, 21, 4, 24, tzinfo=timezone.utc)
        # A trade closed two minutes ago on a broker using UTC+2.
        closed = int((now + timedelta(hours=2, minutes=-2)).timestamp())
        opened = closed - 600
        mt5 = Mock()
        mt5.DEAL_ENTRY_IN, mt5.DEAL_ENTRY_OUT = 0, 1
        mt5.DEAL_ENTRY_INOUT, mt5.DEAL_ENTRY_OUT_BY = 2, 3
        mt5.DEAL_TYPE_BUY, mt5.DEAL_TYPE_SELL = 0, 1
        mt5.DEAL_REASON_SL, mt5.DEAL_REASON_TP = 4, 5
        account = SimpleNamespace(login=123, server="TestBroker", balance=1000, currency="USD")
        mt5.account_info.return_value = account
        mt5.positions_get.return_value = ()

        def deal(ticket, entry, timestamp, price, profit):
            return SimpleNamespace(
                ticket=ticket, entry=entry, position_id=1, time=timestamp,
                time_msc=timestamp * 1000, volume=0.1, type=0, price=price,
                commission=0, fee=0, swap=0, profit=profit, order=ticket,
                reason=0, symbol="TEST",
            )

        deals = (deal(1, 0, opened, 100, 0), deal(2, 1, closed, 101, 1))

        def history(start, end):
            return tuple(d for d in deals if start.timestamp() <= d.time <= end.timestamp())

        mt5.history_deals_get.side_effect = history
        mt5.history_orders_get.return_value = ()
        session = {"user": {"id": "test-user"}}
        with (
            patch.object(bridge, "datetime", wraps=datetime) as clock,
            patch.object(bridge, "refresh_session", return_value=session),
            patch.object(bridge, "request_json") as request_json,
        ):
            clock.now.return_value = now
            _, count = bridge.sync_once(mt5, {}, session, 90, True)

        self.assertEqual(count, 1)
        expected_start = now - timedelta(days=90)
        expected_end = now + timedelta(days=1)
        mt5.history_deals_get.assert_called_once_with(expected_start, expected_end)
        mt5.history_orders_get.assert_called_once_with(expected_start, expected_end)
        request_json.assert_not_called()


if __name__ == "__main__":
    unittest.main()
