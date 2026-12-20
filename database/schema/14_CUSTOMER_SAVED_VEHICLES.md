
# 14. CUSTOMER SAVED VEHICLES

## 1. Overview

The customer saved vehicles module allows registered customers to save one or more vehicles in their accounts.

Customers can later select a saved vehicle to find compatible products without entering vehicle information again.

## 2. Database Table

Table: `user_saved_vehicles`

Fields:

- `id`: Primary key.
- `user_id`: References `users.id`.
- `variant_id`: References `vehicle_variants.id`.
- `vehicle_year`: Optional model year.
- `nickname`: Optional customer-defined vehicle name.
- `registration_number`: Optional vehicle registration number.
- `is_default`: Indicates the customer's default vehicle.
- `notes`: Optional customer notes.
- `created_at`: Creation timestamp.
- `updated_at`: Last update timestamp.

## 3. Customer Ownership

Every saved vehicle belongs to one registered user.

Customers may only view, edit, select, or remove vehicles belonging to their own account.

Ownership must be checked on the server for every operation.

## 4. Multiple Vehicles

A customer may save multiple vehicles.

Examples:

- My Corolla
- Family Honda Civic
- Suzuki Alto

There is no fixed limit imposed by the database.

## 5. Default Vehicle

Customers may mark one saved vehicle as their default vehicle.

A customer should have no more than one default vehicle.

The application must update the default selection safely within a database transaction.

## 6. Vehicle Year

Vehicle year is optional.

When provided, it must be within the supported year range.

The application must validate the selected year against the selected vehicle variant's production years when those years are available.

## 7. Registration Number

Registration number is optional.

Customers may save a registration number to identify their vehicle.

The application should normalize registration numbers consistently before checking or saving them.

Registration numbers must not be treated as globally unique because different customers or records may contain the same value.

## 8. Product Compatibility

When a customer selects a saved vehicle, the application uses its vehicle variant and year to search active product compatibility records.

Only products with matching active compatibility records should appear in vehicle-specific results.

Products without compatibility records remain available through normal product browsing and search.

## 9. Editing and Removal

Customers may update their saved vehicle details.

Customers may remove a saved vehicle from their account.

Removing a saved vehicle must not delete the actual vehicle make, model, variant, or product compatibility records.

## 10. Security

- Enforce customer ownership on the server.
- Never trust a submitted user ID from the browser.
- Use the authenticated session to identify the customer.
- Validate all vehicle references and input values.
- Do not expose another customer's saved vehicles.

## 11. Application Responsibilities

The application must:

- Allow customers to add vehicles.
- Display their saved vehicles.
- Allow vehicle editing and removal.
- Allow selection of a default vehicle.
- Support vehicle-specific product searches.
- Allow shopping without saving a vehicle.

## 12. Future Enhancements

Possible future features:

- Vehicle images.
- Vehicle maintenance reminders.
- Service and repair history.
- Recently selected vehicles.
