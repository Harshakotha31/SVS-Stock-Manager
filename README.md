# SVS Stock Manager

A Next.js + Supabase starter for **Sri Vijaya Lakshmi Silver Palace & Jewellery**.

This repository is a deployable foundation, not a finished production ERP. The dashboard and expanded inventory workflow are connected to Supabase. Purchases, sales/billing, stock-count approval, staff role enforcement, accounts, GST invoice PDF, WhatsApp sharing and Telugu translations are included in the database/navigation plan but still need implementation and testing before live shop use.

## 1. What is included now

- Responsive ivory-and-gold application layout
- Email/password login using Supabase Auth
- Inventory product creation, listing, search and category/stock filters
- Edit product details without silently overwriting stock balances
- Opening stock and recorded stock updates through a database function and stock movement log
- Piece-wise, weight-wise or combined tracking fields
- Low-stock thresholds by pieces and grams
- Dashboard totals based on saved product records
- Database schema for purchases, sales, suppliers, customers, exchanges, expenses, stock counts and audit logs
- Vercel-ready Next.js project

No sample stock figures are inserted. The dashboard starts empty until you add real products.

## 2. Create Supabase database

1. Go to https://supabase.com and create a new project.
2. Open **SQL Editor** in the Supabase dashboard.
3. Open `supabase/schema.sql` from this project, copy all SQL and run it.
4. Open `supabase/inventory_functions.sql`, copy the entire file into a **new SQL Editor query**, and run it. This installs the transaction-safe stock update function used by the Inventory screen.
5. Go to **Project Settings → API**.
6. Copy the Project URL and the `anon` / publishable key. Do not use a `service_role` key in the browser or in GitHub.

## 3. Run locally (Windows)

Install Node.js LTS from https://nodejs.org.

Open this folder in VS Code, then open Terminal:

```bash
npm install
```

Copy `.env.example` to `.env.local`, then fill in your Supabase URL and anon key:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Start the website:

```bash
npm run dev
```

Open http://localhost:3000.

## 4. Create your owner login

1. In Supabase, open **Authentication → Users**.
2. Add a user using the owner's email and a strong password (or enable the sign-up flow you prefer).
3. The database trigger creates a profile with the default `sales` role.
4. For the initial owner account only, run this SQL in Supabase SQL Editor, replacing the email:

```sql
update public.profiles
set role = 'owner', full_name = 'Kotha Peddanna'
where id = (
  select id from auth.users where email = 'YOUR-OWNER-EMAIL'
);
```

Do not expose database admin/service-role credentials in the browser.

## 5. Deploy to Vercel

1. Create a private GitHub repository, for example `svs-stock-manager`.
2. Upload/push all files from this folder to the repository. Do **not** upload `.env.local`.
3. In Vercel choose **Add New → Project**, import the GitHub repository.
4. In Vercel → Project → **Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Deploy. For later changes, push commits to GitHub and Vercel will redeploy.

## 6. Business details for invoice implementation

- Sri Vijaya Lakshmi Silver Palace & Jewellery
- Kakumanu Bazar, Narasaraopet
- GSTIN: 37ATEPK11977P2Z1
- Phone: 9949274667
- Proprietor: Kotha Peddanna

These details are documentation only at this stage; a tax invoice generator is not implemented yet.

## 7. Important GST note

The app schema stores the taxable amount, GST rate, GST amount and exchange credit separately. Do not assume that old-metal exchange credit automatically reduces the taxable value. Ask your chartered accountant to confirm the correct treatment for your specific silver sale and exchange cases before issuing live GST invoices. The sample schema defaults to a 3% field value, but it does not calculate or certify tax compliance.

## 8. Before using with staff or real stock

The starter schema enables row-level security but its initial policies allow any authenticated user to access the business tables. This is acceptable only for a controlled initial owner-only test. **Do not invite staff or enter sensitive live business data until role-based RLS policies, server-side permission checks, audit logging for all stock movements, backup/restore and security review are implemented.**

Also not yet implemented: atomic stock updates on sale/purchase, invoice numbering, PDF/print, WhatsApp share, Telugu UI, staff invite/disable, manager approval workflow, barcode scanning, image uploads, accounts ledger and reports. These are the next development stages.

## 9. Suggested build order

1. Harden authentication and role-based permissions.
2. Add purchase entry with stock movement records and supplier ledger.
3. Add sales billing with atomic stock deduction and invoice PDF.
4. Add old silver/gold exchange ledger and CA-approved GST calculation rules.
5. Add physical stock count, manager approval and audit trail.
6. Add staff management, Telugu labels, WhatsApp bill sharing and reports.
7. Test on staging with sample data before importing actual stock.


## Inventory owner controls update

This update adds Edit and Delete actions for the Owner account only. Staff users do not see those controls. Supabase Row Level Security also enforces owner-only UPDATE and DELETE on `public.products`.

### Apply the database policy
1. Open Supabase SQL Editor.
2. Open `supabase/inventory_owner_permissions.sql` from this project.
3. Run the complete SQL file.
4. Upload the project files to the existing GitHub repository and wait for Vercel deployment.

Products with stock movement history may be blocked from deletion by the database foreign key. Keep those products for audit history; use a future archive/disable feature rather than deleting transaction history.
