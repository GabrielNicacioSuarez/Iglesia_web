import { z } from "zod";

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Escribe tu nombre").max(100, "El nombre es muy largo"),
  email: z.string().trim().email("Correo no válido").max(255),
  message: z.string().trim().min(1, "Escribe tu mensaje").max(2000, "El mensaje es muy largo"),
});

/** Archivos e imágenes: solo los del sitio (/...) o los subidos al almacenamiento de Neon. */
export const isOwnFile = (u: string) =>
  /^\/[^/\\]/.test(u) || /^https:\/\/[a-z0-9.-]+\.neon\.tech\/archivos\//i.test(u);

/** Enlaces escritos en el panel: https, http, correo, teléfono o ruta del sitio. */
export const isLink = (u: string) => /^(https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d ()-]+|\/(?![/\\])\S*)$/i.test(u);

type FieldLike = { name: string; label: string; type?: string; required?: boolean };

/** Primer problema de un formulario del panel, o null si está bien. */
export function formError(fields: FieldLike[], values: Record<string, unknown>) {
  for (const f of fields) {
    const v = values[f.name];
    if (f.required && (v === undefined || v === null || String(v).trim() === "")) return `Falta completar: ${f.label}`;
    if (typeof v !== "string" || !v) continue;
    const max = f.type === "textarea" ? 20000 : 500;
    if (v.length > max) return `${f.label}: máximo ${max} caracteres`;
    if ((f.type === "image" || f.type === "file") && !isOwnFile(v)) return `${f.label}: sube el archivo desde el panel`;
    if (["link", "url", "facebook", "instagram", "youtube", "x"].includes(f.name) && !isLink(v))
      return `${f.label}: el enlace debe empezar con https://`;
  }
  if (values.starts_on && values.ends_on && String(values.ends_on) < String(values.starts_on))
    return "«Mostrar hasta» no puede ser antes de «Mostrar desde»";
  return null;
}
