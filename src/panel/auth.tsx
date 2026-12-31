import { createContext, FormEvent, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { configured, db } from "@/lib/db";
import type { Role } from "./entities";

export const AuthContext = createContext<{ role: Role; userId: string; email: string; name: string; ministryId: string | null }>(
  { role: "pendiente", userId: "", email: "", name: "", ministryId: null });
export const useAuth = () => useContext(AuthContext);

type Session = NonNullable<Awaited<ReturnType<typeof db.auth.getSession>>["data"]["session"]>;

export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export function Login() {
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { email, password, full_name } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setMessage("");
    const { error } = register
      ? await db.auth.signUp({ email, password, options: { data: { displayName: full_name } } })
      : await db.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setMessage(register ? error.message : "Correo o contraseña incorrectos.");
    // Neon Auth no avisa del cambio de sesión en la misma pestaña: se recarga el panel.
    window.location.reload();
  };

  return (
    <div className="auth">
      <img className="logo logo-auth" src="/logo/ibc.png" alt="Iglesia Bautista Central" width={806} height={284} />
      <p className="eyebrow">Equipo de la iglesia</p>
      <h2 style={{ marginBottom: 20 }}>{register ? "Crear cuenta" : "Ingresar al panel"}</h2>
      {!configured && <p className="note">Falta configurar Neon (archivo .env). Revisa el README.</p>}
      <form className="form" onSubmit={submit}>
        {register && <label className="field">Nombre completo<input name="full_name" required maxLength={100} /></label>}
        <label className="field">Correo<input name="email" type="email" required autoComplete="email" /></label>
        <label className="field">Contraseña<input name="password" type="password" required minLength={8} autoComplete={register ? "new-password" : "current-password"} /></label>
        {message && <p className="note" role="status">{message}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Espera…" : register ? "Crear cuenta" : "Ingresar"}</button>
      </form>
      <div className="actions" style={{ marginTop: 18, justifyContent: "space-between" }}>
        <button className="btn btn-sm" onClick={() => { setRegister(!register); setMessage(""); }}>{register ? "Ya tengo cuenta" : "Solicitar acceso"}</button>
        <Link to="/">Volver al sitio</Link>
      </div>
    </div>
  );
}
