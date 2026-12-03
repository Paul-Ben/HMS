-- 0019_fix_void_adjustment_double_count.sql
--
-- Fixes a double count in folio balances.
--
-- private.ops_void_charge() marks the bill and its items as void, which already
-- removes the charges from public.folio_balance() (it only sums items where
-- is_void = false). It then also inserted a posted 'discount' folio adjustment
-- for the same amount, and folio_balance() subtracts posted adjustments as
-- well - so a voided folio ended up with a negative balance (for example
-- -146,200 on a voided 146,200 accommodation bill).
--
-- Voids are now recorded on the bill, its items and the general ledger
-- (financial_transactions with source_type = 'bill_void') only. The
-- financial_adjustments table stays what the schema documents it to be: folio
-- level credits, discounts and write-offs that change the balance exactly once.

create or replace function private.ops_void_charge(
  p_source_type text,
  p_source_id uuid,
  p_reason text,
  p_idempotency_key uuid
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_bill record;
  v_department_key text;
  v_revenue_code text;
  v_net numeric(14,2);
  v_lines jsonb;
  v_ledger_id uuid;
begin
  select b.*, f.hotel_id, f.guest_id, d.key as department_key
  into v_bill
  from public.bills b
  join public.folios f on f.id = b.folio_id
  left join public.departments d on d.id = b.department_id
  where b.source_type = p_source_type
    and b.source_id = p_source_id
    and b.status = 'posted'
  order by b.created_at desc
  limit 1;
  if not found then
    return;
  end if;

  v_net := greatest(v_bill.total - v_bill.tax, 0);
  v_revenue_code := case v_department_key
    when 'restaurant' then '4010'
    when 'kitchen' then '4010'
    when 'bar' then '4020'
    when 'laundry' then '4030'
    else '4000'
  end;

  update public.bills
  set status = 'void',
      voided_by = private.rpc_actor_profile_id(),
      voided_at = now(),
      void_reason = p_reason,
      updated_at = now(),
      updated_by = private.rpc_actor_profile_id()
  where id = v_bill.id;

  update public.bill_items
  set is_void = true,
      void_reason = p_reason
  where bill_id = v_bill.id and not is_void;

  v_lines := jsonb_build_array();
  if v_net > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('code', v_revenue_code, 'debit', v_net::text));
  end if;
  if v_bill.tax > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('code', '2100', 'debit', v_bill.tax::text));
  end if;
  v_lines := v_lines || jsonb_build_array(jsonb_build_object('code', '1100', 'credit', v_bill.total::text));

  v_ledger_id := private.post_ledger(
    v_bill.hotel_id,
    'adjustment',
    'bill_void',
    v_bill.id,
    'void ' || p_source_type || ': ' || p_reason,
    p_idempotency_key::text,
    v_lines,
    v_bill.department_id,
    v_bill.guest_id,
    v_bill.folio_id
  );
end;
$$;

-- Clean up the rows written by the previous implementation. They are
-- recognisable by the ledger transaction they point at (source_type =
-- 'bill_void'); the voided bill items already exclude the amount from the
-- folio balance, so keeping these rows double counts the void.
delete from public.financial_adjustments fa
where exists (
  select 1
  from public.financial_transactions ft
  where ft.id = fa.ledger_transaction_id
    and ft.source_type = 'bill_void'
);
