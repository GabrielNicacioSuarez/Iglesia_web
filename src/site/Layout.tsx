import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { BookOpen, CalendarDays, Home, Menu, MessageCircle, X } from "lucide-react";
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
    db.rpc("track_view" as never, { p_path: path, p_visitor: visitor, p_device: innerWidth < 760 ? "celular" : "computadora", p_source: source } as never)
      .then(() => {});
  }, [path]);
}

export default function Layout() {
  const { settings } = useSettings();
  const { general: g, diseno } = settings;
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
  useEffect(() => { document.title = `${g.name} · ${g.city}`; }, [g.name, g.city]);

  const links = [
    ["/", "Inicio"], ["/quienes-somos", "Quiénes somos"], ["/ministerios", "Ministerios"],
    ["/blog", "Publicaciones"], ["/eventos", "Eventos"], ["/descargas", "Descargas"],
    ...(pages ?? []).filter((p) => p.visible && p.in_menu).map((p) => [`/p/${p.slug}`, p.title]),
    ["/contacto", "Contáctanos"],
  ];

  return (
    <div className="site">
      <div className="topline">
        <div className="wrap">
          <span>{g.address} · {g.service_times}</span>
          {notice && (
            <span><strong>Aviso:</strong> {notice.title}{notice.body ? ` — ${notice.body}` : ""}{" "}
              {safeUrl(notice.link) && <a href={safeUrl(notice.link)}>Ver más</a>}</span>
          )}
        </div>
      </div>
      <header className="header">
        <div className="wrap">
          <Link to="/" className="brand">
            <img className="logo" src="/logo/ibc.png" alt={`${g.name}, ${g.city}`} width={806} height={284} />
          </Link>
          <button className="btn btn-sm menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menú">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <nav className={`nav ${open ? "open" : ""}`} onClick={() => setOpen(false)}>
            {links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="footer">
        <div className="wrap">
          <div>
            <h2>{g.name}</h2>
            <p>{g.footer}</p>
            <p>{[g.address, g.phone, g.email].filter(Boolean).join(" · ")}</p>
          </div>
          <div>
            <h2>Enlaces</h2>
            {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          </div>
          <div>
            <h2>Síguenos</h2>
            {([["Facebook", g.facebook], ["Instagram", g.instagram], ["YouTube", g.youtube], ["X", g.x]] as const)
              .filter(([, u]) => safeUrl(u))
              .map(([n, u]) => <a key={n} href={safeUrl(u)} target="_blank" rel="noopener noreferrer">{n}</a>)}
            <Link to="/panel">Acceso del equipo</Link>
          </div>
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
