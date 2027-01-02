import { FormEvent, ReactNode, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { db, fecha, safeUrl, useRows } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { contactSchema } from "@/lib/validate";
import { useMeta } from "@/lib/seo";
import { useSettings } from "@/lib/settings";
import { EventCard, PostCard, upcoming } from "./cards";

function Head({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: string }) {
  useMeta(title, lead);
  return (
  <div className="page-head">
    <div className="wrap">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      {lead && <p className="lead">{lead}</p>}
    </div>
  </div>
  );
}

const Prose = ({ text }: { text?: string }) => (
  <div className="prose">{(text ?? "").split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function About() {
  const { settings: s } = useSettings();
  const { data = [] } = useRows("timeline", [["sort_order", true]]);
  return (
    <>
      <Head eyebrow="Conócenos" title={s.nosotros.title} lead={s.nosotros.lead} />
      <div className="wrap">
        <h2 style={{ marginBottom: 30 }}>Nuestra historia</h2>
        <ol className="timeline">
          {data.filter((t) => t.visible).map((t) => <li key={t.id}><h3>{t.label}</h3><Prose text={t.body} /></li>)}
        </ol>
        {/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(s.nosotros.video) && (
          <div className="article section">
            <h2 style={{ marginBottom: 22 }}>Nuestra historia en video</h2>
            <iframe className="video" src={s.nosotros.video.replace("www.youtube.com/", "www.youtube-nocookie.com/")} title="Historia de la iglesia" allow="encrypted-media; picture-in-picture" allowFullScreen />
          </div>
        )}
      </div>
    </>
  );
}

export function Ministries() {
  const { data = [] } = useRows("ministries", [["sort_order", true]]);
  return (
    <>
      <Head eyebrow="Servicio" title="Ministerios" lead="Hay un lugar para cada persona. Encuentra dónde crecer y servir." />
      <div className="wrap grid">
        {data.filter((m) => m.visible).map((m) => (
          <Link key={m.id} to={`/ministerios/${m.slug}`} className="card">
            {m.image_url && <img src={m.image_url} alt="" loading="lazy" />}
            <div className="card-body"><h3>{m.name}</h3><p>{m.description}</p><span className="card-link">Conocer</span></div>
          </Link>
        ))}
      </div>
    </>
  );
}

export function Ministry() {
  const { slug } = useParams();
  const { data: ministries = [], isLoading } = useRows("ministries", [["sort_order", true]]);
  const { data: posts = [] } = useRows("posts", [["created_at", false]], { eq: ["status", "publicado"] });
  const m = ministries.find((x) => x.slug === slug && x.visible);
  if (!m) return <div className="wrap section"><Empty>{isLoading ? "Cargando…" : "Ministerio no encontrado."}</Empty></div>;
  const mine = posts.filter((p) => p.ministry_id === m.id && p.status === "publicado");
  return (
    <>
      <Head eyebrow="Ministerio" title={m.name} lead={m.description} />
      <div className="wrap">
        <div className="columns">
          <div>
            <Prose text={m.details} />
            {m.leader && <p><strong>Responsable:</strong> {m.leader}</p>}
            {m.schedule && <p><strong>Horario:</strong> {m.schedule}</p>}
          </div>
          {m.image_url && <img src={m.image_url} alt={m.name} style={{ borderRadius: "var(--radius)" }} />}
        </div>
        <div className="section">
          <h2 style={{ marginBottom: 24 }}>Publicaciones del ministerio</h2>
          {mine.length ? <div className="grid">{mine.map((p) => <PostCard key={p.id} post={p} ministries={ministries} />)}</div>
            : <Empty>Aún no hay publicaciones en este ministerio.</Empty>}
        </div>
      </div>
    </>
  );
}

export function Blog() {
  const [limit, setLimit] = useState(12);
  const { data: posts = [], isLoading } = useRows("posts", [["created_at", false]], { eq: ["status", "publicado"] });
  const { data: ministries = [] } = useRows("ministries", [["sort_order", true]]);
  const { data: tags = [] } = useRows("tags", [["name", true]]);
  const [q, setQ] = useState("");
  const [ministry, setMinistry] = useState("");
  const [tag, setTag] = useState("");
  const list = posts.filter((p) => p.status === "publicado"
    && (!ministry || p.ministry_id === ministry)
    && (!tag || p.tags?.includes(tag))
    && `${p.title} ${p.excerpt ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Head eyebrow="Novedades" title="Publicaciones" lead="Mensajes, noticias y testimonios de nuestra iglesia." />
      <div className="wrap">
        <div className="filters">
          <input placeholder="Buscar…" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Ministerio" value={ministry} onChange={(e) => setMinistry(e.target.value)}>
            <option value="">Todos los ministerios</option>
            {ministries.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select aria-label="Etiqueta" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">Todas las etiquetas</option>
            {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        {list.length ? <div className="grid">{list.slice(0, limit).map((p) => <PostCard key={p.id} post={p} ministries={ministries} />)}</div>
          : <Empty>{isLoading ? "Cargando…" : "No hay publicaciones."}</Empty>}
        {list.length > limit && <button className="btn" style={{ marginTop: 24 }} onClick={() => setLimit(limit + 12)}>Ver más</button>}
      </div>
    </>
  );
}

export function Post() {
  const { slug } = useParams();
  const { data: posts = [], isLoading } = useRows("posts", [["created_at", false]], { limit: 1, eq: ["slug", slug!] });
  const { data: tags = [] } = useRows("tags", [["name", true]]);
  const post = posts.find((p) => p.slug === slug);
  useMeta(post?.title, post?.excerpt || post?.content, post?.image_url);
  if (!post) return <div className="wrap section"><Empty>{isLoading ? "Cargando…" : "Publicación no encontrada."}</Empty></div>;
  return (
    <article className="wrap article section">
      {post.status !== "publicado" && <p className="note">Vista previa: esta publicación todavía no es pública.</p>}
      <p className="eyebrow">{fecha(post.created_at)}</p>
      <h1>{post.title}</h1>
      <div className="actions" style={{ marginTop: 16 }}>
        {tags.filter((t) => post.tags?.includes(t.id)).map((t) => <span className="pill" key={t.id}>{t.name}</span>)}
      </div>
      {post.image_url && <img src={post.image_url} alt="" />}
      <Prose text={post.content} />
      <Link className="btn" to="/blog">← Volver a publicaciones</Link>
    </article>
  );
}

export function Events() {
  const { data = [] } = useRows("events", [["starts_at", true]]);
  const list = upcoming(data);
  return (
    <>
      <Head eyebrow="Agenda" title="Próximos eventos" />
      <div className="wrap">
        {list.length ? <div className="grid">{list.map((e) => <EventCard key={e.id} event={e} />)}</div>
          : <Empty>No hay eventos programados por ahora.</Empty>}
      </div>
    </>
  );
}

export function Downloads() {
  const { data = [] } = useRows("downloads");
  const [type, setType] = useState("");
  const list = data.filter((d) => d.visible);
  const types = [...new Set(list.map((d) => d.type))];
  return (
    <>
      <Head eyebrow="Recursos" title="Descargas" lead="Boletines, actas y materiales de la iglesia." />
      <div className="wrap">
        <div className="filters">
          {["", ...types].map((t) => (
            <button key={t} className={`btn btn-sm ${type === t ? "btn-primary" : ""}`} onClick={() => setType(t)}>{t || "Todos"}</button>
          ))}
        </div>
        {list.length ? (
          <div className="grid">
            {list.filter((d) => !type || d.type === type).map((d) => (
              <article key={d.id} className="card">
                <div className="card-body">
                  <span className="pill">{d.type}</span>
                  <h3>{d.title}</h3>
                  <p>{d.description}</p>
                  <span className="meta">{fecha(d.created_at)}</span>
                  <a className="btn btn-primary" href={safeUrl(d.file_url)} target="_blank" rel="noopener noreferrer">Abrir documento</a>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty>Aún no hay documentos disponibles.</Empty>}
      </div>
    </>
  );
}

export function Contact() {
  const { settings: { general: g } } = useSettings();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!new FormData(form).has("consent")) return setStatus("Para enviar tu mensaje, marca la casilla de consentimiento.");
    const parsed = contactSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) return setStatus(parsed.error.issues[0].message);
    // Campo trampa: solo los robots lo llenan. La base también lo descarta.
    const website = String(new FormData(form).get("website") ?? "");
    setBusy(true);
    try {
      const { error } = await db.from("contacts").insert((website ? { ...parsed.data, website } : parsed.data) as never);
      if (error) return setStatus(errorText(error, "No se pudo enviar. Intenta de nuevo."));
      form.reset();
      setStatus("¡Mensaje enviado! Pronto nos pondremos en contacto contigo.");
    } catch {
      setStatus("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head eyebrow="Escríbenos" title="Contáctanos" lead="Queremos conocerte y orar contigo." />
      <div className="wrap columns">
        <form className="form" onSubmit={send} noValidate>
          <label className="field">Nombre<input name="name" maxLength={100} autoComplete="name" /></label>
          <label className="field">Correo<input name="email" type="email" maxLength={255} autoComplete="email" /></label>
          <label className="field">Mensaje<textarea name="message" maxLength={2000} rows={5} /></label>
          <div className="hp" aria-hidden="true"><label>No llenar<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <label className="check consent">
            <input type="checkbox" name="consent" />
            <span>Acepto que la iglesia use mis datos para responderme, incluido lo que mi mensaje revele sobre mis creencias, según el <Link to="/privacidad">aviso de privacidad</Link>.</span>
          </label>
          <p className={status ? "note" : undefined} role="status" aria-live="polite">{status}</p>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Enviando…" : "Enviar mensaje"}</button>
        </form>
        <div>
          <h2>Visítanos</h2>
          <p style={{ marginBlock: 14 }}>{g.address}<br />{g.service_times}{g.phone && <><br />{g.phone}</>}{g.email && <><br />{g.email}</>}</p>
          <iframe className="video" title="Mapa" loading="lazy" src={`https://www.google.com/maps?q=${encodeURIComponent(g.address + ", Perú")}&output=embed`} />
        </div>
      </div>
    </>
  );
}

export function CustomPage() {
  const { slug } = useParams();
  const { data = [], isLoading } = useRows("pages", [["sort_order", true]]);
  const page = data.find((p) => p.slug === slug && p.visible);
  useMeta(page?.title, page?.content, page?.image_url);
  if (!page) return <div className="wrap section"><Empty>{isLoading ? "Cargando…" : "Página no encontrada."}</Empty></div>;
  return (
    <article className="wrap article section">
      <h1>{page.title}</h1>
      {page.image_url && <img src={page.image_url} alt="" />}
      <div style={{ marginTop: 24 }}><Prose text={page.content} /></div>
    </article>
  );
}

export const NotFound = () => (
  <div className="wrap section"><Empty>Esta página no existe. <Link to="/">Volver al inicio</Link></Empty></div>
);
