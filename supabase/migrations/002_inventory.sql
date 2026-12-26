create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  unique (business_id, name),
  unique (business_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid,
  sku text not null,
  model_sku text,
  name text not null check (char_length(trim(name)) > 0),
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  reorder_level integer not null default 10 check (reorder_level >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, sku),
  unique (business_id, id),
  foreign key (business_id, category_id)
    references public.categories (business_id, id)
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  change integer not null check (change <> 0),
  note text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (business_id, product_id)
    references public.products (business_id, id) on delete cascade
);

create function public.adjust_stock(p_product uuid, p_change integer, p_note text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_business uuid; v_stock integer;
begin
  select business_id into v_business from public.products where id = p_product;
  if v_business is null or not public.is_owner(v_business) then
    raise exception 'Not allowed';
  end if;
  update public.products set stock = stock + p_change
    where id = p_product returning stock into v_stock;
  insert into public.stock_movements (business_id, product_id, change, note)
    values (v_business, p_product, p_change, p_note);
  return v_stock;
end $$;

revoke execute on function public.adjust_stock(uuid, integer, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, text) to authenticated;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;

revoke all on public.categories, public.products, public.stock_movements
  from anon, authenticated;
grant select on public.categories, public.products, public.stock_movements to authenticated;
grant insert (business_id, name), update (name), delete on public.categories to authenticated;
grant insert (business_id, category_id, sku, model_sku, name, price, reorder_level)
  on public.products to authenticated;
grant update (category_id, sku, model_sku, name, price, reorder_level, is_active)
  on public.products to authenticated;

create policy "members read" on public.categories
  for select to authenticated using (public.is_member(business_id));
create policy "owner writes" on public.categories
  for all to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy "members read" on public.products
  for select to authenticated using (public.is_member(business_id));
create policy "owner writes" on public.products
  for all to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy "members read" on public.stock_movements
  for select to authenticated using (public.is_member(business_id));
