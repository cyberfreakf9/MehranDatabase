
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db");

async function createBackup() {
  try {
    await db.backup(
      "./database/mehranautos.before-history-repair.db"
    );

    console.log("Database backup created successfully!");
  } catch (error) {
    console.error("Backup failed:", error.message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

createBackup();
