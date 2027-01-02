import { ENTITIES } from "@/panel/entities";
import { ROLES, TEAM, WRITERS } from "@/panel/roles";

// El panel debe ofrecer lo mismo que permite la base (docs/PERMISOS.md).
describe("permisos que muestra el panel", () => {
  const all = Object.values(ENTITIES);
  it("el pastor, las cuentas pendientes y las rechazadas no escriben", () => {
    for (const e of all) for (const role of ["pastor", "pendiente", "rechazado"] as const)
      expect([...e.create, ...e.edit, ...e.remove]).not.toContain(role);
  });
  it("el líder solo publica y crea eventos", () => {
    expect(all.filter((e) => e.create.includes("lider")).map((e) => e.table).sort()).toEqual(["events", "posts"]);
  });
  it("moderación no edita páginas, historia ni descargas", () => {
    for (const key of ["paginas", "historia", "descargas"]) expect(ENTITIES[key].edit).not.toContain("moderador");
  });
  it("los roles que necesitan aprobación son del equipo", () => {
    for (const role of WRITERS) expect(TEAM).toContain(role);
    for (const role of TEAM) expect(ROLES[role]).toBeDefined();
  });
});
