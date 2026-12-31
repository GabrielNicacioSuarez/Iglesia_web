import { useEffect } from "react";
import { Link, Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen, CalendarDays, FileDown, FileText, History as HistoryIcon, Home, LayoutDashboard, LogOut, Mail, Megaphone,
  MessageSquareQuote, Newspaper, Palette, ShieldCheck, Tag, UserCog, Users as UsersIcon, UsersRound,
} from "lucide-react";
import { db } from "@/lib/db";
import { useSettings } from "@/lib/settings";
import { applyTheme } from "@/site/Layout";
import { AuthContext, Login, useSession } from "./auth";
import { ENTITIES, Role } from "./entities";
import Crud from "./Crud";
import { Design, History, Messages, Review, Summary, Users } from "./views";

const ALL: Role[] = ["admin", "moderador", "editor"];
const MENU: { path: string; label: string; icon: typeof Home; roles: Role[]; view?: JSX.Element }[] = [
  { path: "", label: "Resumen", icon: LayoutDashboard, roles: ALL, view: <Summary /> },
  { path: "revision", label: "Moderación", icon: ShieldCheck, roles: ["admin", "moderador"], view: <Review /> },
  { path: "publicaciones", label: "Publicaciones", icon: Newspaper, roles: ALL },
  { path: "avisos", label: "Avisos", icon: Megaphone, roles: ALL },
  { path: "eventos", label: "Eventos", icon: CalendarDays, roles: ALL },
  { path: "descargas", label: "Descargas", icon: FileDown, roles: ALL },
  { path: "mensajes", label: "Mensajes", icon: Mail, roles: ["admin", "moderador"], view: <Messages /> },
  { path: "testimonios", label: "Testimonios", icon: MessageSquareQuote, roles: ["admin", "moderador"] },
  { path: "diseno", label: "Diseño y contenido", icon: Palette, roles: ["admin", "editor"], view: <Design /> },
  { path: "paginas", label: "Páginas", icon: FileText, roles: ["admin", "editor"] },
  { path: "historia", label: "Historia", icon: BookOpen, roles: ["admin", "editor"] },
  { path: "ministerios", label: "Ministerios", icon: UsersRound, roles: ["admin"] },
  { path: "grupos", label: "Grupos", icon: UsersIcon, roles: ["admin"] },
  { path: "etiquetas", label: "Etiquetas", icon: Tag, roles: ["admin", "editor"] },
  { path: "usuarios", label: "Usuarios", icon: UserCog, roles: ["admin"], view: <Users /> },
  { path: "historial", label: "Historial y deshacer", icon: HistoryIcon, roles: ["admin", "moderador"], view: <History /> },
];

export default function Panel() {
  const session = useSession();
  const qc = useQueryClient();
  const { settings } = useSettings();
  const userId = session?.user.id;
  useEffect(() => applyTheme(settings.diseno), [settings.diseno]);
  useEffect(() => { document.title = "Panel · " + settings.general.short_name; }, [settings.general.short_name]);

  const { data: profile, isLoading } = useQuery({
    queryKey: ["me", userId],
    enabled: !!userId,
    queryFn: async () => {
      // Crea el perfil «pendiente» la primera vez que alguien entra.
      const ensured = await db.rpc("ensure_profile");
      if (ensured.error) throw ensured.error;
      const { data, error } = await db.from("profiles").select("*").eq("id", userId!).maybeSingle();
      if (error) throw error;
      return data as { role: Role; email: string } | null;
    },
  });

  // Al salir se borra la caché para que nadie vea datos privados del usuario anterior.
  const logout = async () => { await db.auth.signOut(); qc.clear(); window.location.assign("/panel"); };

  if (session === undefined || isLoading) return <p className="auth">Cargando…</p>;
  if (!session) return <Login />;
  const role = profile?.role ?? "pendiente";
  if (role === "pendiente")
    return (
      <div className="auth">
        <h2>Cuenta pendiente</h2>
        <p style={{ marginBlock: 16 }}>El administrador todavía no te ha asignado un rol ({session.user.email}).</p>
        <div className="actions"><button className="btn" onClick={logout}>Cerrar sesión</button><Link to="/">Volver al sitio</Link></div>
      </div>
    );

  const menu = MENU.filter((m) => m.roles.includes(role));
  return (
    <AuthContext.Provider value={{ role, userId: userId!, email: session.user.email! }}>
      <div className="panel">
        <aside className="side">
          <div className="brand">
            <span className="brand-mark">{settings.general.short_name}</span>
            <span><strong>Panel</strong><small>{role === "admin" ? "administrador" : role}</small></span>
          </div>
          <nav>
            {menu.map((m) => (
              <NavLink key={m.path} to={`/panel/${m.path}`} end={!m.path}><m.icon size={17} />{m.label}</NavLink>
            ))}
          </nav>
          <span className="spacer" />
          <Link to="/"><Home size={17} />Ver el sitio</Link>
          <button onClick={logout}><LogOut size={17} />Cerrar sesión</button>
        </aside>
        <main className="main">
          <Routes>
            {menu.map((m) => (
              <Route key={m.path} path={m.path || "/"} element={m.view ?? <Crud key={m.path} entity={ENTITIES[m.path]} />} />
            ))}
            <Route path="*" element={<Navigate to="/panel" replace />} />
          </Routes>
        </main>
      </div>
    </AuthContext.Provider>
  );
}
