-- Close the alternate parent-link path so nursery staff cannot bypass platform approval.

create or replace function public.link_existing_parent(
  target_tenant uuid,
  target_child uuid,
  parent_email text,
  relation_name text default 'ولي أمر'
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  target_user uuid;
  target_tenant_status text;
begin
  if not public.has_tenant_role(target_tenant, array['nursery_admin']::public.app_role[]) then
    raise exception 'غير مصرح: يلزم حساب مدير الحضانة';
  end if;

  select status into target_tenant_status
  from public.tenants
  where id = target_tenant;

  if target_tenant_status is null then
    raise exception 'الحضانة غير موجودة';
  end if;

  if target_tenant_status = 'suspended' then
    raise exception 'هذه الحضانة موقوفة مؤقتاً';
  end if;

  if not exists (
    select 1 from public.children
    where id = target_child and tenant_id = target_tenant and status = 'active'
  ) then
    raise exception 'الطفل غير موجود أو غير نشط في هذه الحضانة';
  end if;

  select id into target_user
  from public.profiles
  where lower(email) = lower(trim(parent_email))
  limit 1;

  if target_user is null then
    raise exception 'لا يوجد حساب بهذا البريد. يجب على ولي الأمر إنشاء حساب أولاً';
  end if;

  if not exists (
    select 1
    from public.parent_access_requests
    where user_id = target_user
      and status = 'approved'
  ) then
    raise exception 'يجب اعتماد حساب ولي الأمر من إدارة المنصة قبل ربط الطفل';
  end if;

  if exists (
    select 1 from public.memberships
    where tenant_id = target_tenant
      and user_id = target_user
      and is_active = true
      and role not in ('parent')
  ) then
    raise exception 'هذا الحساب مرتبط بدور موظف داخل الحضانة';
  end if;

  insert into public.memberships(tenant_id, user_id, role, is_active)
  values(target_tenant, target_user, 'parent', true)
  on conflict (tenant_id, user_id, role) do update set is_active = true;

  insert into public.parent_children
    (tenant_id, parent_user_id, child_id, relationship, can_view_reports)
  values(
    target_tenant,
    target_user,
    target_child,
    coalesce(nullif(trim(relation_name), ''), 'ولي أمر'),
    true
  )
  on conflict (tenant_id, parent_user_id, child_id) do update
    set relationship = excluded.relationship,
        can_view_reports = true;

  return target_user;
end;
$function$;

drop policy if exists parent_children_write_admin on public.parent_children;
create policy parent_children_write_admin
on public.parent_children
for all
to authenticated
using (
  public.has_tenant_role(tenant_id, array['nursery_admin']::public.app_role[])
  or public.is_platform_admin()
)
with check (
  (
    public.has_tenant_role(tenant_id, array['nursery_admin']::public.app_role[])
    or public.is_platform_admin()
  )
  and exists (
    select 1
    from public.parent_access_requests r
    where r.user_id = parent_user_id
      and r.status = 'approved'
  )
  and exists (
    select 1
    from public.tenants t
    where t.id = tenant_id
      and t.status <> 'suspended'
  )
);
