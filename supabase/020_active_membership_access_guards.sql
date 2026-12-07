-- Ensure direct relationship joins never bypass active tenant-role membership.
-- Parent and teacher access is revoked immediately when their membership is deactivated.

create or replace function public.can_access_child(target_tenant uuid, target_child uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    public.is_platform_admin()
    or public.has_tenant_role(target_tenant, array['nursery_admin','academic_supervisor']::public.app_role[])
    or (
      public.has_tenant_role(target_tenant, array['parent']::public.app_role[])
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
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and exists (
        select 1
        from public.enrollments e
        join public.classroom_teachers ct
          on ct.tenant_id = e.tenant_id
         and ct.classroom_id = e.classroom_id
        join public.teachers t
          on t.id = ct.teacher_id
         and t.tenant_id = ct.tenant_id
        where e.tenant_id = target_tenant
          and e.child_id = target_child
          and t.user_id = auth.uid()
          and t.employment_status = 'active'
          and e.status = 'active'
          and e.start_date <= current_date
          and (e.end_date is null or e.end_date >= current_date)
      )
    );
$function$;

create or replace function public.can_access_classroom(target_tenant uuid, target_classroom uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    public.is_platform_admin()
    or public.has_tenant_role(target_tenant, array['nursery_admin','academic_supervisor']::public.app_role[])
    or (
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and exists (
        select 1
        from public.classroom_teachers ct
        join public.teachers t
          on t.id = ct.teacher_id
         and t.tenant_id = ct.tenant_id
        where ct.tenant_id = target_tenant
          and ct.classroom_id = target_classroom
          and t.user_id = auth.uid()
          and t.employment_status = 'active'
      )
    )
    or (
      public.has_tenant_role(target_tenant, array['parent']::public.app_role[])
      and exists (
        select 1
        from public.enrollments e
        join public.parent_children pc
          on pc.tenant_id = e.tenant_id
         and pc.child_id = e.child_id
        where e.tenant_id = target_tenant
          and e.classroom_id = target_classroom
          and e.status = 'active'
          and e.start_date <= current_date
          and (e.end_date is null or e.end_date >= current_date)
          and pc.parent_user_id = auth.uid()
          and pc.can_view_reports = true
      )
    );
$function$;

create or replace function public.can_view_media(target_tenant uuid, target_child uuid, target_classroom uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or public.has_tenant_role(target_tenant, array['nursery_admin','academic_supervisor']::public.app_role[])
    or (
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and (
        (target_classroom is not null and public.can_access_classroom(target_tenant, target_classroom))
        or (target_child is not null and public.can_access_child(target_tenant, target_child))
      )
    )
    or (
      public.has_tenant_role(target_tenant, array['parent']::public.app_role[])
      and target_child is not null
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
      public.has_tenant_role(target_tenant, array['parent']::public.app_role[])
      and target_child is null
      and target_classroom is not null
      and exists (
        select 1
        from public.enrollments e
        join public.parent_children pc
          on pc.tenant_id = e.tenant_id
         and pc.child_id = e.child_id
        where e.tenant_id = target_tenant
          and e.classroom_id = target_classroom
          and e.status = 'active'
          and e.start_date <= current_date
          and (e.end_date is null or e.end_date >= current_date)
          and pc.parent_user_id = auth.uid()
          and pc.can_view_reports = true
      )
    )
  );
$function$;

create or replace function public.can_upload_media(target_tenant uuid, target_child uuid, target_classroom uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select auth.uid() is not null and (
    public.is_platform_admin()
    or public.has_tenant_role(target_tenant, array['nursery_admin','academic_supervisor']::public.app_role[])
    or (
      public.has_tenant_role(target_tenant, array['teacher']::public.app_role[])
      and target_classroom is not null
      and public.can_access_classroom(target_tenant, target_classroom)
      and (
        target_child is null
        or exists (
          select 1
          from public.enrollments e
          where e.tenant_id = target_tenant
            and e.classroom_id = target_classroom
            and e.child_id = target_child
            and e.status = 'active'
            and e.start_date <= current_date
            and (e.end_date is null or e.end_date >= current_date)
        )
      )
    )
  );
$function$;

drop policy if exists parent_children_select_related_or_admin on public.parent_children;
create policy parent_children_select_related_or_admin
on public.parent_children
for select
to authenticated
using (
  (parent_user_id = auth.uid() and public.has_tenant_role(tenant_id, array['parent']::public.app_role[]))
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or public.is_platform_admin()
);

drop policy if exists assessments_select_scoped on public.assessments;
create policy assessments_select_scoped
on public.assessments
for select
to authenticated
using (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      join public.enrollments e
        on e.classroom_id = ct.classroom_id and e.tenant_id = ct.tenant_id
      where t.tenant_id = assessments.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and e.child_id = assessments.child_id
        and e.status = 'active'
        and e.start_date <= assessments.observed_on
        and (e.end_date is null or e.end_date >= assessments.observed_on)
    )
  )
  or (
    public.has_tenant_role(tenant_id, array['parent']::public.app_role[])
    and exists (
      select 1
      from public.parent_children pc
      where pc.tenant_id = assessments.tenant_id
        and pc.child_id = assessments.child_id
        and pc.parent_user_id = auth.uid()
        and pc.can_view_reports = true
    )
  )
);

drop policy if exists attendance_select_scoped on public.attendance;
create policy attendance_select_scoped
on public.attendance
for select
to authenticated
using (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      join public.enrollments e
        on e.tenant_id = attendance.tenant_id
       and e.classroom_id = attendance.classroom_id
       and e.child_id = attendance.child_id
      where t.tenant_id = attendance.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = attendance.classroom_id
        and e.status = 'active'
        and e.start_date <= attendance.attendance_date
        and (e.end_date is null or e.end_date >= attendance.attendance_date)
    )
  )
  or (
    public.has_tenant_role(tenant_id, array['parent']::public.app_role[])
    and exists (
      select 1
      from public.parent_children pc
      where pc.tenant_id = attendance.tenant_id
        and pc.child_id = attendance.child_id
        and pc.parent_user_id = auth.uid()
        and pc.can_view_reports = true
    )
  )
);

drop policy if exists attendance_insert_scoped on public.attendance;
create policy attendance_insert_scoped
on public.attendance
for insert
to authenticated
with check (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      join public.enrollments e
        on e.tenant_id = attendance.tenant_id
       and e.classroom_id = attendance.classroom_id
       and e.child_id = attendance.child_id
      where t.tenant_id = attendance.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = attendance.classroom_id
        and e.status = 'active'
        and e.start_date <= attendance.attendance_date
        and (e.end_date is null or e.end_date >= attendance.attendance_date)
    )
  )
);

drop policy if exists attendance_update_scoped on public.attendance;
create policy attendance_update_scoped
on public.attendance
for update
to authenticated
using (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      join public.enrollments e
        on e.tenant_id = attendance.tenant_id
       and e.classroom_id = attendance.classroom_id
       and e.child_id = attendance.child_id
      where t.tenant_id = attendance.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = attendance.classroom_id
        and e.status = 'active'
        and e.start_date <= attendance.attendance_date
        and (e.end_date is null or e.end_date >= attendance.attendance_date)
    )
  )
)
with check (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      join public.enrollments e
        on e.tenant_id = attendance.tenant_id
       and e.classroom_id = attendance.classroom_id
       and e.child_id = attendance.child_id
      where t.tenant_id = attendance.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = attendance.classroom_id
        and e.status = 'active'
        and e.start_date <= attendance.attendance_date
        and (e.end_date is null or e.end_date >= attendance.attendance_date)
    )
  )
);

drop policy if exists lessons_select_scoped on public.daily_lessons;
create policy lessons_select_scoped
on public.daily_lessons
for select
to authenticated
using (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      where t.tenant_id = daily_lessons.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = daily_lessons.classroom_id
    )
  )
  or (
    public.has_tenant_role(tenant_id, array['parent']::public.app_role[])
    and exists (
      select 1
      from public.enrollments e
      join public.parent_children pc
        on pc.child_id = e.child_id and pc.tenant_id = e.tenant_id
      where e.tenant_id = daily_lessons.tenant_id
        and e.classroom_id = daily_lessons.classroom_id
        and e.status = 'active'
        and e.start_date <= daily_lessons.lesson_date
        and (e.end_date is null or e.end_date >= daily_lessons.lesson_date)
        and pc.parent_user_id = auth.uid()
        and pc.can_view_reports = true
    )
  )
);

drop policy if exists lessons_insert_scoped on public.daily_lessons;
create policy lessons_insert_scoped
on public.daily_lessons
for insert
to authenticated
with check (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      where t.tenant_id = daily_lessons.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = daily_lessons.classroom_id
    )
  )
);

drop policy if exists lessons_update_scoped on public.daily_lessons;
create policy lessons_update_scoped
on public.daily_lessons
for update
to authenticated
using (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      where t.tenant_id = daily_lessons.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = daily_lessons.classroom_id
    )
  )
)
with check (
  public.is_platform_admin()
  or public.has_tenant_role(tenant_id, array['nursery_admin','academic_supervisor']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['teacher']::public.app_role[])
    and exists (
      select 1
      from public.teachers t
      join public.classroom_teachers ct
        on ct.teacher_id = t.id and ct.tenant_id = t.tenant_id
      where t.tenant_id = daily_lessons.tenant_id
        and t.user_id = auth.uid()
        and t.employment_status = 'active'
        and ct.classroom_id = daily_lessons.classroom_id
    )
  )
);
