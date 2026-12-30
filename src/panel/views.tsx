import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db, fecha, Row, useRows } from "@/lib/db";
import { DEFAULTS, useSettings } from "@/lib/settings";
import { applyTheme } from "@/site/Layout";
import { Field, FieldInput } from "./fields";
import { ENTITIES } from "./entities";
import { useAuth } from "./auth";

const REVIEWABLE = ["publicaciones", "avisos", "eventos"];

function usePending() {
  const posts = useRows("posts").data ?? [];
  const avisos = useRows("announcements").data ?? [];
  const events = useRows("events").data ?? [];
  return { publicaciones: posts, avisos, eventos: events } as Record<string, Row[]>;
}

export function Summary() {
  const { role } = useAuth();
  const lists = usePending();
  const messages = useRows("contacts").data ?? [];
  const pending = Object.values(lists).flat().filter((r) => r.status === "revision").length;
  const cards = [
    ["publicaciones", lists.publicaciones.filter((p) => p.status === "publicado").length, "Publicaciones en línea"],
    [role === "editor" ? "publicaciones" : "revision", pending, "Pendientes de revisión"],
    ["eventos", lists.eventos.length, "Eventos"],
    ["avisos", lists.avisos.filter((a) => a.status === "publicado").length, "Avisos publicados"],
    ...(role === "editor" ? [] : [["mensajes", messages.filter((m) => !m.read && !m.archived).length, "Mensajes sin leer"]]),
  ] as [string, number, string][];
  return (
    <>
      <h1 style={{ marginBottom: 22 }}>Resumen</h1>
      <div className="stats">
        {cards.map(([to, n, label]) => <Link key={label} to={`/panel/${to}`} className="box"><strong>{n}</strong>{label}</Link>)}
      </div>
    </>
  );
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
    if (error) return toast.error(error.message);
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

export function Messages() {
  const { data = [] } = useRows("contacts");
  const qc = useQueryClient();
  const [archived, setArchived] = useState(false);
  const run = async (query: PromiseLike<{ error: any }>) => {
    const { error } = await query;
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["contacts"] });
  };
  const list = data.filter((m) => m.archived === archived);
  return (
    <>
      <div className="heading">
        <h1>Mensajes</h1>
        <button className="btn btn-sm" onClick={() => setArchived(!archived)}>{archived ? "Ver recibidos" : "Ver archivados"}</button>
      </div>
      {!list.length && <p className="empty">No hay mensajes.</p>}
      {list.map((m) => (
        <article className="box" key={m.id}>
          <h3>{m.name} {!m.read && <span className="status status-revision">nuevo</span>}</h3>
          <p><a href={`mailto:${encodeURIComponent(m.email)}`}>{m.email}</a> · {fecha(m.created_at, true)}</p>
          <p style={{ marginBlock: 10, whiteSpace: "pre-line" }}>{m.message}</p>
          <div className="actions">
            <button className="btn btn-sm" onClick={() => run(db.from("contacts").update({ read: !m.read } as never).eq("id", m.id))}>{m.read ? "Marcar sin leer" : "Marcar leído"}</button>
            <button className="btn btn-sm" onClick={() => run(db.from("contacts").update({ archived: !m.archived } as never).eq("id", m.id))}>{m.archived ? "Restaurar" : "Archivar"}</button>
            <button className="btn btn-sm btn-danger" onClick={() => confirm("¿Eliminar este mensaje?") && run(db.from("contacts").delete().eq("id", m.id))}>Eliminar</button>
          </div>
        </article>
      ))}
    </>
  );
}

const t = (name: string, label: string, type?: Field["type"], help?: string): Field => ({ name, label, type, help });
const GROUPS: { key: keyof typeof DEFAULTS; title: string; fields: Field[]; adminOnly?: boolean }[] = [
  { key: "diseno", title: "Colores, letra y secciones", fields: [
    t("accent", "Color principal (amarillo)", "color"), t("ink", "Color de texto (negro)", "color"),
    t("paper", "Color de fondo (blanco)", "color"), t("soft", "Fondo suave", "color"),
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
    setBusy(true);
    const { error } = await db.from("site_settings").upsert({ key: group.key, value, updated_at: new Date().toISOString() } as never);
    setBusy(false);
    if (error) return toast.error(error.message);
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

const ROLE_HELP = "admin: todo · moderador: aprueba y supervisa · editor: publicaciones y diseño · pendiente: sin acceso";

export function Users() {
  const { userId } = useAuth();
  const { data = [] } = useRows("profiles");
  const qc = useQueryClient();
  const setRole = async (id: string, role: string) => {
    const { error } = await db.from("profiles").update({ role } as never).eq("id", id);
    if (error) toast.error(error.message);
    else toast.success("Rol actualizado");
    qc.invalidateQueries({ queryKey: ["profiles"] });
  };
  return (
    <>
      <h1>Usuarios</h1>
      <p className="note">{ROLE_HELP}. Las personas nuevas usan «Solicitar acceso» en la pantalla de ingreso.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Persona</th><th>Desde</th><th>Rol</th></tr></thead>
          <tbody>
            {data.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.full_name || "Sin nombre"}</strong><br />{u.email}</td>
                <td>{fecha(u.created_at)}</td>
                <td>
                  <select aria-label={`Rol de ${u.email}`} value={u.role} disabled={u.id === userId} onChange={(e) => setRole(u.id, e.target.value)}>
                    {["pendiente", "editor", "moderador", "admin"].map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const TABLES: Record<string, string> = {
  posts: "Publicación", announcements: "Aviso", events: "Evento", ministries: "Ministerio", tags: "Etiqueta", groups: "Grupo",
  testimonials: "Testimonio", downloads: "Descarga", timeline: "Historia", pages: "Página", site_settings: "Diseño y contenido",
  contacts: "Mensaje", profiles: "Usuario",
};
const ACTIONS: Record<string, string> = { INSERT: "Creó", UPDATE: "Modificó", DELETE: "Eliminó" };

export function History() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [limit, setLimit] = useState(50);
  const [data, setData] = useState<Row[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    db.from("audit_log").select("*").order("id", { ascending: false }).limit(limit).then(({ data, error }) => {
      if (error) toast.error(error.message);
      else setData(data as Row[]);
    });
  }, [limit, version]);

  const undo = async (e: Row) => {
    if (!confirm("¿Deshacer este cambio? Se restaura como estaba antes. Si hubo cambios posteriores en el mismo elemento, también se pierden.")) return;
    const { error } = await db.rpc("revert_change" as never, { log_id: e.id } as never);
    if (error) return toast.error(error.message);
    toast.success("Cambio deshecho");
    setVersion((v) => v + 1);
    qc.invalidateQueries();
  };

  const name = (e: Row) => {
    const d = e.new_data ?? e.old_data;
    return d.title ?? d.name ?? d.label ?? d.email ?? d.key ?? "";
  };
  const changed = (e: Row) => e.action === "UPDATE"
    ? Object.keys(e.new_data).filter((k) => k !== "updated_at" && JSON.stringify(e.new_data[k]) !== JSON.stringify(e.old_data[k]))
    : [];

  return (
    <>
      <h1 style={{ marginBottom: 20 }}>Historial de cambios</h1>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Cuándo y quién</th><th>Cambio</th><th /></tr></thead>
          <tbody>
            {data.map((e) => (
              <tr key={e.id}>
                <td>{fecha(e.at, true)}<br /><small>{e.user_email ?? "Sistema"}</small></td>
                <td>
                  <strong>{ACTIONS[e.action]} · {TABLES[e.table_name] ?? e.table_name}</strong> {name(e)}
                  {changed(e).length > 0 && (
                    <details>
                      <summary>Ver qué cambió ({changed(e).join(", ")})</summary>
                      {changed(e).map((k) => <pre key={k}>{k}: {JSON.stringify(e.old_data[k])} → {JSON.stringify(e.new_data[k])}</pre>)}
                    </details>
                  )}
                </td>
                <td className="right">
                  {e.reverted_at ? <span className="status">deshecho</span>
                    : role === "admin" && <button className="btn btn-sm" onClick={() => undo(e)}>Deshacer</button>}
                </td>
              </tr>
            ))}
            {!data.length && <tr><td colSpan={3}>Todavía no hay cambios.</td></tr>}
          </tbody>
        </table>
      </div>
      {data.length === limit && <button className="btn" style={{ marginTop: 16 }} onClick={() => setLimit(limit + 100)}>Ver más antiguos</button>}
    </>
  );
}
