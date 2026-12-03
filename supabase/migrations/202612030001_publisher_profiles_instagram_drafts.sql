-- Optional profile email, publisher catalogue handles, Instagram account claims,
-- Instagram drafts, and explicit broker attribution.
alter table public.profiles alter column email drop not null;
alter table public.profiles
  add column if not exists public_handle text generated always as
    ('user-' || substr(replace(id::text, '-', ''), 1, 12)) stored;
create unique index if not exists profiles_instagram_id_unique_idx
  on public.profiles (lower(instagram_id)) where instagram_id is not null;

do $$
declare constraint_row record;
begin
  for constraint_row in
    select conname from pg_constraint
    where conrelid = 'public.listings'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%posted_by%'
  loop
    execute format('alter table public.listings drop constraint %I', constraint_row.conname);
  end loop;
end $$;
update public.listings set posted_by = 'broker' where posted_by = 'agent';
alter table public.listings add constraint listings_posted_by_check
  check (posted_by in ('owner', 'broker', 'builder'));

create table if not exists public.instagram_reel_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  instagram_media_id text not null check (instagram_media_id ~ '^[0-9]{1,32}$'),
  permalink text not null check (permalink ~ '^https://(www\.)?instagram\.com/(reel|reels|p)/[A-Za-z0-9_-]+/?$'),
  username text,
  caption text not null default '',
  timestamp timestamptz,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists instagram_reel_drafts_media_id_unique
  on public.instagram_reel_drafts (instagram_media_id);
create index if not exists instagram_reel_drafts_owner_updated_idx
  on public.instagram_reel_drafts (owner_id, updated_at desc);
alter table public.instagram_reel_drafts enable row level security;
revoke all on public.instagram_reel_drafts from anon, authenticated;
grant select, insert, update, delete on public.instagram_reel_drafts to authenticated;
drop policy if exists instagram_reel_drafts_owner_all on public.instagram_reel_drafts;
create policy instagram_reel_drafts_owner_all on public.instagram_reel_drafts
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create or replace function public.complete_phone_registration(
  p_first_name text, p_last_name text, p_email text, p_instagram_id text,
  p_account_type text, p_operating_city text default null
) returns public.profiles language plpgsql security definer
set search_path = public, auth as $$
declare
  current_user_id uuid := auth.uid();
  verified_phone text;
  normalized_instagram text := nullif(regexp_replace(trim(coalesce(p_instagram_id,'')), '^@', ''), '');
  normalized_city text := nullif(trim(coalesce(p_operating_city,'')), '');
  normalized_email text := nullif(lower(trim(coalesce(p_email,''))), '');
  result public.profiles;
begin
  if auth.role() <> 'authenticated' or current_user_id is null then raise exception 'UNAUTHENTICATED' using errcode='28000'; end if;
  select phone into verified_phone from auth.users where id=current_user_id and phone_confirmed_at is not null;
  if verified_phone is null then raise exception 'PHONE_NOT_VERIFIED' using errcode='28000'; end if;
  p_first_name := trim(p_first_name); p_last_name := trim(p_last_name);
  if char_length(p_first_name) not between 1 and 80 or char_length(p_last_name) not between 1 and 80
    or (normalized_email is not null and (char_length(normalized_email)>254 or normalized_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$' collate "C"))
    or (normalized_instagram is not null and normalized_instagram !~ '^[A-Za-z0-9._]{1,30}$')
    or p_account_type not in ('buyer','owner','broker','builder')
    or (p_account_type <> 'buyer' and (normalized_city is null or char_length(normalized_city)>100))
  then raise exception 'INVALID_PROFILE' using errcode='22023'; end if;
  insert into public.profiles(id,first_name,last_name,email,phone_e164,instagram_id,account_type,operating_city)
  values(current_user_id,p_first_name,p_last_name,normalized_email,verified_phone,normalized_instagram,p_account_type,normalized_city)
  on conflict(id) do update set first_name=excluded.first_name,last_name=excluded.last_name,email=excluded.email,
    instagram_id=excluded.instagram_id,account_type=excluded.account_type,operating_city=excluded.operating_city,updated_at=now()
  where profiles.phone_e164=excluded.phone_e164 returning * into result;
  if result.id is null then raise exception 'IDENTITY_MISMATCH' using errcode='28000'; end if;
  return result;
end; $$;
revoke all on function public.complete_phone_registration(text,text,text,text,text,text) from public,anon;
grant execute on function public.complete_phone_registration(text,text,text,text,text,text) to authenticated;

create or replace function public.update_my_profile(p_first_name text,p_last_name text,p_email text,p_instagram_id text)
returns public.profiles language plpgsql security definer set search_path=public as $$
declare
  normalized_instagram text:=nullif(regexp_replace(trim(coalesce(p_instagram_id,'')),'^@',''),'');
  normalized_email text:=nullif(lower(trim(coalesce(p_email,''))),'');
  result public.profiles;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'UNAUTHENTICATED' using errcode='28000'; end if;
  p_first_name:=trim(p_first_name); p_last_name:=trim(p_last_name);
  if char_length(p_first_name) not between 1 and 80 or char_length(p_last_name) not between 1 and 80
    or (normalized_email is not null and (char_length(normalized_email)>254 or normalized_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$' collate "C"))
    or (normalized_instagram is not null and normalized_instagram !~ '^[A-Za-z0-9._]{1,30}$')
  then raise exception 'INVALID_PROFILE' using errcode='22023'; end if;
  update public.profiles set first_name=p_first_name,last_name=p_last_name,email=normalized_email,
    instagram_id=normalized_instagram,updated_at=now() where id=auth.uid() returning * into result;
  if result.id is null then raise exception 'PROFILE_NOT_FOUND'; end if;
  return result;
end; $$;
revoke all on function public.update_my_profile(text,text,text,text) from public,anon;
grant execute on function public.update_my_profile(text,text,text,text) to authenticated;

create or replace function public.claim_my_instagram_id(p_instagram_id text)
returns text language plpgsql security definer set search_path=public as $$
declare
  normalized_instagram text:=nullif(regexp_replace(trim(coalesce(p_instagram_id,'')),'^@',''),'');
  current_instagram text;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'UNAUTHENTICATED' using errcode='28000'; end if;
  if normalized_instagram is null or normalized_instagram !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'INVALID_INSTAGRAM_ID' using errcode='22023'; end if;
  select instagram_id into current_instagram from public.profiles where id=auth.uid() for update;
  if current_instagram is not null and lower(current_instagram)<>lower(normalized_instagram) then raise exception 'INSTAGRAM_ACCOUNT_ALREADY_CONNECTED' using errcode='23505'; end if;
  update public.profiles set instagram_id=normalized_instagram,updated_at=now() where id=auth.uid();
  return normalized_instagram;
end; $$;
revoke all on function public.claim_my_instagram_id(text) from public,anon;
grant execute on function public.claim_my_instagram_id(text) to authenticated;

create or replace function public.get_public_broker_catalogue(p_instagram_id text)
returns jsonb language sql stable security definer set search_path=public as $$
  with publisher as (
    select id,first_name,last_name,instagram_id,public_handle from public.profiles
    where is_active and (lower(instagram_id)=lower(regexp_replace(trim(p_instagram_id),'^@',''))
      or lower(public_handle)=lower(trim(p_instagram_id)))
    limit 1
  ), catalogue as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',l.id,'title',l.title,'property_type',l.property_type,'purpose',l.purpose,
      'price_minor',l.price_minor,'currency',l.currency,'city',l.city,'locality',l.locality,
      'description',l.description,'contact_preference',l.contact_preference,'contact_phone',l.contact_phone,
      'video_path',l.video_path,'poster_path',l.poster_path,'published_at',l.published_at,
      'bedrooms',l.bedrooms,'bathrooms',l.bathrooms,'carpet_area_sqft',l.carpet_area_sqft,
      'furnishing_status',l.furnishing_status,'project_name',l.project_name,'posted_by',l.posted_by
    ) order by l.published_at desc),'[]'::jsonb) as listings
    from public.listings l join publisher p on p.id=l.owner_id where l.status='published' and l.is_available
  )
  select case when p.id is null then null else jsonb_build_object(
    'name',trim(p.first_name||' '||p.last_name),'instagram_id',p.instagram_id,
    'public_handle',p.public_handle,'listings',c.listings
  ) end from publisher p cross join catalogue c;
$$;
revoke all on function public.get_public_broker_catalogue(text) from public;
grant execute on function public.get_public_broker_catalogue(text) to anon,authenticated;

-- Search by a publisher's Instagram username as well as property text.
create or replace function public.get_public_feed(
  p_query text default null,p_purpose text default null,p_property_type text default null,
  p_city text default null,p_locality text default null,p_min_price bigint default null,
  p_max_price bigint default null,p_bedrooms integer default null,p_min_area integer default null,
  p_max_area integer default null,p_furnishing text default null,p_possession text default null,
  p_posted_by text default null,p_cursor_published_at timestamptz default null,
  p_cursor_id uuid default null,p_limit integer default 19
) returns table (
  id uuid,title text,property_type text,purpose public.listing_purpose,price_minor bigint,currency character(3),
  city text,locality text,description text,contact_preference public.contact_preference,contact_phone text,
  status public.listing_status,video_path text,video_duration_seconds integer,poster_path text,published_at timestamptz,
  created_at timestamptz,furnishing_status text,ownership_type text,possession_status text,available_from date,
  security_deposit_minor bigint,maintenance_minor bigint,tenant_preference text,bedrooms smallint,bathrooms smallint,
  carpet_area_sqft integer,builtup_area_sqft integer,property_age_years smallint,floor_number smallint,total_floors smallint,
  parking_spaces smallint,facing text,project_name text,posted_by text,amenities text[],instagram_source_url text,
  instagram_media_id text,is_available boolean
) language sql stable security definer set search_path=public as $$
  select l.id,l.title,l.property_type,l.purpose,l.price_minor,l.currency,l.city,l.locality,l.description,
    l.contact_preference,l.contact_phone,l.status,l.video_path,l.video_duration_seconds,l.poster_path,
    l.published_at,l.created_at,l.furnishing_status,l.ownership_type,l.possession_status,l.available_from,
    l.security_deposit_minor,l.maintenance_minor,l.tenant_preference,l.bedrooms,l.bathrooms,l.carpet_area_sqft,
    l.builtup_area_sqft,l.property_age_years,l.floor_number,l.total_floors,l.parking_spaces,l.facing,
    l.project_name,l.posted_by,l.amenities,l.instagram_source_url,l.instagram_media_id,l.is_available
  from public.listings l
  where l.status='published' and l.is_available and char_length(coalesce(p_query,''))<=120
    and (nullif(trim(p_query),'') is null
      or lower(l.title||' '||l.locality||' '||l.city||' '||l.description||' '||coalesce(l.project_name,'')) like '%'||lower(trim(p_query))||'%'
      or exists(select 1 from public.profiles p where p.id=l.owner_id and lower(p.instagram_id)=lower(regexp_replace(trim(p_query),'^@',''))))
    and (nullif(p_purpose,'') is null or l.purpose::text=p_purpose)
    and (nullif(p_property_type,'') is null or l.property_type=p_property_type)
    and (nullif(p_city,'') is null or l.city=p_city) and (nullif(p_locality,'') is null or l.locality=p_locality)
    and (p_min_price is null or l.price_minor>=p_min_price) and (p_max_price is null or l.price_minor<=p_max_price)
    and (p_bedrooms is null or l.bedrooms=p_bedrooms)
    and (p_min_area is null or coalesce(l.carpet_area_sqft,l.builtup_area_sqft)>=p_min_area)
    and (p_max_area is null or coalesce(l.carpet_area_sqft,l.builtup_area_sqft)<=p_max_area)
    and (nullif(p_furnishing,'') is null or l.furnishing_status=p_furnishing)
    and (nullif(p_possession,'') is null or l.possession_status=p_possession)
    and (nullif(p_posted_by,'') is null or l.posted_by=p_posted_by)
    and (p_cursor_published_at is null or p_cursor_id is null or (l.published_at,l.id)<(p_cursor_published_at,p_cursor_id))
  order by l.published_at desc,l.id desc limit least(greatest(coalesce(p_limit,19),1),25);
$$;
revoke all on function public.get_public_feed(text,text,text,text,text,bigint,bigint,integer,integer,integer,text,text,text,timestamptz,uuid,integer) from public;
grant execute on function public.get_public_feed(text,text,text,text,text,bigint,bigint,integer,integer,integer,text,text,text,timestamptz,uuid,integer) to anon,authenticated;

create or replace function public.update_my_listing_details(p_listing_id uuid,p_data jsonb)
returns public.listing_status language plpgsql security definer set search_path=public as $$
declare next_status public.listing_status; price_value bigint;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'FORBIDDEN'; end if;
  if p_data is null or length(trim(coalesce(p_data->>'title',''))) not between 5 and 120
    or coalesce(p_data->>'property_type','') not in ('Apartment','Villa','Independent house','Plot','Commercial')
    or coalesce(p_data->>'purpose','') not in ('sale','rent')
    or coalesce(p_data->>'price_minor','') !~ '^[1-9][0-9]{0,14}$'
    or length(trim(coalesce(p_data->>'city',''))) not between 2 and 100
    or length(trim(coalesce(p_data->>'locality',''))) not between 2 and 150
    or length(trim(coalesce(p_data->>'description',''))) not between 20 and 2000
    or coalesce(p_data->>'contact_preference','') not in ('call','whatsapp','both')
    or length(trim(coalesce(p_data->>'contact_phone',''))) not between 8 and 20
    or coalesce(p_data->>'posted_by','') not in ('owner','broker','builder') then raise exception 'INVALID_LISTING_DETAILS'; end if;
  price_value := (p_data->>'price_minor')::bigint;
  if price_value<=0 or (nullif(p_data->>'bedrooms','') is not null and (p_data->>'bedrooms') !~ '^(0|[1-9][0-9]?)$')
    or (nullif(p_data->>'bedrooms','') is not null and (p_data->>'bedrooms')::integer>20)
    or (nullif(p_data->>'bathrooms','') is not null and (p_data->>'bathrooms') !~ '^(0|[1-9][0-9]?)$')
    or (nullif(p_data->>'bathrooms','') is not null and (p_data->>'bathrooms')::integer>20)
    or (nullif(p_data->>'carpet_area_sqft','') is not null and (p_data->>'carpet_area_sqft') !~ '^[1-9][0-9]{0,6}$')
    or (nullif(p_data->>'builtup_area_sqft','') is not null and (p_data->>'builtup_area_sqft') !~ '^[1-9][0-9]{0,6}$')
    or length(coalesce(p_data->>'project_name',''))>120 then raise exception 'INVALID_LISTING_DETAILS'; end if;
  update public.listings set title=trim(p_data->>'title'),property_type=p_data->>'property_type',
    purpose=(p_data->>'purpose')::public.listing_purpose,price_minor=price_value,city=trim(p_data->>'city'),
    locality=trim(p_data->>'locality'),description=trim(p_data->>'description'),
    contact_preference=(p_data->>'contact_preference')::public.contact_preference,
    contact_phone=trim(p_data->>'contact_phone'),bedrooms=nullif(p_data->>'bedrooms','')::smallint,
    bathrooms=nullif(p_data->>'bathrooms','')::smallint,carpet_area_sqft=nullif(p_data->>'carpet_area_sqft','')::integer,
    builtup_area_sqft=nullif(p_data->>'builtup_area_sqft','')::integer,project_name=nullif(trim(p_data->>'project_name'),''),
    posted_by=p_data->>'posted_by',status=case when status in ('published','rejected','approved') then 'pending_review'::public.listing_status else status end,
    published_at=case when status='published' then null else published_at end,
    moderator_id=case when status in ('published','rejected','approved') then null else moderator_id end,
    moderated_at=case when status in ('published','rejected','approved') then null else moderated_at end,
    rejection_category=case when status='rejected' then null else rejection_category end,
    rejection_note=case when status='rejected' then null else rejection_note end,
    row_version=row_version+1,updated_at=now()
  where id=p_listing_id and owner_id=auth.uid() returning status into next_status;
  if not found then raise exception 'LISTING_NOT_FOUND'; end if;
  return next_status;
end; $$;
revoke all on function public.update_my_listing_details(uuid,jsonb) from public,anon;
grant execute on function public.update_my_listing_details(uuid,jsonb) to authenticated;
