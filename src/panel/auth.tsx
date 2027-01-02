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
    // Si el servidor no responde se muestra el ingreso en vez de quedar cargando.
    db.auth.getSession().then(({ data }) => setSession(data.session), () => setSession(null));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export function Login() {
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(""); // correo que falta confirmar

  const sendCode = async (email: string) => {
    const { error } = await db.auth.resend({ type: "signup", email });
    setMessage(error ? "No se pudo enviar el código. Espera un minuto y vuelve a pedirlo." : "Te enviamos un código. Revisa también la carpeta de spam.");
  };

  const verify = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("code")).trim();
    setBusy(true);
    const { data, error } = await db.auth.verifyOtp({ email: pending, token, type: "signup" });
    setBusy(false);
    if (error) return setMessage("Código incorrecto o vencido. Puedes pedir otro.");
    if (data.session) return window.location.reload();
    setPending("");
    setRegister(false);
    setMessage("Correo confirmado. Ya puedes ingresar.");
  };

  // Recuperar contraseña: "correo" pide el código; con un correo guardado se escribe la clave nueva.
  const [reset, setReset] = useState<string | null>(null);

  const recover = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { email, code, password } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const auth = db.auth.getBetterAuthInstance();
    setBusy(true);
    setMessage("");
    if (!reset) {
      const { error } = await auth.forgetPassword.emailOtp({ email });
      setBusy(false);
      if (error) return setMessage("No se pudo enviar el código. Espera un minuto e inténtalo de nuevo.");
      setReset(email);
      return setMessage("Si el correo tiene una cuenta, te llegará un código. Revisa también spam.");
    }
    const { error } = await auth.emailOtp.resetPassword({ email: reset, otp: code.trim(), password });
    setBusy(false);
    if (error) return setMessage("No se pudo cambiar. Revisa el código (vence en 5 minutos) y usa al menos 12 caracteres.");
    setReset(null);
    setMessage("Contraseña cambiada. Ya puedes ingresar.");
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { email, password, full_name } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setMessage("");
    let error;
    try {
      ({ error } = register
        ? await db.auth.signUp({ email, password, options: { data: { displayName: full_name } } })
        : await db.auth.signInWithPassword({ email, password }));
    } catch {
      return setMessage("No hay conexión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
    // Con la verificación activada, crear la cuenta no inicia sesión hasta confirmar el correo.
    if (register && (error as { code?: string } | null)?.code === "session_not_found") {
      setPending(email);
      return setMessage("Te enviamos un código. Revisa también la carpeta de spam.");
    }
    if ((error as { code?: string } | null)?.code === "email_not_confirmed") {
      setPending(email);
      return sendCode(email);
    }
    if (error) return setMessage(register ? "No se pudo crear la cuenta. Revisa los datos o intenta ingresar." : "Correo o contraseña incorrectos.");
    // Neon Auth no avisa del cambio de sesión en la misma pestaña: se recarga el panel.
    window.location.reload();
  };

  const logo = <img className="logo logo-auth" src="/logo/ibc.png" alt="Iglesia Bautista Central" width={806} height={284} />;

  if (pending) return (
    <div className="auth">
      {logo}
      <p className="eyebrow">Confirma tu correo</p>
      <h2 style={{ marginBottom: 12 }}>Escribe el código</h2>
      <p style={{ marginBottom: 20 }}>Lo enviamos a <strong>{pending}</strong>. Vence en 5 minutos.</p>
      <form className="form" onSubmit={verify}>
        <label className="field">Código<input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus /></label>
        {message && <p className="note" role="status">{message}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Espera…" : "Confirmar"}</button>
      </form>
      <div className="actions" style={{ marginTop: 18, justifyContent: "space-between" }}>
        <button className="btn btn-sm" onClick={() => sendCode(pending)}>Enviar otro código</button>
        <button className="btn btn-sm" onClick={() => { setPending(""); setMessage(""); }}>Volver</button>
      </div>
    </div>
  );

  if (reset !== null) return (
    <div className="auth">
      {logo}
      <p className="eyebrow">Recuperar acceso</p>
      <h2 style={{ marginBottom: 20 }}>{reset ? "Nueva contraseña" : "¿Olvidaste tu contraseña?"}</h2>
      <form key={reset ? "clave" : "correo"} className="form" onSubmit={recover}>
        {reset ? <>
          <label className="field">Código<input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={10} autoFocus /></label>
          <label className="field">Contraseña nueva (12 caracteres o más)<input name="password" type="password" required minLength={12} autoComplete="new-password" /></label>
        </> : <label className="field">Correo<input name="email" type="email" required autoComplete="email" autoFocus /></label>}
        {message && <p className="note" role="status">{message}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Espera…" : reset ? "Cambiar contraseña" : "Enviar código"}</button>
      </form>
      <div className="actions" style={{ marginTop: 18 }}>
        <button className="btn btn-sm" onClick={() => { setReset(null); setMessage(""); }}>Volver</button>
      </div>
    </div>
  );

  return (
    <div className="auth">
      {logo}
      <p className="eyebrow">Equipo de la iglesia</p>
      <h2 style={{ marginBottom: 20 }}>{register ? "Crear cuenta" : "Ingresar al panel"}</h2>
      {!configured && <p className="note">Falta configurar Neon (archivo .env). Revisa el README.</p>}
      <form className="form" onSubmit={submit}>
        {register && <label className="field">Nombre completo<input name="full_name" required maxLength={100} /></label>}
        <label className="field">Correo<input name="email" type="email" required autoComplete="email" /></label>
        <label className="field">{register ? "Contraseña (12 caracteres o más)" : "Contraseña"}<input name="password" type="password" required minLength={register ? 12 : 8} autoComplete={register ? "new-password" : "current-password"} /></label>
        {message && <p className="note" role="status">{message}</p>}
        {register && <label className="check"><input type="checkbox" required /><span>Acepto el <a href="/privacidad" target="_blank" rel="noreferrer">aviso de privacidad</a>.</span></label>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Espera…" : register ? "Crear cuenta" : "Ingresar"}</button>
      </form>
      {!register && <p style={{ marginTop: 14 }}><button type="button" className="link" onClick={() => { setReset(""); setMessage(""); }}>¿Olvidaste tu contraseña?</button></p>}
      <div className="actions" style={{ marginTop: 18, justifyContent: "space-between" }}>
        <button className="btn btn-sm" onClick={() => { setRegister(!register); setMessage(""); }}>{register ? "Ya tengo cuenta" : "Solicitar acceso"}</button>
        <Link to="/">Volver al sitio</Link>
      </div>
    </div>
  );
}
