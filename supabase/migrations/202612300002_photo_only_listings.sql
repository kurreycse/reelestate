alter table public.listings
  alter column video_path drop not null,
  alter column video_duration_seconds drop not null;

alter table public.listings add column if not exists media_type text not null default 'video'
  check (media_type in ('video','photo'));

create table if not exists public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  image_path text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listing_images_listing_idx on public.listing_images(listing_id, sort_order);
alter table public.listing_images enable row level security;
revoke all on public.listing_images from anon, authenticated;

create or replace function public.create_photo_listing(p_owner_id uuid, p_data jsonb, p_images text[])
returns uuid language plpgsql security definer set search_path=public as $$
declare new_id uuid;
begin
  if auth.uid() is null or auth.uid() <> p_owner_id or not public.is_active_user() then raise exception 'FORBIDDEN'; end if;
  if coalesce(array_length(p_images,1),0) <> 1 then raise exception 'INVALID_IMAGES'; end if;
  insert into public.listings(owner_id,title,property_type,purpose,price_minor,city,locality,description,contact_preference,contact_phone,status,video_path,video_duration_seconds,poster_path,media_type,published_at,posted_by,amenities)
  values(p_owner_id,trim(p_data->>'title'),p_data->>'property_type',(p_data->>'purpose')::listing_purpose,(p_data->>'price_minor')::bigint,trim(p_data->>'city'),trim(p_data->>'locality'),trim(p_data->>'description'),(p_data->>'contact_preference')::contact_preference,trim(p_data->>'contact_phone'),'pending_review',null,null,p_images[1],'photo',null,p_data->>'posted_by','{}')
  returning id into new_id;
  insert into public.listing_images(listing_id,image_path,sort_order)
  select new_id, path, ordinality::integer from unnest(p_images) with ordinality as t(path,ordinality);
  return new_id;
end; $$;
revoke all on function public.create_photo_listing(uuid,jsonb,text[]) from public, anon;
grant execute on function public.create_photo_listing(uuid,jsonb,text[]) to authenticated;

create or replace function public.get_public_listing_images(p_listing_id uuid)
returns table(image_path text) language sql security definer set search_path=public as $$
  select i.image_path from public.listing_images i join public.listings l on l.id=i.listing_id
  where i.listing_id=p_listing_id and l.status='published' and l.is_available order by i.sort_order;
$$;
revoke all on function public.get_public_listing_images(uuid) from public;
grant execute on function public.get_public_listing_images(uuid) to anon, authenticated;
