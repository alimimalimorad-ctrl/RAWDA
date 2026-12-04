-- RAWDA: central approval for parent accounts.
-- Email ownership is verified by Supabase Auth before a request is recorded.
create table if not exists public.parent_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text
);

create index if not exists idx_parent_access_requests_status_created
  on public.parent_access_requests (status, created_at desc);

alter table public.parent_access_requests enable row level security;

drop policy if exists parent_access_requests_read_self_or_platform
  on public.parent_access_requests;
create policy parent_access_requests_read_self_or_platform
  on public.parent_access_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_admin());

revoke all on public.parent_access_requests from anon, authenticated;
grant select on public.parent_access_requests to authenticated;

create or replace function public.request_parent_platform_access()
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  verified_email text;
  current_status text;
begin
  if current_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  select lower(email) into verified_email
  from auth.users
  where id = current_user_id
    and email_confirmed_at is not null;

  if verified_email is null then
    raise exception 'يجب تأكيد البريد الإلكتروني قبل إرسال طلب الاعتماد';
  end if;

  insert into public.parent_access_requests (user_id, email)
  values (current_user_id, verified_email)
  on conflict (user_id) do nothing;

  select status into current_status
  from public.parent_access_requests
  where user_id = current_user_id;

  return current_status;
end;
$$;

create or replace function public.review_parent_platform_access(
  request_id_input uuid,
  approve_input boolean,
  note_input text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'هذه العملية متاحة لإدارة منصة روضة المركزية فقط';
  end if;

  update public.parent_access_requests
  set status = case when approve_input then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      review_note = nullif(left(trim(coalesce(note_input, '')), 500), '')
  where id = request_id_input
    and status = 'pending';

  if not found then
    raise exception 'الطلب غير موجود أو تمت مراجعته مسبقاً';
  end if;
end;
$$;

revoke all on function public.request_parent_platform_access() from public, anon;
revoke all on function public.review_parent_platform_access(uuid, boolean, text) from public, anon;
grant execute on function public.request_parent_platform_access() to authenticated;
grant execute on function public.review_parent_platform_access(uuid, boolean, text) to authenticated;
