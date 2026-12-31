-- Frenos contra el abuso de lo que el público puede escribir. Ejecutar después de 002_panel.sql (se puede repetir).

create or replace function public.limit_contacts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_staff() then return new; end if;
  -- el visitante no elige la fecha ni el identificador
  new.id := gen_random_uuid();
  new.created_at := now();
  -- se cuenta de uno en uno para que dos envíos a la vez no salten el límite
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

-- Tope general de visitas por minuto: evita que alguien infle las métricas cambiando de identificador
create or replace function public.limit_page_views() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.page_views where at > now() - interval '1 minute') >= 300 then return null; end if;
  return new;
end $$;
create or replace trigger limit_page_views before insert on public.page_views
for each row execute function public.limit_page_views();
