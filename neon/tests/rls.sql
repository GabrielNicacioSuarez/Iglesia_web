-- Pruebas de permisos por rol. Falla (y detiene psql) en la primera regla rota.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create schema t;
grant usage on schema t to anonymous, authenticated;

-- as(rol): cambia a la sesión de esa persona
create function t.uid(r text) returns uuid language sql immutable as $$ select md5(r)::uuid $$;
insert into neon_auth."user" (id, email, name)
  select t.uid(r), r || '@prueba.test', r from unnest(array['admin','pastor','moderador','editor','secretaria','liderA','liderB','pendiente','rechazado']) r;
insert into public.profiles (id, email, full_name, role)
  select id, email, name, case when name like 'lider%' then 'lider' else name end from neon_auth."user";
insert into public.ministries (id, name, slug) values (t.uid('A'), 'A', 'min-a'), (t.uid('B'), 'B', 'min-b');
update public.profiles set ministry_id = t.uid('A') where full_name = 'liderA';
update public.profiles set ministry_id = t.uid('B') where full_name = 'liderB';

insert into public.posts (id, title, slug, status, ministry_id, author_id) values
  (t.uid('pub'), 'publico', 'p-pub', 'publicado', t.uid('B'), t.uid('liderB')),
  (t.uid('borrA'), 'borrador A', 'p-a', 'borrador', t.uid('A'), t.uid('liderA')),
  (t.uid('borrB'), 'borrador B', 'p-b', 'borrador', t.uid('B'), t.uid('liderB'));
insert into public.events (id, title, starts_at, status, ministry_id) values (t.uid('evB'), 'evento B', now(), 'borrador', t.uid('B'));
insert into public.contacts (id, name, email, message) values (t.uid('c1'), 'Ana', 'ana@prueba.test', 'secreto');
update public.contacts set id = t.uid('c1') where name = 'Ana'; -- el freno de mensajes cambia el id al insertar
delete from public.audit_log;
insert into public.pages (id, title, slug, visible) values (t.uid('pg'), 'oculta', 'oculta', false);

-- ok(consulta, esperado): la consulta devuelve un número
create function t.eq(q text, expected bigint, label text) returns void language plpgsql as $$
declare n bigint; begin
  execute q into n;
  if n is distinct from expected then raise exception 'FALLA: % (salió %, se esperaba %)', label, n, expected; end if;
end $$;
-- rows(sentencia, esperado): cuántas filas cambia
create function t.rows(q text, expected bigint, label text) returns void language plpgsql as $$
declare n bigint; begin
  execute q; get diagnostics n = row_count;
  if n <> expected then raise exception 'FALLA: % (cambió %, se esperaba %)', label, n, expected; end if;
end $$;
create function t.denied(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then return; end;
  raise exception 'FALLA: se permitió %', label;
end $$;
grant execute on all functions in schema t to anonymous, authenticated;

-- ---------- visitante ----------
set role anonymous; set test.uid = '';
select t.eq('select count(*) from posts', 1, 'visitante solo ve lo publicado');
select t.eq('select count(*) from events', 0, 'visitante no ve borradores');
select t.eq('select count(*) from pages', 0, 'visitante no ve páginas ocultas');
select t.eq($$select count(*) from site_settings where key = 'moderacion'$$, 0, 'visitante no ve la configuración de moderación');
select t.denied('select * from contacts', 'visitante leyendo mensajes');
select t.denied('select * from profiles', 'visitante leyendo perfiles');
select t.denied('select * from audit_log', 'visitante leyendo historial');
select t.denied('select * from uploads', 'visitante leyendo archivos');
select t.denied($$insert into posts (title, slug) values ('x', 'x')$$, 'visitante publicando');
select t.denied($$select set_role(gen_random_uuid(), 'admin')$$, 'visitante asignando rol');
select t.denied($$select purge_contact(gen_random_uuid())$$, 'visitante borrando mensajes');
select t.denied($$select restore_backup('{}')$$, 'visitante restaurando');
select t.denied($$select ensure_profile()$$, 'visitante creando perfil');
insert into contacts (name, email, message) values (' Eva ', 'eva@prueba.test', 'hola');
select t.denied($$insert into contacts (name, email, message) values ('x', 'no-es-correo', 'hola')$$, 'correo inválido');
select t.denied($$insert into contacts (name, email, message) values ('  ', 'x@y.zz', 'hola')$$, 'nombre vacío');
select t.denied($$insert into contacts (name, email, message, read) values ('x', 'x@y.zz', 'hola', true)$$, 'visitante marcando leído');
select t.rows($$insert into contacts (name, email, message, website) values ('bot', 'bot@y.zz', 'spam', 'http://spam')$$, 0, 'el robot se descarta');
insert into contacts (name, email, message) values ('Eva', 'eva@prueba.test', 'dos'), ('Eva', 'EVA@prueba.test', 'tres');
select t.denied($$insert into contacts (name, email, message) values ('Eva', 'eva@prueba.test', 'cuatro')$$, 'límite por correo');
reset role;

-- ---------- líder del ministerio A ----------
set role authenticated; set test.uid = '';
select set_config('test.uid', t.uid('liderA')::text, false);
select t.eq('select count(*) from posts', 2, 'líder A ve lo público y lo suyo');
select t.eq($$select count(*) from posts where title = 'borrador B'$$, 0, 'líder A no ve borradores de B');
select t.eq('select count(*) from events', 0, 'líder A no ve eventos de B');
select t.eq('select count(*) from contacts', 0, 'líder sin mensajes');
select t.eq('select count(*) from audit_log', 0, 'líder sin historial');
select t.rows($$update posts set title = 'x' where title = 'publico'$$, 0, 'líder A no edita B');
select t.denied($$update posts set ministry_id = t.uid('B') where title = 'borrador A'$$, 'líder trasladando de ministerio');
select t.denied($$insert into posts (title, slug, ministry_id) values ('x', 'x1', t.uid('B'))$$, 'líder creando en otro ministerio');
insert into posts (title, slug, ministry_id, author_id, status) values ('nuevo', 'x2', t.uid('A'), t.uid('admin'), 'publicado');
select t.eq($$select count(*) from posts where slug = 'x2' and author_id = t.uid('liderA') and status = 'revision'$$, 1, 'autor fijado por la base y pasa a revisión');
update posts set author_id = t.uid('liderB') where slug = 'x2';
select t.eq($$select count(*) from posts where slug = 'x2' and author_id = t.uid('liderA')$$, 1, 'no se puede cambiar el autor');
select t.denied($$update profiles set role = 'admin'$$, 'líder subiéndose de rol');
select t.denied($$select set_role(t.uid('liderB'), 'admin')$$, 'líder asignando roles');
select t.denied($$insert into audit_log (action, table_name, row_id) values ('x','x','x')$$, 'escribir en el historial');

-- ---------- editor ----------
select set_config('test.uid', t.uid('editor')::text, false);
select t.eq('select count(*) from contacts', 0, 'editor no lee mensajes');
select t.eq('select count(*) from profiles', 1, 'editor solo ve su perfil');
select t.eq('select count(*) from pages', 1, 'editor ve páginas ocultas');
select t.rows($$update site_settings set value = '{"require_approval": false}' where key = 'moderacion'$$, 0, 'editor no cambia la moderación');
select t.denied($$insert into site_settings (key, value) values ('moderacion', '{}') on conflict (key) do update set value = excluded.value$$, 'editor sobreescribiendo moderación');
select t.rows($$update ministries set name = 'x'$$, 0, 'editor no edita ministerios');
select t.rows($$update contacts set read = true$$, 0, 'editor no marca mensajes');
select t.denied($$select metrics(7)$$, 'editor viendo métricas');
select t.denied($$select revert_change(1)$$, 'editor deshaciendo');

-- ---------- pastor: solo lectura ----------
select set_config('test.uid', t.uid('pastor')::text, false);
select t.eq($$select count(*) from posts where status = 'borrador'$$, 2, 'pastor ve borradores');
select t.eq('select count(*) from contacts', 4, 'pastor lee mensajes');
select t.rows($$update posts set title = 'x'$$, 0, 'pastor no edita');
select t.rows($$delete from posts$$, 0, 'pastor no borra');
select t.rows($$update contacts set read = true$$, 0, 'pastor no marca mensajes');
select t.denied($$insert into posts (title, slug) values ('x', 'x3')$$, 'pastor creando');
select t.eq($$select count(*) from audit_log where table_name in ('contacts','profiles')$$, 0, 'pastor sin historial personal');

-- ---------- secretaría ----------
select set_config('test.uid', t.uid('secretaria')::text, false);
select t.rows($$update contacts set read = true where id = t.uid('c1')$$, 1, 'secretaría marca leído');
select t.denied($$update contacts set message = 'x'$$, 'secretaría cambiando el mensaje');
select t.denied($$delete from contacts$$, 'secretaría borrando mensajes');
select t.denied($$select purge_contact(t.uid('c1'))$$, 'secretaría purgando');
select t.eq($$select count(*) from posts where status <> 'publicado'$$, 0, 'secretaría no ve borradores de publicaciones');

-- ---------- moderador ----------
select set_config('test.uid', t.uid('moderador')::text, false);
select t.rows($$update posts set status = 'oculto' where slug = 'p-a'$$, 1, 'moderador modera');
select t.rows($$update pages set title = 'x'$$, 0, 'moderador no edita páginas');
select t.rows($$update ministries set name = 'x'$$, 0, 'moderador no edita ministerios');
select t.denied($$delete from contacts$$, 'moderador borrando mensajes');
select t.denied($$select restore_backup('{}')$$, 'moderador restaurando');

-- ---------- pendiente y rechazado ----------
select set_config('test.uid', t.uid('pendiente')::text, false);
select t.eq('select count(*) from posts', 1, 'pendiente ve solo lo público');
select t.eq('select count(*) from contacts', 0, 'pendiente sin mensajes');
select t.denied($$insert into posts (title, slug) values ('x', 'x4')$$, 'pendiente publicando');
select t.denied($$select register_upload('2027/00000000-0000-0000-0000-000000000000.png', 'image/png', 10)$$, 'pendiente subiendo');
select t.denied($$select metrics(7)$$, 'pendiente viendo métricas');
select set_config('test.uid', t.uid('rechazado')::text, false);
select t.eq('select count(*) from posts', 1, 'rechazado ve solo lo público');
select t.denied($$insert into events (title, starts_at) values ('x', now())$$, 'rechazado creando');

-- ---------- administrador ----------
select set_config('test.uid', t.uid('admin')::text, false);
select t.denied($$delete from contacts$$, 'borrar mensajes sin pasar por purge');
select t.denied($$insert into profiles (id, role) values (gen_random_uuid(), 'admin')$$, 'escribir perfiles directo');
select t.denied($$select set_role(t.uid('editor'), 'dios')$$, 'rol inexistente');
select t.denied($$select set_role(t.uid('admin'), 'editor')$$, 'cambiar el propio rol');
select t.denied($$update posts set image_url = 'javascript:alert(1)'$$, 'dirección peligrosa');
update contacts set archived = true where id = t.uid('c1');
select t.eq($$select count(*) from audit_log where table_name = 'contacts' and (coalesce(old_data,'{}') ? 'message' or coalesce(new_data,'{}') ? 'email')$$, 0, 'el historial no copia mensajes');
select revert_change((select max(id) from audit_log where table_name = 'contacts'));
select t.eq($$select count(*) from contacts where id = t.uid('c1') and not archived and message = 'secreto'$$, 1, 'deshacer un archivado no borra el mensaje');
select purge_contact(t.uid('c1'));
select t.eq($$select count(*) from contacts where id = t.uid('c1')$$, 0, 'purgado');
select t.eq($$select count(*) from audit_log where row_id = t.uid('c1')::text$$, 1, 'queda una sola constancia');
select t.denied($$select revert_change((select max(id) from audit_log where table_name = 'contacts'))$$, 'recuperar un mensaje purgado');

-- deshacer crear, editar y borrar
insert into tags (id, name) values (t.uid('tag'), 'etiqueta');
select revert_change((select max(id) from audit_log));
select t.eq($$select count(*) from tags$$, 0, 'deshacer crear');
update pages set title = 'cambiada';
select revert_change((select max(id) from audit_log));
select t.eq($$select count(*) from pages where title = 'oculta'$$, 1, 'deshacer editar');
delete from pages;
select revert_change((select max(id) from audit_log));
select t.eq($$select count(*) from pages$$, 1, 'deshacer borrar');

-- copias: todo o nada
select t.denied($$select restore_backup('{"app":"otra","tables":{}}')$$, 'copia ajena');
select t.denied($$select restore_backup('{"app":"iglesia-ibc","tables":{"profiles":[]}}')$$, 'restaurar perfiles');
select t.denied($$select restore_backup('{"app":"iglesia-ibc","tables":{"tags":[{"id":"00000000-0000-0000-0000-000000000009","name":"ok"}],"pages":[{"id":"x","rol":"admin"}]}}')$$, 'columna desconocida');
select t.eq($$select count(*) from tags$$, 0, 'una restauración fallida no deja nada a medias');
select restore_backup(jsonb_build_object('app', 'iglesia-ibc', 'created_at', 'hoy', 'tables', jsonb_build_object(
  'tags', jsonb_build_array(jsonb_build_object('id', t.uid('tag'), 'name', 'vuelve')),
  'pages', (select jsonb_agg(to_jsonb(p) || '{"title":"de la copia"}') from pages p))));
select t.eq($$select count(*) from tags where name = 'vuelve'$$, 1, 'restaura lo borrado');
select t.eq($$select count(*) from pages where title = 'de la copia'$$, 1, 'restaura lo cambiado');
select revert_change((select max(id) from audit_log));
select t.eq($$select count(*) from pages where title = 'oculta'$$, 1, 'una restauración se puede deshacer');
select t.eq($$select count(*) from tags$$, 0, 'y quita lo que trajo');

-- subidas: límite por hora
select register_upload('2027/00000000-0000-0000-0000-' || lpad(g::text, 12, '0') || '.png', 'image/png', 10) from generate_series(1, 40) g;
select t.denied($$select register_upload('2027/00000000-0000-0000-0000-999999999999.png', 'image/png', 10)$$, 'más de 40 subidas por hora');
select t.denied($$select register_upload('../x.png', 'image/png', 10)$$, 'ruta inventada');

-- quitar acceso cierra sesiones
reset role; insert into neon_auth.session ("userId") values (t.uid('editor')); set role authenticated;
select set_role(t.uid('editor'), 'rechazado');
reset role;
select t.eq($$select count(*) from neon_auth.session$$, 0, 'sesiones cerradas');
\echo TODAS LAS PRUEBAS DE PERMISOS PASARON
