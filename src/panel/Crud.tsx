import { FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db, Row, slugify, useRows } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { formError } from "@/lib/validate";
import { useSettings } from "@/lib/settings";
import { Entity } from "./entities";
import { FieldInput } from "./fields";
import { useAuth } from "./auth";
import { WRITERS } from "./roles";
import { cuando, hace } from "./time";

export default function Crud({ entity }: { entity: Entity }) {
  const { role, userId, ministryId } = useAuth();
  const { settings } = useSettings();
  const qc = useQueryClient();
  const { data = [], isLoading, error } = useRows(entity.table, entity.order);
  const [form, setForm] = useState<Row | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const writer = WRITERS.includes(role);
  const needsApproval = entity.workflow && writer && settings.moderacion.require_approval;

  // El líder solo trabaja con su ministerio: el campo se fija solo.
  const fields = entity.fields.filter((f) => !(role === "lider" && f.name === "ministry_id")).map((f) =>
    f.name === "status" && needsApproval ? { ...f, options: ["borrador", "revision"], help: "Elige «revision» para que moderación lo publique." } : f);

  const edit = (row: Row) => setForm(needsApproval && row.status && !["borrador", "revision"].includes(row.status) ? { ...row, status: "revision" } : { ...row });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = formError(fields, form!);
    if (problem) return toast.error(problem);
    const values: Row = {};
    fields.forEach((f) => { if (form![f.name] !== undefined) values[f.name] = form![f.name]; });
    if (role === "lider") values.ministry_id = ministryId;
    if (entity.slugFrom) {
      let s = slugify(values.slug || values[entity.slugFrom]) || "sin-titulo";
      if (data.some((r) => r.slug === s && r.id !== form!.id)) s += "-" + Date.now().toString(36);
      values.slug = s;
    }
    setBusy(true);
    let res;
    try {
      res = form!.id
        ? await db.from(entity.table).update(values as never).eq("id", form!.id).select()
        : await db.from(entity.table).insert(values as never).select();
    } catch (e) {
      return toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
    if (res.error) return toast.error(errorText(res.error));
    if (!res.data?.length) return toast.error("No tienes permiso para este cambio");
    toast.success((res.data[0] as Row).status === "revision" ? "Guardado y enviado a revisión" : "Guardado");
    setForm(null);
    qc.invalidateQueries({ queryKey: [entity.table] });
  };

  const remove = async (row: Row) => {
    if (!confirm(`¿Eliminar «${row[entity.nameKey]}»? El administrador puede recuperarlo desde el Historial.`)) return;
    const { data: gone, error } = await db.from(entity.table).delete().eq("id", row.id).select();
    if (error) return toast.error(errorText(error));
    if (!gone?.length) return toast.error("No tienes permiso para eliminarlo");
    toast.success("Eliminado");
    qc.invalidateQueries({ queryKey: [entity.table] });
  };

  const canRemove = (row: Row) =>
    entity.remove.includes(role) && !(entity.workflow && writer && (row.author_id !== userId || row.status === "publicado"));

  if (form)
    return (
      <form className="box form" onSubmit={save} noValidate style={{ maxWidth: 780 }}>
        <h1>{form.id ? "Editar" : "Crear"} {entity.one}</h1>
        {needsApproval && <p className="note">Tus cambios se publican cuando moderación los aprueba. Si editas algo ya publicado, deja de verse hasta que lo aprueben.</p>}
        {fields.map((f) => <FieldInput key={f.name} field={f} value={form[f.name]} onChange={(v) => setForm((old) => ({ ...old!, [f.name]: v }))} />)}
        <div className="actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="btn" onClick={() => setForm(null)}>Cancelar</button>
        </div>
      </form>
    );

  const list = data.filter((r) => role !== "lider" || r.ministry_id === ministryId).filter((r) => String(r[entity.nameKey] ?? "").toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="heading">
        <h1>{entity.title}</h1>
        <div className="actions">
          <input placeholder="Buscar…" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
          {entity.create.includes(role) && (
            <button className="btn btn-primary" onClick={() => setForm({ ...entity.defaults })}>+ Nuevo</button>
          )}
        </div>
      </div>
      {error && <p className="note" role="alert">{errorText(error, "No se pudo cargar")}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Estado</th><th>Creado</th><th /></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td><strong>{r[entity.nameKey]}</strong>{r.review_note && <><br /><small>📝 {r.review_note}</small></>}</td>
                <td>
                  <span className={`status status-${r.status ?? ((r.visible ?? r.active) === false ? "oculto" : "publicado")}`}>
                    {r.status ?? ((r.visible ?? r.active) === false ? "oculto" : "visible")}
                  </span>
                </td>
                <td>{cuando(r.created_at)}{r.updated_at && r.updated_at !== r.created_at && <><br /><small>Editado {hace(r.updated_at)}</small></>}</td>
                <td className="right">
                  {entity.table === "posts" && <a className="btn btn-sm" href={`/blog/${r.slug}`} target="_blank" rel="noreferrer">Ver</a>}{" "}
                  {entity.edit.includes(role) && <button className="btn btn-sm" onClick={() => edit(r)}>Editar</button>}{" "}
                  {canRemove(r) && <button className="btn btn-sm btn-danger" onClick={() => remove(r)}>Eliminar</button>}
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4}>{isLoading ? "Cargando…" : "Sin registros."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
