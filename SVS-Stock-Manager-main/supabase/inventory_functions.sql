-- SVS Inventory transaction helper
-- Run this once in Supabase SQL Editor after the main schema.sql.
-- Uses the signed-in user's RLS permissions and records every stock change.

create or replace function public.svs_adjust_product_stock(
  p_product_id uuid,
  p_quantity_delta numeric default 0,
  p_weight_delta_g numeric default 0,
  p_movement_type text default 'adjustment_in',
  p_note text default null
)
returns table (
  product_id uuid,
  new_quantity numeric,
  new_net_weight_g numeric,
  movement_id uuid
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_product public.products%rowtype;
  v_movement_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_movement_type not in ('opening','adjustment_in','adjustment_out','purchase','sale','return_in','return_out','exchange') then
    raise exception 'Invalid stock movement type';
  end if;

  if coalesce(p_quantity_delta, 0) = 0 and coalesce(p_weight_delta_g, 0) = 0 then
    raise exception 'Enter a non-zero quantity or weight change';
  end if;

  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'A stock movement note is required';
  end if;

  update public.products
  set quantity = quantity + coalesce(p_quantity_delta, 0),
      net_weight_g = net_weight_g + coalesce(p_weight_delta_g, 0),
      updated_at = now()
  where id = p_product_id
    and quantity + coalesce(p_quantity_delta, 0) >= 0
    and net_weight_g + coalesce(p_weight_delta_g, 0) >= 0
  returning * into v_product;

  if not found then
    if not exists (select 1 from public.products where id = p_product_id) then
      raise exception 'Product not found or access denied';
    end if;
    raise exception 'Stock change would make quantity or weight negative';
  end if;

  insert into public.stock_movements (
    product_id, movement_type, quantity_delta, weight_delta_g, note, created_by
  ) values (
    p_product_id, p_movement_type, coalesce(p_quantity_delta, 0),
    coalesce(p_weight_delta_g, 0), trim(p_note), auth.uid()
  ) returning id into v_movement_id;

  return query select v_product.id, v_product.quantity, v_product.net_weight_g, v_movement_id;
end;
$$;

revoke all on function public.svs_adjust_product_stock(uuid, numeric, numeric, text, text) from public;
grant execute on function public.svs_adjust_product_stock(uuid, numeric, numeric, text, text) to authenticated;
