
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath);

try {
  const settings = db.prepare(`
    SELECT
      setting_key,
      setting_value,
      value_type,
      setting_group,
      is_public
    FROM store_settings
    ORDER BY setting_group, setting_key
  `).all();

  console.log("\nSTORE SETTINGS:");
  console.table(
    settings.map(setting => ({
      key: setting.setting_key,
      value: JSON.parse(setting.setting_value),
      type: setting.value_type,
      group: setting.setting_group,
      public: setting.is_public
    }))
  );

  console.log("\nTOTAL SETTINGS:", settings.length);

  console.log("\nSETTINGS BY GROUP:");

  const groups = db.prepare(`
    SELECT
      setting_group,
      COUNT(*) AS total
    FROM store_settings
    GROUP BY setting_group
    ORDER BY setting_group
  `).all();

  console.table(groups);

  const invalid = settings.filter(setting => {
    try {
      const value = JSON.parse(setting.setting_value);

      if (setting.value_type === "string") {
        return typeof value !== "string";
      }

      if (setting.value_type === "number") {
        return typeof value !== "number" ||
          !Number.isFinite(value);
      }

      if (setting.value_type === "boolean") {
        return typeof value !== "boolean";
      }

      if (setting.value_type === "json") {
        return value === null ||
          typeof value !== "object";
      }

      return true;
    } catch {
      return true;
    }
  });

  console.log(
    "\nINVALID SETTINGS:",
    invalid.length
  );

  const required = [
    "store.name",
    "regional.currency_code",
    "tax.enabled",
    "shipping.enabled",
    "orders.number_prefix",
    "system.maintenance_mode"
  ];

  const missing = required.filter(key =>
    !settings.some(setting =>
      setting.setting_key === key
    )
  );

  console.log(
    "MISSING REQUIRED SETTINGS:",
    missing.length
  );

  console.log(
    "FOREIGN KEY CHECK:",
    db.pragma("foreign_key_check")
  );

  if (
    settings.length !== 30 ||
    invalid.length > 0 ||
    missing.length > 0
  ) {
    throw new Error("Store settings verification failed.");
  }

  console.log("\nSTORE SETTINGS VERIFICATION: SUCCESS");

} catch (error) {
  console.error("\nVERIFICATION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
