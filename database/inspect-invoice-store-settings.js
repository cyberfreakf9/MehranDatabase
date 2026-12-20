const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath, { readonly: true });

try {
    console.log("\n========== STORE SETTINGS ==========\n");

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

    console.table(settings);

    console.log("\n========== INVOICE-RELATED SETTINGS ==========\n");

    const keywords = [
        "store",
        "business",
        "name",
        "address",
        "phone",
        "email",
        "tax",
        "registration",
        "invoice"
    ];

    const matching = settings.filter(setting => {
        const key = setting.setting_key.toLowerCase();

        return keywords.some(keyword => key.includes(keyword));
    });

    console.table(matching);

    console.log("\nTOTAL SETTINGS:", settings.length);
    console.log("\nSTORE SETTINGS INSPECTION: SUCCESS");

} catch (error) {
    console.error("\nSTORE SETTINGS INSPECTION: FAILED");
    console.error(error.message);
    process.exitCode = 1;

} finally {
    db.close();
}