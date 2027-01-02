import { toast } from "sonner";
import { db } from "@/lib/db";
import { errorText } from "@/lib/errors";

/** Borra un mensaje y sus copias del historial. Devuelve true si se hizo. */
export async function purgeContact(id: string) {
  if (!confirm("¿Eliminar definitivamente este mensaje? También se borran sus copias del historial y no se puede deshacer.")) return false;
  const { error } = await db.rpc("purge_contact" as never, { contact_id: id } as never);
  if (error) {
    toast.error(errorText(error));
    return false;
  }
  toast.success("Mensaje eliminado definitivamente");
  return true;
}
