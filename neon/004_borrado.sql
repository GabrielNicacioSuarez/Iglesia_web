-- Borrado definitivo de un mensaje de contacto: quita el mensaje y las copias
-- que quedan en el historial. Solo el administrador; no se puede deshacer.
-- Se puede ejecutar varias veces.
create or replace function public.purge_contact(contact_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then
    raise exception 'Solo el administrador puede eliminar definitivamente';
  end if;
  -- primero el mensaje: al borrarlo se crea otra copia en el historial
  delete from public.contacts c where c.id = contact_id;
  delete from public.audit_log a where a.table_name = 'contacts' and a.row_id = contact_id::text;
end $$;
revoke all on function public.purge_contact(uuid) from public, anonymous;
grant execute on function public.purge_contact(uuid) to authenticated;
