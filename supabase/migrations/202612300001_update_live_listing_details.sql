-- Allow owners to correct text and pricing on a live listing without taking
-- the already-approved property off the public portal.
create or replace function public.update_my_live_listing_details(p_listing_id uuid, p_data jsonb)
returns public.listing_status
language plpgsql security definer set search_path = public
as $$
declare next_status public.listing_status;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'FORBIDDEN'; end if;
  if p_data is null
    or length(trim(coalesce(p_data->>'title',''))) not between 5 and 120
    or coalesce(p_data->>'property_type','') not in ('Apartment','Villa','Independent house','Plot','Commercial')
    or coalesce(p_data->>'purpose','') not in ('sale','rent')
    or coalesce(p_data->>'price_minor','') !~ '^[1-9][0-9]{0,14}$'
    or length(trim(coalesce(p_data->>'city',''))) not between 2 and 100
    or length(trim(coalesce(p_data->>'locality',''))) not between 2 and 150
    or length(trim(coalesce(p_data->>'description',''))) not between 20 and 2000
    or coalesce(p_data->>'contact_preference','') not in ('call','whatsapp','both')
    or length(trim(coalesce(p_data->>'contact_phone',''))) not between 8 and 20
    or coalesce(p_data->>'posted_by','') not in ('owner','broker','builder') then
    raise exception 'INVALID_LISTING_DETAILS';
  end if;
  update public.listings set
    title=trim(p_data->>'title'), property_type=p_data->>'property_type',
    purpose=(p_data->>'purpose')::public.listing_purpose, price_minor=(p_data->>'price_minor')::bigint,
    city=trim(p_data->>'city'), locality=trim(p_data->>'locality'), description=trim(p_data->>'description'),
    contact_preference=(p_data->>'contact_preference')::public.contact_preference,
    contact_phone=trim(p_data->>'contact_phone'), posted_by=p_data->>'posted_by', updated_at=now(), row_version=row_version+1
  where id=p_listing_id and owner_id=auth.uid() and status='published'
  returning status into next_status;
  if not found then raise exception 'LISTING_NOT_FOUND'; end if;
  return next_status;
end; $$;
revoke all on function public.update_my_live_listing_details(uuid,jsonb) from public, anon;
grant execute on function public.update_my_live_listing_details(uuid,jsonb) to authenticated;
