create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  phone text,
  unique (business_id, name),
  unique (business_id, id)
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  supplier_id uuid not null,
  request_id uuid not null,
  total numeric(12,2) not null default 0,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (business_id, request_id),
  foreign key (business_id, supplier_id) references public.suppliers (business_id, id)
);

create table public.purchase_items (
  id bigint generated always as identity primary key,
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  business_id uuid not null,
  product_id uuid not null,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(10,2) not null check (unit_cost >= 0),
  foreign key (business_id, product_id) references public.products (business_id, id)
);

create function public.receive_purchase(
  p_business uuid, p_supplier uuid, p_items jsonb, p_request_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_total numeric := 0; i record;
begin
  if not public.is_owner(p_business) then raise exception 'Not allowed'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'No items'; end if;

  insert into public.purchases (business_id, supplier_id, request_id, created_by)
    values (p_business, p_supplier, p_request_id, auth.uid())
    on conflict (business_id, request_id) do nothing
    returning id into v_id;
  if v_id is null then
    select id into v_id from public.purchases
      where business_id = p_business and request_id = p_request_id;
    return v_id;
  end if;

  for i in
    select (e->>'product_id')::uuid as pid, (e->>'qty')::int as qty,
           (e->>'cost')::numeric as cost
    from jsonb_array_elements(p_items) e order by 1
  loop
    update public.products set stock = stock + i.qty
      where id = i.pid and business_id = p_business;
    if not found then raise exception 'Product not found'; end if;
    insert into public.purchase_items (purchase_id, business_id, product_id, quantity, unit_cost)
      values (v_id, p_business, i.pid, i.qty, i.cost);
    insert into public.stock_movements (business_id, product_id, change, note)
      values (p_business, i.pid, i.qty, 'Purchase');
    v_total := v_total + i.qty * i.cost;
  end loop;

  update public.purchases set total = v_total where id = v_id;
  return v_id;
end $$;

revoke execute on function public.receive_purchase(uuid, uuid, jsonb, uuid) from public, anon;
grant execute on function public.receive_purchase(uuid, uuid, jsonb, uuid) to authenticated;

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
revoke all on public.suppliers, public.purchases, public.purchase_items from anon, authenticated;
grant select on public.suppliers, public.purchases, public.purchase_items to authenticated;
grant insert (business_id, name, phone), update (name, phone) on public.suppliers to authenticated;

create policy "owner manages suppliers" on public.suppliers
  for all to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy "owner reads purchases" on public.purchases
  for select to authenticated using (public.is_owner(business_id));
create policy "owner reads purchase items" on public.purchase_items
  for select to authenticated using (public.is_owner(business_id));
