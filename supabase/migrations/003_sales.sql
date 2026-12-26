create table public.sales (
  id uuid primary key default gen_random_uuid(),
  receipt_no bigint generated always as identity,
  business_id uuid not null references public.businesses(id) on delete cascade,
  cashier_id uuid not null references auth.users(id),
  request_id uuid not null,
  payment_method text not null check (payment_method in ('cash', 'qr', 'card')),
  total numeric(12,2) not null default 0,
  cash_received numeric(12,2),
  created_at timestamptz not null default now(),
  unique (business_id, request_id)
);

create table public.sale_items (
  id bigint generated always as identity primary key,
  sale_id uuid not null references public.sales(id) on delete cascade,
  business_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  unit_price numeric(10,2) not null,
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) generated always as (unit_price * quantity) stored,
  foreign key (business_id, product_id) references public.products (business_id, id)
);
create index on public.sale_items (sale_id);
create index on public.sales (business_id, created_at);

create function public.checkout(
  p_business uuid, p_items jsonb, p_payment text,
  p_request_id uuid, p_cash numeric default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_sale uuid; v_total numeric := 0; i record; p record;
begin
  if not public.is_member(p_business) then raise exception 'Not allowed'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Cart is empty'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
             where coalesce((e->>'qty')::int, 0) <= 0) then
    raise exception 'Invalid quantity';
  end if;

  insert into public.sales (business_id, cashier_id, request_id, payment_method, cash_received)
    values (p_business, auth.uid(), p_request_id, p_payment,
            case when p_payment = 'cash' then p_cash end)
    on conflict (business_id, request_id) do nothing
    returning id into v_sale;
  if v_sale is null then
    select id into v_sale from public.sales
      where business_id = p_business and request_id = p_request_id;
    return v_sale;
  end if;

  for i in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::int)::int as qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    select name, price, stock into p from public.products
      where id = i.pid and business_id = p_business and is_active for update;
    if not found then raise exception 'Product not available'; end if;
    if p.stock < i.qty then
      raise exception 'Not enough stock for % (% left)', p.name, p.stock;
    end if;

    update public.products set stock = stock - i.qty where id = i.pid;
    insert into public.sale_items (sale_id, business_id, product_id, product_name, unit_price, quantity)
      values (v_sale, p_business, i.pid, p.name, p.price, i.qty);
    insert into public.stock_movements (business_id, product_id, change, note)
      values (p_business, i.pid, -i.qty, 'Sale');
    v_total := v_total + p.price * i.qty;
  end loop;

  if p_payment = 'cash' and coalesce(p_cash, 0) < v_total then
    raise exception 'Cash received is less than the total';
  end if;
  update public.sales set total = v_total where id = v_sale;
  return v_sale;
end $$;

revoke execute on function public.checkout(uuid, jsonb, text, uuid, numeric) from public, anon;
grant execute on function public.checkout(uuid, jsonb, text, uuid, numeric) to authenticated;

alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
revoke all on public.sales, public.sale_items from anon, authenticated;
grant select on public.sales, public.sale_items to authenticated;
create policy "members read" on public.sales
  for select to authenticated using (public.is_member(business_id));
create policy "members read" on public.sale_items
  for select to authenticated using (public.is_member(business_id));
