import { ChangeEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db, Row } from "@/lib/db";

// Solo contenido del sitio: los mensajes y las cuentas tienen datos personales
// y no deben quedar en archivos sueltos. El orden importa al restaurar
// (los ministerios van antes que lo que depende de ellos).
const CONTENT: [table: string, label: string, key: string][] = [
  ["ministries", "Ministerios", "id"], ["tags", "Etiquetas", "id"], ["posts", "Publicaciones", "id"],
  ["announcements", "Avisos", "id"], ["events", "Eventos", "id"], ["groups", "Grupos", "id"],
  ["testimonials", "Testimonios", "id"], ["downloads", "Descargas", "id"], ["timeline", "Historia", "id"],
  ["pages", "Páginas", "id"], ["site_settings", "Diseño y contenido", "key"],
];
const PAGE = 500;
type Copy = { app: "iglesia-ibc"; created_at: string; tables: Record<string, Row[]> };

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
  const qc = useQueryClient();
  const [busy, setBusy] = useState("");

  const download = async () => {
    setBusy("Preparando la copia…");
    try {
      const copy: Copy = { app: "iglesia-ibc", created_at: new Date().toISOString(), tables: {} };
      for (const [table, , key] of CONTENT) copy.tables[table] = await readAll(table, key);
      const url = URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `copia-iglesia-${new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" })}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Copia descargada");
    } catch (e) {
      toast.error(`No se pudo crear la copia: ${(e as Error).message}`);
    }
    setBusy("");
  };

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    let copy: Copy | undefined;
    try {
      copy = JSON.parse(await file.text());
    } catch {
      copy = undefined;
    }
    input.value = ""; // permite elegir el mismo archivo otra vez
    if (copy?.app !== "iglesia-ibc" || !copy.tables) return toast.error("Ese archivo no es una copia de este sitio");
    const when = new Date(copy.created_at).toLocaleString("es-PE", { timeZone: "America/Lima" });
    if (!confirm(`¿Restaurar la copia del ${when}? Vuelve lo que se haya borrado y lo modificado regresa a como estaba ese día. Lo creado después se conserva.`)) return;

    const failed: string[] = [];
    for (const [table, label, key] of CONTENT) {
      const rows = copy.tables[table] ?? [];
      setBusy(`Restaurando: ${label}…`);
      for (let i = 0; i < rows.length; i += PAGE) {
        const { error } = await db.from(table).upsert(rows.slice(i, i + PAGE) as never, { onConflict: key });
        if (error) {
          failed.push(`${label} (${error.message})`);
          break;
        }
      }
    }
    setBusy("");
    qc.invalidateQueries();
    if (failed.length) toast.error(`No se pudo restaurar: ${failed.join("; ")}`, { duration: 15000 });
    else toast.success("Copia restaurada");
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
      <div className="box form" style={{ maxWidth: 780 }}>
        <h3>Restaurar una copia</h3>
        <p>Recupera lo borrado y devuelve lo modificado a como estaba en la copia. No elimina lo que se creó después.</p>
        <label>Archivo de la copia<input type="file" accept="application/json,.json" disabled={!!busy} onChange={restore} /></label>
        <p role="status">{busy}</p>
      </div>
    </>
  );
}
