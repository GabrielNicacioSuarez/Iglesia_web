-- Endurecimiento de permisos para producción.
-- Ejecutar AL FINAL, después de schema.sql y 002 a 004. Se puede repetir.
-- Si alguna vez se vuelve a ejecutar un script anterior, hay que ejecutar este otra vez.
--
-- Matriz de permisos: ver docs/PERMISOS.md. Regla general: se niega todo y se
-- concede por tabla y por operación.

-- =========================================================
-- 1. Archivos subidos (quién, qué y cuándo) y campo trampa del contacto
-- =========================================================
create table if not exists public.uploads (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  key text not null unique,
  type text not null,
  size int not null,
  created_at timestamptz not null default now()
);
create index if not exists uploads_owner on public.uploads (owner, created_at);
alter table public.uploads enable row level security;

-- Campo invisible del formulario: las personas lo dejan vacío, los robots no.
alter table public.contacts add column if not exists website text;

-- =========================================================
-- 2. Funciones
-- =========================================================
create or replace function public.guard_content() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- el administrador (y las tareas internas sin sesión) pueden fijar cualquier valor
  if auth.uid() is null or public.has_role('admin') then return new; end if;
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.created_at := now();
  else
    new.author_id := old.author_id;
    new.created_at := old.created_at;
  end if;
  return new;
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
  -- la nota interna no debe quedar en algo que ve el público
  if new.status = 'publicado' then new.review_note := null; end if;
  if tg_table_name = 'posts' then new.published := new.status = 'publicado'; end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['posts','announcements','events'] loop
    execute format('drop trigger if exists b_guard_content on public.%I', t);
    execute format('create trigger b_guard_content before insert or update on public.%I
                    for each row execute function public.guard_content()', t);
  end loop;
end $$;

-- Mensajes: validación y límites en la base, aunque alguien salte el formulario.
create or replace function public.limit_contacts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.website, '') <> '' then return null; end if; -- robot: se descarta sin avisar
  new.name := btrim(new.name, E' \t\r\n');
  new.email := btrim(new.email, E' \t\r\n');
  new.message := btrim(new.message, E' \t\r\n');
  if new.name = '' or new.message = '' or new.email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Revisa tu nombre, correo y mensaje.';
  end if;
  if public.is_staff() then return new; end if;
  new.id := gen_random_uuid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('limit_contacts'));
  if (select count(*) from public.contacts where lower(email) = lower(new.email) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Ya recibimos tus mensajes. Inténtalo de nuevo más tarde.';
  end if;
  if (select count(*) from public.contacts where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Hay demasiados mensajes en este momento. Inténtalo más tarde.';
  end if;
  return new;
end $$;
create or replace trigger limit_contacts before insert on public.contacts
for each row execute function public.limit_contacts();

-- Historial: de los mensajes no se guarda el contenido, solo el estado.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; pk text := case when tg_table_name = 'site_settings' then 'key' else 'id' end;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and (o - 'updated_at') = (n - 'updated_at') then return null; end if;
  if tg_table_name = 'contacts' then
    if o is not null then o := jsonb_build_object('id', o->'id', 'read', o->'read', 'archived', o->'archived'); end if;
    if n is not null then n := jsonb_build_object('id', n->'id', 'read', n->'read', 'archived', n->'archived'); end if;
  end if;
  insert into public.audit_log (user_id, user_email, action, table_name, row_id, old_data, new_data)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()),
          tg_op, tg_table_name, coalesce(n, o)->>pk, o, n);
  return null;
end $$;

create or replace function public.revert_change(log_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare target public.audit_log; e public.audit_log; pk text; cols text;
  allowed text[] := array['ministries','posts','tags','announcements','events','groups','testimonials',
    'downloads','timeline','pages','site_settings','contacts','profiles'];
begin
  if not public.has_role('admin') then raise exception 'Solo el administrador puede deshacer cambios'; end if;
  select * into target from public.audit_log where id = log_id;
  if not found then raise exception 'El cambio no existe'; end if;
  if target.reverted_at is not null then raise exception 'Este cambio ya fue deshecho'; end if;

  for e in select * from public.audit_log where tx = target.tx and reverted_at is null and table_name <> 'backup'
           order by case action when 'DELETE' then 1 when 'UPDATE' then 2 else 3 end, id desc
  loop
    if not e.table_name = any(allowed) then raise exception 'Ese cambio no se puede deshacer'; end if;
    pk := case when e.table_name = 'site_settings' then 'key' else 'id' end;
    if e.table_name = 'contacts' then
      if e.action = 'UPDATE' then
        update public.contacts set read = (e.old_data->>'read')::boolean, archived = (e.old_data->>'archived')::boolean
          where id::text = e.row_id;
      elsif e.action = 'DELETE' and e.old_data ? 'message' then -- entradas antiguas, con el contenido
        insert into public.contacts (id, name, email, message, read, archived, created_at)
        select id, name, email, message, read, coalesce(archived, false), created_at
          from jsonb_populate_record(null::public.contacts, e.old_data) on conflict do nothing;
      else
        raise exception 'Los mensajes eliminados no se pueden recuperar';
      end if;
    elsif e.action = 'DELETE' then
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)
                      on conflict do nothing', e.table_name, e.table_name) using e.old_data;
    elsif e.action = 'INSERT' then
      execute format('delete from public.%I where %I::text = $1', e.table_name, pk) using e.row_id;
    else
      select string_agg(quote_ident(column_name), ',') into cols from information_schema.columns
        where table_schema = 'public' and table_name = e.table_name
          and column_name <> pk and is_identity = 'NO';
      execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1))
                      where %I::text = $2', e.table_name, cols, cols, e.table_name, pk)
        using e.old_data, e.row_id;
    end if;
  end loop;
  update public.audit_log set reverted_at = now() where tx = target.tx;
end $$;

-- Borra el mensaje y sus copias; deja constancia de quién y cuándo, sin el contenido.
create or replace function public.purge_contact(contact_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare removed int; copies int;
begin
  if not public.has_role('admin') then
    raise exception 'Solo el administrador puede eliminar definitivamente';
  end if;
  delete from public.contacts c where c.id = contact_id;
  get diagnostics removed = row_count;
  delete from public.audit_log a where a.table_name = 'contacts' and a.row_id = contact_id::text;
  get diagnostics copies = row_count;
  if removed + copies > 0 then
    insert into public.audit_log (user_id, user_email, action, table_name, row_id, old_data)
    values (auth.uid(), (select email from public.profiles where id = auth.uid()),
            'DELETE', 'contacts', contact_id::text, jsonb_build_object('id', contact_id));
  end if;
end $$;

create or replace function public.set_role(target uuid, new_role text, ministry uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then raise exception 'Solo el administrador puede asignar roles'; end if;
  if target = auth.uid() then raise exception 'No puedes cambiar tu propio rol'; end if;
  if new_role is null or new_role not in ('admin','pastor','moderador','editor','secretaria','lider','pendiente','rechazado') then
    raise exception 'Ese rol no existe';
  end if;
  if not exists (select 1 from neon_auth."user" u where u.id = target) then raise exception 'La cuenta no existe'; end if;
  insert into public.profiles (id, email, full_name)
  select u.id, u.email, u.name from neon_auth."user" u where u.id = target
  on conflict (id) do nothing;
  update public.profiles set role = new_role, ministry_id = case when new_role = 'lider' then ministry end where id = target;
  -- al quitar el acceso se cierran sus sesiones (los permisos ya cambian al instante)
  if new_role in ('pendiente','rechazado') then
    begin
      delete from neon_auth.session where "userId" = target;
    exception when others then null;
    end;
  end if;
end $$;

-- La función de subida llama a esto con la sesión del usuario: permiso, límites y registro.
create or replace function public.register_upload(p_key text, p_type text, p_size int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_upload() then raise exception 'No tienes permiso para subir archivos'; end if;
  if p_key !~ '^[0-9]{4}/[0-9a-f-]{36}\.(png|jpg|webp|gif|pdf)$' or p_size is null or p_size < 1 or p_size > 10485760
     or p_type not in ('image/png','image/jpeg','image/webp','image/gif','application/pdf') then
    raise exception 'Archivo no válido';
  end if;
  perform pg_advisory_xact_lock(hashtext('register_upload' || auth.uid()::text));
  if (select count(*) from public.uploads where owner = auth.uid() and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Subiste muchos archivos seguidos. Inténtalo en una hora.';
  end if;
  if (select coalesce(sum(size), 0) from public.uploads where owner = auth.uid() and created_at > now() - interval '1 day') + p_size > 209715200 then
    raise exception 'Llegaste al límite diario de 200 MB.';
  end if;
  insert into public.uploads (owner, key, type, size) values (auth.uid(), p_key, p_type, p_size);
end $$;

-- Restaurar una copia: todo o nada, solo tablas y columnas conocidas.
create or replace function public.restore_backup(copy jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t text; rows jsonb; pk text; keys text[]; cols text; sets text; counts jsonb := '{}';
  -- el orden importa: los ministerios van antes de lo que depende de ellos
  allowed text[] := array['ministries','tags','posts','announcements','events','groups','testimonials',
    'downloads','timeline','pages','site_settings'];
begin
  if not public.has_role('admin') then raise exception 'Solo el administrador puede restaurar'; end if;
  if jsonb_typeof(copy) is distinct from 'object' or copy->>'app' is distinct from 'iglesia-ibc'
     or jsonb_typeof(copy->'tables') is distinct from 'object' then
    raise exception 'Ese archivo no es una copia de este sitio';
  end if;
  if exists (select 1 from jsonb_object_keys(copy->'tables') k where not k = any(allowed)) then
    raise exception 'La copia trae tablas que no se pueden restaurar';
  end if;
  foreach t in array allowed loop
    rows := copy->'tables'->t;
    continue when rows is null;
    if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then raise exception 'La tabla % no es válida', t; end if;
    continue when jsonb_array_length(rows) = 0;
    if exists (select 1 from jsonb_array_elements(rows) r where jsonb_typeof(r) <> 'object') then
      raise exception 'La tabla % no es válida', t;
    end if;
    pk := case when t = 'site_settings' then 'key' else 'id' end;
    select array_agg(k) into keys from jsonb_object_keys(rows->0) k;
    if not pk = any(keys)
       or exists (select 1 from unnest(keys) k where k not in
            (select column_name::text from information_schema.columns where table_schema = 'public' and table_name = t))
       or exists (select 1 from jsonb_array_elements(rows) r
            where (select count(*) from jsonb_object_keys(r)) <> cardinality(keys) or not r ?& keys) then
      raise exception 'La tabla % tiene columnas desconocidas o incompletas', t;
    end if;
    select string_agg(quote_ident(k), ','), string_agg(format('%I = excluded.%I', k, k), ',') filter (where k <> pk)
      into cols, sets from unnest(keys) k;
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)
                    on conflict (%I) do %s', t, cols, cols, t, pk,
                   case when sets is null then 'nothing' else 'update set ' || sets end) using rows;
    counts := counts || jsonb_build_object(t, jsonb_array_length(rows));
  end loop;
  insert into public.audit_log (user_id, user_email, action, table_name, row_id, new_data)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), 'RESTORE', 'backup',
          left(coalesce(copy->>'created_at', ''), 40), counts);
  return counts;
end $$;

-- =========================================================
-- 3. Permisos de tabla (mínimos)
-- =========================================================
revoke all on all tables in schema public from public, anonymous, authenticated;
revoke all on all sequences in schema public from public, anonymous, authenticated;
grant usage on schema public to anonymous, authenticated;

grant select on public.ministries, public.posts, public.tags, public.announcements, public.events, public.groups,
  public.testimonials, public.downloads, public.timeline, public.pages, public.site_settings to anonymous, authenticated;
grant insert, update, delete on public.ministries, public.posts, public.tags, public.announcements, public.events,
  public.groups, public.testimonials, public.downloads, public.timeline, public.pages, public.site_settings to authenticated;
grant insert (name, email, message, website) on public.contacts to anonymous, authenticated;
grant select on public.contacts, public.profiles, public.audit_log, public.uploads to authenticated;
grant update (read, archived) on public.contacts to authenticated;

-- =========================================================
-- 4. Seguridad por filas: se reemplazan todas las políticas
-- =========================================================
do $$ declare p record; t text; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Lectura
create policy read on public.posts for select using (status = 'publicado'
  or public.has_role('admin','pastor','moderador','editor')
  or (public.has_role('lider') and ministry_id = public.my_ministry()));
create policy read on public.events for select using (status = 'publicado'
  or public.has_role('admin','pastor','moderador','editor','secretaria')
  or (public.has_role('lider') and ministry_id = public.my_ministry()));
create policy read on public.announcements for select using (
  (status = 'publicado'
    and coalesce(starts_on, '-infinity') <= (now() at time zone 'America/Lima')::date
    and coalesce(ends_on, 'infinity') >= (now() at time zone 'America/Lima')::date)
  or public.has_role('admin','pastor','moderador','editor','secretaria'));
create policy read on public.ministries for select using (visible or public.has_role('admin','pastor')
  or (public.has_role('lider') and id = public.my_ministry()));
create policy read on public.groups for select using (visible or public.has_role('admin','pastor'));
create policy read on public.tags for select using (true);
create policy read on public.testimonials for select using (active or public.has_role('admin','pastor','moderador'));
create policy read on public.downloads for select using (visible or public.has_role('admin','pastor','moderador','editor','secretaria'));
create policy read on public.timeline for select using (visible or public.has_role('admin','pastor','editor'));
create policy read on public.pages for select using (visible or public.has_role('admin','pastor','editor'));
create policy read on public.site_settings for select using (key <> 'moderacion' or public.is_staff());
create policy read on public.contacts for select to authenticated using (public.has_role('admin','pastor','moderador','secretaria'));
create policy read on public.profiles for select to authenticated using (id = auth.uid() or public.has_role('admin'));
create policy read on public.audit_log for select to authenticated using (public.has_role('admin')
  or (public.has_role('pastor','moderador') and table_name not in ('contacts','profiles')));
create policy read on public.uploads for select to authenticated using (public.has_role('admin') or owner = auth.uid());

-- Escritura: una política por operación
do $$
declare r record;
begin
  for r in select * from (values
    -- tabla, quién crea y edita, quién borra
    ('posts',
     $q$public.has_role('admin','moderador','editor') or (public.has_role('lider') and ministry_id = public.my_ministry())$q$,
     $q$public.has_role('admin','moderador')
        or (public.has_role('editor') and author_id = auth.uid() and status <> 'publicado')
        or (public.has_role('lider') and ministry_id = public.my_ministry() and author_id = auth.uid() and status <> 'publicado')$q$),
    ('events',
     $q$public.has_role('admin','moderador','editor','secretaria') or (public.has_role('lider') and ministry_id = public.my_ministry())$q$,
     $q$public.has_role('admin','moderador')
        or (public.has_role('editor','secretaria') and author_id = auth.uid() and status <> 'publicado')
        or (public.has_role('lider') and ministry_id = public.my_ministry() and author_id = auth.uid() and status <> 'publicado')$q$),
    ('announcements',
     $q$public.has_role('admin','moderador','editor','secretaria')$q$,
     $q$public.has_role('admin','moderador') or (public.has_role('editor','secretaria') and author_id = auth.uid() and status <> 'publicado')$q$),
    ('ministries',   $q$public.has_role('admin')$q$, null),
    ('groups',       $q$public.has_role('admin')$q$, null),
    ('testimonials', $q$public.has_role('admin','moderador')$q$, null),
    ('downloads',    $q$public.has_role('admin','editor','secretaria')$q$, null),
    ('timeline',     $q$public.has_role('admin','editor')$q$, null),
    ('pages',        $q$public.has_role('admin','editor')$q$, null)
  ) as v(t, write, del) loop
    execute format('create policy ins on public.%I for insert to authenticated with check (%s)', r.t, r.write);
    execute format('create policy upd on public.%I for update to authenticated using (%s) with check (%s)', r.t, r.write, r.write);
    execute format('create policy del on public.%I for delete to authenticated using (%s)', r.t, coalesce(r.del, r.write));
  end loop;
end $$;

create policy ins on public.tags for insert to authenticated with check (public.has_role('admin','editor'));
create policy upd on public.tags for update to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy del on public.tags for delete to authenticated using (public.has_role('admin'));

create policy ins on public.site_settings for insert to authenticated
  with check (public.has_role('admin') or (public.has_role('editor') and key <> 'moderacion'));
create policy upd on public.site_settings for update to authenticated
  using (public.has_role('admin') or (public.has_role('editor') and key <> 'moderacion'))
  with check (public.has_role('admin') or (public.has_role('editor') and key <> 'moderacion'));
create policy del on public.site_settings for delete to authenticated using (public.has_role('admin'));

create policy public_contact on public.contacts for insert to anonymous, authenticated
  with check (not read and not archived
    and char_length(name) between 1 and 100 and char_length(email) between 3 and 255
    and char_length(message) between 1 and 2000);
create policy upd on public.contacts for update to authenticated
  using (public.has_role('admin','moderador','secretaria')) with check (public.has_role('admin','moderador','secretaria'));

-- =========================================================
-- 5. Quién puede ejecutar cada función
-- =========================================================
alter default privileges revoke execute on functions from public;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proowner = current_user::regrole
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke all on function %s from public, anonymous, authenticated', f.sig);
  end loop;
end $$;
-- las políticas las usan también para visitantes
grant execute on function public.has_role(text[]), public.my_role(), public.my_ministry(), public.is_staff() to anonymous, authenticated;
grant execute on function public.track_view(text, uuid, text, text) to anonymous, authenticated;
grant execute on function public.ensure_profile(), public.can_upload(), public.admin_accounts(),
  public.set_role(uuid, text, uuid), public.metrics(int), public.revert_change(bigint), public.purge_contact(uuid),
  public.register_upload(text, text, int), public.restore_backup(jsonb) to authenticated;

-- =========================================================
-- 6. Direcciones seguras e índices
-- =========================================================
do $$ declare r record; begin
  for r in select * from (values
    ('posts','image_url'), ('events','image_url'), ('ministries','image_url'), ('groups','image_url'),
    ('testimonials','image_url'), ('pages','image_url'), ('downloads','file_url')
  ) as v(t, c) loop
    execute format('alter table public.%I drop constraint if exists %I', r.t, r.t || '_' || r.c || '_safe');
    execute format($f$alter table public.%I add constraint %I check (%I is null or %I = '' or %I ~* '^(https://|/[^/\\])') not valid$f$,
                   r.t, r.t || '_' || r.c || '_safe', r.c, r.c, r.c);
  end loop;
end $$;
alter table public.announcements drop constraint if exists announcements_link_safe;
alter table public.announcements add constraint announcements_link_safe
  check (link is null or link = '' or link ~* '^(https?://|mailto:|tel:|/[^/\\])') not valid;

create index if not exists posts_status_created on public.posts (status, created_at desc);
create index if not exists posts_ministry on public.posts (ministry_id);
create index if not exists events_status_starts on public.events (status, starts_at);
create index if not exists contacts_created on public.contacts (created_at);
create index if not exists contacts_email on public.contacts (lower(email), created_at);
create index if not exists audit_log_tx on public.audit_log (tx);
create index if not exists audit_log_row on public.audit_log (table_name, row_id);

notify pgrst, 'reload schema';
