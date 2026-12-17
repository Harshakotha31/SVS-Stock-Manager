-- SVS stock-count approval function.
-- Run after schema.sql and inventory_functions.sql.
-- Owner or Manager can approve a submitted count. The function posts each delta
-- through svs_adjust_product_stock so stock_movements remains the audit trail.
create or replace function public.svs_approve_stock_count(p_session_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_role text;
  v_session public.stock_count_sessions%rowtype;
  v_item record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select role into v_role from public.profiles where id = auth.uid() and is_active = true;
  if v_role not in ('owner','manager') then raise exception 'Only Owner or Manager can approve stock counts'; end if;
  select * into v_session from public.stock_count_sessions where id = p_session_id for update;
  if not found then raise exception 'Stock count session not found'; end if;
  if v_session.status <> 'submitted' then raise exception 'Only submitted counts can be approved'; end if;
  for v_item in select * from public.stock_count_items where session_id = p_session_id loop
    if (v_item.counted_quantity - v_item.system_quantity) <> 0
       or (v_item.counted_weight_g - v_item.system_weight_g) <> 0 then
      perform public.svs_adjust_product_stock(
        v_item.product_id,
        v_item.counted_quantity - v_item.system_quantity,
        v_item.counted_weight_g - v_item.system_weight_g,
        case when (v_item.counted_quantity - v_item.system_quantity) < 0
               or (v_item.counted_weight_g - v_item.system_weight_g) < 0
             then 'adjustment_out' else 'adjustment_in' end,
        'Approved stock count ' || p_session_id::text || coalesce(': ' || v_item.difference_note, '')
      );
    end if;
  end loop;
  update public.stock_count_sessions set status='approved', approved_by=auth.uid(), approved_at=now()
  where id=p_session_id;
end;
$$;
revoke all on function public.svs_approve_stock_count(uuid) from public;
grant execute on function public.svs_approve_stock_count(uuid) to authenticated;
