-- Apply after 202612230001_initial.sql. This migration keeps the JSONB record
-- store, but establishes the access boundary required before live data is used.

alter table public.school_members
  add constraint school_members_role_check
  check (role in ('owner', 'admin', 'teacher', 'bursar', 'receptionist', 'librarian'));

create index if not exists school_members_auth_user_idx
  on public.school_members (auth_user_id);

create or replace function public.is_school_admin(target_school_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.school_members
    where school_id = target_school_id
      and auth_user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

-- Called by the first authenticated user for a new school. No browser service
-- key is needed; the function atomically creates both the school and its owner.
create or replace function public.bootstrap_school(p_school_id text, p_profile jsonb default '{}'::jsonb)
returns public.schools
language plpgsql
security definer
set search_path = public
as $$
declare
  created_school public.schools;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if p_school_id !~ '^[A-Za-z0-9_-]{1,120}$' then
    raise exception 'School id must contain 1-120 letters, numbers, underscores, or hyphens';
  end if;

  insert into public.schools (id, profile)
  values (p_school_id, coalesce(p_profile, '{}'::jsonb))
  returning * into created_school;

  insert into public.school_members (school_id, auth_user_id, role)
  values (p_school_id, auth.uid(), 'owner');
  return created_school;
end;
$$;

-- An owner or admin provisions a staff account after the account has completed
-- Supabase Auth sign-up. The API/service role may use direct inserts instead.
create or replace function public.provision_school_member(p_school_id text, p_auth_user_id uuid, p_role text)
returns public.school_members
language plpgsql
security definer
set search_path = public
as $$
declare
  member public.school_members;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Only a school owner or admin can provision staff';
  end if;
  if p_role not in ('admin', 'teacher', 'bursar', 'receptionist', 'librarian') then
    raise exception 'Invalid staff role';
  end if;

  insert into public.school_members (school_id, auth_user_id, role)
  values (p_school_id, p_auth_user_id, p_role)
  on conflict (school_id, auth_user_id) do update set role = excluded.role
  returning * into member;
  return member;
end;
$$;

grant execute on function public.bootstrap_school(text, jsonb) to authenticated;
grant execute on function public.provision_school_member(text, uuid, text) to authenticated;

create policy "owners and admins can update their school"
  on public.schools for update to authenticated
  using (public.is_school_admin(id))
  with check (public.is_school_admin(id));

create policy "owners and admins can read school members"
  on public.school_members for select to authenticated
  using (auth_user_id = auth.uid() or public.is_school_admin(school_id));

create policy "owners and admins can update school members"
  on public.school_members for update to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "owners and admins can remove school members"
  on public.school_members for delete to authenticated
  using (public.is_school_admin(school_id));

comment on function public.bootstrap_school(text, jsonb) is
  'Creates a school and its first owner in one authenticated transaction.';
comment on function public.provision_school_member(text, uuid, text) is
  'Assigns a signed-up Supabase Auth user to a school. Callable only by school owner/admin.';
