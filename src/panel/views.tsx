import { FormEvent, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db, fecha, Row, useRows } from "@/lib/db";
import { DEFAULTS, useSettings } from "@/lib/settings";
import { applyTheme } from "@/site/Layout";
import { Field, FieldInput } from "./fields";
import { ENTITIES } from "./entities";
import { useAuth } from "./auth";
import { errorText } from "@/lib/errors";
import { formError } from "@/lib/validate";
import { purgeContact } from "./purge";
import { ACTIONS, itemName, TABLES, useAudit } from "./data";
import { cuando, dia, hace, hora } from "./time";
import Select from "./Select";

const REVIEWABLE = ["publicaciones", "avisos", "eventos"];

function usePending() {
  const posts = useRows("posts").data ?? [];
  const avisos = useRows("announcements").data ?? [];
  const events = useRows("events").data ?? [];
  return { publicaciones: posts, avisos, eventos: events } as Record<string, Row[]>;
}

export function Review() {
  const lists = usePending();
  const qc = useQueryClient();
  const [filter, setFilter] = useState("revision");

  const setStatus = async (key: string, row: Row, status: string) => {
    let review_note = row.review_note;
    if (status !== "publicado") {
      const reason = prompt("Nota para quien lo editó (opcional):", review_note ?? "");
      if (reason === null) return;
      review_note = reason || null;
    } else review_note = null;
    const table = ENTITIES[key].table;
    const { error } = await db.from(table).update({ status, review_note } as never).eq("id", row.id);
    if (error) return toast.error(errorText(error));
    toast.success(status === "publicado" ? "Aprobado y publicado" : "Estado actualizado");
    qc.invalidateQueries({ queryKey: [table] });
  };

  const items = REVIEWABLE.flatMap((key) => lists[key].filter((r) => r.status === filter).map((r) => ({ key, r })));
  return (
    <>
      <div className="heading">
        <h1>Moderación</h1>
        <div className="actions">
          {["revision", "publicado", "oculto"].map((s) => (
            <button key={s} className={`btn btn-sm ${filter === s ? "btn-primary" : ""}`} onClick={() => setFilter(s)}>
              {s === "revision" ? "Pendientes" : s === "publicado" ? "Publicados" : "Ocultos"}
            </button>
          ))}
        </div>
      </div>
      {!items.length && <p className="empty">Nada en esta lista.</p>}
      {items.map(({ key, r }) => (
        <article className="box" key={r.id}>
          <span className="pill">{ENTITIES[key].one}</span>
          <h3 style={{ marginBlock: 8 }}>{r.title}</h3>
          {r.image_url && <img className="thumb" src={r.image_url} alt="" />}
          <p style={{ whiteSpace: "pre-line", marginBlock: 8 }}>{r.content ?? r.body ?? r.description}</p>
          {r.link && <p>Enlace: {r.link}</p>}
          {r.starts_at && <p>Fecha: {fecha(r.starts_at, true)} {r.location && `· ${r.location}`}</p>}
          {r.review_note && <p className="note">{r.review_note}</p>}
          <div className="actions">
            {r.status !== "publicado" && <button className="btn btn-sm btn-primary" onClick={() => setStatus(key, r, "publicado")}>Aprobar y publicar</button>}
            {r.status === "revision" && <button className="btn btn-sm" onClick={() => setStatus(key, r, "borrador")}>Devolver con nota</button>}
            {r.status !== "oculto" && <button className="btn btn-sm btn-danger" onClick={() => setStatus(key, r, "oculto")}>Ocultar</button>}
          </div>
        </article>
      ))}
    </>
  );
}

const CAN_MANAGE_MESSAGES = ["admin", "moderador", "secretaria"];
const PAGE = 50;

export function Messages() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [archived, setArchived] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const { data = [], error: loadError } = useRows("contacts", [["created_at", false]], { limit, eq: ["archived", archived] });
  const run = async (query: PromiseLike<{ error: unknown }>) => {
    const { error } = await query;
    if (error) toast.error(errorText(error));
    qc.invalidateQueries({ queryKey: ["contacts"] });
  };
  return (
    <>
      <div className="heading">
        <h1>Mensajes</h1>
        <button className="btn btn-sm" onClick={() => { setArchived(!archived); setLimit(PAGE); }}>{archived ? "Ver recibidos" : "Ver archivados"}</button>
      </div>
      {loadError && <p className="note" role="alert">{errorText(loadError, "No se pudo cargar")}</p>}
      {!data.length && !loadError && <p className="empty">No hay mensajes.</p>}
      {data.map((m) => (
        <article className="box" key={m.id}>
          <h3>{m.name} {!m.read && <span className="status status-revision">nuevo</span>}</h3>
          <p><a href={`mailto:${encodeURIComponent(m.email)}`}>{m.email}</a> · {cuando(m.created_at)}</p>
          <p style={{ marginBlock: 10, whiteSpace: "pre-line" }}>{m.message}</p>
          {CAN_MANAGE_MESSAGES.includes(role) && <div className="actions">
            <button className="btn btn-sm" onClick={() => run(db.from("contacts").update({ read: !m.read } as never).eq("id", m.id))}>{m.read ? "Marcar sin leer" : "Marcar leído"}</button>
            <button className="btn btn-sm" onClick={() => run(db.from("contacts").update({ archived: !m.archived } as never).eq("id", m.id))}>{m.archived ? "Restaurar" : "Archivar"}</button>
            {role === "admin" && <button className="btn btn-sm btn-danger" onClick={async () => (await purgeContact(m.id)) && qc.invalidateQueries()}>Eliminar definitivamente</button>}
          </div>}
        </article>
      ))}
      {data.length === limit && <button className="btn" onClick={() => setLimit(limit + PAGE)}>Ver más antiguos</button>}
    </>
  );
}

const t = (name: string, label: string, type?: Field["type"], help?: string): Field => ({ name, label, type, help });
const GROUPS: { key: keyof typeof DEFAULTS; title: string; fields: Field[]; adminOnly?: boolean }[] = [
  { key: "diseno", title: "Colores, letra y secciones", fields: [
    t("accent", "Color principal (amarillo)", "color"), t("ink", "Color de texto (negro)", "color"),
    t("paper", "Color de fondo (blanco)", "color"), t("soft", "Fondo suave", "color"),
    t("blue", "Color complementario (azul)", "color"),
    { name: "heading_font", label: "Letra de los títulos", type: "select", options: ["Georgia", "Playfair Display", "Inter", "Atkinson Hyperlegible"] },
    t("radius", "Redondeo de esquinas (px)", "number"), t("sections", "Orden y visibilidad de la portada", "sections")] },
  { key: "general", title: "Datos de la iglesia y redes", fields: [
    t("name", "Nombre"), t("short_name", "Siglas"), t("city", "Ciudad"), t("address", "Dirección"), t("phone", "Teléfono"), t("email", "Correo"),
    t("service_times", "Horario de culto"), t("facebook", "Facebook"), t("instagram", "Instagram"), t("youtube", "YouTube"), t("x", "X (Twitter)"), t("footer", "Texto del pie de página", "textarea")] },
  { key: "inicio", title: "Portada", fields: [
    t("eyebrow", "Antetítulo"), t("title", "Título"), t("highlight", "Palabra resaltada"), t("lead", "Texto de bienvenida", "textarea"),
    t("verse", "Versículo", "textarea"), t("verse_ref", "Cita"), t("image", "Foto principal", "image"), t("card_title", "Título de la tarjeta")] },
  { key: "valores", title: "Franja de valores", fields: [t("items", "Valores", "list")] },
  { key: "transmision", title: "Transmisiones", fields: [t("title", "Título"), t("text", "Texto"), t("url", "Enlace"), t("image", "Imagen de fondo", "image")] },
  { key: "pastor", title: "Pastor", fields: [t("name", "Nombre"), t("role", "Cargo"), t("photo", "Foto", "image"), t("quote", "Cita", "textarea"), t("quote_ref", "Referencia")] },
  { key: "mensaje", title: "Mensaje evangelístico", fields: [t("title", "Título"), t("text", "Texto", "textarea"), t("items", "Pasos", "list")] },
  { key: "nosotros", title: "Quiénes somos", fields: [t("title", "Título"), t("lead", "Introducción", "textarea"), t("video", "Video", "text", "Dirección de inserción: https://www.youtube.com/embed/…")] },
  { key: "moderacion", title: "Moderación", adminOnly: true, fields: [t("require_approval", "Lo que escribe el editor necesita aprobación", "boolean")] },
];

function SettingsForm({ group, initial }: { group: (typeof GROUPS)[number]; initial: Row }) {
  const [value, setValue] = useState<Row>(initial);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { settings } = useSettings();

  // Vista previa de los colores mientras se editan; al salir vuelve lo guardado.
  useEffect(() => {
    if (group.key === "diseno") applyTheme(value as typeof DEFAULTS.diseno);
    return () => applyTheme(settings.diseno);
  }, [value, group.key, settings.diseno]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = formError(group.fields, value);
    if (problem) return toast.error(problem);
    setBusy(true);
    const { error } = await db.from("site_settings").upsert({ key: group.key, value, updated_at: new Date().toISOString() } as never);
    setBusy(false);
    if (error) return toast.error(errorText(error));
    toast.success("Cambios publicados");
    qc.invalidateQueries({ queryKey: ["site_settings"] });
  };

  return (
    <form className="box form" onSubmit={save} style={{ maxWidth: 780 }}>
      <h3>{group.title}</h3>
      {group.fields.map((f) => <FieldInput key={f.name} field={f} value={value[f.name]} onChange={(v) => setValue((old) => ({ ...old, [f.name]: v }))} />)}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Guardando…" : "Guardar y publicar"}</button>
        <button type="button" className="btn" onClick={() => setValue(DEFAULTS[group.key])}>Valores originales</button>
      </div>
    </form>
  );
}

export function Design() {
  const { role } = useAuth();
  const { settings, loading } = useSettings();
  const [active, setActive] = useState<string>("diseno");
  const groups = GROUPS.filter((g) => !g.adminOnly || role === "admin");
  const group = groups.find((g) => g.key === active)!;
  return (
    <>
      <h1 style={{ marginBottom: 14 }}>Diseño y contenido</h1>
      <div className="filters">
        {groups.map((g) => <button key={g.key} className={`btn btn-sm ${active === g.key ? "btn-primary" : ""}`} onClick={() => setActive(g.key)}>{g.title}</button>)}
      </div>
      {loading ? <p>Cargando…</p> : <SettingsForm key={group.key} group={group} initial={settings[group.key]} />}
    </>
  );
}

export function History() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [limit, setLimit] = useState(100);
  const [table, setTable] = useState("");
  const [user, setUser] = useState("");
  const [day, setDay] = useState("");
  const { data = [], error } = useAudit(limit);

  const undo = async (e: Row) => {
    if (!confirm("¿Deshacer este cambio? Se restaura como estaba antes. Si hubo cambios posteriores en el mismo elemento, también se pierden.")) return;
    const { error } = await db.rpc("revert_change" as never, { log_id: e.id } as never);
    if (error) return toast.error(errorText(error));
    toast.success("Cambio deshecho");
    qc.invalidateQueries();
  };

  const changed = (e: Row) => e.action === "UPDATE"
    ? Object.keys(e.new_data).filter((k) => k !== "updated_at" && JSON.stringify(e.new_data[k]) !== JSON.stringify(e.old_data[k]))
    : [];

  const users = [...new Set(data.map((e) => e.user_email ?? "Sistema"))];
  const list = data.filter((e) => (!table || e.table_name === table) && (!user || (e.user_email ?? "Sistema") === user)
    && (!day || new Date(e.at).toLocaleDateString("en-CA", { timeZone: "America/Lima" }) === day));
  const days = [...new Set(list.map((e) => dia(e.at)))];

  return (
    <>
      <div className="heading">
        <h1>Historial de cambios</h1>
        <div className="actions">
          <Select label="Sección" value={table} onChange={setTable} options={[{ value: "", label: "Todas las secciones" }, ...Object.entries(TABLES).map(([value, label]) => ({ value, label }))]} />
          <Select label="Persona" value={user} onChange={setUser} options={[{ value: "", label: "Todas las personas" }, ...users.map((u) => ({ value: u, label: u }))]} />
          <input type="date" aria-label="Fecha" value={day} onChange={(e) => setDay(e.target.value)} style={{ width: 170 }} />
        </div>
      </div>
      {error && <p className="note" role="alert">{errorText(error, "No se pudo cargar")}</p>}
      {!list.length && <p className="empty">No hay cambios con esos filtros.</p>}
      {days.map((d) => (
        <section key={d}>
          <h3 className="section-title">{d}</h3>
          <div className="glass timeline-log">
            {list.filter((e) => dia(e.at) === d).map((e) => (
              <div key={e.id} className="log">
                <time dateTime={e.at}><b>{hora(e.at)}</b><small>{hace(e.at)}</small></time>
                <div>
                  <strong>{ACTIONS[e.action]} · {TABLES[e.table_name] ?? e.table_name}</strong> {itemName(e)}
                  <small>{e.user_email ?? "Sistema"}</small>
                  {changed(e).length > 0 && (
                    <details>
                      <summary>Ver qué cambió ({changed(e).join(", ")})</summary>
                      {changed(e).map((k) => <pre key={k}>{k}: {JSON.stringify(e.old_data[k])} → {JSON.stringify(e.new_data[k])}</pre>)}
                    </details>
                  )}
                </div>
                {e.reverted_at ? <span className="status">deshecho · {cuando(e.reverted_at)}</span>
                  : role !== "admin" ? <span /> : (
                  <div className="actions">
                    {!(e.table_name === "contacts" && e.action === "DELETE" && !e.old_data?.message) &&
                      <button className="btn btn-sm" onClick={() => undo(e)}>Deshacer</button>}
                    {e.table_name === "contacts" && (e.old_data?.email || e.new_data?.email) && <button className="btn btn-sm btn-danger" onClick={async () => (await purgeContact(e.row_id)) && qc.invalidateQueries()}>Borrar del todo</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      {data.length === limit && <button className="btn" style={{ marginTop: 16 }} onClick={() => setLimit(limit + 200)}>Ver más antiguos</button>}
    </>
  );
}
