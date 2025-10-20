import Database from "better-sqlite3";
import fs from "fs";

const dbFile = "./data/hh-bot.db";
fs.mkdirSync("./data", { recursive: true });

const db = new Database(dbFile);

db.exec(`
  CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vacancy TEXT,
    company TEXT,
    status TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

export default db;
