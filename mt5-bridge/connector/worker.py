"""Single read-only MT5 sync worker, launched by the Windows tray application."""
import argparse
import json
import msvcrt
import os
import sys
import time
import urllib.parse
from pathlib import Path

import bridge
from secure_store import SessionStore


def status(state, message=""):
    # Never print tokens, login IDs, raw API responses or the account password.
    print("STATUS|" + json.dumps({"state": state, "message": message}, ensure_ascii=True), flush=True)


def revoke(config, session, account):
    if not session:
        return
    try:
        session = bridge.refresh_session(config, session)
        if account and session.get("user"):
            query = urllib.parse.urlencode({"provider": "eq.MT5", "user_id": "eq." + session["user"]["id"],
                                            "account_label": "eq." + account})
            bridge.request_json(config["url"] + "/rest/v1/api_connections?" + query, config["key"], "PATCH",
                                {"status": "disconnected"}, str(session["access_token"]))
    except Exception:
        pass
    try:
        bridge.request_json(config["url"] + "/auth/v1/logout?scope=local", config["key"], "POST",
                            token=str(session["access_token"]))
    except Exception:
        pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--connect", action="store_true")
    parser.add_argument("--state-dir", required=True, type=Path)
    parser.add_argument("--interval", type=int, default=30)
    args = parser.parse_args()
    store = SessionStore(args.state_dir)
    with (args.state_dir / "worker.lock").open("a+b") as lock:
        if lock.tell() == 0:
            lock.write(b"0"); lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            status("Error", "Another connector is already running.")
            return
        import MetaTrader5 as mt5
        config = bridge.load_config()
        session = None
        account = None
        needs_auth = False
        cancelled = store.disabled.exists
        try:
            if args.connect:
                store.disabled.unlink(missing_ok=True)
                # Explicit Connect authorizes a new OAuth session and the currently signed-in MT5 account.
                status("Connecting", "Connecting to MT5. Sign in through the browser when prompted.")
                session = bridge.login_with_google(config, cancelled)
                store.save({"session": session, "account": None})
            else:
                saved = store.read()
                if not saved:
                    status("Disconnected", "Select Connect to authorize synchronization.")
                    return
                session, account = saved["session"], saved.get("account")
            sent_rows = {}
            while not cancelled():
                try:
                    status("Connecting", "Checking MT5 and Supabase.")
                    if not (mt5.initialize(config["mt5_path"]) if config["mt5_path"] else mt5.initialize()):
                        raise RuntimeError("MT5 unavailable")
                    terminal = mt5.terminal_info()
                    current = mt5.account_info()
                    if current is None or terminal is None or not terminal.connected:
                        raise RuntimeError("MT5 is not signed in")
                    identity = f"{current.login}:{current.server}"
                    if account and account != identity:
                        status("Error", "MT5 account changed. Click Connect to authorize it.")
                        revoke(config, session, account)
                        needs_auth = True
                        store.disconnect()
                        return
                    account = identity
                    try:
                        session = bridge.refresh_session(config, session)
                    except bridge.SupabaseRequestError as exc:
                        if exc.status in (400, 401, 403):
                            needs_auth = True
                            store.disconnect()
                            status("Error", "Authorization expired or was revoked. Click Connect to sign in again.")
                            return
                        raise
                    store.save({"session": session, "account": account})
                    session, count = bridge.sync_once(mt5, config, session, 90, False,
                        include_snapshot=True, cancelled=cancelled, expected_account=account, sent_rows=sent_rows, refresh_auth=False)
                    store.save({"session": session, "account": account})
                    status("Connected", f"Synced {count} closed positions. Automatic sync every {args.interval} seconds.")
                except bridge.SupabaseRequestError as exc:
                    if exc.status in (400, 401, 403):
                        # A rejected refresh token requires interactive reauthorization.
                        if exc.status in (401, 403):
                            try:
                                session["expires_at"] = 1
                                session["expires_in"] = 1
                                session = bridge.refresh_session(config, session)
                                store.save({"session": session, "account": account})
                            except bridge.SupabaseRequestError as refresh_error:
                                if refresh_error.status in (400, 401, 403):
                                    needs_auth = True
                                    store.disconnect()
                                    status("Error", "Authorization expired. Click Connect to sign in again.")
                                    return
                            except Exception:
                                pass
                        # A schema migration may also cause HTTP 400: do not delete valid credentials.
                        status("Error", "Supabase rejected the sync. Check authorization or the latest migration; retrying.")
                    else:
                        status("Error", "Supabase temporarily unavailable. Retrying.")
                except InterruptedError:
                    break
                except Exception:
                    status("Error", "MT5 or network unavailable. Keep MT5 signed in; retrying.")
                finally:
                    mt5.shutdown()
                deadline = time.monotonic() + max(10, args.interval)
                while not cancelled() and time.monotonic() < deadline:
                    time.sleep(.25)
        except InterruptedError:
            pass
        except Exception:
            status("Error", "Connection setup failed. Click Connect to retry.")
        finally:
            if cancelled():
                if not needs_auth:
                    revoke(config, session, account)
                store.disconnect()
                if not needs_auth:
                    status("Disconnected", "Connect again to restart synchronization.")
            mt5.shutdown()


if __name__ == "__main__":
    main()
