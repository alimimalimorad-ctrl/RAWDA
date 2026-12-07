-- Enforce central parent-access approval before a parent can request child links.
-- Also normalize child codes and prevent requests to suspended nurseries.

create or replace function public.link_children_by_codes(
  nursery_slug_input text,
  child_codes_input text[]
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  current_user_id uuid := auth.uid();
  target_tenant uuid;
  target_tenant_status text;
  request_batch uuid := gen_random_uuid();
  clean_codes text[];
  matched_count integer;
begin
  if current_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  if not exists (
    select 1
    from public.parent_access_requests
    where user_id = current_user_id
      and status = 'approved'
  ) then
    raise exception 'يجب اعتماد حساب ولي الأمر من إدارة المنصة أولاً';
  end if;

  if nullif(trim(coalesce(nursery_slug_input, '')), '') is null
     or child_codes_input is null
     or cardinality(child_codes_input) < 1
     or cardinality(child_codes_input) > 10 then
    raise exception 'أدخل معرّف الحضانة وكود طفل واحد على الأقل (بحد أقصى 10 أطفال)';
  end if;

  select array_agg(distinct upper(trim(code)))
    into clean_codes
  from unnest(child_codes_input) as input_code(code)
  where nullif(trim(code), '') is not null;

  if clean_codes is null or cardinality(clean_codes) <> cardinality(child_codes_input) then
    raise exception 'تأكد من إدخال أكواد صحيحة دون تكرار أو أسطر فارغة';
  end if;

  if exists (
    select 1 from unnest(clean_codes) as input_code(code)
    where length(code) < 4
  ) then
    raise exception 'أحد أكواد الأطفال قصير أو غير صحيح';
  end if;

  select id, status
    into target_tenant, target_tenant_status
  from public.tenants
  where slug = lower(trim(nursery_slug_input))
  limit 1;

  if target_tenant is null then
    raise exception 'لم يتم العثور على الحضانة بهذا المعرّف';
  end if;

  if target_tenant_status = 'suspended' then
    raise exception 'هذه الحضانة موقوفة مؤقتاً ولا تستقبل طلبات ربط جديدة';
  end if;

  select count(*) into matched_count
  from public.children c
  where c.tenant_id = target_tenant
    and upper(c.child_code) = any(clean_codes)
    and c.status = 'active';

  if matched_count <> cardinality(clean_codes) then
    raise exception 'تعذر مطابقة جميع الأكواد مع أطفال نشطين في هذه الحضانة. راجع الأكواد وحاول مجدداً';
  end if;

  if exists (
    select 1
    from public.children c
    join public.parent_children pc
      on pc.tenant_id = c.tenant_id and pc.child_id = c.id
    where c.tenant_id = target_tenant
      and upper(c.child_code) = any(clean_codes)
      and pc.parent_user_id = current_user_id
  ) then
    raise exception 'أحد الأطفال مرتبط بحسابك بالفعل';
  end if;

  insert into public.parent_link_requests
    (tenant_id, child_id, parent_user_id, request_batch_id, status, created_at, reviewed_at, reviewed_by)
  select target_tenant, c.id, current_user_id, request_batch, 'pending', now(), null, null
  from public.children c
  where c.tenant_id = target_tenant
    and upper(c.child_code) = any(clean_codes)
    and c.status = 'active'
  on conflict (tenant_id, child_id, parent_user_id)
  do update set
    request_batch_id = excluded.request_batch_id,
    status = 'pending',
    created_at = now(),
    reviewed_at = null,
    reviewed_by = null;

  return request_batch;
end;
$function$;

create or replace function public.review_parent_link_batch(
  request_batch_input uuid,
  approve_input boolean
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  first_request public.parent_link_requests%rowtype;
  request_count integer;
  target_tenant_status text;
begin
  select * into first_request
  from public.parent_link_requests
  where request_batch_id = request_batch_input
  order by created_at
  limit 1
  for update;

  if not found then
    raise exception 'طلب الربط غير موجود';
  end if;

  if not (
    public.has_tenant_role(first_request.tenant_id, array['nursery_admin']::public.app_role[])
    or public.is_platform_admin()
  ) then
    raise exception 'الموافقة متاحة لمدير الحضانة صاحبة الأطفال فقط';
  end if;

  select status into target_tenant_status
  from public.tenants
  where id = first_request.tenant_id;

  if target_tenant_status = 'suspended' then
    raise exception 'لا يمكن مراجعة طلبات حضانة موقوفة';
  end if;

  perform 1 from public.parent_link_requests
  where request_batch_id = request_batch_input
    and tenant_id = first_request.tenant_id
    and parent_user_id = first_request.parent_user_id
  for update;

  select count(*) into request_count
  from public.parent_link_requests
  where request_batch_id = request_batch_input
    and tenant_id = first_request.tenant_id
    and parent_user_id = first_request.parent_user_id
    and status = 'pending';

  if request_count = 0 then
    raise exception 'تمت مراجعة هذا الطلب مسبقاً';
  end if;

  if approve_input then
    if not exists (
      select 1
      from public.parent_access_requests
      where user_id = first_request.parent_user_id
        and status = 'approved'
    ) then
      raise exception 'لا يمكن ربط الطفل قبل اعتماد ولي الأمر من إدارة المنصة';
    end if;

    if exists (
      select 1 from public.memberships
      where tenant_id = first_request.tenant_id
        and user_id = first_request.parent_user_id
        and is_active = true
        and role <> 'parent'
    ) then
      raise exception 'هذا الحساب مرتبط بدور إداري أو وظيفي داخل الحضانة';
    end if;

    insert into public.memberships (tenant_id, user_id, role, is_active)
    values (first_request.tenant_id, first_request.parent_user_id, 'parent', true)
    on conflict (tenant_id, user_id, role)
    do update set is_active = true;

    insert into public.parent_children
      (tenant_id, parent_user_id, child_id, relationship, can_view_reports)
    select r.tenant_id, r.parent_user_id, r.child_id, 'guardian', true
    from public.parent_link_requests r
    where r.request_batch_id = request_batch_input
      and r.tenant_id = first_request.tenant_id
      and r.parent_user_id = first_request.parent_user_id
      and r.status = 'pending'
    on conflict (tenant_id, parent_user_id, child_id)
    do update set can_view_reports = true;

    update public.parent_link_requests
    set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid()
    where request_batch_id = request_batch_input
      and tenant_id = first_request.tenant_id
      and parent_user_id = first_request.parent_user_id
      and status = 'pending';
  else
    update public.parent_link_requests
    set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid()
    where request_batch_id = request_batch_input
      and tenant_id = first_request.tenant_id
      and parent_user_id = first_request.parent_user_id
      and status = 'pending';
  end if;
end;
$function$;
