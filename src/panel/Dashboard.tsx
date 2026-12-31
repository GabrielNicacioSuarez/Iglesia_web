import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Eye, Mail, Newspaper, ShieldCheck, UserPlus, Users } from "lucide-react";
import { fecha, Row, useRows } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { useAuth } from "./auth";
import { ROLES, Role } from "./roles";
import { ACTIONS, itemName, TABLES, useAccounts, useAudit, useMetrics } from "./data";
import { cuando, hace, hora } from "./time";
import Bars from "./Chart";

const shortDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-PE", { day: "numeric", month: "short" });

export default function Dashboard() {
  const { role, name, ministryId } = useAuth();
  const { settings } = useSettings();
  const can = (...roles: Role[]) => roles.includes(role);
  const mine = (list: Row[]) => (role === "lider" ? list.filter((r) => r.ministry_id === ministryId) : list);

  const posts = mine(useRows("posts").data ?? []);
  const events = mine(useRows("events", [["starts_at", true]]).data ?? []);
  const notices = useRows("announcements").data ?? [];
  const messages = useRows("contacts").data ?? [];
  const audit = useAudit(6, can("admin", "pastor", "moderador")).data ?? [];
  const accounts = useAccounts(can("admin")).data ?? [];
  const metrics = useMetrics(14, can("admin", "pastor", "moderador")).data;

  const review = [...posts, ...notices, ...events].filter((r) => r.status === "revision").length;
  const unread = messages.filter((m) => !m.read && !m.archived).length;
  const requests = accounts.filter((a) => a.role === "pendiente").length;
  const upcoming = events.filter((e) => new Date(e.starts_at) >= new Date()).slice(0, 4);
  const latest = posts.slice(0, 4);
  const cover = posts.find((p) => p.image_url)?.image_url || settings.inicio.image;
  const now = new Date();
  const h = Number(now.toLocaleString("en-US", { timeZone: "America/Lima", hour: "numeric", hourCycle: "h23" }));
  const greeting = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";

  const stats = [
    { to: "publicaciones", icon: Newspaper, n: posts.filter((p) => p.status === "publicado").length, label: "Publicaciones en línea", show: can("admin", "pastor", "moderador", "editor", "lider") },
    { to: "eventos", icon: CalendarDays, n: upcoming.length, label: "Próximos eventos", show: true },
    { to: "revision", icon: ShieldCheck, n: review, label: "Por aprobar", show: can("admin", "moderador") },
    { to: "mensajes", icon: Mail, n: unread, label: "Mensajes sin leer", show: can("admin", "pastor", "moderador", "secretaria") },
    { to: "usuarios", icon: UserPlus, n: requests, label: "Solicitudes de acceso", show: can("admin") },
    { to: "metricas", icon: Eye, n: metrics?.views ?? 0, label: "Vistas en 14 días", show: can("admin", "pastor", "moderador") },
  ].filter((s) => s.show);

  return (
    <div className="dash">
      <section className="hero-glass glass" style={{ backgroundImage: cover ? `url("${encodeURI(cover)}")` : undefined }}>
        <span className="chip">{now.toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "long", day: "numeric", month: "long" })}</span>
        <div>
          <span className="chip chip-accent">{ROLES[role].label}</span>
          <h1>{greeting}{name ? `, ${name.split(" ")[0]}` : ""}</h1>
          <p>
            {can("admin", "moderador") && review ? `Hay ${review} contenido(s) esperando aprobación. ` : ""}
            {can("admin") && requests ? `${requests} persona(s) quieren unirse al equipo.` : ""}
            {!(can("admin", "moderador") && review) && !(can("admin") && requests) ? "Todo al día en " + settings.general.name + "." : ""}
          </p>
          <div className="actions">
            {can("admin", "editor", "moderador", "lider") && <Link className="btn btn-light" to="/panel/publicaciones">Publicaciones <ArrowRight size={16} /></Link>}
            {can("secretaria") && <Link className="btn btn-light" to="/panel/avisos">Avisos <ArrowRight size={16} /></Link>}
            {can("admin") && !!requests && <Link className="btn btn-primary" to="/panel/usuarios"><Users size={16} /> Ver solicitudes</Link>}
            <a className="btn" href="/" target="_blank" rel="noreferrer">Ver el sitio</a>
          </div>
        </div>
      </section>

      <section className="glass side-card">
        <header><h3>Próximos eventos</h3><Link to="/panel/eventos">Ver todos</Link></header>
        {upcoming.map((e) => (
          <Link key={e.id} to="/panel/eventos" className="row">
            <span className="date-box"><b>{new Date(e.starts_at).getDate()}</b>{new Date(e.starts_at).toLocaleDateString("es-PE", { month: "short" })}</span>
            <span><strong>{e.title}</strong><small>{hora(e.starts_at)}{e.location ? ` · ${e.location}` : ""}</small></span>
          </Link>
        ))}
        {!upcoming.length && <p className="muted">No hay eventos programados.</p>}
      </section>

      <div className="stat-row">
        {stats.map((s) => (
          <Link key={s.label} to={`/panel/${s.to}`} className="glass stat">
            <s.icon size={18} /><strong>{s.n}</strong><span>{s.label}</span>
          </Link>
        ))}
      </div>

      {metrics && (
        <section className="glass wide">
          <header><h3>Vistas de los últimos 14 días</h3><Link to="/panel/metricas">Ver métricas</Link></header>
          <Bars unit="vistas" height={140} data={metrics.daily.map((d) => ({ label: shortDay(d.day), value: d.views }))} />
        </section>
      )}

      {can("admin", "pastor", "moderador") && (
        <section className="glass side-card">
          <header><h3>Actividad reciente</h3><Link to="/panel/historial">Historial</Link></header>
          {audit.map((a) => (
            <div key={a.id} className="row" title={cuando(a.at)}>
              <span className="dot" />
              <span><strong>{ACTIONS[a.action]} {(TABLES[a.table_name] ?? a.table_name).toLowerCase()}: {itemName(a)}</strong>
                <small>{hace(a.at)} · {cuando(a.at)} · {a.user_email ?? "Sistema"}</small></span>
            </div>
          ))}
          {!audit.length && <p className="muted">Sin cambios todavía.</p>}
        </section>
      )}

      {can("admin", "pastor", "moderador", "editor", "lider") && (
        <section className="full">
          <header><h3>Últimas publicaciones</h3><Link className="chip" to="/panel/publicaciones">Ver todas</Link></header>
          <div className="posters">
            {latest.map((p) => (
              <Link key={p.id} to="/panel/publicaciones" className="poster glass"
                style={{ backgroundImage: p.image_url ? `url("${encodeURI(p.image_url)}")` : undefined }}>
                <span className={`status status-${p.status}`}>{p.status}</span>
                <span><strong>{p.title}</strong><small>{fecha(p.created_at)}</small></span>
              </Link>
            ))}
            {!latest.length && <p className="glass empty">Aún no hay publicaciones. Crea la primera en «Publicaciones».</p>}
          </div>
        </section>
      )}
    </div>
  );
}
