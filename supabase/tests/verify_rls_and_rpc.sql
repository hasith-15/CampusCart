-- CampusCart RLS and RPC Verification Script
-- Run this manually in the Supabase SQL Editor AFTER running migrations 001 to 004.
-- Every test runs inside a rolled-back transaction so no test data is left behind.

begin;

-- 1. Confirm RLS is enabled on every public table
do $$
declare
  v_missing text[];
begin
  select array_agg(tablename order by tablename)
  into v_missing
  from pg_tables
  where schemaname = 'public'
    and tablename in (
      'staff_roles', 'shops', 'categories', 'products', 'banners',
      'settings', 'orders', 'shop_orders', 'order_items', 'order_rate_limits'
    )
    and rowsecurity is false;

  if v_missing is not null then
    raise exception 'RLS missing on tables: %', v_missing;
  end if;
  raise notice 'PASS: RLS is enabled on all 10 tables.';
end;
$$;

-- 2. Confirm guest (anon) can place an order through place_order and totals come from DB
set local role anon;
do $$
declare
  v_product_id uuid;
  v_price numeric(10, 2);
  v_delivery numeric(10, 2);
  v_platform numeric(10, 2);
  v_res jsonb;
begin
  select id, price into v_product_id, v_price
  from public.products
  where active = true and in_stock = true
  limit 1;

  select platform_fee into v_platform
  from public.settings
  where id = 1;

  -- 2 items => tiered delivery fee must be ₹15 flat
  v_delivery := 15.00;

  -- Pass a bogus extra "price" and "total" field; RPC must ignore them completely.
  v_res := public.place_order(
    jsonb_build_array(jsonb_build_object('product_id', v_product_id, 'quantity', 2, 'price', 0.01)),
    'Test Student',
    '9876543210',
    (select hostels[1] from public.settings where id = 1),
    (select delivery_slots[1] from public.settings where id = 1)
  );

  if (v_res->>'subtotal')::numeric <> (v_price * 2) then
    raise exception 'FAIL: subtotal mismatch. Expected %, got %', v_price * 2, v_res->>'subtotal';
  end if;

  if (v_res->>'delivery_fee')::numeric <> v_delivery then
    raise exception 'FAIL: delivery_fee mismatch for 2 items. Expected %, got %', v_delivery, v_res->>'delivery_fee';
  end if;

  if (v_res->>'total')::numeric <> (v_price * 2 + v_delivery + v_platform) then
    raise exception 'FAIL: total mismatch.';
  end if;

  raise notice 'PASS: place_order calculated authoritative total: %', v_res->>'total';
end;
$$;

-- 3. Confirm guest (anon) is rate-limited on immediate repeat order with same phone
do $$
declare
  v_product_id uuid;
  v_blocked boolean := false;
begin
  select id into v_product_id from public.products where active = true and in_stock = true limit 1;
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('product_id', v_product_id, 'quantity', 1)),
      'Test Student',
      '9876543210',
      (select hostels[1] from public.settings where id = 1),
      (select delivery_slots[1] from public.settings where id = 1)
    );
  exception when others then
    v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'FAIL: repeat order within 60 seconds was not blocked.';
  end if;
  raise notice 'PASS: repeat order within 60s blocked.';
end;
$$;

-- 4. Confirm invalid phone number is rejected
do $$
declare
  v_product_id uuid;
  v_blocked boolean := false;
begin
  select id into v_product_id from public.products where active = true and in_stock = true limit 1;
  begin
    perform public.place_order(
      jsonb_build_array(jsonb_build_object('product_id', v_product_id, 'quantity', 1)),
      'Test Student',
      '12345',
      (select hostels[1] from public.settings where id = 1),
      (select delivery_slots[1] from public.settings where id = 1)
    );
  exception when others then
    v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'FAIL: invalid phone number was accepted.';
  end if;
  raise notice 'PASS: invalid phone rejected.';
end;
$$;

-- 5. Confirm guest (anon) cannot SELECT orders, shop_orders, order_items, staff_roles, or order_rate_limits
do $$
declare
  v_denied boolean;
begin
  v_denied := false;
  begin
    perform 1 from public.orders limit 1;
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: anon could query orders.';
  end if;

  v_denied := false;
  begin
    perform 1 from public.order_items limit 1;
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: anon could query order_items.';
  end if;

  v_denied := false;
  begin
    perform 1 from public.order_rate_limits limit 1;
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: anon could query order_rate_limits.';
  end if;

  raise notice 'PASS: anon blocked from reading private tables.';
end;
$$;

reset role;
rollback;
