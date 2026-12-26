create or replace function public.add_cashier(p_business uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.is_owner(p_business) then raise exception 'Not allowed'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'No account with that email. Ask them to sign up first.';
  end if;
  if exists (select 1 from public.business_members where user_id = v_user) then
    raise exception 'That account already belongs to a business';
  end if;
  insert into public.business_members (business_id, user_id, role)
    values (p_business, v_user, 'cashier');
end $$;

create or replace function public.list_cashiers(p_business uuid)
returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text
  from public.business_members m join auth.users u on u.id = m.user_id
  where m.business_id = p_business and m.role = 'cashier'
    and public.is_owner(p_business);
$$;

revoke execute on function public.add_cashier(uuid, text), public.list_cashiers(uuid)
  from public, anon;
grant execute on function public.add_cashier(uuid, text), public.list_cashiers(uuid)
  to authenticated;

alter policy "members read" on public.monthly_sales_history
  using (public.is_owner(business_id));
