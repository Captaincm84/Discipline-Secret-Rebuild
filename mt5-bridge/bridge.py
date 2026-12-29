"""Read closed trades from the local MetaTrader 5 terminal and sync them to Supabase."""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV_FILE = ROOT / ".env"
REDIRECT_URI = "http://127.0.0.1:8765/callback"
PAPER_SYMBOLS = ("XAUUSD", "XAGUSD", "EURUSD", "GBPUSD", "AAPL", "MSFT", "TSLA")
_paper_cache: dict[tuple, tuple[float, object]] = {}
_paper_symbols_cache: dict[tuple, tuple[float, list[str]]] = {}


def detect_clock_offset(mt5: object) -> int | None:
    """Use agreement across fresh visible quotes, never a trade's profit or local timezone."""
    try:
        now = time.time()
        votes = {}
        for symbol in (mt5.symbols_get() or ()):
            if not getattr(symbol, "visible", False):
                continue
            tick = mt5.symbol_info_tick(symbol.name)
            if tick is None or not getattr(tick, "time", 0):
                continue
            delta = float(tick.time) - now
            offset = int(round(delta / 1800) * 1800)
            if abs(offset) <= 14 * 3600 and abs(delta - offset) <= 20:
                votes[offset] = votes.get(offset, 0) + 1
        if votes:
            best = max(votes, key=votes.get)
            if votes[best] >= 3:
                return best
    except (AttributeError, TypeError, ValueError, RuntimeError):
        pass
    return None


def read_paper_market(mt5: object, account: object, clock_offset=0) -> dict:
    """Read-only, bounded OHLC snapshots from the signed-in terminal."""
    result = {}
    try:
        identity = (str(account.login), str(account.server))
        cached_symbols = _paper_symbols_cache.get(identity)
        if cached_symbols and time.monotonic() - cached_symbols[0] < 300:
            available = cached_symbols[1]
        else:
            available = [str(s.name) for s in (mt5.symbols_get() or ())]
            _paper_symbols_cache[identity] = (time.monotonic(), available)
    except (AttributeError, RuntimeError):
        return result
    frames = (("5m", "TIMEFRAME_M5", 300), ("15m", "TIMEFRAME_M15", 900),
              ("1h", "TIMEFRAME_H1", 3600), ("4h", "TIMEFRAME_H4", 14400),
              ("1d", "TIMEFRAME_D1", 86400))
    for symbol in PAPER_SYMBOLS:
        candidates = [name for name in available if name.upper() == symbol]
        if not candidates:
            candidates = [name for name in available if name.upper().startswith(symbol) and
                          (len(name) == len(symbol) + 1 or name[len(symbol):].startswith("."))]
        if len(candidates) != 1:
            continue
        broker_symbol = candidates[0]
        try:
            tick = mt5.symbol_info_tick(broker_symbol)
            quote = None if tick is None else {"bid": float(tick.bid), "ask": float(tick.ask), "time": int(tick.time)-clock_offset}
            if quote and (not all(math.isfinite(v) for v in quote.values()) or quote["bid"] <= 0 or quote["ask"] < quote["bid"]):
                quote = None
            candles = {}
            for label, constant, seconds in frames:
                cache_key = (str(account.login), str(account.server), broker_symbol, label, clock_offset)
                cached = _paper_cache.get(cache_key)
                if cached and time.monotonic() - cached[0] < min(seconds, 60):
                    bars = cached[1]
                else:
                    rates = mt5.copy_rates_from_pos(broker_symbol, getattr(mt5, constant), 1, 100)
                    bars = []
                    for r in (() if rates is None else rates):
                        bar = [int(r["time"])-clock_offset, float(r["open"]), float(r["high"]), float(r["low"]),
                               float(r["close"]), float(r["tick_volume"])]
                        stamp, opening, high, low, close, volume = bar
                        if all(math.isfinite(v) for v in bar) and stamp > 0 and low > 0 and volume >= 0 and high >= max(opening, close) and low <= min(opening, close):
                            bars.append(bar)
                    _paper_cache[cache_key] = (time.monotonic(), bars)
                if bars:
                    candles[label] = bars
            if candles:
                result[symbol] = {"broker_symbol": broker_symbol, "quote": quote, "candles": candles}
        except (AttributeError, TypeError, ValueError, RuntimeError, KeyError, IndexError, OverflowError, OSError):
            continue  # Missing instruments must not interrupt trade synchronization.
    return result


def load_config() -> dict[str, str]:
    values: dict[str, str] = {}
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    url = values.get("SUPABASE_URL", "").rstrip("/")
    key = values.get("SUPABASE_ANON_KEY", "")
    if not url.startswith("https://") or not key or "YOUR_" in key:
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_ANON_KEY in mt5-bridge/.env first.")
    return {"url": url, "key": key, "mt5_path": values.get("MT5_PATH", "").strip()}


class SupabaseRequestError(RuntimeError):
    def __init__(self, status: int, detail: str):
        self.status = status
        super().__init__(f"Supabase request failed ({status}): {detail[:500]}")


def request_json(url: str, key: str, method: str = "GET", body: object | None = None,
                 token: str | None = None, extra_headers: dict[str, str] | None = None) -> object:
    headers = {"apikey": key, "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body, separators=(",", ":")).encode("utf-8")
    if extra_headers:
        headers.update(extra_headers)
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read()
            return json.loads(payload) if payload else None
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise SupabaseRequestError(error.code, detail) from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Could not reach Supabase: {error.reason}") from error


def login_with_google(config: dict[str, str], cancelled=lambda: False) -> dict[str, object]:
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    result: dict[str, str] = {}
    finished = threading.Event()

    class CallbackHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/callback":
                self.send_error(404)
                return
            query = urllib.parse.parse_qs(parsed.query)
            result["code"] = query.get("code", [""])[0]
            result["error"] = query.get("error_description", query.get("error", [""]))[0]
            self.send_response(200 if result.get("code") else 400)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            message = "Signed in successfully. You can close this tab and return to the MT5 bridge." if result.get("code") else "Sign-in failed. Return to the MT5 bridge for details."
            self.wfile.write(f"<!doctype html><title>MT5 bridge</title><p>{message}</p>".encode("utf-8"))
            finished.set()

        def log_message(self, _format: str, *_args: object) -> None:
            return

    try:
        server = HTTPServer(("127.0.0.1", 8765), CallbackHandler)
    except OSError as error:
        raise RuntimeError("Local sign-in callback port 8765 is busy. Close the other app using it and retry.") from error
    threading.Thread(target=server.serve_forever, daemon=True).start()
    query = urllib.parse.urlencode({
        "provider": "google", "redirect_to": REDIRECT_URI, "apikey": config["key"],
        "code_challenge": challenge, "code_challenge_method": "s256",
    })
    print("Opening Google sign-in in your browser…")
    webbrowser.open(f"{config['url']}/auth/v1/authorize?{query}")
    try:
        deadline = time.monotonic() + 300
        while not finished.wait(.25):
            if cancelled():
                raise InterruptedError("Connection cancelled.")
            if time.monotonic() >= deadline:
                raise RuntimeError("Sign-in timed out after five minutes. Run the bridge again to retry.")
        if cancelled():
            raise InterruptedError("Connection cancelled.")
    finally:
        server.shutdown()
        server.server_close()
    if result.get("error"):
        raise RuntimeError(f"Google sign-in failed: {result['error']}")
    if not result.get("code"):
        raise RuntimeError("Supabase did not return a sign-in code.")
    session = request_json(
        f"{config['url']}/auth/v1/token?grant_type=pkce", config["key"], method="POST",
        body={"auth_code": result["code"], "code_verifier": verifier},
    )
    if not isinstance(session, dict) or not session.get("access_token") or not session.get("refresh_token"):
        raise RuntimeError("Supabase returned an incomplete login session.")
    user = session.get("user")
    if not isinstance(user, dict) or not user.get("id"):
        session["user"] = request_json(f"{config['url']}/auth/v1/user", config["key"], token=str(session["access_token"]))
    session.setdefault("expires_at", int(time.time()) + int(session.get("expires_in") or 3600))
    return session


def refresh_session(config: dict[str, str], session: dict[str, object]) -> dict[str, object]:
    expires_at = int(session.get("expires_at") or (int(time.time()) + int(session.get("expires_in") or 3600)))
    if expires_at > int(time.time()) + 90:
        return session
    refreshed = request_json(
        f"{config['url']}/auth/v1/token?grant_type=refresh_token", config["key"], method="POST",
        body={"refresh_token": session["refresh_token"]},
    )
    if not isinstance(refreshed, dict) or not refreshed.get("access_token"):
        raise RuntimeError("Supabase session could not be refreshed. Restart the bridge and sign in again.")
    refreshed.setdefault("expires_at", int(time.time()) + int(refreshed.get("expires_in") or 3600))
    if not refreshed.get("user"):
        refreshed["user"] = session.get("user")
    return refreshed


def read_snapshot(mt5: object, account: object, positions: tuple, clock_offset=0) -> dict:
    """Only a bounded, allow-listed read-only snapshot, with no account identifiers."""
    orders = mt5.orders_get()
    current_positions = [{
        "symbol": str(p.symbol), "side": "buy" if p.type == mt5.POSITION_TYPE_BUY else "sell",
        "volume": float(p.volume), "price_open": float(p.price_open), "price_current": float(p.price_current),
        "sl": float(p.sl), "tp": float(p.tp), "profit": float(p.profit),
    } for p in positions[:100]]
    pending = None if orders is None else [{
        "symbol": str(o.symbol), "type": str(o.type), "volume": float(o.volume_current),
        "price_open": float(o.price_open), "sl": float(o.sl), "tp": float(o.tp),
    } for o in orders[:100]]
    symbols = list(dict.fromkeys([p["symbol"] for p in current_positions] + [o["symbol"] for o in pending or []]))
    # Include visible market-watch symbols even when there are no active trades.
    symbols.extend(s.name for s in (mt5.symbols_get() or ()) if getattr(s, "visible", False) and s.name not in symbols)
    quotes = []
    for symbol in symbols[:30]:
        tick = mt5.symbol_info_tick(symbol)
        if tick is not None:
            quotes.append({"symbol": symbol, "bid": float(tick.bid), "ask": float(tick.ask),
                           "time": datetime.fromtimestamp(tick.time-clock_offset, timezone.utc).isoformat()})
    return {"observed_at": datetime.now(timezone.utc).isoformat(), "positions": current_positions,
            "pending_orders": pending, "quotes": quotes}


def closed_position_rows(mt5: object, deals: tuple, open_position_ids: set[int], account: object,
                         orders_by_ticket: dict[int, object]) -> list[dict[str, object]]:
    grouped: dict[int, list[object]] = {}
    for deal in deals:
        position_id = int(getattr(deal, "position_id", 0) or 0)
        if position_id:
            grouped.setdefault(position_id, []).append(deal)
    rows: list[dict[str, object]] = []
    for position_id, items in grouped.items():
        if position_id in open_position_ids:
            continue
        items.sort(key=lambda item: (int(getattr(item, "time_msc", 0)), int(getattr(item, "ticket", 0))))
        if any(item.entry == mt5.DEAL_ENTRY_INOUT for item in items):
            print(f"Skipping reversed position {position_id}; reverse trades need separate manual review.")
            continue
        opened = [item for item in items if item.entry == mt5.DEAL_ENTRY_IN]
        closed = [item for item in items if item.entry in (mt5.DEAL_ENTRY_OUT, mt5.DEAL_ENTRY_OUT_BY)]
        if not opened or not closed:
            continue
        open_volume = sum(float(item.volume) for item in opened)
        close_volume = sum(float(item.volume) for item in closed)
        if open_volume <= 0 or abs(open_volume - close_volume) > max(1e-7, open_volume * 1e-6):
            continue
        types = {int(item.type) for item in opened}
        if len(types) != 1 or next(iter(types)) not in (mt5.DEAL_TYPE_BUY, mt5.DEAL_TYPE_SELL):
            continue
        entry_price = sum(float(item.price) * float(item.volume) for item in opened) / open_volume
        exit_price = sum(float(item.price) * float(item.volume) for item in closed) / close_volume
        fees = sum(float(getattr(item, "commission", 0) or 0) + float(getattr(item, "fee", 0) or 0) for item in items)
        swaps = sum(float(getattr(item, "swap", 0) or 0) for item in items)
        gross = sum(float(getattr(item, "profit", 0) or 0) for item in items)
        last_close = max(closed, key=lambda item: (int(getattr(item, "time_msc", 0)), int(item.ticket)))
        first_open = min(opened, key=lambda item: (int(getattr(item, "time_msc", 0)), int(item.ticket)))
        opening_order = orders_by_ticket.get(int(getattr(first_open, "order", 0)))
        closing_order = orders_by_ticket.get(int(getattr(last_close, "order", 0)))
        def historical_level(field: str) -> float | None:
            # Exit deals can carry the final levels after a position was modified.
            for record in (last_close, closing_order, opening_order, first_open):
                value = float(getattr(record, field, 0) or 0)
                if value > 0:
                    return round(value, 8)
            return None
        close_reason = int(getattr(last_close, "reason", -1))
        exit_type = "Stop Loss Hit" if close_reason == getattr(mt5, "DEAL_REASON_SL", object()) else "Target Hit" if close_reason == getattr(mt5, "DEAL_REASON_TP", object()) else "Manual Exit"
        account_label = f"{account.login}:{account.server}"
        rows.append({
            "external_id": f"{account_label}:{position_id}",
            "symbol": str(first_open.symbol),
            "side": "buy" if int(first_open.type) == mt5.DEAL_TYPE_BUY else "sell",
            "quantity": round(open_volume, 8), "entry_price": round(entry_price, 8), "exit_price": round(exit_price, 8),
            "fees": round(fees, 8), "pnl": round(gross + fees + swaps, 8),
            "stop_loss": historical_level("sl"),
            "take_profit": historical_level("tp"),
            "exit_type": exit_type,
            "opened_at": datetime.fromtimestamp(int(first_open.time), timezone.utc).isoformat(),
            "closed_at": datetime.fromtimestamp(int(last_close.time), timezone.utc).isoformat(),
            "notes": f"Imported from MT5 position {position_id} ({account_label}); net P&L includes commission, fees, and swap.",
            "source": "mt5_bridge",
        })
    return rows


def sync_once(mt5: object, config: dict[str, str], session: dict[str, object], lookback_days: int, dry_run: bool, *, include_snapshot=False, cancelled=lambda: False, expected_account=None, sent_rows=None, refresh_auth=True) -> tuple[dict[str, object], int]:
    if refresh_auth:
        session = refresh_session(config, session)
    account = mt5.account_info()
    if account is None:
        raise RuntimeError(f"MT5 account unavailable: {mt5.last_error()}")
    if expected_account is not None and f"{account.login}:{account.server}" != expected_account:
        raise PermissionError("MT5 account changed. Reconnect to authorize the new account.")
    if cancelled():
        raise InterruptedError("Connection cancelled.")
    now = datetime.now(timezone.utc)
    history_start = now - timedelta(days=lookback_days)
    # MT5 deal/order timestamps can use the broker's server clock. A broker
    # ahead of UTC may report a newly closed trade with a timestamp greater
    # than UTC now. Include a forward buffer when querying history; MT5 still
    # returns only records that actually exist in the terminal.
    history_end = now + timedelta(days=1)
    deals = mt5.history_deals_get(history_start, history_end)
    if deals is None:
        raise RuntimeError(f"MT5 trade history unavailable: {mt5.last_error()}")
    positions = mt5.positions_get()
    if positions is None:
        raise RuntimeError(f"MT5 open positions unavailable: {mt5.last_error()}")
    open_ids = {int(getattr(position, "identifier", 0)) for position in positions}
    order_history = mt5.history_orders_get(history_start, history_end)
    orders_by_ticket = {int(order.ticket): order for order in (order_history or ())}
    user = session.get("user")
    if not isinstance(user, dict) or not user.get("id"):
        raise RuntimeError("No signed-in Supabase user was returned.")
    clock_offset = detect_clock_offset(mt5)
    rows = closed_position_rows(mt5, deals, open_ids, account, orders_by_ticket)
    for row in rows:
        row["user_id"] = user["id"]
        if clock_offset is not None:
            row["broker_time_offset_seconds"] = clock_offset
    if dry_run:
        print(f"Dry run: {len(rows)} closed MT5 positions and account balance {account.balance} {account.currency} are ready to sync; nothing was written to Supabase.")
        return session, len(rows)
    account_label = f"{account.login}:{account.server}"
    account_query = urllib.parse.urlencode({
        "select": "initial_balance", "user_id": f"eq.{user['id']}", "provider": "eq.MT5",
        "account_label": f"eq.{account_label}", "limit": "1",
    })
    existing_accounts = request_json(f"{config['url']}/rest/v1/api_connections?{account_query}", config["key"], token=str(session["access_token"]))
    initial_balance = float(account.balance)
    if isinstance(existing_accounts, list) and existing_accounts and existing_accounts[0].get("initial_balance") is not None:
        initial_balance = float(existing_accounts[0]["initial_balance"])
    account_payload = [{
        "user_id": user["id"], "provider": "MT5", "account_label": account_label, "status": "connected",
        "last_sync_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat(),
        "mt5_login": str(account.login), "mt5_server": str(account.server), "currency": str(account.currency),
        "initial_balance": initial_balance, "current_balance": float(account.balance), "equity": float(account.equity),
    }]
    if clock_offset is not None:
        account_payload[0]["broker_time_offset_seconds"] = clock_offset
    if include_snapshot:
        snapshot = read_snapshot(mt5, account, positions, clock_offset or 0)
        snapshot["paper_market"] = read_paper_market(mt5, account, clock_offset or 0)
        snapshot["closed_trades_revision"] = hashlib.sha256(
            json.dumps(sorted(rows, key=lambda row: row["external_id"]), sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()
        snapshot["completed_sync_at"] = account_payload[0]["last_sync_at"]
        account_payload[0]["mt5_snapshot"] = snapshot
    account_upsert = urllib.parse.urlencode({"on_conflict": "user_id,provider,account_label"})
    changed = rows if sent_rows is None else [
        row for row in rows if sent_rows.get(row["external_id"]) != json.dumps(row, sort_keys=True)
    ]
    if changed:
        query = urllib.parse.urlencode({"on_conflict": "user_id,source,external_id"})
        url = f"{config['url']}/rest/v1/trades?{query}"
        for offset in range(0, len(changed), 500):
            if cancelled():
                raise InterruptedError("Connection cancelled.")
            request_json(url, config["key"], method="POST", body=changed[offset:offset + 500], token=str(session["access_token"]),
                         extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    # The timestamp serves as a completed-sync watermark, not the start of a write.
    if cancelled():
        raise InterruptedError("Connection cancelled.")
    request_json(f"{config['url']}/rest/v1/api_connections?{account_upsert}", config["key"], method="POST", body=account_payload,
                 token=str(session["access_token"]), extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"})
    if sent_rows is not None:
        sent_rows.clear()
        sent_rows.update({row["external_id"]: json.dumps(row, sort_keys=True) for row in rows})
    print(f"Synced {len(rows)} closed MT5 position(s) and balance {account.balance} {account.currency} for account {account.login} → {account.server}.")
    return session, len(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync closed MT5 trades to your Discipline Secrets Supabase account.")
    parser.add_argument("--once", action="store_true", help="sync once and exit")
    parser.add_argument("--dry-run", action="store_true", help="read MT5 trades without writing to Supabase")
    parser.add_argument("--interval", type=int, default=15, help="poll interval in seconds (default: 15)")
    parser.add_argument("--lookback-days", type=int, default=90, help="history range to rescan each run (default: 90)")
    args = parser.parse_args()
    if args.interval < 10 or args.lookback_days < 1:
        parser.error("--interval must be at least 10 seconds and --lookback-days must be positive")
    config = load_config()
    try:
        import MetaTrader5 as mt5
    except ImportError as error:
        raise RuntimeError("MetaTrader5 Python package is missing. Run: py -m pip install -r requirements.txt") from error
    initialized = mt5.initialize(config["mt5_path"]) if config["mt5_path"] else mt5.initialize()
    if not initialized:
        raise RuntimeError(f"Could not connect to MT5. Open the terminal and sign in, then retry. MT5 says: {mt5.last_error()}")
    try:
        session = login_with_google(config)
        print("Supabase account connected. Only closed MT5 positions will be synced; this bridge cannot place trades.")
        while True:
            try:
                session, _ = sync_once(mt5, config, session, args.lookback_days, args.dry_run)
            except Exception as error:
                print(f"Sync error: {error}")
                if args.once:
                    raise
            if args.once:
                break
            time.sleep(args.interval)
    finally:
        mt5.shutdown()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nMT5 bridge stopped.")
    except Exception as error:
        raise SystemExit(f"Error: {error}") from error
