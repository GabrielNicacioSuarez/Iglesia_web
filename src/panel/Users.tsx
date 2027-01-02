import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { db, useRows } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { useAuth } from "./auth";
import { Account, useAccounts } from "./data";
import { ROLES, Role } from "./roles";
import { cuando, hace } from "./time";
import Select from "./Select";

const options = (Object.keys(ROLES) as Role[]).map((value) => ({ value, ...ROLES[value] }));

function useSetRole() {
  const qc = useQueryClient();
  return async (id: string, role: string, ministry: string | null) => {
    const { error } = await db.rpc("set_role" as never, { target: id, new_role: role, ministry } as never);
    if (error) toast.error(errorText(error));
    else toast.success("Cuenta actualizada");
    qc.invalidateQueries({ queryKey: ["accounts"] });
    qc.invalidateQueries({ queryKey: ["audit_log"] });
  };
}

function useMinistryOptions() {
  const { data = [] } = useRows("ministries", [["sort_order", true]]);
  return [{ value: "", label: "Elige un ministerio" }, ...data.map((m) => ({ value: m.id as string, label: m.name as string }))];
}

function Request({ a }: { a: Account }) {
  const setRole = useSetRole();
  const ministries = useMinistryOptions();
  const [role, setR] = useState<string>("editor");
  const [ministry, setMinistry] = useState("");
  return (
    <article className="glass request">
      <span className="avatar">{(a.full_name || a.email)[0].toUpperCase()}</span>
      <div>
        <strong>{a.full_name || "Sin nombre"}</strong>
        <small>{a.email}</small>
        <small>Se registró {hace(a.created_at)} · {cuando(a.created_at)}</small>
      </div>
      <div className="actions">
        <Select label="Rol que tendrá" value={role} onChange={setR} options={options.filter((o) => !["pendiente", "rechazado"].includes(o.value))} />
        {role === "lider" && <Select label="Ministerio" value={ministry} onChange={setMinistry} options={ministries} />}
        <button className="btn btn-primary btn-sm" disabled={role === "lider" && !ministry} onClick={() => setRole(a.id, role, ministry || null)}><Check size={15} /> Aprobar</button>
        <button className="btn btn-danger btn-sm" onClick={() => confirm(`¿Rechazar la solicitud de ${a.email}?`) && setRole(a.id, "rechazado", null)}><X size={15} /> Rechazar</button>
      </div>
    </article>
  );
}

export default function Users() {
  const { userId } = useAuth();
  const { data = [], isLoading, error } = useAccounts();
  const setRole = useSetRole();
  const ministries = useMinistryOptions();
  const pending = data.filter((a) => a.role === "pendiente");
  const team = data.filter((a) => a.role !== "pendiente");

  return (
    <>
      <h1>Usuarios</h1>
      <h3 className="section-title">Solicitudes de acceso <span className="count">{pending.length}</span></h3>
      {error && <p className="note">{errorText(error, "No se pudo cargar")}</p>}
      {!pending.length && <p className="empty">{isLoading ? "Cargando…" : "No hay solicitudes por revisar."}</p>}
      {pending.map((a) => <Request key={a.id} a={a} />)}

      <h3 className="section-title">Equipo</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Persona</th><th>Registro</th><th>Rol</th></tr></thead>
          <tbody>
            {team.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.full_name || "Sin nombre"}</strong><br /><small>{u.email}</small></td>
                <td>{cuando(u.created_at)}</td>
                <td>
                  <div className="actions">
                    <Select label={`Rol de ${u.email}`} value={u.role} disabled={u.id === userId} options={options}
                      onChange={(r) => setRole(u.id, r, u.ministry_id)} />
                    {u.role === "lider" && <Select label="Ministerio" value={u.ministry_id ?? ""} options={ministries}
                      onChange={(m) => setRole(u.id, "lider", m || null)} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="section-title">Qué puede hacer cada rol</h3>
      <div className="trio">
        {options.map((o) => <div key={o.value} className="glass"><strong>{o.label}</strong><p className="muted">{o.hint}</p></div>)}
      </div>
    </>
  );
}
