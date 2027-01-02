import { useState } from "react";
import { toast } from "sonner";
import { db, Row, uploadUrl, useRows } from "@/lib/db";
import { SECTIONS } from "@/lib/settings";
import Select from "./Select";

export type FieldType = "text" | "textarea" | "number" | "boolean" | "date" | "datetime" | "color" | "image" | "file"
  | "select" | "ministry" | "tags" | "list" | "sections";

export interface Field {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: string[];
  help?: string;
}

// El valor de un campo cambia según su tipo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Value = any;

/** Las fotos se achican y pasan a WebP antes de subir: pesan menos y pierden la ubicación (EXIF). */
async function optimize(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1920 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.82));
    return out?.type === "image/webp" ? out : file;
  } catch {
    return file; // el servidor igual lo revisa
  }
}

async function upload(file: File) {
  const { data } = await db.auth.getSession();
  if (!data.session) throw new Error("Tu sesión terminó, vuelve a ingresar");
  const body = await optimize(file);
  if (body.size > 10 * 1024 * 1024) throw new Error("El archivo supera los 10 MB");
  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: { authorization: `Bearer ${data.session.access_token}`, "content-type": body.type },
    body,
  });
  const out = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !out.url) throw new Error(out.error ?? "el servidor no respondió bien");
  return out.url;
}

function FileInput({ value, onChange, image }: { value: string; onChange: (v: string) => void; image: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      {image && value && <img className="thumb" src={value} alt="Vista previa" />}
      <input type="text" value={value ?? ""} aria-label={image ? "Dirección de la imagen" : "Dirección del archivo"}
        placeholder={image ? "Sube una imagen (máx. 10 MB)" : "Sube un PDF (máx. 10 MB)"}
        onChange={(e) => onChange(e.target.value)} />
      <input type="file" aria-label={image ? "Elegir imagen" : "Elegir PDF"} accept={image ? "image/png,image/jpeg,image/webp,image/gif" : "application/pdf"} disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 40 * 1024 * 1024) return toast.error("El archivo es demasiado pesado");
          setBusy(true);
          try { onChange(await upload(file)); toast.success("Archivo subido"); }
          catch (err) { toast.error("No se pudo subir: " + (err as Error).message); }
          setBusy(false);
        }} />
      {busy && <small>Subiendo…</small>}
    </>
  );
}

function MinistrySelect({ value, onChange }: { value: string; onChange: (v: string | null) => void }) {
  const { data = [] } = useRows("ministries", [["sort_order", true]]);
  return (
    <Select label="Ministerio" value={value ?? ""} onChange={(v) => onChange(v || null)}
      options={[{ value: "", label: "General (sin ministerio)" }, ...data.map((m) => ({ value: m.id, label: m.name }))]} />
  );
}

function TagPicker({ value = [], onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data = [] } = useRows("tags", [["name", true]]);
  if (!data.length) return <small>Todavía no hay etiquetas. Créalas en la sección «Etiquetas».</small>;
  return (
    <div className="actions">
      {data.map((t) => (
        <label key={t.id} className="check">
          <input type="checkbox" checked={value.includes(t.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, t.id] : value.filter((x) => x !== t.id))} />
          {t.name}
        </label>
      ))}
    </div>
  );
}

const move = <T,>(list: T[], i: number, d: number) => {
  const next = [...list];
  const j = i + d;
  if (j < 0 || j >= next.length) return list;
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

function Sections({ value, onChange }: { value: Row[]; onChange: (v: Row[]) => void }) {
  return (
    <ol>
      {value.map((s, i) => (
        <li key={s.key} className="actions" style={{ padding: "4px 0" }}>
          <button type="button" className="btn btn-sm" onClick={() => onChange(move(value, i, -1))} aria-label="Subir">↑</button>
          <button type="button" className="btn btn-sm" onClick={() => onChange(move(value, i, 1))} aria-label="Bajar">↓</button>
          <label className="check">
            <input type="checkbox" checked={s.visible}
              onChange={(e) => onChange(value.map((x) => (x.key === s.key ? { ...x, visible: e.target.checked } : x)))} />
            {SECTIONS[s.key] ?? s.key}
          </label>
        </li>
      ))}
    </ol>
  );
}

function List({ value = [], onChange }: { value: Row[]; onChange: (v: Row[]) => void }) {
  const set = (i: number, k: string, v: string) => onChange(value.map((x, n) => (n === i ? { ...x, [k]: v } : x)));
  return (
    <>
      {value.map((it, i) => (
        <div key={i} className="actions" style={{ flexWrap: "nowrap", alignItems: "start" }}>
          <input aria-label="Título" placeholder="Título" value={it.title} onChange={(e) => set(i, "title", e.target.value)} style={{ maxWidth: 220 }} />
          <input aria-label="Texto" placeholder="Texto" value={it.text} onChange={(e) => set(i, "text", e.target.value)} />
          <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange(value.filter((_, n) => n !== i))} aria-label="Quitar">×</button>
        </div>
      ))}
      <button type="button" className="btn btn-sm" onClick={() => onChange([...value, { title: "", text: "" }])}>+ Agregar</button>
    </>
  );
}

export function FieldInput({ field, value, onChange }: { field: Field; value: Value; onChange: (v: Value) => void }) {
  const t = field.type ?? "text";
  const control = () => {
    switch (t) {
      case "textarea": return <textarea rows={field.name === "content" ? 12 : 4} value={value ?? ""} required={field.required} onChange={(e) => onChange(e.target.value)} />;
      case "boolean": return <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
      case "number": return <input type="number" value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />;
      case "color": return <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />;
      case "date": return <input type="date" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />;
      case "datetime": {
        const local = value ? new Date(new Date(value).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
        return <input type="datetime-local" value={local} required={field.required} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} />;
      }
      case "select": return <Select label={field.label} value={value ?? ""} onChange={onChange}
        options={field.options!.map((o) => ({ value: o, label: o.charAt(0).toUpperCase() + o.slice(1) }))} />;
      case "ministry": return <MinistrySelect value={value} onChange={onChange} />;
      case "tags": return <TagPicker value={value} onChange={onChange} />;
      case "image": return <FileInput value={value} onChange={onChange} image />;
      case "file": return <FileInput value={value} onChange={onChange} image={false} />;
      case "list": return <List value={value} onChange={onChange} />;
      case "sections": return <Sections value={value} onChange={onChange} />;
      default: return <input type="text" value={value ?? ""} required={field.required} onChange={(e) => onChange(e.target.value)} />;
    }
  };
  // Los grupos de controles no pueden ir dentro de un <label>.
  const Wrap = ["tags", "list", "sections", "image", "file", "select", "ministry"].includes(t) ? ("div" as const) : ("label" as const);
  return (
    <Wrap className="field">
      {field.label}{field.required && " *"}
      {control()}
      {field.help && <small>{field.help}</small>}
    </Wrap>
  );
}
