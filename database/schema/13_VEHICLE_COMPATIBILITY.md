
# 13. Vehicle Compatibility Database

## 1. Overview

The Vehicle Compatibility module allows customers to find products compatible with their vehicles.

Customers can search by:
- Vehicle make
- Vehicle model
- Model year
- Engine or variant
- Fuel type
- Transmission

Vehicle compatibility is OPTIONAL.

Products can be created, saved, activated and published without any vehicle compatibility records.

## 2. Database Tables

Four tables will be created:

1. vehicle_makes
2. vehicle_models
3. vehicle_variants
4. product_vehicle_compatibility

## 3. Vehicle Makes

Table: vehicle_makes

Purpose:
Store vehicle manufacturers.

Examples:
- Toyota
- Honda
- Suzuki
- Nissan
- Mitsubishi
- Hyundai
- Kia
- Daihatsu

Fields:
- id
- name
- slug
- country
- status
- created_at
- updated_at

Rules:
- Make name must be unique.
- Slug must be unique.
- Status: active or inactive.
- Do not permanently delete makes referenced by models.

## 4. Vehicle Models

Table: vehicle_models

Purpose:
Store vehicle models belonging to a make.

Examples:
- Toyota → Corolla
- Toyota → Yaris
- Honda → Civic
- Honda → City
- Suzuki → Alto
- Suzuki → Cultus

Fields:
- id
- make_id
- name
- slug
- year_start
- year_end
- status
- created_at
- updated_at

Rules:
- Each model belongs to one make.
- Model names can repeat under different makes.
- Year range is optional.
- Year end cannot be earlier than year start.
- Referenced models must not be permanently deleted.

## 5. Vehicle Variants

Table: vehicle_variants

Purpose:
Store specific engine and vehicle configurations.

Examples:
- Corolla 1.6L Automatic
- Corolla 1.8L Manual
- Civic 1.5L Turbo
- Alto 660cc Manual

Fields:
- id
- model_id
- name
- year_start
- year_end
- engine
- engine_code
- fuel_type
- transmission
- body_type
- status
- created_at
- updated_at

Rules:
- Each variant belongs to one model.
- Year ranges are optional.
- Engine and transmission information are optional.
- A model may have multiple variants.
- Referenced variants must not be permanently deleted.

## 6. Product Vehicle Compatibility

Table: product_vehicle_compatibility

Purpose:
Connect products to compatible vehicle variants.

Fields:
- id
- product_id
- variant_id
- year_start
- year_end
- fitment_position
- notes
- status
- created_at
- updated_at

Rules:
- Each record connects one product with one vehicle variant.
- One product can fit multiple vehicle variants.
- One vehicle variant can have multiple compatible products.
- A product can have ZERO compatibility records.
- Compatibility is never mandatory when creating or publishing products.
- No compatibility record means the product is excluded from vehicle-specific search results.
- Year ranges are optional.
- If compatibility years are provided, they must be valid.
- Fitment position is optional.
- Notes are optional.
- Status: active or inactive.
- Duplicate active compatibility records must be prevented.
- Products and variants must belong to valid records.

Suggested fitment positions:
- front
- rear
- left
- right
- front_left
- front_right
- rear_left
- rear_right
- engine
- universal
- other

## 7. Product Compatibility Examples

Example product:
Toyota Corolla Oil Filter

Possible compatibility:
- Corolla 1.6L, 2018–2021
- Corolla 1.8L, 2019–2022

Another example:
Universal Car Shampoo

Compatibility:
- No records required.

The shampoo remains available in the normal product catalogue.

## 8. Customer Vehicle Search

Customer selects:
1. Make
2. Model
3. Year
4. Variant or engine, where applicable

The application searches active compatibility records and active products.

Products without compatibility records are not shown in vehicle-specific results.

Normal category and product searches continue to show products regardless of compatibility.

## 9. Admin Management

Admin can:
- Add and edit vehicle makes.
- Add and edit vehicle models.
- Add and edit vehicle variants.
- Add compatibility to existing products.
- Add multiple vehicle compatibility records to a product.
- Edit compatibility year ranges.
- Specify fitment positions and notes.
- Activate or deactivate compatibility records.
- Archive vehicle records when they are no longer required.

Compatibility can be added after a product has already been published.

## 10. Data Integrity

- Enable SQLite foreign keys.
- Use appropriate foreign-key constraints.
- Prevent invalid year ranges.
- Prevent duplicate product/variant/year/position records.
- Preserve historical records through archive or deactivation.
- Never delete product history through compatibility changes.

## 11. Application Responsibilities

The application must:
- Allow products without compatibility.
- Never require compatibility during product creation.
- Never require compatibility during product editing.
- Never require compatibility during product publishing.
- Validate compatibility only when an admin chooses to add it.
- Check product and vehicle ownership relationships.
- Filter inactive products and inactive compatibility records from customer results.
- Verify fitment using the selected vehicle and applicable model years.

## 12. Future Enhancements

Possible future features:
- Customer garage: save multiple vehicles to an account.
- Vehicle selector in the website header.
- Compatible-product badges.
- Product fitment notes.
- Vehicle-specific category browsing.
- Vehicle registration lookup, if reliable data becomes available.
