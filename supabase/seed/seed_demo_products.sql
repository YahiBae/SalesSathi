-- Sample data for Sagarmatha Mini Mart (safe to run again; resets these products)
do $$
declare b uuid; u uuid; r record; pid uuid; old integer; cid uuid;
begin
  select id, created_by into b, u from public.businesses
    where name = 'Sagarmatha Mini Mart' order by created_at limit 1;
  if b is null then raise exception 'Business not found'; end if;

  for r in select * from (values
  ('SKU-101','DDC Standard Milk 500ml','Dairy & Bakery',50,140,281),
  ('SKU-102','Nanglo White Bread 400g','Dairy & Bakery',80,308,154),
  ('SKU-103','Local Farm Eggs (Crate of 30)','Dairy & Bakery',565,154,77),
  ('SKU-104','Wai Wai Chicken Noodles 75g','Noodles & Snacks',20,832,416),
  ('SKU-105','Current Hot & Spicy Noodles 100g','Noodles & Snacks',50,420,210),
  ('SKU-106','Lays Classic Salted 52g','Noodles & Snacks',50,254,127),
  ('SKU-107','Jira Masino Rice 25kg','Staples & Grains',2570,86,43),
  ('SKU-108','Musuro Dal (Red Lentils) 1kg','Staples & Grains',175,76,151),
  ('SKU-109','Gyan Chakki Atta 5kg','Staples & Grains',380,186,93),
  ('SKU-110','Dhara Mustard Oil 1L','Cooking Essentials',325,250,125),
  ('SKU-111','Aayo Noon (Iodized Salt) 1kg','Cooking Essentials',25,340,170),
  ('SKU-112','Sugar 1kg','Cooking Essentials',110,366,183),
  ('SKU-113','Tokla Gold Tea 250g','Beverages',170,212,106),
  ('SKU-114','Coca-Cola 2.25L','Beverages',260,160,80),
  ('SKU-115','Aquafina Mineral Water 1L','Beverages',25,99,198),
  ('SKU-116','Dettol Bathing Soap 100g','Personal Care & Household',70,222,111),
  ('SKU-117','Close-Up Toothpaste 150g','Personal Care & Household',140,174,87),
  ('SKU-118','Wheel Detergent Powder 1kg','Personal Care & Household',150,218,109),
  ('SKU-119','Mustang Red Potatoes 1kg','Fresh Produce & Vegetables',70,440,220),
  ('SKU-120','Red Onions 1kg','Fresh Produce & Vegetables',95,370,185),
  ('SKU-121','Local Hybrid Tomatoes 1kg','Fresh Produce & Vegetables',75,402,201),
  ('SKU-122','Century Garam Masala 100g','Spices & Condiments',125,52,103),
  ('SKU-123','Century Turmeric Powder (Besar) 200g','Spices & Condiments',115,258,129),
  ('SKU-124','Dabur Honey 250g','Spices & Condiments',310,128,64),
  ('SKU-125','Nebico Thin Arrowroot Biscuits 200g','Biscuits & Confectionery',50,506,253),
  ('SKU-126','Britannia Good Day Cashew 100g','Biscuits & Confectionery',40,448,224),
  ('SKU-127','Cadbury Dairy Milk Chocolate 50g','Biscuits & Confectionery',115,322,161),
  ('SKU-128','Pampers Baby Dry Diapers (Medium 20s)','Baby & Health Care',710,96,48),
  ('SKU-129','Nestle Cerelac Wheat Apple 300g','Baby & Health Care',480,28,56),
  ('SKU-130','Horlicks Classic Malt 500g','Baby & Health Care',515,128,64),
  ('SKU-131','Valley Cold Store Chicken Momo (20 pcs)','Frozen & Ready-to-Eat',250,226,113),
  ('SKU-132','Safal Frozen Green Peas 500g','Frozen & Ready-to-Eat',200,174,87),
  ('SKU-133','Valley Cold Store Chicken Sausage 500g','Frozen & Ready-to-Eat',325,138,69),
  ('SKU-134','Natraj HB Pencils (Pack of 10)','Stationery & General Merchandise',85,160,80),
  ('SKU-135','Copy / Exercise Notebook 160 Pages','Stationery & General Merchandise',100,222,111),
  ('SKU-136','Eveready AA Alkaline Batteries (Pack of 4)','Stationery & General Merchandise',170,34,69)
  ) as t(sku, name, category, price, stock, reorder)
  loop
    insert into public.categories (business_id, name) values (b, r.category)
      on conflict (business_id, name) do nothing;
    select id into cid from public.categories where business_id = b and name = r.category;

    insert into public.products (business_id, category_id, sku, model_sku, name, price, reorder_level)
      values (b, cid, r.sku, r.sku, r.name, r.price, r.reorder)
      on conflict (business_id, sku) do update set category_id = excluded.category_id,
        model_sku = excluded.model_sku, name = excluded.name, price = excluded.price,
        reorder_level = excluded.reorder_level, is_active = true
      returning id, stock into pid, old;

    if r.stock <> old then
      update public.products set stock = r.stock where id = pid;
      insert into public.stock_movements (business_id, product_id, change, note, created_by)
        values (b, pid, r.stock - old, 'Demo opening stock', u);
    end if;
  end loop;

  delete from public.categories c where c.business_id = b
    and not exists (select 1 from public.products p where p.category_id = c.id);
end $$;
