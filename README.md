# CampusCart

A campus delivery web app built with React, Vite, TypeScript, and Supabase.

## Features
- **Guest checkout (cash on delivery):** No student login required. Students enter name, 10-digit mobile number, hostel, and delivery slot.
- **Server-side pricing and security:** Orders are placed through the `place_order` Postgres function with Row Level Security enabled on every table and storage bucket, phone validation, and rate limiting.
- **Tiered delivery fee:** 1 to 2 items = Rs. 15 flat, 3 items = Rs. 10/item (Rs. 30), 4+ items = Rs. 6/item.
- **Order again:** Saved locally in the browser and resolved against live Supabase products.
- **Zerox calculator:** Estimates print cost using rates from `settings` and opens WhatsApp with a prefilled message (no file upload or storage).
- **Shop panel (`/shop`):** Email and password login for shop owners to view their own orders, update status, and toggle stock.
- **Admin panel (`/admin`):** Role-gated dashboard with orders, CSV export, customer summaries, products, categories, banners, shops, and settings.
- **Legal pages:** Separate `/privacy` and `/terms` routes.

## Tech Stack
- React 18, Vite 6, TypeScript, React Router
- Supabase (PostgreSQL, Row Level Security, Auth, Storage)

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your Supabase project URL and public anon key (never commit `.env` or any `service_role` key).
3. Run the SQL migrations in `supabase/migrations/` in order (`001` through `005`). See `supabase/SETUP.md` for full setup details.
4. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` - Start local dev server
- `npm test` - Run unit tests (Vitest)
- `npm run typecheck` - Run TypeScript checks
- `npm run build` - Build for production
