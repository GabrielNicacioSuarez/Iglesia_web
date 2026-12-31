-- Sistema IBC para Neon (Postgres + Neon Auth + Data API).
-- Antes de ejecutar: activar Neon Auth y la Data API en el proyecto.
-- Se puede ejecutar más de una vez.
do $mig$
begin

-- Ministerios
CREATE TABLE IF NOT EXISTS public.ministries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.ministries ENABLE ROW LEVEL SECURITY;

-- Publicaciones (blog + ministerios)
CREATE TABLE IF NOT EXISTS public.posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT,
  excerpt TEXT,
  image_url TEXT,
  ministry_id UUID REFERENCES public.ministries(id) ON DELETE SET NULL,
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- Contactos
CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

-- Descargas (boletines y actas)
CREATE TABLE IF NOT EXISTS public.downloads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('boletin', 'acta')),
  file_url TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.downloads ENABLE ROW LEVEL SECURITY;

-- Testimonios
CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

-- Grupos
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  schedule TEXT,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS update_posts_updated_at ON public.posts;
CREATE TRIGGER update_posts_updated_at
BEFORE UPDATE ON public.posts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insertar ministerios iniciales
INSERT INTO public.ministries (name, slug, description) VALUES
  ('Unión Femenil Misionera', 'union-femenil-misionera', 'Ministerio dedicado a la mujer cristiana'),
  ('Unión Juvenil Misionera', 'union-juvenil-misionera', 'Ministerio dedicado a la juventud'),
  ('Unión Varonil Misionera', 'union-varonil-misionera', 'Ministerio dedicado a los varones'),
  ('Evangelismo y Misiones', 'evangelismo-y-misiones', 'Ministerio de alcance evangelístico'),
  ('Ministerio de Niños', 'ministerio-de-ninos', 'Ministerio dedicado a los niños'),
  ('Embajadores del Rey', 'embajadores-del-rey', 'Formando líderes jóvenes para Cristo'),
  ('Sociedad Auxiliar de Niñas', 'sociedad-auxiliar-de-ninas', 'Ministerio dedicado a las niñas')
ON CONFLICT (slug) DO NOTHING;

-- =========================================================
-- 1. Perfiles y roles
-- =========================================================
create table if not exists public.profiles (
  id uuid primary key references neon_auth."user"(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'pendiente' check (role in ('admin','moderador','editor','pendiente')),
  created_at timestamptz not null default now()
);

-- Neon Auth no permite disparadores propios: el panel llama a esta función al entrar
create or replace function public.ensure_profile() returns text
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  select id, email, name from neon_auth."user" where id = auth.uid()
  on conflict (id) do nothing;
  return (select role from public.profiles where id = auth.uid());
end $$;
revoke all on function public.ensure_profile() from public;
grant execute on function public.ensure_profile() to authenticated;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anon')
$$;

create or replace function public.has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = any(roles)
$$;

-- Nunca dejar el sistema sin administrador
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
     and not exists (select 1 from public.profiles where role = 'admin' and id <> old.id)
     and exists (select 1 from neon_auth."user" where id = old.id) then
    raise exception 'Debe quedar al menos un administrador';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists keep_one_admin on public.profiles;
create trigger keep_one_admin before update or delete on public.profiles
for each row execute function public.keep_one_admin();


-- =========================================================
-- 2. Contenido
-- =========================================================
alter table public.ministries add column if not exists details text;
alter table public.ministries add column if not exists leader text;
alter table public.ministries add column if not exists schedule text;
alter table public.ministries add column if not exists sort_order int not null default 0;
alter table public.ministries add column if not exists visible boolean not null default true;

alter table public.posts add column if not exists slug text;
alter table public.posts add column if not exists tags uuid[] not null default '{}';
alter table public.posts add column if not exists featured boolean not null default false;
alter table public.posts add column if not exists review_note text;
alter table public.posts add column if not exists author_id uuid;
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='posts' and column_name='status') then
    alter table public.posts add column status text not null default 'borrador'
      check (status in ('borrador','revision','publicado','oculto'));
    update public.posts set status = case when published then 'publicado' else 'borrador' end;
  end if;
end $$;
update public.posts set slug = 'publicacion-' || left(id::text, 8) where coalesce(slug,'') = '';
update public.posts p set slug = p.slug || '-' || left(p.id::text, 8)
  where exists (select 1 from public.posts x where x.slug = p.slug and x.id < p.id);
create unique index if not exists posts_slug_key on public.posts (slug);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  link text,
  starts_on date,
  ends_on date,
  pinned boolean not null default false,
  status text not null default 'borrador' check (status in ('borrador','revision','publicado','oculto')),
  review_note text,
  author_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  location text,
  ministry_id uuid references public.ministries(id) on delete set null,
  image_url text,
  status text not null default 'borrador' check (status in ('borrador','revision','publicado','oculto')),
  review_note text,
  author_id uuid,
  created_at timestamptz not null default now()
);

alter table public.groups add column if not exists sort_order int not null default 0;
alter table public.groups add column if not exists visible boolean not null default true;
alter table public.testimonials add column if not exists sort_order int not null default 0;
alter table public.downloads add column if not exists visible boolean not null default true;
alter table public.downloads drop constraint if exists downloads_type_check;
alter table public.contacts add column if not exists archived boolean not null default false;

create table if not exists public.timeline (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  body text not null,
  sort_order int not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  content text,
  image_url text,
  in_menu boolean not null default true,
  sort_order int not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);


-- =========================================================
-- 3. Flujo de moderación
-- =========================================================
create or replace function public.editorial_flow() returns trigger
language plpgsql security definer set search_path = public as $$
declare approval boolean;
begin
  if tg_op = 'INSERT' and new.author_id is null then new.author_id := auth.uid(); end if;
  select coalesce((value->>'require_approval')::boolean, true) into approval
    from public.site_settings where key = 'moderacion';
  if public.my_role() = 'editor' and coalesce(approval, true) and new.status = 'publicado' then
    if tg_op = 'INSERT' then
      new.status := 'revision';
    elsif (to_jsonb(new) - array['updated_at','published']) is distinct from
          (to_jsonb(old) - array['updated_at','published']) then
      new.status := 'revision';
    end if;
  end if;
  if tg_table_name = 'posts' then
    new.published := new.status = 'publicado';
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['posts','announcements','events'] loop
    execute format('drop trigger if exists a_editorial_flow on public.%I', t);
    execute format('create trigger a_editorial_flow before insert or update on public.%I
                    for each row execute function public.editorial_flow()', t);
  end loop;
end $$;


-- =========================================================
-- 4. Contenido inicial (solo si todavía no existe)
-- =========================================================
update public.ministries m set image_url = v.img, sort_order = v.ord
from (values
  ('union-femenil-misionera','/ministerios/femenil.jpg',1),
  ('union-juvenil-misionera','/ministerios/juvenil.jpg',2),
  ('union-varonil-misionera','/ministerios/varonil.jpg',3),
  ('evangelismo-y-misiones','/ministerios/evangelismo.jpg',4),
  ('ministerio-de-ninos','/ministerios/ninos.jpg',5),
  ('embajadores-del-rey','/ministerios/embajadores.jpg',6),
  ('sociedad-auxiliar-de-ninas','/ministerios/ninas.jpg',7)
) as v(slug,img,ord)
where m.slug = v.slug and m.image_url is null;

insert into public.groups (name, description, image_url, sort_order)
select * from (values
  ('Grupo de Misiones','Llevando la esperanza de Cristo','/grupos/misiones.jpg',1),
  ('Grupo de Discipulado','Creciendo firmes en Cristo','/grupos/discipulado.jpg',2),
  ('Grupo de Damas','Mujeres firmes en fe','/grupos/damas.jpg',3),
  ('Grupo de Jóvenes y Adolescentes','Creciendo juntos en Cristo','/grupos/jovenes.jpg',4),
  ('Grupo de Varones','Hombres comprometidos con liderazgo y familia','/grupos/varones.jpg',5)
) v where not exists (select 1 from public.groups);

insert into public.testimonials (name, content, image_url, sort_order)
select * from (values
  ('Alex Marquina','En los Embajadores del Rey conocí más a Dios y esto me hizo ser un hombre de bien y profesional, a pesar de ser huérfano de padre. Allí encontré a mis mejores amigos con los que juntos crecimos en fe y en sabiduría.','/testimonios/alex.jpg',1),
  ('Moisés Nicacio','A los 17 años conocí a los Embajadores del Rey, donde aprendí a servir y crecí espiritualmente. Como consejero, entendí que cada niño tiene mucho que enseñarnos, y aprendí valores como la humildad, el amor y trabajo en equipo. Esta experiencia me enseñó a caminar con Cristo y a impactar vidas con propósito.','/testimonios/moises.jpg',2)
) v where not exists (select 1 from public.testimonials);

insert into public.timeline (label, body, sort_order)
select * from (values
  ('Década de 1950', E'A mediados del siglo XX llegaron al Perú los primeros misioneros de la Convención Bautista del Sur: David y Mariana Oates, seguidos por Robert y Mary Lillian Harris. Movidos por la carga por las almas, comenzaron la obra en Lima y exploraron la posibilidad de extender el evangelio hacia Trujillo y Arequipa.\n\nEn Trujillo ya existía un grupo de creyentes influenciados por el misionero Oliver Bell. La obra fue encomendada al hermano Oates, y se estableció la librería bautista «La Antorcha», ubicada en la plazuela Pinillos.', 1),
  ('1956', 'El 1 de diciembre de 1956 llegaron a Trujillo los misioneros Roy y Martha Chamlee. Poco después se iniciaron programas de radio, estudios bíblicos en la librería y campañas evangelísticas. A pesar de muchas dificultades para conseguir local, el Señor abrió puertas milagrosamente.', 2),
  ('1958', 'Se inició un programa sistemático de estudios de toda la Biblia en la librería «La Antorcha». Entre los asistentes estuvo el Dr. Melquiades Horna Marín, quien junto a su familia entregó su vida a Cristo durante una campaña evangelística dirigida por el pastor Sebastián Barrios.', 3),
  ('Julio 1959', 'Con 19 miembros fundadores nació oficialmente la Iglesia Bautista Central de Trujillo. El nombre fue sugerido por el pastor Sebastián Barrios, con la visión de ser una iglesia madre que multiplicara nuevas congregaciones en el norte del país.', 4),
  ('Décadas siguientes', E'El Señor comenzó a añadir anexos en La Esperanza, San Pedro de Lloc, San Bernardino, Llallán y Bagua Chica. Muchos líderes fueron levantados, entre ellos Daniel Cabrera, Melquiades Horna y otros fieles siervos.\n\nCon el paso del tiempo se estableció el Seminario en Trujillo, se consolidaron alrededor de 14 iglesias y anexos, y la Iglesia Central llegó a congregar cerca de 500 personas.', 5),
  ('Actualidad', 'Hoy la obra continúa firme, guiada por pastores preparados y comprometidos. La Iglesia Bautista Central sigue siendo testimonio vivo de que «uno planta, otro riega, pero Dios da el crecimiento».', 6)
) v where not exists (select 1 from public.timeline);

insert into public.site_settings (key, value) values ('moderacion', '{"require_approval": true}')
on conflict (key) do nothing;

-- =========================================================
-- 5. Historial y deshacer
-- =========================================================
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  tx bigint not null default txid_current(),
  user_id uuid,
  user_email text,
  action text not null,
  table_name text not null,
  row_id text not null,
  old_data jsonb,
  new_data jsonb,
  reverted_at timestamptz
);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; pk text := case when tg_table_name = 'site_settings' then 'key' else 'id' end;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and (o - 'updated_at') = (n - 'updated_at') then return null; end if;
  insert into public.audit_log (user_id, user_email, action, table_name, row_id, old_data, new_data)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()),
          tg_op, tg_table_name, coalesce(n, o)->>pk, o, n);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['ministries','posts','tags','announcements','events','groups',
      'testimonials','downloads','timeline','pages','site_settings','contacts','profiles'] loop
    execute format('drop trigger if exists z_audit on public.%I', t);
    -- los mensajes nuevos del público no se registran
    execute format('create trigger z_audit after %s on public.%I for each row execute function public.audit_row()',
      case when t in ('contacts','profiles') then 'update or delete' else 'insert or update or delete' end, t);
  end loop;
end $$;

-- Deshace una operación completa (todas las filas afectadas en la misma transacción)
create or replace function public.revert_change(log_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare target public.audit_log; e public.audit_log; pk text; cols text;
begin
  if not public.has_role('admin') then raise exception 'Solo el administrador puede deshacer cambios'; end if;
  select * into target from public.audit_log where id = log_id;
  if not found then raise exception 'El cambio no existe'; end if;
  if target.reverted_at is not null then raise exception 'Este cambio ya fue deshecho'; end if;

  for e in select * from public.audit_log where tx = target.tx and reverted_at is null
           order by case action when 'DELETE' then 1 when 'UPDATE' then 2 else 3 end, id desc
  loop
    pk := case when e.table_name = 'site_settings' then 'key' else 'id' end;
    if e.action = 'DELETE' then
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
revoke all on function public.revert_change(bigint) from public, anonymous;
grant execute on function public.revert_change(bigint) to authenticated;


-- =========================================================
-- 6. Seguridad por filas (se reemplazan TODAS las políticas anteriores)
-- =========================================================
do $$ declare p record; t text; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename = any(array['ministries','posts','tags','announcements','events','groups','testimonials',
      'downloads','timeline','pages','site_settings','contacts','profiles','audit_log']) loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
  foreach t in array array['ministries','posts','tags','announcements','events','groups','testimonials',
      'downloads','timeline','pages','site_settings','contacts','profiles','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to anonymous, authenticated;
grant select on all tables in schema public to anonymous, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant insert on public.contacts to anonymous;
revoke insert, update, delete on public.audit_log from authenticated;
revoke select on public.contacts, public.profiles, public.audit_log from anonymous;
grant usage, select on all sequences in schema public to authenticated;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin','moderador','editor')
$$;

-- Lectura
create policy read on public.ministries for select using (visible or public.is_staff());
create policy read on public.posts for select using (status = 'publicado' or public.is_staff());
create policy read on public.events for select using (status = 'publicado' or public.is_staff());
create policy read on public.announcements for select using (
  (status = 'publicado'
    and coalesce(starts_on, '-infinity') <= (now() at time zone 'America/Lima')::date
    and coalesce(ends_on, 'infinity') >= (now() at time zone 'America/Lima')::date)
  or public.is_staff());
create policy read on public.tags for select using (true);
create policy read on public.groups for select using (visible or public.is_staff());
create policy read on public.testimonials for select using (active or public.is_staff());
create policy read on public.downloads for select using (visible or public.is_staff());
create policy read on public.timeline for select using (visible or public.is_staff());
create policy read on public.pages for select using (visible or public.is_staff());
create policy read on public.site_settings for select using (true);
create policy read on public.contacts for select using (public.has_role('admin','moderador'));
create policy read on public.profiles for select using (id = auth.uid() or public.has_role('admin'));
create policy read on public.audit_log for select using (public.has_role('admin','moderador'));

-- El administrador puede todo
do $$ declare t text; begin
  foreach t in array array['ministries','posts','tags','announcements','events','groups','testimonials',
      'downloads','timeline','pages','site_settings','contacts','profiles'] loop
    execute format('create policy admin_all on public.%I for all to authenticated
                    using (public.has_role(''admin'')) with check (public.has_role(''admin''))', t);
  end loop;
end $$;

-- Publicaciones, avisos y eventos
do $$ declare t text; begin
  foreach t in array array['posts','announcements','events'] loop
    execute format('create policy staff_insert on public.%I for insert to authenticated with check (public.is_staff())', t);
    execute format('create policy staff_update on public.%I for update to authenticated using (public.is_staff()) with check (public.is_staff())', t);
    execute format('create policy staff_delete on public.%I for delete to authenticated using (
      public.has_role(''moderador'') or (public.has_role(''editor'') and author_id = auth.uid() and status <> ''publicado''))', t);
  end loop;
  foreach t in array array['downloads','timeline','pages'] loop
    execute format('create policy editor_all on public.%I for all to authenticated
                    using (public.has_role(''editor'')) with check (public.has_role(''editor''))', t);
    execute format('create policy mod_update on public.%I for update to authenticated
                    using (public.has_role(''moderador'')) with check (public.has_role(''moderador''))', t);
  end loop;
end $$;

create policy editor_tags on public.tags for insert to authenticated with check (public.has_role('editor'));
create policy mod_all on public.testimonials for all to authenticated
  using (public.has_role('moderador')) with check (public.has_role('moderador'));
create policy editor_settings_insert on public.site_settings for insert to authenticated
  with check (public.has_role('editor') and key <> 'moderacion');
create policy editor_settings_update on public.site_settings for update to authenticated
  using (public.has_role('editor') and key <> 'moderacion')
  with check (public.has_role('editor') and key <> 'moderacion');
create policy public_contact on public.contacts for insert to anonymous, authenticated
  with check (not read and not archived
    and char_length(name) between 1 and 100 and char_length(email) between 3 and 255
    and char_length(message) between 1 and 2000);
create policy mod_update on public.contacts for update to authenticated
  using (public.has_role('moderador')) with check (public.has_role('moderador'));
create policy mod_delete on public.contacts for delete to authenticated using (public.has_role('moderador'));


end
$mig$;
