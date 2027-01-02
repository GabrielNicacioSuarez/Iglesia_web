// Recibe un archivo, comprueba que sea lo que dice ser y lo guarda en el bucket "archivos".
// Permiso, límites y registro: función register_upload de la base, con la sesión del usuario.
import { createHash, createHmac, randomUUID } from "node:crypto";

export const MAX = 10 * 1024 * 1024;
const env = process.env;
const ORIGINS = (env.ALLOWED_ORIGINS ?? "https://iglesia-ibc.onrender.com,http://localhost:8080").split(",");

const at = (b, i, s) => b.toString("latin1", i, i + s.length) === s;

// Ancho y alto leídos de la cabecera de la imagen.
function size(b, type) {
  if (type === "image/png") return at(b, 12, "IHDR") && [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (type === "image/gif") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (type === "image/webp") {
    if (at(b, 12, "VP8X")) return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (at(b, 12, "VP8L")) { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
    return at(b, 12, "VP8 ") && [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return false;
}

/** Devuelve el tipo real y la extensión, o un error. No se confía en lo que dice el navegador. */
export function inspect(b) {
  if (!b.length || b.length > MAX) return { error: "El archivo debe pesar como máximo 10 MB" };
  const type = at(b, 0, "\x89PNG\r\n\x1a\n") ? "image/png"
    : at(b, 0, "\xff\xd8\xff") ? "image/jpeg"
    : at(b, 0, "GIF87a") || at(b, 0, "GIF89a") ? "image/gif"
    : at(b, 0, "RIFF") && at(b, 8, "WEBP") ? "image/webp"
    : at(b, 0, "%PDF-") ? "application/pdf" : null;
  if (!type) return { error: "Solo se aceptan imágenes (PNG, JPG, WebP, GIF) o PDF" };
  if (type === "application/pdf") {
    const text = b.toString("latin1");
    if (!text.slice(-2048).includes("%%EOF")) return { error: "El PDF está incompleto o dañado" };
    // Filtro básico de contenido activo; no reemplaza a un antivirus.
    if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA)(?![A-Za-z])/.test(text))
      return { error: "El PDF tiene contenido activo o adjuntos. Guárdalo de nuevo con «Imprimir como PDF»" };
    return { type, ext: "pdf" };
  }
  let dim = false;
  try { dim = size(b, type); } catch { /* cabecera cortada */ }
  if (!dim || !dim[0] || !dim[1]) return { error: "La imagen está dañada" };
  if (dim[0] > 10000 || dim[1] > 10000 || dim[0] * dim[1] > 40e6) return { error: "La imagen es demasiado grande (máximo 40 megapíxeles)" };
  return { type, ext: type === "image/jpeg" ? "jpg" : type.slice(6) };
}

const hex = (s) => createHash("sha256").update(s).digest("hex");
const hmac = (k, s) => createHmac("sha256", k).update(s).digest();

async function store(key, type, body) {
  const url = new URL(`${env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "")}/archivos/${key}`);
  const date = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const scope = `${day}/${env.AWS_REGION}/s3/aws4_request`;
  const signed = "content-type;host";
  const query = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${env.AWS_ACCESS_KEY_ID}/${scope}`],
    ["X-Amz-Date", date],
    ["X-Amz-Expires", "60"],
    ["X-Amz-SignedHeaders", signed],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const request = ["PUT", url.pathname, query, `content-type:${type}\nhost:${url.host}\n`, signed, "UNSIGNED-PAYLOAD"].join("\n");
  const signingKey = [day, env.AWS_REGION, "s3", "aws4_request"].reduce(hmac, `AWS4${env.AWS_SECRET_ACCESS_KEY}`);
  const signature = hmac(signingKey, ["AWS4-HMAC-SHA256", date, scope, hex(request)].join("\n")).toString("hex");
  const put = await fetch(`${url.href}?${query}&X-Amz-Signature=${signature}`, { method: "PUT", headers: { "content-type": type }, body });
  if (!put.ok) throw new Error(`almacenamiento ${put.status}`);
  return url.href;
}

async function read(request) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request.body ?? []) {
    total += chunk.length;
    if (total > MAX) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export default {
  async fetch(request) {
    const origin = request.headers.get("origin");
    const cors = {
      vary: "origin",
      ...(ORIGINS.includes(origin) && {
        "access-control-allow-origin": origin,
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-methods": "POST, OPTIONS",
      }),
    };
    const reply = (status, body) => Response.json(body, { status, headers: cors });
    if (origin && !ORIGINS.includes(origin)) return reply(403, { error: "Origen no permitido" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply(405, { error: "Método no permitido" });
    const authorization = request.headers.get("authorization");
    if (!authorization) return reply(401, { error: "Inicia sesión" });
    try {
      if (!env.NEON_DATA_API_URL || !env.AWS_ENDPOINT_URL_S3 || !env.AWS_SECRET_ACCESS_KEY) throw new Error("faltan variables");
      const rpc = (name, body) => fetch(`${env.NEON_DATA_API_URL.replace(/\/$/, "")}/rpc/${name}`, {
        method: "POST", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify(body),
      });
      // Primero el permiso, para no leer archivos de desconocidos.
      const check = await rpc("can_upload", {});
      if (!check.ok || (await check.json()) !== true) return reply(403, { error: "No tienes permiso para subir archivos" });
      const body = await read(request);
      if (!body) return reply(413, { error: "El archivo debe pesar como máximo 10 MB" });
      const file = inspect(body);
      if (file.error) return reply(400, { error: file.error });
      const key = `${new Date().getFullYear()}/${randomUUID()}.${file.ext}`;
      const registered = await rpc("register_upload", { p_key: key, p_type: file.type, p_size: body.length });
      if (!registered.ok) {
        const e = await registered.json().catch(() => ({}));
        return reply(429, { error: e.code === "P0001" ? e.message : "No se pudo registrar el archivo" });
      }
      return reply(200, { url: await store(key, file.type, body) });
    } catch (e) {
      console.error("subida:", e.message);
      return reply(500, { error: "No se pudo guardar el archivo. Inténtalo de nuevo." });
    }
  },
};
