import { useQuery } from "@tanstack/react-query";
import { db, Row } from "@/lib/db";

export const TABLES: Record<string, string> = {
  posts: "Publicación", announcements: "Aviso", events: "Evento", ministries: "Ministerio", tags: "Etiqueta", groups: "Grupo",
  testimonials: "Testimonio", downloads: "Descarga", timeline: "Historia", pages: "Página", site_settings: "Diseño y contenido",
  contacts: "Mensaje", profiles: "Usuario", backup: "Copia de seguridad",
};
export const ACTIONS: Record<string, string> = { INSERT: "Creó", UPDATE: "Modificó", DELETE: "Eliminó", RESTORE: "Restauró" };

export const itemName = (e: Row) => {
  const d = e.new_data ?? e.old_data ?? {};
  return d.title ?? d.name ?? d.label ?? d.full_name ?? d.email ?? d.key ?? "";
};

export function useAudit(limit: number, enabled = true) {
  return useQuery({
    queryKey: ["audit_log", limit],
    enabled,
    queryFn: async () => {
      const { data, error } = await db.from("audit_log").select("*").order("id", { ascending: false }).limit(limit);
      if (error) throw error;
      return data as Row[];
    },
  });
}

export type Account = { id: string; email: string; full_name: string | null; role: string; ministry_id: string | null; created_at: string };

export function useAccounts(enabled = true) {
  return useQuery({
    queryKey: ["accounts"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await db.rpc("admin_accounts");
      if (error) throw error;
      return data as Account[];
    },
  });
}

export type Metrics = {
  views: number; visitors: number; prev_views: number; prev_visitors: number;
  daily: { day: string; views: number; visitors: number }[];
  pages: { name: string; total: number }[];
  devices: { name: string; total: number }[];
  sources: { name: string; total: number }[];
  hours: number[];
};

export function useMetrics(days: number, enabled = true) {
  return useQuery({
    queryKey: ["metrics", days],
    enabled,
    queryFn: async () => {
      const { data, error } = await db.rpc("metrics" as never, { days } as never);
      if (error) throw error;
      return data as unknown as Metrics;
    },
  });
}
