-- Enforce the global YouTube import cap atomically using Kuwait local calendar days.
-- The function is callable only by the server-side service_role key.
create or replace function public.insert_global_educational_video_daily_limited(
  p_youtube_video_id text,
  p_title text,
  p_description text default null,
  p_thumbnail_url text default null,
  p_category text default 'تعليم عام',
  p_age_group text default '3-6'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $function$
declare
  kuwait_day_start timestamptz;
  current_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'not authorized';
  end if;

  -- Serialize insert attempts so simultaneous cron/manual syncs cannot exceed 10.
  perform pg_catalog.pg_advisory_xact_lock(104, 10);

  kuwait_day_start :=
    pg_catalog.date_trunc('day', now() at time zone 'Asia/Kuwait')
    at time zone 'Asia/Kuwait';

  select count(*)::integer
    into current_count
  from public.educational_videos
  where tenant_id is null
    and submitted_by is null
    and created_at >= kuwait_day_start
    and created_at < kuwait_day_start + interval '1 day';

  if current_count >= 10 then
    return false;
  end if;

  if exists (
    select 1
    from public.educational_videos
    where tenant_id is null
      and youtube_video_id = p_youtube_video_id
  ) then
    return false;
  end if;

  insert into public.educational_videos (
    tenant_id,
    source,
    youtube_video_id,
    title,
    description,
    thumbnail_url,
    category,
    age_group,
    status,
    submitted_by
  )
  values (
    null,
    'youtube',
    p_youtube_video_id,
    left(coalesce(p_title, ''), 240),
    left(coalesce(p_description, ''), 4000),
    p_thumbnail_url,
    coalesce(p_category, 'تعليم عام'),
    coalesce(p_age_group, '3-6'),
    'pending',
    null
  );

  return true;
end;
$function$;

revoke all on function public.insert_global_educational_video_daily_limited(text, text, text, text, text, text)
  from public, anon, authenticated;

grant execute on function public.insert_global_educational_video_daily_limited(text, text, text, text, text, text)
  to service_role;
