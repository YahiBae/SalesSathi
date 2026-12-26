create type public.member_role as enum ('owner', 'cashier');

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  address text,
  phone text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index on public.business_members (user_id);

create function public.is_member(bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.business_members
    where business_id = bid and user_id = auth.uid());
$$;

create function public.is_owner(bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.business_members
    where business_id = bid and user_id = auth.uid() and role = 'owner');
$$;

create function public.create_business(
  p_name text, p_address text default null, p_phone text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  insert into public.businesses (name, address, phone, created_by)
  values (trim(p_name), p_address, p_phone, auth.uid())
  returning id into v_id;
  insert into public.business_members (business_id, user_id, role)
  values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

revoke execute on function public.is_member(uuid), public.is_owner(uuid),
  public.create_business(text, text, text) from public, anon;
grant execute on function public.is_member(uuid), public.is_owner(uuid),
  public.create_business(text, text, text) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;

revoke all on public.businesses, public.business_members from anon, authenticated;
grant select on public.businesses, public.business_members to authenticated;
grant update (name, address, phone) on public.businesses to authenticated;
grant insert, delete on public.business_members to authenticated;

create policy "members read business" on public.businesses
  for select to authenticated using (public.is_member(id));
create policy "owner updates business" on public.businesses
  for update to authenticated
  using (public.is_owner(id)) with check (public.is_owner(id));

create policy "read own or owned memberships" on public.business_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_owner(business_id));
create policy "owner adds cashiers" on public.business_members
  for insert to authenticated
  with check (public.is_owner(business_id) and role = 'cashier');
create policy "owner removes cashiers" on public.business_members
  for delete to authenticated
  using (public.is_owner(business_id) and role = 'cashier');
