import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, Heart, Users } from "lucide-react";
import { safeUrl, useRows } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { useMeta } from "@/lib/seo";
import { EventCard, PostCard, upcoming } from "./cards";

const Section = ({ eyebrow, title, to, more, children }: { eyebrow: string; title: string; to?: string; more?: string; children: ReactNode }) => (
  <section className="wrap section">
    <div className="heading">
      <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      {to && <Link className="btn btn-sm" to={to}>{more}</Link>}
    </div>
    {children}
  </section>
);

export default function Home() {
  const { settings: s } = useSettings();
  const { data: posts = [] } = useRows("posts", [["featured", false], ["created_at", false]]);
  const { data: events = [] } = useRows("events", [["starts_at", true]]);
  const { data: ministries = [] } = useRows("ministries", [["sort_order", true]]);
  const { data: groups = [] } = useRows("groups", [["sort_order", true]]);
  const { data: testimonials = [] } = useRows("testimonials", [["sort_order", true]]);

  const latest = posts.filter((p) => p.status === "publicado").slice(0, 3);
  const next = upcoming(events).slice(0, 3);
  const shownMinistries = ministries.filter((m) => m.visible);
  const shownGroups = groups.filter((g) => g.visible);
  const shownTestimonials = testimonials.filter((t) => t.active);
  const i = s.inicio;
  useMeta(undefined, i.lead);
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Lima", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  const blocks: Record<string, ReactNode> = {
    valores: (
      <div className="wrap">
        <ul className="values">
          {s.valores.items.map((v, n) => (
            <li key={n}><b>{n + 1}</b><div><strong>{v.title}</strong><p>{v.text}</p></div></li>
          ))}
        </ul>
      </div>
    ),
    transmision: (
      <Section eyebrow="En vivo" title="Transmisiones">
        <div className="live" style={{ backgroundImage: `url("${s.transmision.image}")` }}>
          <div>
            <h3>{s.transmision.title}</h3>
            <p>{s.transmision.text}<br />{s.general.service_times}</p>
            <a className="btn btn-primary" href={safeUrl(s.transmision.url)} target="_blank" rel="noopener noreferrer">▶ Ver en YouTube</a>
          </div>
        </div>
      </Section>
    ),
    eventos: next.length > 0 && (
      <Section eyebrow="Agenda" title="Próximos eventos" to="/eventos" more="Ver agenda">
        <div className="grid">{next.map((e) => <EventCard key={e.id} event={e} />)}</div>
      </Section>
    ),
    publicaciones: (
      <Section eyebrow="Novedades" title="Últimas publicaciones" to="/blog" more="Ver todas">
        {latest.length ? <div className="grid">{latest.map((p) => <PostCard key={p.id} post={p} ministries={ministries} />)}</div>
          : <p className="empty">Pronto compartiremos novedades.</p>}
      </Section>
    ),
    ministerios: shownMinistries.length > 0 && (
      <Section eyebrow="Servicio" title="Ministerios" to="/ministerios" more="Ver todos">
        <div className="grid">
          {shownMinistries.slice(0, 6).map((m) => (
            <Link key={m.id} to={`/ministerios/${m.slug}`} className="card">
              {m.image_url && <img src={m.image_url} alt="" loading="lazy" />}
              <div className="card-body"><h3>{m.name}</h3><p>{m.description}</p><span className="card-link">Conocer</span></div>
            </Link>
          ))}
        </div>
      </Section>
    ),
    grupos: shownGroups.length > 0 && (
      <Section eyebrow="Comunidad" title="Nuestros grupos">
        <div className="grid">
          {shownGroups.map((g) => (
            <article key={g.id} className="group">
              {g.image_url && <img src={g.image_url} alt="" loading="lazy" />}
              <div><h3>{g.name}</h3><p>{g.description}</p>{g.schedule && <p>{g.schedule}</p>}</div>
            </article>
          ))}
        </div>
      </Section>
    ),
    pastor: (
      <section className="wrap section">
        <div className="pastor">
          <img src={s.pastor.photo} alt={s.pastor.name} loading="lazy" />
          <div>
            <p className="eyebrow">Nuestro pastor</p>
            <h2>{s.pastor.name}</h2>
            <blockquote>«{s.pastor.quote}»</blockquote>
            <p><strong>{s.pastor.quote_ref}</strong> · {s.pastor.role}</p>
          </div>
        </div>
      </section>
    ),
    testimonios: shownTestimonials.length > 0 && (
      <Section eyebrow="Vidas transformadas" title="Testimonios">
        <div className="grid">
          {shownTestimonials.map((t) => (
            <article key={t.id} className="card quote">
              <p>“{t.content}”</p>
              <footer>{t.image_url && <img src={t.image_url} alt="" loading="lazy" />}{t.name}</footer>
            </article>
          ))}
        </div>
      </Section>
    ),
    mensaje: (
      <section className="wrap">
        <div className="trust">
          <div>
            <p className="eyebrow">¿Estás bien con Dios?</p>
            <h2>{s.mensaje.title}</h2>
            <p style={{ marginBlock: 18 }}>{s.mensaje.text}</p>
            <Link className="btn btn-primary" to="/contacto">Quiero que me contacten</Link>
          </div>
          <ol>{s.mensaje.items.map((m, n) => <li key={n}><strong>{m.title}</strong><p>{m.text}</p></li>)}</ol>
        </div>
      </section>
    ),
  };

  return (
    <>
      <section className="wrap home-top">
        <div className="hero" style={{ backgroundImage: `url("${i.image}")` }}>
          <div className="hero-text">
            <p className="eyebrow">{greeting} · {i.eyebrow}</p>
            <h1>{i.title} <em className="mark">{i.highlight}</em></h1>
            <p className="lead">{i.lead}</p>
            <div className="actions">
              <Link className="btn btn-primary" to="/quienes-somos">Conócenos <ArrowRight size={18} /></Link>
              <a className="btn" href={safeUrl(s.general.youtube)} target="_blank" rel="noopener noreferrer">Ver transmisión</a>
            </div>
          </div>
        </div>
        <nav className="quick" aria-label="Secciones">
          {([["/ministerios", "Ministerios", Users], ["/eventos", "Eventos", CalendarDays], ["/blog", "Publicaciones", BookOpen], ["/contacto", "Oración", Heart]] as const)
            .map(([to, label, Icon]) => <Link key={to} to={to}><Icon size={26} /><span>{label}</span></Link>)}
        </nav>
        <div className="welcome">
          <div className="visit">
            <h2>{i.card_title}</h2>
            <p>{s.general.service_times}<br />{s.general.address}</p>
            <Link className="round" to="/contacto" aria-label="Escríbenos"><ArrowRight size={22} /></Link>
          </div>
          <blockquote className="verse">{i.verse}<cite>{i.verse_ref}</cite></blockquote>
        </div>
      </section>
      {s.diseno.sections.filter((x) => x.visible).map((x) => <div key={x.key}>{blocks[x.key]}</div>)}
    </>
  );
}
