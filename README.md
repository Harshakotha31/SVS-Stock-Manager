# SVS Stock Manager

Updated project based on the uploaded GitHub source. Next.js 15 + React 19 + Supabase.

## Modules included in this project

- Existing Supabase email/password login and dashboard
- Existing inventory module: product records, opening stock, stock movements, owner edit/delete UI
- Purchases: supplier name, invoice reference, product, pieces, grams, rate, making amount, GST field, payment status, recent purchase list; successful purchase posts stock through `svs_adjust_product_stock`
- Billing & sales: customer, item, weight, rate, making, wastage, GST field, old-metal exchange credit, payment method/received, recent sales, browser print / Save as PDF, WhatsApp share
- Stock adjustments: physical count entry, submitted sessions, Owner/Manager approval function and stock movement audit trail
- Staff: view existing auth profiles, assign role/language, activate/deactivate; auth users must first be created in Supabase Authentication
- Accounts: sales/purchases/collections summary and expense entry/list
- Telugu toggle for the application navigation labels

## Important limitations - read before using live stock

This is an expanded operational starter, not a fully audited jewellery ERP. The browser currently sends several sequential Supabase requests for a purchase or sale; they are **not one atomic database transaction**. If a step fails after a header or item is inserted, verify the database before retrying to avoid duplicates or mismatched stock. Do not use it for live billing until it has been tested with sample records and reviewed.

The current schema originally creates broad authenticated-user RLS policies. The owner-only inventory SQL only restricts product update/delete; it does not constitute complete role-based access control for every module. Do not invite staff or enter sensitive live business data until a complete role-based RLS review is applied. Hiding buttons in the UI is not security.

The Staff page does not create Supabase Auth users or send invitations. Create each staff login in Supabase → Authentication → Users, then refresh Staff and set their role. The database trigger creates a default Sales profile.

The Accounts page is a basic summary and expense register, not a full ledger, reconciliation or statutory P&L. The sales print action uses the browser print dialog; it is not a formatted downloadable invoice PDF generator. WhatsApp sharing opens a prefilled message; it does not attach a PDF. Telugu translation currently covers navigation labels only, not every field or message.

## Setup / update existing Supabase project

Do not create a new Supabase project if you are continuing the existing SVS app. Keep the existing project URL, anon/publishable key and owner login.

1. In Supabase SQL Editor, run `supabase/schema.sql` only if the database has not already been initialized. Do not rerun the base schema casually on a live database.
2. Run `supabase/inventory_functions.sql` if not already installed.
3. Run `supabase/inventory_owner_permissions.sql` if you need the inventory owner update/delete policy. Review the policies first; do not run on a production database without a backup.
4. Run `supabase/stock_count_approval.sql` to enable stock-count approval. It depends on the first two SQL files.
5. Check the owner profile in `public.profiles` has role `owner` and `is_active = true`.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

Never put a Supabase `service_role` or `sb_secret_` key in the browser or GitHub. Do not upload `.env.local`.

## Local build

```bash
npm install
npm run lint
npm run build
```

## Vercel update

Upload/commit the contents of this project folder to the existing GitHub repository, preserving `.env` settings in Vercel. Vercel should deploy from the connected GitHub branch. After deployment, test with sample products and small test transactions before any real use.

## GST and exchange note

GST rate is editable in the form and defaults to 3%; this is not tax advice or a certification of compliance. Old-metal exchange credit is stored separately from the taxable amount. Confirm GST valuation and exchange treatment for your transaction with your chartered accountant before issuing tax invoices.
