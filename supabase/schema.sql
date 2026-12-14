-- SVS Stock Manager database foundation
-- Run this entire file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'sales' check (role in ('owner','manager','sales','stock','accountant')),
  language text not null default 'en' check (language in ('en','te')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category text not null default 'Other',
  purity text not null default '999',
  tracking_mode text not null default 'both' check (tracking_mode in ('pieces','weight','both')),
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  net_weight_g numeric(14,3) not null default 0 check (net_weight_g >= 0),
  min_quantity numeric(14,3) not null default 0 check (min_quantity >= 0),
  min_weight_g numeric(14,3) not null default 0 check (min_weight_g >= 0),
  purchase_rate numeric(14,2) not null default 0 check (purchase_rate >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  movement_type text not null check (movement_type in ('opening','purchase','sale','return_in','return_out','adjustment_in','adjustment_out','exchange')),
  quantity_delta numeric(14,3) not null default 0,
  weight_delta_g numeric(14,3) not null default 0,
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  gstin text,
  address text,
  opening_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  opening_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id),
  invoice_number text,
  purchase_date date not null default current_date,
  subtotal numeric(14,2) not null default 0,
  gst_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  payment_status text not null default 'unpaid',
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid references public.products(id),
  description text not null,
  purity text,
  quantity numeric(14,3) not null default 0,
  net_weight_g numeric(14,3) not null default 0,
  rate_per_g numeric(14,2) not null default 0,
  making_amount numeric(14,2) not null default 0,
  wastage_amount numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique,
  customer_id uuid references public.customers(id),
  sale_date timestamptz not null default now(),
  subtotal numeric(14,2) not null default 0,
  making_amount numeric(14,2) not null default 0,
  wastage_amount numeric(14,2) not null default 0,
  taxable_amount numeric(14,2) not null default 0,
  gst_rate numeric(5,2) not null default 3,
  gst_amount numeric(14,2) not null default 0,
  exchange_credit numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  amount_paid numeric(14,2) not null default 0,
  payment_method text,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id),
  description text not null,
  purity text,
  quantity numeric(14,3) not null default 0,
  net_weight_g numeric(14,3) not null default 0,
  rate_per_g numeric(14,2) not null default 0,
  making_amount numeric(14,2) not null default 0,
  wastage_amount numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create table if not exists public.exchange_transactions (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid references public.sales(id),
  metal_type text not null,
  purity text,
  weight_g numeric(14,3) not null default 0,
  rate_per_g numeric(14,2) not null default 0,
  credit_amount numeric(14,2) not null default 0,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null,
  description text,
  amount numeric(14,2) not null check (amount >= 0),
  payment_method text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.stock_count_sessions (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected')),
  notes text,
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_count_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.stock_count_sessions(id) on delete cascade,
  product_id uuid not null references public.products(id),
  system_quantity numeric(14,3) not null default 0,
  counted_quantity numeric(14,3) not null default 0,
  system_weight_g numeric(14,3) not null default 0,
  counted_weight_g numeric(14,3) not null default 0,
  difference_note text
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

-- Create profile automatically for newly registered users.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), 'sales')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS is enabled. Initial policies are authenticated-user access; tighten by role
-- before inviting staff or using this system with live business data.
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.suppliers enable row level security;
alter table public.customers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.exchange_transactions enable row level security;
alter table public.expenses enable row level security;
alter table public.stock_count_sessions enable row level security;
alter table public.stock_count_items enable row level security;
alter table public.audit_logs enable row level security;

do $$
declare t text;
begin
  foreach t in array array['profiles','products','stock_movements','suppliers','customers','purchases','purchase_items','sales','sale_items','exchange_transactions','expenses','stock_count_sessions','stock_count_items','audit_logs']
  loop
    execute format('drop policy if exists "Authenticated users can access %I" on public.%I',t,t);
    execute format('create policy "Authenticated users can access %I" on public.%I for all to authenticated using (true) with check (true)',t,t);
  end loop;
end $$;
