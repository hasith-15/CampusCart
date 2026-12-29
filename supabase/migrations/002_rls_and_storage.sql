-- CampusCart Migration 002: Row Level Security, Guards, and Storage Policies

-- Helper: check if current authenticated user is admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_roles sr
    where sr.user_id = auth.uid()
      and sr.role = 'admin'
  );
$$;

-- Helper: check if current authenticated user owns a given shop
create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shops s
    join public.staff_roles sr on sr.user_id = s.owner_id
    where s.id = p_shop_id
      and s.owner_id = auth.uid()
      and sr.role in ('shop', 'admin')
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.is_shop_owner(uuid) from public;
grant execute on function public.is_shop_owner(uuid) to authenticated;

-- Trigger: allow shop owners to toggle ONLY in_stock on their own products
create or replace function public.guard_product_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if not public.is_shop_owner(old.shop_id) then
    raise exception 'Not authorized to update this product.';
  end if;

  if new.id is distinct from old.id
     or new.shop_id is distinct from old.shop_id
     or new.category_id is distinct from old.category_id
     or new.name is distinct from old.name
     or new.description is distinct from old.description
     or new.image_url is distinct from old.image_url
     or new.price is distinct from old.price
     or new.active is distinct from old.active
     or new.suggested is distinct from old.suggested then
    raise exception 'Shops may only update stock availability.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_product_update on public.products;
create trigger trg_guard_product_update
  before update on public.products
  for each row
  execute function public.guard_product_update();

-- Trigger: keep shop_orders.updated_at fresh
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_shop_orders_updated_at on public.shop_orders;
create trigger trg_shop_orders_updated_at
  before update on public.shop_orders
  for each row
  execute function public.touch_updated_at();

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at
  before update on public.settings
  for each row
  execute function public.touch_updated_at();

-- Enable Row Level Security on every table
alter table public.staff_roles enable row level security;
alter table public.shops enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.banners enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.shop_orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_rate_limits enable row level security;

-- Lock down table privileges so anon can never mutate or read private tables
revoke all on public.staff_roles from anon;
revoke all on public.orders from anon;
revoke all on public.shop_orders from anon;
revoke all on public.order_items from anon;
revoke all on public.order_rate_limits from anon, authenticated;

-- staff_roles policies
drop policy if exists "staff_roles_select_self_or_admin" on public.staff_roles;
create policy "staff_roles_select_self_or_admin"
  on public.staff_roles for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "staff_roles_admin_insert" on public.staff_roles;
create policy "staff_roles_admin_insert"
  on public.staff_roles for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "staff_roles_admin_update" on public.staff_roles;
create policy "staff_roles_admin_update"
  on public.staff_roles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "staff_roles_admin_delete" on public.staff_roles;
create policy "staff_roles_admin_delete"
  on public.staff_roles for delete
  to authenticated
  using (public.is_admin());

-- shops policies
drop policy if exists "shops_select_public_or_owner_or_admin" on public.shops;
create policy "shops_select_public_or_owner_or_admin"
  on public.shops for select
  to anon, authenticated
  using (active = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "shops_admin_insert" on public.shops;
create policy "shops_admin_insert"
  on public.shops for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "shops_admin_update" on public.shops;
create policy "shops_admin_update"
  on public.shops for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "shops_admin_delete" on public.shops;
create policy "shops_admin_delete"
  on public.shops for delete
  to authenticated
  using (public.is_admin());

-- categories policies
drop policy if exists "categories_select_active_or_admin" on public.categories;
create policy "categories_select_active_or_admin"
  on public.categories for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "categories_admin_insert" on public.categories;
create policy "categories_admin_insert"
  on public.categories for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "categories_admin_update" on public.categories;
create policy "categories_admin_update"
  on public.categories for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "categories_admin_delete" on public.categories;
create policy "categories_admin_delete"
  on public.categories for delete
  to authenticated
  using (public.is_admin());

-- products policies
drop policy if exists "products_select_public_or_owner_or_admin" on public.products;
create policy "products_select_public_or_owner_or_admin"
  on public.products for select
  to anon, authenticated
  using (active = true or public.is_shop_owner(shop_id) or public.is_admin());

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert"
  on public.products for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "products_update_admin_or_shop_stock" on public.products;
create policy "products_update_admin_or_shop_stock"
  on public.products for update
  to authenticated
  using (public.is_admin() or public.is_shop_owner(shop_id))
  with check (public.is_admin() or public.is_shop_owner(shop_id));

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete"
  on public.products for delete
  to authenticated
  using (public.is_admin());

-- banners policies
drop policy if exists "banners_select_active_or_admin" on public.banners;
create policy "banners_select_active_or_admin"
  on public.banners for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "banners_admin_insert" on public.banners;
create policy "banners_admin_insert"
  on public.banners for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "banners_admin_update" on public.banners;
create policy "banners_admin_update"
  on public.banners for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "banners_admin_delete" on public.banners;
create policy "banners_admin_delete"
  on public.banners for delete
  to authenticated
  using (public.is_admin());

-- settings policies
drop policy if exists "settings_select_public" on public.settings;
create policy "settings_select_public"
  on public.settings for select
  to anon, authenticated
  using (id = 1);

drop policy if exists "settings_admin_insert" on public.settings;
create policy "settings_admin_insert"
  on public.settings for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "settings_admin_update" on public.settings;
create policy "settings_admin_update"
  on public.settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- orders policies (strictly admin only; shops read scoped delivery fields via get_shop_orders RPC)
drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select"
  on public.orders for select
  to authenticated
  using (public.is_admin());

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete"
  on public.orders for delete
  to authenticated
  using (public.is_admin());

-- shop_orders policies (no direct insert from client)
drop policy if exists "shop_orders_select_owner_or_admin" on public.shop_orders;
create policy "shop_orders_select_owner_or_admin"
  on public.shop_orders for select
  to authenticated
  using (public.is_admin() or public.is_shop_owner(shop_id));

drop policy if exists "shop_orders_admin_delete" on public.shop_orders;
create policy "shop_orders_admin_delete"
  on public.shop_orders for delete
  to authenticated
  using (public.is_admin());

-- order_items policies (no direct insert/update/delete from client)
drop policy if exists "order_items_select_owner_or_admin" on public.order_items;
create policy "order_items_select_owner_or_admin"
  on public.order_items for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.shop_orders so
      where so.id = order_items.shop_order_id
        and public.is_shop_owner(so.shop_id)
    )
  );

-- order_rate_limits has RLS enabled and intentionally zero policies.
-- Only SECURITY DEFINER function place_order can touch it.

-- Storage bucket for product and banner images (never print files)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campuscart-media',
  'campuscart-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "campuscart_media_public_read" on storage.objects;
create policy "campuscart_media_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'campuscart-media');

drop policy if exists "campuscart_media_admin_insert" on storage.objects;
create policy "campuscart_media_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'campuscart-media' and public.is_admin());

drop policy if exists "campuscart_media_admin_update" on storage.objects;
create policy "campuscart_media_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'campuscart-media' and public.is_admin())
  with check (bucket_id = 'campuscart-media' and public.is_admin());

drop policy if exists "campuscart_media_admin_delete" on storage.objects;
create policy "campuscart_media_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'campuscart-media' and public.is_admin());
