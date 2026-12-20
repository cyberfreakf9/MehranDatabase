
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

// Project database directory
const databaseDirectory = path.join(process.cwd(), "database");

// Ensure database directory exists
if (!fs.existsSync(databaseDirectory)) {
  fs.mkdirSync(databaseDirectory, { recursive: true });
}

// SQLite database file
const databasePath = path.join(
  databaseDirectory,
  "mehranautos.db"
);

// Create database connection
const db = new Database(databasePath);

// Enable foreign key relationships
db.pragma("foreign_keys = ON");

// Set database journal mode
db.pragma("journal_mode = WAL");

export default db;