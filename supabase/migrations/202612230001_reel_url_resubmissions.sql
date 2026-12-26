alter table public.listings
  alter column video_duration_seconds drop not null;

create or replace function public.resubmit_validated_listing(p_owner_id uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare listing_id uuid:=(p_data->>'id')::uuid;
begin
  if auth.role()<>'service_role' then raise exception 'FORBIDDEN';end if;
  update public.listings set
    title=trim(p_data->>'title'),property_type=p_data->>'property_type',purpose=(p_data->>'purpose')::public.listing_purpose,
    price_minor=(p_data->>'price_minor')::bigint,city=trim(p_data->>'city'),locality=trim(p_data->>'locality'),description=trim(p_data->>'description'),
    contact_preference=(p_data->>'contact_preference')::public.contact_preference,contact_phone=trim(p_data->>'contact_phone'),
    video_path=p_data->>'video_path',poster_path=p_data->>'poster_path',video_duration_seconds=(p_data->>'video_duration_seconds')::integer,
    instagram_source_url=coalesce(nullif(trim(p_data->>'instagram_source_url'),''),instagram_source_url),
    instagram_media_id=coalesce(nullif(trim(p_data->>'instagram_media_id'),''),instagram_media_id),
    furnishing_status=nullif(p_data->>'furnishing_status',''),ownership_type=nullif(p_data->>'ownership_type',''),possession_status=nullif(p_data->>'possession_status',''),
    available_from=nullif(p_data->>'available_from','')::date,security_deposit_minor=nullif(p_data->>'security_deposit_minor','')::bigint,
    maintenance_minor=nullif(p_data->>'maintenance_minor','')::bigint,tenant_preference=nullif(p_data->>'tenant_preference',''),
    bedrooms=nullif(p_data->>'bedrooms','')::smallint,bathrooms=nullif(p_data->>'bathrooms','')::smallint,
    carpet_area_sqft=nullif(p_data->>'carpet_area_sqft','')::integer,builtup_area_sqft=nullif(p_data->>'builtup_area_sqft','')::integer,
    property_age_years=nullif(p_data->>'property_age_years','')::smallint,floor_number=nullif(p_data->>'floor_number','')::smallint,
    total_floors=nullif(p_data->>'total_floors','')::smallint,parking_spaces=nullif(p_data->>'parking_spaces','')::smallint,
    facing=nullif(p_data->>'facing',''),project_name=nullif(trim(p_data->>'project_name'),''),posted_by=p_data->>'posted_by',
    amenities=coalesce(array(select jsonb_array_elements_text(p_data->'amenities')),'{}'),status='pending_review',
    rejection_category=null,rejection_note=null,moderator_id=null,moderated_at=null,published_at=null,row_version=row_version+1,updated_at=now()
  where id=listing_id and owner_id=p_owner_id and status='rejected';
  if not found then raise exception 'RESUBMISSION_NOT_ALLOWED';end if;
  return listing_id;
end;$$;

revoke all on function public.resubmit_validated_listing(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.resubmit_validated_listing(uuid,jsonb) to service_role;
