import { createClient } from "@neon/neon-js/supabase";
import { useQuery } from "@tanstack/react-query";

const authUrl = import.meta.env.VITE_NEON_AUTH_URL;
const dataUrl = import.meta.env.VITE_NEON_DATA_API_URL;
export const uploadUrl: string = import.meta.env.VITE_UPLOAD_URL ?? "";
export const configured = Boolean(authUrl && dataUrl);

// Sin .env el sitio igual se muestra con los textos por defecto.
// allowAnonymous: los visitantes leen el contenido público sin iniciar sesión.
export const db = createClient({
  auth: { url: authUrl || "http://localhost:54321/auth", allowAnonymous: true },
  dataApi: { url: dataUrl || "http://localhost:54321/rest/v1" },
});

// Filas de la base: cada tabla tiene sus columnas (ver neon/schema.sql).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

type RowsOptions = { limit?: number; eq?: [string, string | boolean] };

/** Lee una tabla. El tope evita descargar miles de filas de una vez. */
export function useRows(table: string, order: [string, boolean][] = [["created_at", false]], { limit = 200, eq }: RowsOptions = {}) {
  return useQuery({
    queryKey: [table, order, limit, eq ?? null],
    placeholderData: (prev: Row[] | undefined) => prev,
    queryFn: async () => {
      let q = db.from(table).select("*");
      if (eq) q = q.eq(eq[0], eq[1] as never);
      for (const [col, asc] of order) q = q.order(col, { ascending: asc });
      const { data, error } = await q.limit(limit);
      if (error) throw error;
      return data as Row[];
    },
  });
}

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Evita enlaces tipo javascript: escritos desde el panel. */
export const safeUrl = (u?: string) => (u && /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i.test(u.trim()) ? u.trim() : undefined);

export const fecha = (s: string, time = false) =>
  new Date(s.length === 10 ? s + "T12:00:00" : s).toLocaleDateString("es-PE", {
    day: "numeric", month: "long", year: "numeric",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
