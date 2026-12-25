import { DatabaseSync } from 'node:sqlite';

export function openCandleStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS candles (
      symbol TEXT NOT NULL, interval TEXT NOT NULL, open_time INTEGER NOT NULL,
      open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL,
      volume REAL NOT NULL, PRIMARY KEY(symbol, interval, open_time));
    CREATE TABLE IF NOT EXISTS collection_runs (
      id INTEGER PRIMARY KEY, finished_at TEXT NOT NULL, symbol TEXT NOT NULL,
      interval TEXT NOT NULL, rows_written INTEGER NOT NULL, error TEXT);`);
  const upsert=db.prepare(`INSERT INTO candles VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(symbol,interval,open_time) DO UPDATE SET open=excluded.open,high=excluded.high,
    low=excluded.low,close=excluded.close,volume=excluded.volume`);
  const log=db.prepare('INSERT INTO collection_runs(finished_at,symbol,interval,rows_written,error) VALUES (?,?,?,?,?)');
  return {
    write(symbol,interval,rows) {
      db.exec('BEGIN');
      try { for (const c of rows) upsert.run(symbol,interval,c.time,c.open,c.high,c.low,c.close,c.volume); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    log(symbol,interval,count,error=null) { log.run(new Date().toISOString(),symbol,interval,count,error); },
    candles(symbol,interval,limit=100000) { return db.prepare('SELECT * FROM candles WHERE symbol=? AND interval=? ORDER BY open_time DESC LIMIT ?').all(symbol,interval,limit).reverse(); },
    status() { return db.prepare('SELECT symbol,interval,COUNT(*) AS candles,MAX(open_time) AS latest FROM candles GROUP BY symbol,interval ORDER BY symbol,interval').all(); },
    runs(limit=20) { return db.prepare('SELECT * FROM collection_runs ORDER BY id DESC LIMIT ?').all(limit); },
    close() { db.close(); },
  };
}
