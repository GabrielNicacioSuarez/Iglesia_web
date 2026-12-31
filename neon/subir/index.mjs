// Entrega una URL firmada para subir un archivo al bucket "archivos".
// Solo admin, moderador o editor: el rol se consulta a la Data API con el token del usuario.
import { createHash, createHmac, randomUUID } from "node:crypto";

const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const env = process.env;
const hex = (s) => createHash("sha256").update(s).digest("hex");
const hmac = (k, s) => createHmac("sha256", k).update(s).digest();
const reply = (status, body) => Response.json(body, { status, headers: CORS });

function presign(key, type, size) {
  const url = new URL(`${env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "")}/archivos/${key}`);
  const date = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const scope = `${day}/${env.AWS_REGION}/s3/aws4_request`;
  const signed = "content-length;content-type;host";
  const query = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${env.AWS_ACCESS_KEY_ID}/${scope}`],
    ["X-Amz-Date", date],
    ["X-Amz-Expires", "300"],
    ["X-Amz-SignedHeaders", signed],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const request = ["PUT", url.pathname, query,
    `content-length:${size}\ncontent-type:${type}\nhost:${url.host}\n`, signed, "UNSIGNED-PAYLOAD"].join("\n");
  const signingKey = [day, env.AWS_REGION, "s3", "aws4_request"].reduce(hmac, `AWS4${env.AWS_SECRET_ACCESS_KEY}`);
  const signature = hmac(signingKey, ["AWS4-HMAC-SHA256", date, scope, hex(request)].join("\n")).toString("hex");
  return { upload: `${url.href}?${query}&X-Amz-Signature=${signature}`, url: url.href };
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "POST") return reply(405, { error: "Método no permitido" });
    const authorization = request.headers.get("authorization");
    if (!authorization) return reply(401, { error: "Inicia sesión" });
    const check = await fetch(`${env.NEON_DATA_API_URL.replace(/\/$/, "")}/rpc/my_role`, {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: "{}",
    });
    const role = check.ok ? await check.json() : null;
    if (!["admin", "moderador", "editor"].includes(role)) return reply(403, { error: "No tienes permiso para subir archivos" });
    const { type, size } = await request.json().catch(() => ({}));
    const ext = TYPES[type];
    if (!ext || !Number.isInteger(size) || size < 1 || size > 10 * 1024 * 1024)
      return reply(400, { error: "Solo imágenes o PDF de hasta 10 MB" });
    return reply(200, presign(`${new Date().getFullYear()}/${randomUUID()}.${ext}`, type, size));
  },
};
