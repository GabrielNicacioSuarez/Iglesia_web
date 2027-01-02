/**
 * Mensaje para mostrar a la persona. Solo pasan los textos que la propia base escribe
 * para el usuario (P0001); lo demás se resume para no revelar detalles internos.
 */
export function errorText(error: unknown, fallback = "No se pudo completar la acción. Inténtalo de nuevo.") {
  const e = (error ?? {}) as { code?: string; message?: string };
  if (e.code === "P0001" && e.message) return e.message;
  if (e.code === "42501") return "No tienes permiso para esta acción.";
  if (e.code === "23505") return "Ya existe un registro con ese nombre o dirección.";
  if (e.code === "23514") return "Algún dato no es válido. Revisa enlaces y campos.";
  if (e.code === "PGRST301" || /jwt/i.test(e.message ?? "")) return "Tu sesión terminó. Vuelve a ingresar.";
  const ref = Date.now().toString(36).slice(-6).toUpperCase();
  console.error(`[${ref}]`, e.code ?? "", e.message ?? error);
  return `${fallback} (ref. ${ref})`;
}
