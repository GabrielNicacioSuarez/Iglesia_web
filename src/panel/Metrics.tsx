import { useState } from "react";
import { Download } from "lucide-react";
import { useMetrics } from "./data";
import Bars from "./Chart";
import Select from "./Select";

const RANGES = [
  { value: "7", label: "Últimos 7 días" }, { value: "30", label: "Últimos 30 días" },
  { value: "90", label: "Últimos 3 meses" }, { value: "365", label: "Último año" },
];
const NAMES: Record<string, string> = { "/": "Inicio", "/blog": "Publicaciones", "/eventos": "Eventos", "/ministerios": "Ministerios",
  "/quienes-somos": "Quiénes somos", "/contacto": "Contacto", "/descargas": "Descargas" };

const trend = (now: number, before: number) =>
  !before ? "Sin periodo anterior para comparar" : `${now >= before ? "▲" : "▼"} ${Math.abs(Math.round(((now - before) / before) * 100))}% frente al periodo anterior`;

function Ranking({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="glass">
      <h3>{title}</h3>
      {rows.map((r) => (
        <div key={r.name} className="rank">
          <span>{r.name}</span><b>{r.total}</b>
          <i style={{ width: `${(r.total / max) * 100}%` }} />
        </div>
      ))}
      {!rows.length && <p className="muted">Sin datos todavía.</p>}
    </section>
  );
}

export default function MetricsView() {
  const [days, setDays] = useState("30");
  const { data: m, error, isLoading } = useMetrics(Number(days));

  const report = () => {
    const rows = [["Fecha", "Vistas", "Visitantes"], ...m!.daily.map((d) => [d.day, d.views, d.visitors]),
      [], ["Página", "Vistas"], ...m!.pages.map((p) => [p.name, p.total])];
    // Las celdas que empiezan con = + - @ se neutralizan para que la hoja de cálculo no las ejecute.
    const cell = (v: unknown) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `reporte-visitas-${days}-dias.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="heading">
        <h1>Métricas</h1>
        <div className="actions">
          <Select label="Periodo" value={days} onChange={setDays} options={RANGES} />
          <button className="btn btn-primary" onClick={report} disabled={!m}><Download size={16} /> Descargar reporte</button>
        </div>
      </div>
      {error && <p className="note">No se pudo cargar: {(error as Error).message}</p>}
      {isLoading && <p>Cargando…</p>}
      {m && (
        <>
          <div className="stat-row">
            <div className="glass stat"><strong>{m.views}</strong><span>Vistas de página</span><small>{trend(m.views, m.prev_views)}</small></div>
            <div className="glass stat"><strong>{m.visitors}</strong><span>Visitantes</span><small>{trend(m.visitors, m.prev_visitors)}</small></div>
            <div className="glass stat"><strong>{m.visitors ? (m.views / m.visitors).toFixed(1) : "0"}</strong><span>Páginas por visitante</span></div>
          </div>
          <section className="glass"><h3>Vistas por día</h3>
            <Bars unit="vistas" data={m.daily.map((d) => ({ label: d.day.slice(8) + "/" + d.day.slice(5, 7), value: d.views }))} /></section>
          <section className="glass"><h3>Hora de las visitas (Perú)</h3>
            <Bars unit="vistas" height={120} data={m.hours.map((v, h) => ({ label: `${h}h`, value: v }))} /></section>
          <div className="trio">
            <Ranking title="Páginas más vistas" rows={m.pages.map((p) => ({ ...p, name: NAMES[p.name] ?? p.name }))} />
            <Ranking title="De dónde llegan" rows={m.sources} />
            <Ranking title="Dispositivo" rows={m.devices} />
          </div>
          <p className="muted">Se cuentan desde que se publica esta versión. No se guardan direcciones IP ni datos personales, y las visitas del equipo con sesión iniciada no suman.</p>
        </>
      )}
    </>
  );
}
