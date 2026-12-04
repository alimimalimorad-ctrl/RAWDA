-- RAWDA private photo and video library.
-- Files stay private; access is mediated by media_items RLS and short-lived signed URLs.

create table if not exists public.media_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  child_id uuid,
  classroom_id uuid,
  caption text,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  constraint media_items_child_tenant_fk
    foreign key (child_id, tenant_id)
    references public.children(id, tenant_id) on delete cascade,
  constraint media_items_classroom_tenant_fk
    foreign key (classroom_id, tenant_id)
    references public.classrooms(id, tenant_id) on delete cascade,
  constraint media_items_target_required
    check (child_id is not null or classroom_id is not null),
  constraint media_items_media_type
    check (mime_type like 'image/%' or mime_type like 'video/%')
);

create index if not exists idx_media_items_tenant_created
  on public.media_items (tenant_id, created_at desc);
create index if not exists idx_media_items_child_created
  on public.media_items (tenant_id, child_id, created_at desc)
  where child_id is not null;
create index if not exists idx_media_items_classroom_created
  on public.media_items (tenant_id, classroom_id, created_at desc)
  where classroom_id is not null;

alter table public.media_items enable row level security;
grant select, insert, delete on public.media_items to authenticated;

create or replace function public.can_view_media(
  target_tenant uuid,
  target_child uuid,
  target_classroom uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or public.has_tenant_role(
      target_tenant,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
    or (
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and (
        (target_classroom is not null and public.can_access_classroom(target_tenant, target_classroom))
        or (target_child is not null and public.can_access_child(target_tenant, target_child))
      )
    )
    or (
      target_child is not null
      and exists (
        select 1
        from public.parent_children pc
        where pc.tenant_id = target_tenant
          and pc.child_id = target_child
          and pc.parent_user_id = auth.uid()
          and pc.can_view_reports = true
      )
    )
    or (
      target_child is null
      and target_classroom is not null
      and exists (
        select 1
        from public.enrollments e
        join public.parent_children pc
          on pc.tenant_id = e.tenant_id and pc.child_id = e.child_id
        where e.tenant_id = target_tenant
          and e.classroom_id = target_classroom
          and e.status = 'active'
          and pc.parent_user_id = auth.uid()
          and pc.can_view_reports = true
      )
    )
  );
$$;

create or replace function public.can_upload_media(
  target_tenant uuid,
  target_child uuid,
  target_classroom uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or public.has_tenant_role(
      target_tenant,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
    or (
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and target_classroom is not null
      and public.can_access_classroom(target_tenant, target_classroom)
      and (
        target_child is null
        or exists (
          select 1 from public.enrollments e
          where e.tenant_id = target_tenant
            and e.classroom_id = target_classroom
            and e.child_id = target_child
            and e.status = 'active'
        )
      )
    )
  );
$$;

create or replace function public.can_delete_media(
  target_tenant uuid,
  target_child uuid,
  target_classroom uuid,
  target_uploader uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or public.has_tenant_role(
      target_tenant,
      array['nursery_admin','academic_supervisor']::public.app_role[]
    )
    or (
      target_uploader = auth.uid()
      and public.can_upload_media(target_tenant, target_child, target_classroom)
    )
  );
$$;

revoke all on function public.can_view_media(uuid, uuid, uuid) from public;
revoke all on function public.can_upload_media(uuid, uuid, uuid) from public;
revoke all on function public.can_delete_media(uuid, uuid, uuid, uuid) from public;
grant execute on function public.can_view_media(uuid, uuid, uuid) to authenticated;
grant execute on function public.can_upload_media(uuid, uuid, uuid) to authenticated;
grant execute on function public.can_delete_media(uuid, uuid, uuid, uuid) to authenticated;

drop policy if exists "media_items_select_authorized" on public.media_items;
create policy "media_items_select_authorized"
on public.media_items for select to authenticated
using (public.can_view_media(tenant_id, child_id, classroom_id));

drop policy if exists "media_items_insert_authorized" on public.media_items;
create policy "media_items_insert_authorized"
on public.media_items for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and public.can_upload_media(tenant_id, child_id, classroom_id)
);

drop policy if exists "media_items_delete_authorized" on public.media_items;
create policy "media_items_delete_authorized"
on public.media_items for delete to authenticated
using (public.can_delete_media(tenant_id, child_id, classroom_id, uploaded_by));

-- Private bucket: media is never exposed through permanent public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rawda-media',
  'rawda-media',
  false,
  52428800,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif',
    'video/mp4','video/webm','video/quicktime'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "rawda_media_read_authorized" on storage.objects;
create policy "rawda_media_read_authorized"
on storage.objects for select to authenticated
using (
  bucket_id = 'rawda-media'
  and exists (
    select 1
    from public.media_items m
    where m.storage_path = storage.objects.name
      and public.can_view_media(m.tenant_id, m.child_id, m.classroom_id)
  )
);

drop policy if exists "rawda_media_upload_registered" on storage.objects;
create policy "rawda_media_upload_registered"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'rawda-media'
  and exists (
    select 1
    from public.media_items m
    where m.storage_path = storage.objects.name
      and m.uploaded_by = (select auth.uid())
      and public.can_upload_media(m.tenant_id, m.child_id, m.classroom_id)
  )
);

drop policy if exists "rawda_media_delete_authorized" on storage.objects;
create policy "rawda_media_delete_authorized"
on storage.objects for delete to authenticated
using (
  bucket_id = 'rawda-media'
  and exists (
    select 1
    from public.media_items m
    where m.storage_path = storage.objects.name
      and public.can_delete_media(m.tenant_id, m.child_id, m.classroom_id, m.uploaded_by)
  )
);
