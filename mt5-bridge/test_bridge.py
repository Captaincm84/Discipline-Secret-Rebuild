import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

import bridge


class HistoryWindowTest(unittest.TestCase):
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
