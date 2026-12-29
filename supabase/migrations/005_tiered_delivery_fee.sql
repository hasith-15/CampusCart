-- CampusCart Migration 005: Tiered Delivery Fee in place_order
-- Rule (total item quantity across the cart):
--   1 to 2 items -> ₹15 flat
--   3 items      -> ₹10 per item (₹30)
--   4+ items     -> ₹6 per item (4 = ₹24, 5 = ₹30, etc.)

create or replace function public.calculate_delivery_fee(p_total_qty integer)
returns numeric(10, 2)
language plpgsql
immutable
as $$
begin
  if coalesce(p_total_qty, 0) <= 0 then
    return 0.00;
  elsif p_total_qty <= 2 then
    return 15.00;
  elsif p_total_qty = 3 then
    return (p_total_qty * 10)::numeric(10, 2);
  else
    return (p_total_qty * 6)::numeric(10, 2);
  end if;
end;
$$;

revoke all on function public.calculate_delivery_fee(integer) from public;
grant execute on function public.calculate_delivery_fee(integer) to anon, authenticated;

create or replace function public.place_order(
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_hostel text,
  p_delivery_slot text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_phone text;
  v_hostel text;
  v_slot text;
  v_settings public.settings%rowtype;
  v_headers jsonb;
  v_ip text;
  v_recent_phone_60s integer;
  v_recent_phone_15m integer;
  v_recent_ip_15m integer;
  v_item_count integer;
  v_total_qty integer := 0;
  v_subtotal numeric(10, 2) := 0;
  v_delivery_fee numeric(10, 2);
  v_platform_fee numeric(10, 2);
  v_total numeric(10, 2);
  v_order_id uuid;
  v_order_number integer;
  v_created_at timestamptz;
  v_items_summary jsonb := '[]'::jsonb;
  v_shop_rec record;
  v_shop_order_id uuid;
  v_line record;
  v_missing_count integer;
begin
  -- Validate customer details
  v_name := trim(coalesce(p_customer_name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Enter a valid name (2 to 80 characters).';
  end if;

  v_phone := public.normalize_indian_phone(p_customer_phone);
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit mobile number.';
  end if;

  select * into v_settings from public.settings where id = 1;
  if not found then
    raise exception 'Store settings are not configured yet.';
  end if;

  v_hostel := trim(coalesce(p_hostel, ''));
  if not (v_hostel = any(v_settings.hostels)) then
    raise exception 'Choose a valid hostel from the list.';
  end if;

  v_slot := trim(coalesce(p_delivery_slot, ''));
  if not (v_slot = any(v_settings.delivery_slots)) then
    raise exception 'Choose a valid delivery slot from the list.';
  end if;

  -- Validate items payload shape
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Add at least one item to place an order.';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if v_item_count < 1 then
    raise exception 'Add at least one item to place an order.';
  end if;
  if v_item_count > 30 then
    raise exception 'Too many distinct items in one order.';
  end if;

  -- Extract client IP from PostgREST request headers when available
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := coalesce(
      nullif(trim(v_headers->>'cf-connecting-ip'), ''),
      nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), '')
    );
  exception when others then
    v_ip := null;
  end;

  -- Prune old rate limit records (older than 24 hours)
  delete from public.order_rate_limits
  where created_at < now() - interval '24 hours';

  -- Enforce cooldown and rate limits (never reveal stored order details)
  select count(*) into v_recent_phone_60s
  from public.order_rate_limits
  where phone = v_phone
    and created_at >= now() - interval '60 seconds';

  if v_recent_phone_60s >= 1 then
    raise exception 'Please wait a minute before placing another order.';
  end if;

  select count(*) into v_recent_phone_15m
  from public.order_rate_limits
  where phone = v_phone
    and created_at >= now() - interval '15 minutes';

  if v_recent_phone_15m >= 3 then
    raise exception 'Too many orders placed recently. Please wait a few minutes and try again.';
  end if;

  if v_ip is not null then
    select count(*) into v_recent_ip_15m
    from public.order_rate_limits
    where ip_address = v_ip
      and created_at >= now() - interval '15 minutes';

    if v_recent_ip_15m >= 5 then
      raise exception 'Too many orders placed recently. Please wait a few minutes and try again.';
    end if;
  end if;

  -- Aggregate requested quantities into a temp table
  create temp table if not exists tmp_requested_items (
    product_id uuid primary key,
    quantity integer not null
  ) on commit drop;
  truncate tmp_requested_items;

  begin
    insert into tmp_requested_items (product_id, quantity)
    select
      (elem->>'product_id')::uuid,
      sum((elem->>'quantity')::integer)::integer
    from jsonb_array_elements(p_items) as elem
    group by (elem->>'product_id')::uuid;
  exception when others then
    raise exception 'Invalid cart items.';
  end;

  if exists (select 1 from tmp_requested_items where quantity < 1 or quantity > 20) then
    raise exception 'Each item quantity must be between 1 and 20.';
  end if;

  -- Verify every requested product exists, is active, in stock, and belongs to an active shop
  select count(*) into v_missing_count
  from tmp_requested_items r
  left join public.products p on p.id = r.product_id
  left join public.shops s on s.id = p.shop_id
  where p.id is null
     or p.active is not true
     or p.in_stock is not true
     or s.id is null
     or s.active is not true;

  if v_missing_count > 0 then
    raise exception 'One or more items in your cart are unavailable or out of stock.';
  end if;

  -- Compute authoritative subtotal and total item quantity strictly from database prices
  select
    coalesce(sum(p.price * r.quantity), 0)::numeric(10, 2),
    coalesce(sum(r.quantity), 0)::integer
  into v_subtotal, v_total_qty
  from tmp_requested_items r
  join public.products p on p.id = r.product_id;

  -- Tiered delivery fee based on total item quantity; platform fee charged once per checkout
  v_delivery_fee := public.calculate_delivery_fee(v_total_qty);
  v_platform_fee := v_settings.platform_fee;
  v_total := (v_subtotal + v_delivery_fee + v_platform_fee)::numeric(10, 2);

  -- Create master order
  insert into public.orders (
    customer_name,
    customer_phone,
    hostel,
    delivery_slot,
    subtotal,
    delivery_fee,
    platform_fee,
    total
  )
  values (
    v_name,
    v_phone,
    v_hostel,
    v_slot,
    v_subtotal,
    v_delivery_fee,
    v_platform_fee,
    v_total
  )
  returning id, order_number, created_at
  into v_order_id, v_order_number, v_created_at;

  -- Create one shop_order per distinct shop in the cart
  for v_shop_rec in
    select distinct p.shop_id
    from tmp_requested_items r
    join public.products p on p.id = r.product_id
  loop
    insert into public.shop_orders (order_id, shop_id, status)
    values (v_order_id, v_shop_rec.shop_id, 'pending')
    returning id into v_shop_order_id;

    for v_line in
      select p.id as product_id, p.name, p.price as unit_price, r.quantity
      from tmp_requested_items r
      join public.products p on p.id = r.product_id
      where p.shop_id = v_shop_rec.shop_id
      order by p.name
    loop
      insert into public.order_items (
        shop_order_id,
        product_id,
        name,
        quantity,
        unit_price
      )
      values (
        v_shop_order_id,
        v_line.product_id,
        v_line.name,
        v_line.quantity,
        v_line.unit_price
      );

      v_items_summary := v_items_summary || jsonb_build_object(
        'product_id', v_line.product_id,
        'name', v_line.name,
        'quantity', v_line.quantity,
        'unit_price', v_line.unit_price
      );
    end loop;
  end loop;

  -- Record rate limit entry
  insert into public.order_rate_limits (phone, ip_address)
  values (v_phone, v_ip);

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'code', 'CC-' || v_order_number::text,
    'customer_name', v_name,
    'customer_phone', v_phone,
    'hostel', v_hostel,
    'delivery_slot', v_slot,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'platform_fee', v_platform_fee,
    'total', v_total,
    'items', v_items_summary,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.place_order(jsonb, text, text, text, text) from public;
grant execute on function public.place_order(jsonb, text, text, text, text) to anon, authenticated;
