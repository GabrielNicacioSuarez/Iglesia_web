import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, Clock, Facebook, Home, Instagram, Mail, MapPin, Menu, MessageCircle, Phone, Play, X, Youtube } from "lucide-react";
import { safeUrl, useRows, db, configured } from "@/lib/db";
import { useSettings, Settings } from "@/lib/settings";
import "./site.css";

export function applyTheme(d: Settings["diseno"]) {
  const s = document.documentElement.style;
  s.setProperty("--accent", d.accent);
  s.setProperty("--ink", d.ink);
  s.setProperty("--paper", d.paper);
  s.setProperty("--surface", d.paper);
  s.setProperty("--soft", d.soft);
  s.setProperty("--blue", d.blue);
  s.setProperty("--radius", `${d.radius}px`);
  s.setProperty("--serif", `"${d.heading_font}", Georgia, serif`);
}

// Métricas propias: sin cookies ni datos personales, solo un número al azar por navegador.
function useTrackView(path: string) {
  useEffect(() => {
    if (!configured) return;
    let visitor = crypto.randomUUID() as string;
    try {
      visitor = localStorage.getItem("ibc-visita") || visitor;
      localStorage.setItem("ibc-visita", visitor);
    } catch { /* navegación privada */ }
    let source: string | null = null;
    try {
      const host = new URL(document.referrer).hostname;
      if (host !== location.hostname) source = host.replace(/^www\./, "");
    } catch { /* entrada directa */ }
    // Las métricas nunca deben molestar al visitante: los fallos se ignoran.
    db.rpc("track_view" as never, { p_path: path, p_visitor: visitor, p_device: innerWidth < 760 ? "celular" : "computadora", p_source: source } as never)
      .then(() => {}, () => {});
  }, [path]);
}

export default function Layout() {
  const { settings } = useSettings();
  const { general: g, diseno, transmision } = settings;
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useTrackView(pathname);
  const { data: notices } = useRows("announcements", [["pinned", false], ["created_at", false]]);
  const { data: pages } = useRows("pages", [["sort_order", true]]);
  // Si hay sesión del personal la base devuelve todo, así que se filtra también aquí.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
  const notice = notices?.find((n) => n.status === "publicado" &&
    (!n.starts_on || n.starts_on <= today) && (!n.ends_on || n.ends_on >= today));

  useEffect(() => applyTheme(diseno), [diseno]);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const links = [
    ["/", "Inicio"], ["/quienes-somos", "Quiénes somos"], ["/ministerios", "Ministerios"],
    ["/blog", "Publicaciones"], ["/eventos", "Eventos"], ["/descargas", "Descargas"],
    ...(pages ?? []).filter((p) => p.visible && p.in_menu).map((p) => [`/p/${p.slug}`, p.title]),
    ["/contacto", "Contáctanos"],
  ];

  const socials = ([["Facebook", g.facebook, Facebook], ["Instagram", g.instagram, Instagram], ["YouTube", g.youtube, Youtube], ["X", g.x, null]] as const)
    .filter(([, u]) => safeUrl(u));
  const year = new Intl.DateTimeFormat("en-US", { timeZone: "America/Lima", year: "numeric" }).format(new Date());

  return (
    <div className="site">
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <div className="topline">
        <div className="wrap">
          <span><MapPin size={14} />{g.address}</span>
          <span><Clock size={14} />{g.service_times}</span>
          {notice && (
            <span className="notice"><strong>Aviso</strong> {notice.title}{notice.body ? ` — ${notice.body}` : ""}{" "}
              {safeUrl(notice.link) && <a href={safeUrl(notice.link)}>Ver más</a>}</span>
          )}
        </div>
      </div>
      <header className="header">
        <div className="wrap">
          <div className="bar">
            <Link to="/" className="brand">
              <img className="logo" src="/logo/ibc.png" alt={`${g.name}, ${g.city}`} width={806} height={284} />
            </Link>
            <button className="btn btn-sm menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menú">
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
            <nav className={`nav ${open ? "open" : ""}`} onClick={() => setOpen(false)}>
              {links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>)}
            </nav>
            {safeUrl(transmision.url) && (
              <a className="btn btn-sm btn-primary live-btn" href={safeUrl(transmision.url)} target="_blank" rel="noopener noreferrer">
                <Play size={14} fill="currentColor" />En vivo
              </a>
            )}
          </div>
        </div>
      </header>
      <main id="contenido" tabIndex={-1}><Outlet /></main>
      <footer className="footer">
        <div className="wrap footer-call">
          <div>
            <h2>Te esperamos</h2>
            <p>{g.service_times} · {g.address}</p>
          </div>
          <Link className="btn btn-primary" to="/contacto">Escríbenos <ArrowRight size={18} /></Link>
        </div>
        <div className="wrap footer-cols">
          <div className="footer-brand">
            <img className="logo" src="/logo/ibc-blanco.png" alt={g.name} width={806} height={284} />
            <p>{g.footer}</p>
            <ul className="socials">
              {socials.map(([n, u, Icon]) => (
                <li key={n}><a href={safeUrl(u)} target="_blank" rel="noopener noreferrer" aria-label={n} title={n}>{Icon ? <Icon size={19} /> : n}</a></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Enlaces</h3>
            <div className="footer-links">{links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}</div>
          </div>
          <div>
            <h3>Contacto</h3>
            <ul className="contact">
              <li><MapPin size={17} />{g.address}</li>
              <li><Clock size={17} />{g.service_times}</li>
              {g.phone && <li><Phone size={17} /><a href={`tel:${g.phone.replace(/[^+\d]/g, "")}`}>{g.phone}</a></li>}
              {g.email && <li><Mail size={17} /><a href={`mailto:${g.email}`}>{g.email}</a></li>}
            </ul>
          </div>
        </div>
        <div className="wrap footer-base">
          <span>© {year} {g.name} de {g.city}. Todos los derechos reservados.</span>
          <Link to="/privacidad">Aviso de privacidad</Link>
          <Link to="/panel">Acceso del equipo</Link>
        </div>
      </footer>
      <nav className="tabbar" aria-label="Accesos rápidos">
        {([["/", "Inicio", Home], ["/blog", "Publicaciones", BookOpen], ["/eventos", "Eventos", CalendarDays], ["/contacto", "Escríbenos", MessageCircle]] as const)
          .map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === "/"} onClick={() => setOpen(false)}><Icon size={21} /><span>{label}</span></NavLink>)}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? <X size={21} /> : <Menu size={21} />}<span>Más</span></button>
      </nav>
    </div>
  );
}
