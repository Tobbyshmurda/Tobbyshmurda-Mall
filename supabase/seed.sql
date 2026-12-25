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

-- Initial category catalogue.
insert into public.categories (department_slug, slug, name, sort_order) values
('fashion','clothing','Clothing',10),('fashion','footwear','Footwear',20),('fashion','bags','Bags',30),('fashion','accessories','Accessories',40),
('phones-tablets','smartphones','Smartphones',10),('phones-tablets','tablets','Tablets',20),('phones-tablets','phone-accessories','Phone accessories',30),
('computers','laptops','Laptops',10),('computers','desktops','Desktops',20),('computers','computer-accessories','Computer accessories',30),
('spare-parts','phone-parts','Phone spare parts',10),('spare-parts','computer-parts','Computer spare parts',20),('spare-parts','auto-parts','Automobile spare parts',30),('spare-parts','motorcycle-parts','Motorcycle spare parts',40),
('foodstuffs','grains','Grains & cereals',10),('foodstuffs','vegetables','Vegetables',20),('foodstuffs','fruits','Fruits',30),('foodstuffs','meat-fish','Meat & fish',40),('foodstuffs','provisions','Provisions',50),
('bars-restaurants','restaurants','Restaurants',10),('bars-restaurants','bars','Bars & lounges',20),('bars-restaurants','meals','Meals & dishes',30),('bars-restaurants','drinks','Drinks',40),
('home-living','furniture','Furniture',10),('home-living','appliances','Home appliances',20),('home-living','kitchenware','Kitchenware',30),
('watches-accessories','watches','Watches',10),('watches-accessories','jewellery','Jewellery',20),('watches-accessories','accessories','Personal accessories',30),
('automobiles','cars','Cars',10),('automobiles','vans','Vans & buses',20),('automobiles','auto-accessories','Auto accessories',30),
('motorcycles','motorcycles','Motorcycles',10),('motorcycles','tricycles','Tricycles',20),('motorcycles','riding-gear','Riding gear',30)
on conflict (department_slug, slug) do update
set name = excluded.name, sort_order = excluded.sort_order;
