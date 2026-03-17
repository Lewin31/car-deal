const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'data', 'game.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    balance INTEGER NOT NULL DEFAULT 50000,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS garages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER NOT NULL,
    car_id INTEGER NOT NULL,
    tuning_engine INTEGER NOT NULL DEFAULT 0,
    tuning_suspension INTEGER NOT NULL DEFAULT 0,
    tuning_body INTEGER NOT NULL DEFAULT 0,
    purchased_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (player_id) REFERENCES players(id)
  );

  CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_player INTEGER NOT NULL,
    to_player INTEGER NOT NULL,
    offered_car_id INTEGER NOT NULL,
    requested_car_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (from_player) REFERENCES players(id),
    FOREIGN KEY (to_player) REFERENCES players(id),
    FOREIGN KEY (offered_car_id) REFERENCES garages(id),
    FOREIGN KEY (requested_car_id) REFERENCES garages(id)
  );
`);

const stmts = {
  findPlayer: db.prepare('SELECT * FROM players WHERE username = ?'),
  createPlayer: db.prepare('INSERT INTO players (username) VALUES (?)'),
  getPlayer: db.prepare('SELECT * FROM players WHERE id = ?'),
  updateBalance: db.prepare('UPDATE players SET balance = ? WHERE id = ?'),
  getAllPlayers: db.prepare('SELECT id, username FROM players'),

  getGarage: db.prepare('SELECT * FROM garages WHERE player_id = ?'),
  getGarageItem: db.prepare('SELECT * FROM garages WHERE id = ?'),
  addToGarage: db.prepare('INSERT INTO garages (player_id, car_id) VALUES (?, ?)'),
  removeFromGarage: db.prepare('DELETE FROM garages WHERE id = ?'),
  updateTuning: db.prepare('UPDATE garages SET tuning_engine = ?, tuning_suspension = ?, tuning_body = ? WHERE id = ?'),
  transferCar: db.prepare('UPDATE garages SET player_id = ? WHERE id = ?'),

  createTrade: db.prepare('INSERT INTO trades (from_player, to_player, offered_car_id, requested_car_id) VALUES (?, ?, ?, ?)'),
  getTrade: db.prepare('SELECT * FROM trades WHERE id = ?'),
  getPendingTrades: db.prepare("SELECT * FROM trades WHERE (to_player = ? OR from_player = ?) AND status = 'pending'"),
  updateTradeStatus: db.prepare('UPDATE trades SET status = ? WHERE id = ?'),
  cancelPlayerTrades: db.prepare("UPDATE trades SET status = 'cancelled' WHERE status = 'pending' AND (offered_car_id = ? OR requested_car_id = ?)")
};

module.exports = { db, stmts };
