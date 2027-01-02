import { FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db, Row } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { useAuth } from "./auth";

// Solo contenido del sitio: los mensajes y las cuentas tienen datos personales
// y no deben quedar en archivos sueltos. La base revisa tablas y columnas al restaurar.
const CONTENT: [table: string, key: string][] = [
  ["ministries", "id"], ["tags", "id"], ["posts", "id"], ["announcements", "id"], ["events", "id"], ["groups", "id"],
  ["testimonials", "id"], ["downloads", "id"], ["timeline", "id"], ["pages", "id"], ["site_settings", "key"],
];
const PAGE = 500;
const MAX_FILE = 10 * 1024 * 1024;
type Copy = { app: "iglesia-ibc"; version: 1; created_at: string; tables: Record<string, Row[]> };

async function readAll(table: string, key: string) {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await db.from(table).select("*").order(key).range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < PAGE) return rows;
  }
}

export default function Backup() {
  const { email } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState("");

  const download = async () => {
    setBusy("Preparando la copia…");
    try {
      const copy: Copy = { app: "iglesia-ibc", version: 1, created_at: new Date().toISOString(), tables: {} };
      for (const [table, key] of CONTENT) copy.tables[table] = await readAll(table, key);
      const url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `copia-iglesia-${new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" })}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Copia descargada");
    } catch (e) {
      toast.error(errorText(e, "No se pudo crear la copia"));
    }
    setBusy("");
  };

  const restore = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("file") as File;
    const password = String(data.get("password"));
    if (!file?.size) return toast.error("Elige el archivo de la copia");
    if (file.size > MAX_FILE) return toast.error("El archivo es demasiado grande para ser una copia");
    let copy: Copy | undefined;
    try {
      copy = JSON.parse(await file.text());
    } catch {
      copy = undefined;
    }
    if (copy?.app !== "iglesia-ibc" || !copy.tables) return toast.error("Ese archivo no es una copia de este sitio");
    const when = new Date(copy.created_at).toLocaleString("es-PE", { timeZone: "America/Lima" });
    if (!confirm(`¿Restaurar la copia del ${when}? Vuelve lo que se haya borrado y lo modificado regresa a como estaba ese día. Lo creado después se conserva.`)) return;

    setBusy("Restaurando…");
    try {
      // Se vuelve a pedir la contraseña: restaurar cambia todo el sitio.
      const login = await db.auth.signInWithPassword({ email, password });
      if (login.error) return toast.error("La contraseña no es correcta");
      const { error } = await db.rpc("restore_backup" as never, { copy } as never);
      if (error) return toast.error(errorText(error, "No se pudo restaurar. No se cambió nada."), { duration: 15000 });
      form.reset();
      qc.invalidateQueries();
      toast.success("Copia restaurada. Puedes deshacerlo desde Historial.");
    } catch (err) {
      toast.error(errorText(err, "No se pudo restaurar"));
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <h1 style={{ marginBottom: 14 }}>Copias de seguridad</h1>
      <div className="box form" style={{ maxWidth: 780 }}>
        <h3>Descargar copia</h3>
        <p>Guarda en un archivo los textos, publicaciones, eventos, ministerios y el diseño del sitio. Descárgala al menos una vez al mes y antes de cambios grandes.</p>
        <p><small>No incluye mensajes ni cuentas (son datos personales) ni las fotos y archivos subidos: de esos solo se guarda el enlace.</small></p>
        <div className="actions">
          <button className="btn btn-primary" disabled={!!busy} onClick={download}>Descargar copia</button>
        </div>
      </div>
      <form className="box form" style={{ maxWidth: 780 }} onSubmit={restore}>
        <h3>Restaurar una copia</h3>
        <p>Recupera lo borrado y devuelve lo modificado a como estaba en la copia. No elimina lo que se creó después. Si algo falla, no se cambia nada.</p>
        <label className="field">Archivo de la copia<input name="file" type="file" accept="application/json,.json" /></label>
        <label className="field">Tu contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <div className="actions"><button className="btn btn-danger" disabled={!!busy}>Restaurar</button></div>
        <p role="status">{busy}</p>
      </form>
    </>
  );
}
