-- Storage DELETE also needs SELECT visibility after delete_my_listing commits.
-- Keep the reference check behind a narrow helper instead of granting table access.
begin;
create or replace function public.can_cleanup_listing_media(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and public.is_active_user()
    and split_part(p_name, '/', 1) = auth.uid()::text
    and case p_bucket
      when 'property-videos' then not exists (
        select 1 from public.listings l where l.video_path = p_name
      )
      when 'property-posters' then not exists (
        select 1 from public.listings l where l.poster_path = p_name
      )
      else false
    end;
$$;
revoke all on function public.can_cleanup_listing_media(text,text) from public, anon;
grant execute on function public.can_cleanup_listing_media(text,text) to authenticated;

alter policy video_owner_delete on storage.objects
  to authenticated using (bucket_id = 'property-videos' and public.can_cleanup_listing_media(bucket_id, name));
alter policy poster_owner_delete on storage.objects
  to authenticated using (bucket_id = 'property-posters' and public.can_cleanup_listing_media(bucket_id, name));

drop policy if exists owner_read_unattached_listing_media on storage.objects;
create policy owner_read_unattached_listing_media on storage.objects for select to authenticated
  using (bucket_id in ('property-videos','property-posters') and public.can_cleanup_listing_media(bucket_id, name));
commit;
