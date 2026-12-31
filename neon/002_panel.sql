-- Roles nuevos, solicitudes de acceso y métricas. Ejecutar después de schema.sql (se puede repetir).
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','pastor','moderador','editor','secretaria','lider','pendiente','rechazado'));
alter table public.profiles add column if not exists ministry_id uuid references public.ministries(id) on delete set null;

create or replace function public.my_ministry() returns uuid language sql stable security definer set search_path = public as $$
  select ministry_id from public.profiles where id = auth.uid() $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin','pastor','moderador','editor','secretaria','lider') $$;
create or replace function public.can_upload() returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin','moderador','editor','secretaria','lider') $$;

-- El administrador ve todas las cuentas, tengan o no perfil
create or replace function public.admin_accounts()
returns table (id uuid, email text, full_name text, role text, ministry_id uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, coalesce(p.full_name, u.name)::text, coalesce(p.role, 'pendiente'), p.ministry_id, u."createdAt"::timestamptz
  from neon_auth."user" u left join public.profiles p on p.id = u.id
  where public.has_role('admin') order by u."createdAt" desc $$;

create or replace function public.set_role(target uuid, new_role text, ministry uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then raise exception 'Solo el administrador puede asignar roles'; end if;
  if target = auth.uid() then raise exception 'No puedes cambiar tu propio rol'; end if;
  insert into public.profiles (id, email, full_name)
  select u.id, u.email, u.name from neon_auth."user" u where u.id = target
  on conflict (id) do nothing;
  update public.profiles set role = new_role, ministry_id = case when new_role = 'lider' then ministry end where id = target;
end $$;

create or replace function public.editorial_flow() returns trigger
language plpgsql security definer set search_path = public as $$
declare approval boolean;
begin
  if tg_op = 'INSERT' and new.author_id is null then new.author_id := auth.uid(); end if;
  select coalesce((value->>'require_approval')::boolean, true) into approval
    from public.site_settings where key = 'moderacion';
  if public.has_role('editor','secretaria','lider') and coalesce(approval, true) and new.status = 'publicado' then
    if tg_op = 'INSERT' then
      new.status := 'revision';
    elsif (to_jsonb(new) - array['updated_at','published']) is distinct from
          (to_jsonb(old) - array['updated_at','published']) then
      new.status := 'revision';
    end if;
  end if;
  if tg_table_name = 'posts' then new.published := new.status = 'publicado'; end if;
  return new;
end $$;

-- Permisos de publicaciones, avisos y eventos según el rol
do $$ declare r record; begin
  for r in select * from (values
    ('posts', $q$public.has_role('admin','moderador','editor') or (public.has_role('lider') and ministry_id = public.my_ministry())$q$),
    ('announcements', $q$public.has_role('admin','moderador','editor','secretaria')$q$),
    ('events', $q$public.has_role('admin','moderador','editor','secretaria') or (public.has_role('lider') and ministry_id = public.my_ministry())$q$)
  ) as v(t, cond) loop
    execute format('drop policy if exists staff_insert on public.%I', r.t);
    execute format('drop policy if exists staff_update on public.%I', r.t);
    execute format('drop policy if exists staff_delete on public.%I', r.t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check (%s)', r.t, r.cond);
    execute format('create policy staff_update on public.%I for update to authenticated using (%s) with check (%s)', r.t, r.cond, r.cond);
    execute format('create policy staff_delete on public.%I for delete to authenticated using (public.has_role(''moderador'') or (public.has_role(''editor'',''secretaria'',''lider'') and author_id = auth.uid() and status <> ''publicado''))', r.t);
  end loop;
end $$;

drop policy if exists secretary_all on public.downloads;
create policy secretary_all on public.downloads for all to authenticated
  using (public.has_role('secretaria')) with check (public.has_role('secretaria'));
drop policy if exists read on public.contacts;
create policy read on public.contacts for select using (public.has_role('admin','pastor','moderador','secretaria'));
drop policy if exists mod_update on public.contacts;
create policy mod_update on public.contacts for update to authenticated
  using (public.has_role('moderador','secretaria')) with check (public.has_role('moderador','secretaria'));
drop policy if exists read on public.audit_log;
create policy read on public.audit_log for select using (public.has_role('admin','pastor','moderador'));

-- Métricas: sin direcciones IP; "visitor" es un número al azar guardado en el navegador
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  path text not null,
  visitor uuid not null,
  device text not null default 'computadora',
  source text
);
create index if not exists page_views_at on public.page_views (at);
create index if not exists page_views_visitor on public.page_views (visitor, at);
alter table public.page_views enable row level security;
revoke all on public.page_views from anonymous, authenticated;

create or replace function public.track_view(p_path text, p_visitor uuid, p_device text, p_source text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- el equipo de la iglesia no cuenta como visita
  if public.is_staff() or p_path is null or left(p_path, 1) <> '/' or length(p_path) > 200 then return; end if;
  if exists (select 1 from public.page_views where visitor = p_visitor and path = p_path and at > now() - interval '30 seconds') then return; end if;
  if (select count(*) from public.page_views where visitor = p_visitor and at > now() - interval '1 day') >= 300 then return; end if;
  insert into public.page_views (path, visitor, device, source)
  values (p_path, p_visitor, case when p_device = 'celular' then 'celular' else 'computadora' end, left(nullif(p_source, ''), 80));
end $$;

create or replace function public.metrics(days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int := least(greatest(days, 1), 365); today date := (now() at time zone 'America/Lima')::date; result jsonb;
begin
  if not public.has_role('admin','pastor','moderador') then raise exception 'No tienes permiso para ver las métricas'; end if;
  with v as (
    select *, (at at time zone 'America/Lima')::date as d, extract(hour from at at time zone 'America/Lima')::int as h
    from public.page_views where at > now() - make_interval(days => n * 2 + 1)
  ), cur as (select * from v where d > today - n), prev as (select * from v where d <= today - n and d > today - n * 2)
  select jsonb_build_object(
    'views', (select count(*) from cur),
    'visitors', (select count(distinct visitor) from cur),
    'prev_views', (select count(*) from prev),
    'prev_visitors', (select count(distinct visitor) from prev),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.d::date, 'views', coalesce(c.views, 0), 'visitors', coalesce(c.visitors, 0)) order by g.d)
              from generate_series(today - (n - 1), today, interval '1 day') g(d)
              left join (select d, count(*) as views, count(distinct visitor) as visitors from cur group by d) c on c.d = g.d::date),
    'pages', (select coalesce(jsonb_agg(x), '[]') from (select path as name, count(*) as total from cur group by path order by 2 desc, 1 limit 8) x),
    'devices', (select coalesce(jsonb_agg(x), '[]') from (select device as name, count(*) as total from cur group by device order by 2 desc) x),
    'sources', (select coalesce(jsonb_agg(x), '[]') from (select coalesce(source, 'Directo') as name, count(*) as total from cur group by 1 order by 2 desc limit 6) x),
    'hours', (select jsonb_agg(coalesce(c.total, 0) order by g.h) from generate_series(0, 23) g(h)
              left join (select h, count(*) as total from cur group by h) c on c.h = g.h)
  ) into result;
  return result;
end $$;

revoke all on function public.admin_accounts(), public.set_role(uuid, text, uuid), public.metrics(int) from public;
grant execute on function public.admin_accounts(), public.set_role(uuid, text, uuid), public.metrics(int) to authenticated;
grant execute on function public.track_view(text, uuid, text, text), public.can_upload() to anonymous, authenticated;
