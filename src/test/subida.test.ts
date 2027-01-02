// @vitest-environment node
/// <reference types="node" />
import { inspect, MAX } from "../../neon/subirsegura/index.mjs";
import handler from "../../neon/subirsegura/index.mjs";

const png = (w: number, h: number) => {
  const b = Buffer.alloc(33);
  b.write("\x89PNG\r\n\x1a\n", 0, "latin1");
  b.write("IHDR", 12);
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};

describe("validación de archivos", () => {
  it("reconoce el tipo por el contenido", () => {
    expect(inspect(png(100, 100))).toEqual({ type: "image/png", ext: "png" });
    expect(inspect(Buffer.from("%PDF-1.7\nhola\n%%EOF"))).toEqual({ type: "application/pdf", ext: "pdf" });
  });
  it("rechaza lo que solo dice ser imagen", () => {
    for (const s of ["<svg onload=alert(1)>", "<html>", "MZ ejecutable", "PK\x03\x04"])
      expect(inspect(Buffer.from(s))).toHaveProperty("error");
  });
  it("rechaza PDF con código, cortado, imágenes enormes y archivos pesados", () => {
    expect(inspect(Buffer.from("%PDF-1.7\n/JavaScript (x)\n%%EOF"))).toHaveProperty("error");
    expect(inspect(Buffer.from("%PDF-1.7\nsin final"))).toHaveProperty("error");
    expect(inspect(png(20000, 20000))).toHaveProperty("error");
    expect(inspect(Buffer.alloc(MAX + 1))).toHaveProperty("error");
    expect(inspect(Buffer.from("\xff\xd8\xff", "latin1"))).toHaveProperty("error");
  });
});

describe("servicio de subida", () => {
  const call = (headers: Record<string, string>, method = "POST") =>
    handler.fetch(new Request("https://funcion.test/", { method, headers }));
  it("no da permisos CORS a otros sitios", async () => {
    const res = await call({ origin: "https://otro.test" }, "OPTIONS");
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("responde al sitio oficial y exige sesión", async () => {
    const origin = "https://iglesia-ibc.onrender.com";
    expect((await call({ origin }, "OPTIONS")).headers.get("access-control-allow-origin")).toBe(origin);
    expect((await call({ origin })).status).toBe(401);
  });
});
