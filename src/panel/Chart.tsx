/** Barras de una sola serie. Cada barra muestra su valor al pasar el cursor o enfocarla. */
export default function Bars({ data, unit, height = 180 }: { data: { label: string; value: number }[]; unit: string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.max(1, Math.ceil(data.length / 7));
  return (
    <div className="chart">
      <small className="muted">Máximo: {max} {unit}</small>
      <div className="bars" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="bar" role="img" tabIndex={0} aria-label={`${d.label}: ${d.value} ${unit}`}>
            <i style={{ height: `${(d.value / max) * 100}%` }} />
            <span className="tip">{d.label}<b>{d.value} {unit}</b></span>
          </div>
        ))}
      </div>
      <div className="axis">
        {data.map((d, i) => <span key={i}>{i % step === 0 ? d.label : ""}</span>)}
      </div>
    </div>
  );
}
