import type { Field } from "./fields";

import type { Role } from "./roles";

export type { Role };

export interface Entity {
  table: string;
  title: string;
  one: string;
  nameKey: string;
  order: [string, boolean][];
  fields: Field[];
  defaults?: Record<string, unknown>;
  slugFrom?: string;
  create: Role[];
  edit: Role[];
  remove: Role[];
  workflow?: boolean;
}

const status: Field = { name: "status", label: "Estado", type: "select", options: ["borrador", "revision", "publicado", "oculto"] };
const note: Field = { name: "review_note", label: "Nota de revisión", type: "textarea", help: "Mensaje entre moderación y edición. No se muestra en el sitio." };
const sort: Field = { name: "sort_order", label: "Orden", type: "number", help: "Menor número aparece primero." };
const visible: Field = { name: "visible", label: "Visible en el sitio", type: "boolean" };
const slug: Field = { name: "slug", label: "Dirección web (slug)", help: "Déjalo vacío para generarlo solo." };

const all = (roles: Role[]) => ({ create: roles, edit: roles, remove: roles, workflow: true });
const content = { create: ["admin", "editor"] as Role[], edit: ["admin", "editor", "moderador"] as Role[], remove: ["admin", "editor"] as Role[] };
const adminOnly = { create: ["admin"] as Role[], edit: ["admin"] as Role[], remove: ["admin"] as Role[] };

export const ENTITIES: Record<string, Entity> = {
  publicaciones: {
    table: "posts", title: "Publicaciones", one: "publicación", nameKey: "title", order: [["created_at", false]], slugFrom: "title", ...all(["admin", "moderador", "editor", "lider"]),
    defaults: { status: "borrador", tags: [], featured: false },
    fields: [
      { name: "title", label: "Título", required: true },
      { name: "excerpt", label: "Resumen corto" },
      { name: "content", label: "Contenido", type: "textarea", required: true, help: "Deja una línea en blanco entre párrafos." },
      { name: "image_url", label: "Imagen", type: "image" },
      { name: "ministry_id", label: "Ministerio", type: "ministry" },
      { name: "tags", label: "Etiquetas", type: "tags" },
      { name: "featured", label: "Destacar en la portada", type: "boolean" },
      slug, status, note,
    ],
  },
  avisos: {
    table: "announcements", title: "Avisos", one: "aviso", nameKey: "title", order: [["created_at", false]], ...all(["admin", "moderador", "editor", "secretaria"]),
    defaults: { status: "borrador", pinned: false },
    fields: [
      { name: "title", label: "Título", required: true },
      { name: "body", label: "Detalle", type: "textarea" },
      { name: "link", label: "Enlace (opcional)" },
      { name: "starts_on", label: "Mostrar desde", type: "date" },
      { name: "ends_on", label: "Mostrar hasta", type: "date" },
      { name: "pinned", label: "Fijar como principal", type: "boolean" },
      status, note,
    ],
  },
  eventos: {
    table: "events", title: "Eventos", one: "evento", nameKey: "title", order: [["starts_at", false]], ...all(["admin", "moderador", "editor", "secretaria", "lider"]),
    defaults: { status: "borrador" },
    fields: [
      { name: "title", label: "Título", required: true },
      { name: "starts_at", label: "Fecha y hora", type: "datetime", required: true },
      { name: "location", label: "Lugar" },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "ministry_id", label: "Ministerio", type: "ministry" },
      { name: "image_url", label: "Imagen", type: "image" },
      status, note,
    ],
  },
  descargas: {
    table: "downloads", title: "Descargas", one: "documento", nameKey: "title", order: [["created_at", false]],
    create: ["admin", "editor", "secretaria"], edit: ["admin", "editor", "moderador", "secretaria"], remove: ["admin", "editor", "secretaria"],
    defaults: { type: "boletin", visible: true },
    fields: [
      { name: "title", label: "Título", required: true },
      { name: "type", label: "Categoría", required: true, help: "Por ejemplo: boletin, acta, estudio." },
      { name: "description", label: "Descripción" },
      { name: "file_url", label: "Archivo PDF", type: "file", required: true },
      visible,
    ],
  },
  historia: {
    table: "timeline", title: "Historia", one: "hito", nameKey: "label", order: [["sort_order", true]], ...content,
    defaults: { visible: true, sort_order: 10 },
    fields: [{ name: "label", label: "Año o época", required: true }, { name: "body", label: "Relato", type: "textarea", required: true }, sort, visible],
  },
  paginas: {
    table: "pages", title: "Páginas", one: "página", nameKey: "title", order: [["sort_order", true]], slugFrom: "title", ...content,
    defaults: { visible: true, in_menu: true, sort_order: 10 },
    fields: [
      { name: "title", label: "Título", required: true },
      { name: "content", label: "Contenido", type: "textarea" },
      { name: "image_url", label: "Imagen", type: "image" },
      { name: "in_menu", label: "Mostrar en el menú", type: "boolean" },
      sort, visible, slug,
    ],
  },
  ministerios: {
    table: "ministries", title: "Ministerios", one: "ministerio", nameKey: "name", order: [["sort_order", true]], slugFrom: "name", ...adminOnly,
    defaults: { visible: true, sort_order: 10 },
    fields: [
      { name: "name", label: "Nombre", required: true },
      { name: "description", label: "Descripción corta" },
      { name: "details", label: "Información completa", type: "textarea" },
      { name: "leader", label: "Responsable" },
      { name: "schedule", label: "Horario" },
      { name: "image_url", label: "Imagen", type: "image" },
      sort, visible, slug,
    ],
  },
  grupos: {
    table: "groups", title: "Grupos", one: "grupo", nameKey: "name", order: [["sort_order", true]], ...adminOnly,
    defaults: { visible: true, sort_order: 10 },
    fields: [
      { name: "name", label: "Nombre", required: true },
      { name: "description", label: "Lema o descripción" },
      { name: "schedule", label: "Horario" },
      { name: "image_url", label: "Imagen", type: "image" },
      sort, visible,
    ],
  },
  etiquetas: {
    table: "tags", title: "Etiquetas", one: "etiqueta", nameKey: "name", order: [["name", true]],
    create: ["admin", "editor"], edit: ["admin"], remove: ["admin"],
    fields: [{ name: "name", label: "Nombre", required: true }],
  },
  testimonios: {
    table: "testimonials", title: "Testimonios", one: "testimonio", nameKey: "name", order: [["sort_order", true]],
    create: ["admin", "moderador"], edit: ["admin", "moderador"], remove: ["admin", "moderador"],
    defaults: { active: true, sort_order: 10 },
    fields: [
      { name: "name", label: "Nombre", required: true },
      { name: "content", label: "Testimonio", type: "textarea", required: true },
      { name: "image_url", label: "Foto", type: "image" },
      sort,
      { name: "active", label: "Visible en el sitio", type: "boolean" },
    ],
  },
};
