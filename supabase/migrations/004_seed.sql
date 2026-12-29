-- CampusCart Migration 004: Initial Seed Data (Single Shop)
-- Safe to run more than once.

insert into public.settings (
  id,
  whatsapp_number,
  bw_rate,
  color_rate,
  delivery_fee,
  platform_fee,
  delivery_slots,
  hostels
)
values (
  1,
  '91XXXXXXXXXX',
  2,
  10,
  20,
  0,
  array['Lunch, 1 pm', 'Evening, 5 pm', 'Night, 8 pm'],
  array['Boys hostel A', 'Girls hostel A']
)
on conflict (id) do nothing;

-- Single starter shop
insert into public.shops (name, active)
select 'Main Shop', true
where not exists (select 1 from public.shops where name = 'Main Shop');

-- Categories matching campus-cart.html (line icon keys)
insert into public.categories (name, icon, sort_order, active)
values
  ('Snacks', 'Snacks', 1, true),
  ('Dairy', 'Dairy', 2, true),
  ('Drinks', 'Drinks', 3, true),
  ('Stationery', 'Stationery', 4, true),
  ('Care', 'Care', 5, true),
  ('Zerox', 'Zerox', 6, true)
on conflict (name) do nothing;

-- Starter products linked to Main Shop
with main_shop as (
  select id from public.shops where name = 'Main Shop' limit 1
),
seed_products (cat_name, name, description, price, suggested) as (
  values
    ('Snacks', 'Instant noodles', 'Single pack', 15.00, false),
    ('Snacks', 'Potato chips', 'Salted pack', 20.00, true),
    ('Snacks', 'Biscuits', 'Standard pack', 30.00, true),
    ('Dairy', 'Milk, 500 ml', 'Fresh pouch', 32.00, false),
    ('Dairy', 'Bread loaf', 'Sliced white loaf', 45.00, true),
    ('Drinks', 'Mango drink', 'Chilled pack', 20.00, false),
    ('Drinks', 'Cold coffee', 'Ready to drink bottle', 40.00, true),
    ('Stationery', 'Notebook', 'Ruled, 172 pages', 60.00, true),
    ('Stationery', 'Pen pack', 'Blue ballpoint pens', 50.00, false),
    ('Care', 'Soap', 'Single bar', 40.00, false),
    ('Care', 'Toothpaste', 'Regular tube', 55.00, true)
)
insert into public.products (shop_id, category_id, name, description, price, in_stock, active, suggested)
select
  ms.id,
  c.id,
  sp.name,
  sp.description,
  sp.price,
  true,
  true,
  sp.suggested
from seed_products sp
cross join main_shop ms
join public.categories c on c.name = sp.cat_name
where not exists (
  select 1 from public.products p where p.name = sp.name and p.shop_id = ms.id
);

-- Starter offer banners matching campus-cart.html
with seed_banners (cat_name, title, text, sort_order) as (
  values
    ('Snacks', 'Snacks delivered to your hostel', 'Noodles from ₹15 and chips from ₹20.', 1),
    ('Dairy', 'Milk ₹32, bread ₹45', 'Choose the 1 pm, 5 pm or 8 pm slot.', 2),
    ('Stationery', 'Notebooks and pens', 'Notebook ₹60, pen pack ₹50.', 3)
)
insert into public.banners (category_id, title, text, sort_order, active)
select c.id, sb.title, sb.text, sb.sort_order, true
from seed_banners sb
left join public.categories c on c.name = sb.cat_name
where not exists (
  select 1 from public.banners b where b.title = sb.title
);
