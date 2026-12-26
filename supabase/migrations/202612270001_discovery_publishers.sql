-- Only return the public catalogue identity, never private profile fields.
create or replace function public.get_discovery_publishers(p_ids uuid[])
returns table(listing_id uuid, display_name text, public_handle text)
language sql stable security definer set search_path = ''
as $$
  select l.id, coalesce(nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), p.public_handle), p.public_handle::text
  from public.listings l join public.profiles p on p.id = l.owner_id
  where l.id = any(p_ids[1:100]) and l.status = 'published' and l.is_available
    and l.posted_by in ('broker', 'builder', 'agent') and p.is_active
    and p.account_type in ('broker', 'builder') and p.public_handle is not null;
$$;
revoke all on function public.get_discovery_publishers(uuid[]) from public;
grant execute on function public.get_discovery_publishers(uuid[]) to anon, authenticated;
