import { createClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key);

// Sin .env el sitio igual se muestra con los textos por defecto.
export const db = createClient(url || "http://localhost:54321", key || "sin-configurar");

export type Row = Record<string, any>;

export function useRows(table: string, order: [string, boolean][] = [["created_at", false]]) {
  return useQuery({
    queryKey: [table, order],
    queryFn: async () => {
      let q = db.from(table).select("*");
      for (const [col, asc] of order) q = q.order(col, { ascending: asc });
      const { data, error } = await q;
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
