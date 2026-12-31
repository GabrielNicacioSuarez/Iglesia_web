export type Role = "admin" | "pastor" | "moderador" | "editor" | "secretaria" | "lider" | "pendiente" | "rechazado";

export const ROLES: Record<Role, { label: string; hint: string }> = {
  admin: { label: "Administrador", hint: "Todo: contenido, usuarios, diseño y deshacer" },
  pastor: { label: "Pastor", hint: "Ve todo (mensajes, métricas, historial) sin modificar" },
  moderador: { label: "Moderador", hint: "Aprueba publicaciones y supervisa" },
  editor: { label: "Editor", hint: "Publicaciones, avisos, eventos y diseño" },
  secretaria: { label: "Secretaría", hint: "Avisos, eventos, descargas y mensajes" },
  lider: { label: "Líder de ministerio", hint: "Publicaciones y eventos de su ministerio" },
  pendiente: { label: "Pendiente", hint: "Espera aprobación, sin acceso" },
  rechazado: { label: "Sin acceso", hint: "Solicitud rechazada o cuenta desactivada" },
};

/** Quienes escriben pero necesitan que moderación apruebe. */
export const WRITERS: Role[] = ["editor", "secretaria", "lider"];
export const TEAM: Role[] = ["admin", "pastor", "moderador", "editor", "secretaria", "lider"];
