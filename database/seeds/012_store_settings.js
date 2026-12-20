
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "..", "mehranautos.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

const settings = [
  // STORE INFORMATION
  {
    key: "store.name",
    value: "Mehran Autos",
    type: "string",
    group: "store",
    public: 1,
    description: "Official store name"
  },
  {
    key: "store.tagline",
    value: "Quality Auto Spare Parts",
    type: "string",
    group: "store",
    public: 1,
    description: "Store tagline"
  },
  {
    key: "store.description",
    value: "Shop automobile spare parts, accessories, oils and car care products at Mehran Autos.",
    type: "string",
    group: "store",
    public: 1,
    description: "Public store description"
  },
  {
    key: "store.address",
    value: "FB Area, Block 16",
    type: "string",
    group: "store",
    public: 1,
    description: "Store address"
  },
  {
    key: "store.city",
    value: "Karachi",
    type: "string",
    group: "store",
    public: 1,
    description: "Store city"
  },
  {
    key: "store.country",
    value: "Pakistan",
    type: "string",
    group: "store",
    public: 1,
    description: "Store country"
  },

  // CURRENCY AND REGIONAL SETTINGS
  {
    key: "regional.currency_code",
    value: "PKR",
    type: "string",
    group: "regional",
    public: 1,
    description: "Store currency code"
  },
  {
    key: "regional.currency_symbol",
    value: "Rs.",
    type: "string",
    group: "regional",
    public: 1,
    description: "Currency display symbol"
  },
  {
    key: "regional.currency_position",
    value: "before",
    type: "string",
    group: "regional",
    public: 1,
    description: "Currency symbol position"
  },
  {
    key: "regional.decimal_places",
    value: 2,
    type: "number",
    group: "regional",
    public: 1,
    description: "Currency decimal places"
  },
  {
    key: "regional.timezone",
    value: "Asia/Karachi",
    type: "string",
    group: "regional",
    public: 0,
    description: "Store timezone"
  },
  {
    key: "regional.date_format",
    value: "DD/MM/YYYY",
    type: "string",
    group: "regional",
    public: 1,
    description: "Date display format"
  },
  {
    key: "regional.time_format",
    value: "12",
    type: "string",
    group: "regional",
    public: 1,
    description: "Time display format"
  },
  {
    key: "regional.locale",
    value: "en-PK",
    type: "string",
    group: "regional",
    public: 1,
    description: "Store locale"
  },

  // TAX CONFIGURATION
  {
    key: "tax.enabled",
    value: false,
    type: "boolean",
    group: "tax",
    public: 0,
    description: "Enable store tax calculations"
  },
  {
    key: "tax.display_prices_including_tax",
    value: false,
    type: "boolean",
    group: "tax",
    public: 0,
    description: "Display prices including tax"
  },
  {
    key: "tax.default_rate",
    value: 0,
    type: "number",
    group: "tax",
    public: 0,
    description: "Default tax rate percentage; configure after tax review"
  },
  {
    key: "tax.tax_label",
    value: "Tax",
    type: "string",
    group: "tax",
    public: 1,
    description: "Tax display label"
  },

  // SHIPPING CONFIGURATION
  {
    key: "shipping.enabled",
    value: true,
    type: "boolean",
    group: "shipping",
    public: 0,
    description: "Enable shipping functionality"
  },
  {
    key: "shipping.free_shipping_enabled",
    value: false,
    type: "boolean",
    group: "shipping",
    public: 0,
    description: "Enable free shipping"
  },
  {
    key: "shipping.free_shipping_minimum_paisa",
    value: 0,
    type: "number",
    group: "shipping",
    public: 0,
    description: "Minimum order amount for free shipping in paisa"
  },
  {
    key: "shipping.default_handling_time_days",
    value: 2,
    type: "number",
    group: "shipping",
    public: 0,
    description: "Default order handling time in days"
  },

  // ORDER NUMBERING
  {
    key: "orders.number_prefix",
    value: "MA",
    type: "string",
    group: "orders",
    public: 0,
    description: "Order number prefix"
  },
  {
    key: "orders.number_format",
    value: "{PREFIX}-{YYYY}-{SEQUENCE}",
    type: "string",
    group: "orders",
    public: 0,
    description: "Order number format"
  },
  {
    key: "orders.next_sequence",
    value: 1,
    type: "number",
    group: "orders",
    public: 0,
    description: "Next order sequence number"
  },
  {
    key: "orders.sequence_padding",
    value: 6,
    type: "number",
    group: "orders",
    public: 0,
    description: "Order sequence digit padding"
  },

  // SYSTEM CONFIGURATION
  {
    key: "system.maintenance_mode",
    value: false,
    type: "boolean",
    group: "system",
    public: 0,
    description: "Enable maintenance mode"
  },
  {
    key: "system.maintenance_message",
    value: "We are improving our store. Please check back soon.",
    type: "string",
    group: "system",
    public: 0,
    description: "Maintenance mode message"
  },
  {
    key: "system.allow_admin_during_maintenance",
    value: true,
    type: "boolean",
    group: "system",
    public: 0,
    description: "Allow authorized administrators during maintenance"
  },
  {
    key: "system.storefront_enabled",
    value: true,
    type: "boolean",
    group: "system",
    public: 0,
    description: "Enable customer storefront"
  }
];

try {
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO store_settings (
      setting_key,
      setting_value,
      value_type,
      setting_group,
      description,
      is_public
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const seedSettings = db.transaction(() => {
    let inserted = 0;
    let skipped = 0;

    for (const setting of settings) {
      const result = insertSetting.run(
        setting.key,
        JSON.stringify(setting.value),
        setting.type,
        setting.group,
        setting.description,
        setting.public
      );

      if (result.changes === 1) {
        inserted++;
      } else {
        skipped++;
      }
    }

    return { inserted, skipped };
  });

  const result = seedSettings();

  console.log("STORE SETTINGS SEED: SUCCESS");
  console.log("Total settings defined:", settings.length);
  console.log("New settings inserted:", result.inserted);
  console.log("Existing settings skipped:", result.skipped);

} catch (error) {
  console.error("STORE SETTINGS SEED: FAILED");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
