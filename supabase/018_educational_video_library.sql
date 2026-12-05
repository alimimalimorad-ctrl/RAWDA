-- RAWDA educational video catalog. YouTube videos are embedded, never downloaded.
create table if not exists public.educational_videos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  source text not null default 'youtube' check (source in ('youtube','hosted')),
  youtube_video_id text,
  title text not null check (length(trim(title)) between 1 and 240),
  description text,
  thumbnail_url text,
  category text not null default 'عام',
  age_group text not null default '3-6',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  download_permitted boolean not null default false,
  storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint educational_videos_youtube_id_required
    check ((source = 'youtube' and youtube_video_id is not null) or (source = 'hosted' and storage_path is not null))
);

create unique index if not exists educational_videos_global_youtube_id
  on public.educational_videos(youtube_video_id) where tenant_id is null and youtube_video_id is not null;
create unique index if not exists educational_videos_tenant_youtube_id
  on public.educational_videos(tenant_id, youtube_video_id) where tenant_id is not null and youtube_video_id is not null;
create index if not exists educational_videos_status_created
  on public.educational_videos(status, created_at desc);
create index if not exists educational_videos_tenant_status
  on public.educational_videos(tenant_id, status, created_at desc);

alter table public.educational_videos enable row level security;
grant select, insert, update on public.educational_videos to authenticated;

drop policy if exists educational_videos_read_policy on public.educational_videos;
create policy educational_videos_read_policy
on public.educational_videos for select to authenticated
using (
  public.is_platform_admin()
  or (
    tenant_id is not null
    and public.has_tenant_role(
      tenant_id,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
  )
  or (
    status = 'approved'
    and (
      (tenant_id is null and exists (
        select 1 from public.memberships m
        where m.user_id = (select auth.uid()) and m.is_active = true
      ))
      or public.has_tenant_role(
        tenant_id,
        array['nursery_admin','academic_supervisor','teacher','parent']::public.app_role[]
      )
    )
  )
  or (
    tenant_id is null
    and status = 'pending'
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid())
        and m.is_active = true
        and m.role in ('nursery_admin','academic_supervisor')
    )
  )
);

drop policy if exists educational_videos_insert_policy on public.educational_videos;
create policy educational_videos_insert_policy
on public.educational_videos for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and (
    (tenant_id is null and public.is_platform_admin())
    or (
      tenant_id is not null
      and public.has_tenant_role(
        tenant_id,
        array['nursery_admin','academic_supervisor']::public.app_role[]
      )
    )
  )
);

drop policy if exists educational_videos_update_policy on public.educational_videos;
create policy educational_videos_update_policy
on public.educational_videos for update to authenticated
using (
  public.is_platform_admin()
  or (
    tenant_id is not null
    and public.has_tenant_role(
      tenant_id,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
  )
  or (
    tenant_id is null
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid())
        and m.is_active = true
        and m.role in ('nursery_admin','academic_supervisor')
    )
  )
)
with check (
  public.is_platform_admin()
  or (
    tenant_id is not null
    and public.has_tenant_role(
      tenant_id,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
  )
  or (
    tenant_id is null
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid())
        and m.is_active = true
        and m.role in ('nursery_admin','academic_supervisor')
    )
  )
);
