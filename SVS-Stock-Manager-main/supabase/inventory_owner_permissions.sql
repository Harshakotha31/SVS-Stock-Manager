-- SVS Inventory owner-only edit/delete permissions
-- Run this in Supabase SQL Editor after deploying the matching application update.
-- All authenticated staff can view and add products. Only profiles.role = 'owner'
-- can update product details or delete products. This is enforced by RLS, not just UI.

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stock_movements TO authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can access products" ON public.products;
DROP POLICY IF EXISTS "SVS staff can view products" ON public.products;
DROP POLICY IF EXISTS "SVS staff can add products" ON public.products;
DROP POLICY IF EXISTS "SVS owner can update products" ON public.products;
DROP POLICY IF EXISTS "SVS owner can delete products" ON public.products;

CREATE POLICY "SVS staff can view products"
ON public.products FOR SELECT TO authenticated
USING (true);

CREATE POLICY "SVS staff can add products"
ON public.products FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND (created_by IS NULL OR created_by = auth.uid()));

CREATE POLICY "SVS owner can update products"
ON public.products FOR UPDATE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner')
);

CREATE POLICY "SVS owner can delete products"
ON public.products FOR DELETE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner')
);
