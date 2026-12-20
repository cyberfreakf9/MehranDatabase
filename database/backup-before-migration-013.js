
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");

const backupPath = path.join(
  __dirname,
  "mehranautos.before-migration-013.db"
);

const db = new Database(dbPath);

async function createBackup() {
  try {
    await db.backup(backupPath);

    console.log("DATABASE BACKUP: SUCCESS");
    console.log(`Backup saved: ${backupPath}`);

  } catch (error) {
    console.error("DATABASE BACKUP: FAILED");
    console.error(error);
    process.exitCode = 1;

  } finally {
    db.close();
  }
}

createBackup();
