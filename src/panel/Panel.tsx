import { useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell, BookOpen, CalendarDays, ChartColumn, DatabaseBackup, FileDown, FileText, History as HistoryIcon, Home, LayoutDashboard, LogOut, Mail, Megaphone,
  Menu, MessageSquareQuote, Moon, Newspaper, Palette, Search, Sun, ChevronDown, ShieldCheck, Tag, UserCog, Users as UsersIcon, UsersRound,
} from "lucide-react";
import { db } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { useSettings } from "@/lib/settings";
import { applyTheme } from "@/site/Layout";
import { AuthContext, Login, useSession } from "./auth";
import { ENTITIES } from "./entities";
import Backup from "./Backup";
import { Role, ROLES, TEAM } from "./roles";
import { useAccounts } from "./data";
import Crud from "./Crud";
import Dashboard from "./Dashboard";
import MetricsView from "./Metrics";
import Users from "./Users";
import { Design, History, Messages, Review } from "./views";
import "./panel.css";

type Item = { path: string; label: string; icon: typeof Home; roles: Role[]; group: string; view?: JSX.Element };
const BOSS: Role[] = ["admin", "pastor", "moderador"];
const MENU: Item[] = [
  { path: "", group: "Inicio", label: "Resumen", icon: LayoutDashboard, roles: TEAM, view: <Dashboard /> },
  { path: "metricas", group: "Inicio", label: "Métricas", icon: ChartColumn, roles: BOSS, view: <MetricsView /> },
  { path: "publicaciones", group: "Contenido", label: "Publicaciones", icon: Newspaper, roles: ["admin", "pastor", "moderador", "editor", "lider"] },
  { path: "avisos", group: "Contenido", label: "Avisos", icon: Megaphone, roles: ["admin", "pastor", "moderador", "editor", "secretaria"] },
  { path: "eventos", group: "Contenido", label: "Eventos", icon: CalendarDays, roles: TEAM },
  { path: "descargas", group: "Contenido", label: "Descargas", icon: FileDown, roles: ["admin", "pastor", "moderador", "editor", "secretaria"] },
  { path: "revision", group: "Control", label: "Moderación", icon: ShieldCheck, roles: ["admin", "moderador"], view: <Review /> },
  { path: "mensajes", group: "Control", label: "Mensajes", icon: Mail, roles: ["admin", "pastor", "moderador", "secretaria"], view: <Messages /> },
  { path: "usuarios", group: "Control", label: "Usuarios", icon: UserCog, roles: ["admin"], view: <Users /> },
  { path: "historial", group: "Control", label: "Historial", icon: HistoryIcon, roles: BOSS, view: <History /> },
  { path: "copias", group: "Control", label: "Copias", icon: DatabaseBackup, roles: ["admin"], view: <Backup /> },
  { path: "diseno", group: "Sitio web", label: "Diseño", icon: Palette, roles: ["admin", "editor"], view: <Design /> },
  { path: "paginas", group: "Sitio web", label: "Páginas", icon: FileText, roles: ["admin", "editor"] },
  { path: "historia", group: "Sitio web", label: "Historia", icon: BookOpen, roles: ["admin", "editor"] },
  { path: "ministerios", group: "Sitio web", label: "Ministerios", icon: UsersRound, roles: ["admin"] },
  { path: "grupos", group: "Sitio web", label: "Grupos", icon: UsersIcon, roles: ["admin"] },
  { path: "testimonios", group: "Sitio web", label: "Testimonios", icon: MessageSquareQuote, roles: ["admin", "moderador"] },
  { path: "etiquetas", group: "Sitio web", label: "Etiquetas", icon: Tag, roles: ["admin", "editor"] },
];

function useTheme() {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try { return localStorage.getItem("ibc-panel-tema") === "light" ? "light" : "dark"; } catch { return "dark"; }
  });
  // Se marca en <html> para que también lo tomen los menús desplegables.
  useEffect(() => {
    document.documentElement.dataset.panel = theme;
    try { localStorage.setItem("ibc-panel-tema", theme); } catch { /* navegación privada */ }
    return () => { delete document.documentElement.dataset.panel; };
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")] as const;
}

type Profile = { role: Role; full_name: string | null; ministry_id: string | null };

function Shell({ profile, userId, email, logout }: { profile: Profile; userId: string; email: string; logout: () => void }) {
  const { role } = profile;
  const { settings } = useSettings();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [theme, toggleTheme] = useTheme();
  const [folded, setFolded] = useState<Record<string, boolean>>({ "Sitio web": true });
  const menu = MENU.filter((m) => m.roles.includes(role));
  const requests = (useAccounts(role === "admin").data ?? []).filter((a) => a.role === "pendiente").length;
  const found = q ? menu.filter((m) => m.label.toLowerCase().includes(q.toLowerCase())) : [];
  const name = profile.full_name || email;
  const current = menu.find((m) => pathname === `/panel/${m.path}`.replace(/\/$/, ""))?.group;
  useEffect(() => { setOpen(false); setQ(""); }, [pathname]);
  // El grupo de la sección abierta siempre se muestra.
  useEffect(() => { if (current) setFolded((f) => ({ ...f, [current]: false })); }, [current]);

  return (
    <AuthContext.Provider value={{ role, userId, email, name: profile.full_name ?? "", ministryId: profile.ministry_id }}>
      <div className="panel">
        <aside className={`side glass ${open ? "open" : ""}`}>
          <div className="side-head">
            <img className="logo" src={theme === "dark" ? "/logo/ibc-blanco.png" : "/logo/ibc.png"} alt={settings.general.name} width={806} height={284} />
            <span className="role-tag">{ROLES[role].label}</span>
          </div>
          <nav>
            {[...new Set(menu.map((m) => m.group))].map((g) => (
              <div key={g} className="nav-group">
                <button type="button" aria-expanded={!folded[g]} onClick={() => setFolded((f) => ({ ...f, [g]: !f[g] }))}>
                  {g}<ChevronDown size={14} />
                </button>
                {!folded[g] && menu.filter((m) => m.group === g).map((m) => (
                  <NavLink key={m.path} to={`/panel/${m.path}`} end={!m.path}>
                    <m.icon size={18} />{m.label}
                    {m.path === "usuarios" && requests > 0 && <span className="count">{requests}</span>}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="side-foot">
            <Link to="/"><Home size={17} />Ver el sitio</Link>
            <button onClick={logout}><LogOut size={17} />Salir</button>
          </div>
        </aside>

        <div className="shell">
          <header className="topbar glass">
            <button className="icon-btn menu-toggle" aria-label="Menú" aria-expanded={open} onClick={() => setOpen(!open)}><Menu size={18} /></button>
            <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) navigate(`/panel/${found[0].path}`); setQ(""); }}>
              <Search size={16} />
              <input placeholder="Ir a una sección…" aria-label="Buscar sección" value={q} onChange={(e) => setQ(e.target.value)} />
              {found.length > 0 && <ul>{found.map((m) => <li key={m.path}><Link to={`/panel/${m.path}`} onClick={() => setQ("")}><m.icon size={15} />{m.label}</Link></li>)}</ul>}
            </form>
            <span className="spacer" />
            <button className="icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {role === "admin" && (
              <Link className="icon-btn" to="/panel/usuarios" aria-label={`Solicitudes de acceso: ${requests}`}>
                <Bell size={18} />{requests > 0 && <span className="count">{requests}</span>}
              </Link>
            )}
            <span className="user">
              <span className="avatar">{name[0].toUpperCase()}</span>
              <span><strong>{name}</strong><small>{email}</small></span>
            </span>
          </header>
          <main className="main">
            <Routes>
              {menu.map((m) => (
                <Route key={m.path} path={m.path || "/"} element={m.view ?? <Crud key={m.path} entity={ENTITIES[m.path]} />} />
              ))}
              <Route path="*" element={<Navigate to="/panel" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </AuthContext.Provider>
  );
}

export default function Panel() {
  const session = useSession();
  const qc = useQueryClient();
  const { settings } = useSettings();
  const userId = session?.user.id;
  useEffect(() => applyTheme(settings.diseno), [settings.diseno]);
  // Si la sesión termina o cambia de cuenta, no queda nada del usuario anterior en memoria.
  const previous = useRef(userId);
  useEffect(() => {
    if (previous.current && previous.current !== userId) qc.clear();
    previous.current = userId;
  }, [userId, qc]);
  useEffect(() => { document.title = "Panel · " + settings.general.short_name; }, [settings.general.short_name]);

  const { data: profile, isLoading, error, refetch } = useQuery({
    queryKey: ["me", userId],
    enabled: !!userId,
    queryFn: async () => {
      // Crea el perfil «pendiente» la primera vez. La base recién encendida puede responder
      // vacío en la primera consulta, así que se reintenta.
      for (let attempt = 0; attempt < 3; attempt++) {
        const ensured = await db.rpc("ensure_profile");
        if (ensured.error) throw ensured.error;
        if (ensured.data) break;
        await new Promise((r) => setTimeout(r, 600));
      }
      const { data, error } = await db.from("profiles").select("*").eq("id", userId!).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No se pudo leer tu perfil");
      return data as unknown as Profile;
    },
  });

  // Al salir se borra la caché para que nadie vea datos privados del usuario anterior.
  const logout = async () => { await db.auth.signOut(); qc.clear(); window.location.assign("/panel"); };

  if (session === undefined || isLoading) return <p className="auth">Cargando…</p>;
  if (!session) return <Login />;
  if (error || !profile || profile.role === "pendiente" || profile.role === "rechazado")
    return (
      <div className="auth">
        <h2>{error ? "No pudimos cargar tu cuenta" : profile?.role === "rechazado" ? "Sin acceso" : "Cuenta pendiente"}</h2>
        <p style={{ marginBlock: 16 }}>
          {error ? errorText(error, "Inténtalo de nuevo en un momento.")
            : profile?.role === "rechazado" ? `La cuenta ${session.user.email} no tiene acceso al panel.`
            : `El administrador todavía no te ha asignado un rol (${session.user.email}).`}
        </p>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => refetch()}>Volver a intentar</button>
          <button className="btn" onClick={logout}>Cerrar sesión</button><Link to="/">Volver al sitio</Link>
        </div>
      </div>
    );

  return <Shell profile={profile} userId={userId!} email={session.user.email!} logout={logout} />;
}
