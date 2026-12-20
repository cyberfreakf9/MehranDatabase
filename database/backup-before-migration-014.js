
const fs = require("fs");
const path = require("path");

const source = path.join(__dirname, "mehranautos.db");
const backup = path.join(
    __dirname,
    "mehranautos.before-migration-014.db"
);

if (!fs.existsSync(source)) {
    throw new Error("Source database not found.");
}

if (fs.existsSync(backup)) {
    throw new Error("Backup already exists. Refusing to overwrite it.");
}

fs.copyFileSync(source, backup);

const sourceSize = fs.statSync(source).size;
const backupSize = fs.statSync(backup).size;

if (sourceSize !== backupSize) {
    throw new Error("Backup size verification failed.");
}

console.log("DATABASE BACKUP: SUCCESS");
console.log("Backup saved:", backup);
console.log("Backup size:", backupSize, "bytes");
