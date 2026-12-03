-- 0018_fix_cancel_reservation.sql
--
-- Fixes public.cancel_reservation():
--
-- 1. Locking bug: the function selected the reservation with a LEFT JOIN to
--    reservation_room_assignments and then used "FOR UPDATE". PostgreSQL rejects
--    that with "FOR UPDATE cannot be applied to the nullable side of an outer
--    join", so every cancellation failed. The reservation row is now locked on
--    its own and the primary assignment is read separately.
-- 2. Room release: the room allocation hold *and* the room assignment rows
--    are released, so a cancelled stay cannot keep a room allocated.
-- 3. Financial cleanup: the accommodation bill posted by create_reservation is
--    voided (with a matching ledger reversal) when no payment was taken. When a
--    cancellation fee applies, the fee is posted as a folio charge instead of
--    leaving the guest liable for the whole stay. Folios with money already
--    attached are left open for finance to refund or settle manually.

create or replace function public.cancel_reservation(
  p_reservation_id uuid,
  p_reason text,
  p_charge_fee boolean default true
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_reservation record;
  v_policy record;
  v_fee numeric(14,2) := 0;
  v_rate numeric(14,2) := 0;
  v_folio record;
  v_has_money boolean := false;
  v_bill_id uuid;
  v_item_id uuid;
  v_fee_key uuid;
begin
  if not private.rpc_is_service_role() then
    if not private.has_permission('reservation.cancel')
       and not private.guest_owns_reservation(p_reservation_id) then
      raise exception 'not allowed to cancel reservation' using errcode = '42501';
    end if;
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'cancellation reason is required' using errcode = '22023';
  end if;

  -- Lock the reservation row on its own. Locking a nullable side of an outer
  -- join is not allowed, so the primary room assignment is read separately.
  select r.* into v_reservation
  from public.reservations r
  where r.id = p_reservation_id
  for update;
  if not found then
    raise exception 'reservation not found' using errcode = '22023';
  end if;
  if v_reservation.status not in ('pending', 'confirmed') then
    raise exception 'reservation status % cannot be cancelled', v_reservation.status using errcode = '23514';
  end if;

  select rra.nightly_rate into v_rate
  from public.reservation_room_assignments rra
  where rra.reservation_id = p_reservation_id and rra.is_primary
  limit 1;
  v_rate := coalesce(v_rate, 0);

  select cp.* into v_policy
  from public.cancellation_policies cp
  where cp.id = v_reservation.cancellation_policy_id;

  if p_charge_fee and v_policy.id is not null
     and now() >= (v_reservation.check_in::timestamp - (v_policy.free_cancellation_hours || ' hours')::interval) then
    if v_policy.charge_type = 'fixed' then
      v_fee := coalesce(v_policy.charge_value, 0);
    elsif v_policy.charge_type = 'percentage' then
      v_fee := round(v_reservation.accommodation_total * coalesce(v_policy.charge_value, 0) / 100, 2);
    elsif v_policy.charge_type = 'first_night' then
      v_fee := v_rate;
    end if;
  end if;

  -- Release the room: holds and assignments both stop blocking the dates.
  delete from public.room_allocation_holds where reservation_id = p_reservation_id;
  delete from public.reservation_room_assignments where reservation_id = p_reservation_id;

  -- Any payment that was started but not completed is abandoned.
  update public.payments
  set status = 'failed'
  where reservation_id = p_reservation_id and status = 'pending';

  select f.* into v_folio
  from public.folios f
  where f.reservation_id = p_reservation_id and f.type = 'guest'
  order by f.created_at desc
  limit 1;

  if found then
    select exists (
      select 1
      from public.payments p
      where p.folio_id = v_folio.id
        and p.status in ('successful', 'pending', 'pending_verification', 'partially_refunded', 'refunded')
    ) into v_has_money;

    if not v_has_money then
      -- Void the accommodation charges and reverse the ledger entry that
      -- create_reservation posted for them.
      perform private.ops_void_charge(
        'reservation',
        p_reservation_id,
        'reservation cancelled: ' || p_reason,
        private.ops_uuid_key('reservation-cancel:' || p_reservation_id::text)
      );

      if v_fee > 0 then
        -- The guest keeps a cancellation fee; post it as a folio charge.
        v_fee_key := private.ops_uuid_key('reservation-cancel-fee:' || p_reservation_id::text);

        insert into public.bills (
          folio_id, department_id, source_type, source_id,
          subtotal, tax, discount, total, status, posted_by, posted_at
        )
        values (
          v_folio.id, null, 'reservation_cancellation_fee', p_reservation_id,
          v_fee, 0, 0, v_fee, 'posted', private.rpc_actor_profile_id(), now()
        )
        returning id into v_bill_id;

        insert into public.bill_items (
          bill_id, folio_id, description, quantity, unit_price, tax_rate,
          tax_amount, discount, total, source_type, source_id,
          source_line_id, posted_by, posted_at
        )
        values (
          v_bill_id, v_folio.id, 'Cancellation fee', 1, v_fee, 0,
          0, 0, v_fee, 'reservation_cancellation_fee', p_reservation_id,
          v_fee_key, private.rpc_actor_profile_id(), now()
        )
        returning id into v_item_id;

        perform private.post_ledger(
          v_folio.hotel_id,
          'charge',
          'reservation_cancellation_fee',
          v_item_id,
          'Cancellation fee: ' || p_reason,
          v_fee_key::text,
          jsonb_build_array(
            jsonb_build_object('code', '1100', 'debit', v_fee::text),
            jsonb_build_object('code', '4000', 'credit', v_fee::text)
          ),
          null,
          v_folio.guest_id,
          v_folio.id
        );
      else
        update public.folios
        set status = 'void', closed_at = now()
        where id = v_folio.id and status = 'open';
      end if;
    end if;
  end if;

  update public.reservations
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = private.rpc_actor_profile_id(),
      cancellation_reason = p_reason,
      cancellation_fee = v_fee
  where id = p_reservation_id;
end;
$$;

revoke all on function public.cancel_reservation(uuid, text, boolean) from public, anon;
grant execute on function public.cancel_reservation(uuid, text, boolean) to authenticated, service_role;
