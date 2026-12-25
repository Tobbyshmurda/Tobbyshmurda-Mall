-- Initial department catalogue. Safe to run more than once.
insert into public.departments (slug, name, description, sort_order)
values
  ('fashion', 'Fashion', 'Clothing, footwear, bags and personal style.', 10),
  ('phones-tablets', 'Phones & tablets', 'Smartphones, tablets and accessories.', 20),
  ('computers', 'Computers', 'Laptops, desktops, peripherals and accessories.', 30),
  ('spare-parts', 'Spare parts', 'Replacement parts for phones, computers, vehicles and more.', 40),
  ('foodstuffs', 'Foodstuffs', 'Fresh produce, grains, provisions and bulk food supplies.', 50),
  ('bars-restaurants', 'Bars & restaurants', 'Restaurant meals, menus, bars and hospitality ordering.', 60),
  ('home-living', 'Home & living', 'Furniture, appliances, kitchenware and home essentials.', 70),
  ('watches-accessories', 'Watches & accessories', 'Watches, jewellery and everyday accessories.', 80),
  ('automobiles', 'Automobiles', 'Cars, vans and vehicle-related listings.', 90),
  ('motorcycles', 'Motorcycles', 'Motorcycles, tricycles and related listings.', 100)
on conflict (slug) do update
set name = excluded.name,
    description = excluded.description,
    sort_order = excluded.sort_order;
