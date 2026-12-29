-- CampusCart Migration 003: Server-Side RPC Functions

-- Normalize Indian mobile numbers to 10 digits
create or replace function public.normalize_indian_phone(p_phone text)
returns text
language plpgsql
immutable
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_phone, ''), '\D+', '', 'g');
  if char_length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := substring(v_digits from 3);
  elsif char_length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substring(v_digits from 2);
  end if;
  return v_digits;
end;
$$;

-- Place a guest order atomically.
-- Reads all prices and fees from the database and charges fees once per checkout.
-- Validates phone numbers and applies rate limits to reduce fake orders.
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

  -- Compute authoritative subtotal strictly from database prices
  select coalesce(sum(p.price * r.quantity), 0)::numeric(10, 2)
  into v_subtotal
  from tmp_requested_items r
  join public.products p on p.id = r.product_id;

  -- Fees charged once per checkout
  v_delivery_fee := v_settings.delivery_fee;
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

-- Shop owner (or admin) view of their own orders with only needed delivery details
create or replace function public.get_shop_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not public.is_admin() and not exists (
    select 1 from public.shops s where s.owner_id = auth.uid()
  ) then
    raise exception 'Not authorized to view shop orders.';
  end if;

  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb)
  into v_result
  from (
    select
      o.created_at,
      jsonb_build_object(
        'shop_order_id', so.id,
        'order_id', o.id,
        'order_number', o.order_number,
        'shop_id', s.id,
        'shop_name', s.name,
        'status', so.status,
        'customer_name', o.customer_name,
        'customer_phone', o.customer_phone,
        'hostel', o.hostel,
        'delivery_slot', o.delivery_slot,
        'created_at', o.created_at,
        'updated_at', so.updated_at,
        'items', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', oi.id,
              'product_id', oi.product_id,
              'name', oi.name,
              'quantity', oi.quantity,
              'unit_price', oi.unit_price
            ) order by oi.name
          )
          from public.order_items oi
          where oi.shop_order_id = so.id
        ), '[]'::jsonb)
      ) as row_json
    from public.shop_orders so
    join public.orders o on o.id = so.order_id
    join public.shops s on s.id = so.shop_id
    where public.is_admin() or public.is_shop_owner(so.shop_id)
  ) sub;

  return v_result;
end;
$$;

revoke all on function public.get_shop_orders() from public;
grant execute on function public.get_shop_orders() to authenticated;

-- Update status for a shop order (owner or admin only)
create or replace function public.update_shop_order_status(
  p_shop_order_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid;
begin
  if p_status not in ('pending', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled') then
    raise exception 'Invalid order status.';
  end if;

  select shop_id into v_shop_id
  from public.shop_orders
  where id = p_shop_order_id;

  if not found then
    raise exception 'Order not found.';
  end if;

  if not public.is_admin() and not public.is_shop_owner(v_shop_id) then
    raise exception 'Not authorized to update this order.';
  end if;

  update public.shop_orders
  set status = p_status,
      updated_at = now()
  where id = p_shop_order_id;
end;
$$;

revoke all on function public.update_shop_order_status(uuid, text) from public;
grant execute on function public.update_shop_order_status(uuid, text) to authenticated;

-- Admin: customer summary aggregated from guest orders by phone number
create or replace function public.admin_list_customers()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  return coalesce((
    select jsonb_agg(c order by c.last_order_at desc)
    from (
      select
        o.customer_phone,
        (array_agg(o.customer_name order by o.created_at desc))[1] as customer_name,
        (array_agg(o.hostel order by o.created_at desc))[1] as hostel,
        count(*)::integer as order_count,
        coalesce(sum(o.total), 0)::numeric(10, 2) as total_spent,
        coalesce(sum(o.delivery_fee + o.platform_fee), 0)::numeric(10, 2) as total_fees,
        max(o.created_at) as last_order_at
      from public.orders o
      group by o.customer_phone
    ) c
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_list_customers() from public;
grant execute on function public.admin_list_customers() to authenticated;

-- Admin: list Supabase Auth users so the admin can link shop owners without copying UUIDs
create or replace function public.admin_list_auth_users()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'user_id', u.id,
        'email', coalesce(u.email, ''),
        'role', sr.role,
        'created_at', u.created_at
      ) order by u.created_at desc
    )
    from auth.users u
    left join public.staff_roles sr on sr.user_id = u.id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_list_auth_users() from public;
grant execute on function public.admin_list_auth_users() to authenticated;

-- Admin: assign or update a staff role for an existing Supabase Auth user
create or replace function public.admin_set_staff_role(
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.';
  end if;

  if p_role not in ('shop', 'admin') then
    raise exception 'Role must be shop or admin.';
  end if;

  if p_user_id = auth.uid() and p_role <> 'admin' then
    raise exception 'You cannot remove your own admin role.';
  end if;

  select coalesce(email, '') into v_email
  from auth.users
  where id = p_user_id;

  if not found then
    raise exception 'User not found in Authentication.';
  end if;

  insert into public.staff_roles (user_id, email, role)
  values (p_user_id, v_email, p_role)
  on conflict (user_id) do update
  set role = excluded.role,
      email = excluded.email;
end;
$$;

revoke all on function public.admin_set_staff_role(uuid, text) from public;
grant execute on function public.admin_set_staff_role(uuid, text) to authenticated;
