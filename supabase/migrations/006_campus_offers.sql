-- CampusCart Migration 006: Dedicated campus_offers table
-- Separates the compact Campus Offers cards (below Popular Products)
-- from the top auto-sliding advertising Hero Banners (public.banners).

create table if not exists public.campus_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  text text not null default '',
  image_url text,
  category_id uuid references public.categories(id) on delete set null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_campus_offers_sort on public.campus_offers(sort_order);

alter table public.campus_offers enable row level security;

drop policy if exists "campus_offers_select_active_or_admin" on public.campus_offers;
create policy "campus_offers_select_active_or_admin"
  on public.campus_offers for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "campus_offers_admin_insert" on public.campus_offers;
create policy "campus_offers_admin_insert"
  on public.campus_offers for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "campus_offers_admin_update" on public.campus_offers;
create policy "campus_offers_admin_update"
  on public.campus_offers for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "campus_offers_admin_delete" on public.campus_offers;
create policy "campus_offers_admin_delete"
  on public.campus_offers for delete
  to authenticated
  using (public.is_admin());

-- Starter Campus Offers (uses clean category artwork automatically when image_url is null)
with seed_offers (cat_name, title, text, sort_order) as (
  values
    ('Snacks', 'Snacks delivered to your hostel', 'Noodles from ₹15 and chips from ₹20.', 1),
    ('Dairy', 'Milk ₹32, bread ₹45', 'Choose the 1 pm, 5 pm or 8 pm slot.', 2),
    ('Stationery', 'Notebooks and pens', 'Notebook ₹60, pen pack ₹50.', 3)
)
insert into public.campus_offers (category_id, title, text, sort_order, active)
select c.id, so.title, so.text, so.sort_order, true
from seed_offers so
left join public.categories c on c.name = so.cat_name
where not exists (
  select 1 from public.campus_offers co where co.title = so.title
);
