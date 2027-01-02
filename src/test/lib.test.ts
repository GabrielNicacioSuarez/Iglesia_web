import { safeUrl, slugify } from "@/lib/db";
import { errorText } from "@/lib/errors";
import { contactSchema, formError, isLink, isOwnFile } from "@/lib/validate";

describe("enlaces y textos", () => {
  it("solo deja pasar direcciones seguras", () => {
    for (const u of ["https://a.pe/x", "/ministerios", "mailto:a@b.pe", "tel:+51 999"]) expect(safeUrl(u)).toBeDefined();
    for (const u of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "//otro.test", ""]) expect(safeUrl(u)).toBeUndefined();
    expect(isLink("/\\otro.test")).toBe(false);
  });
  it("genera direcciones sin tildes", () => expect(slugify("¡Unión Juvenil 2027!")).toBe("union-juvenil-2027"));
  it("los archivos solo pueden ser propios", () => {
    expect(isOwnFile("/grupos/damas.jpg")).toBe(true);
    expect(isOwnFile("https://br-x.storage.c-10.us-east-2.aws.neon.tech/archivos/2027/a.webp")).toBe(true);
    for (const u of ["https://otro.test/a.jpg", "https://neon.tech.otro.test/archivos/a.jpg", "//otro.test/a.jpg"]) expect(isOwnFile(u)).toBe(false);
  });
});

describe("formularios", () => {
  it("valida el mensaje de contacto", () => {
    expect(contactSchema.safeParse({ name: " Ana ", email: "ana@x.pe", message: "Hola" }).success).toBe(true);
    for (const bad of [{ name: "  " }, { email: "ana" }, { message: "x".repeat(2001) }])
      expect(contactSchema.safeParse({ name: "Ana", email: "ana@x.pe", message: "Hola", ...bad }).success).toBe(false);
  });
  it("revisa campos obligatorios, enlaces y fechas del panel", () => {
    expect(formError([{ name: "title", label: "Título", required: true }], { title: "  " })).toMatch("Falta");
    expect(formError([{ name: "link", label: "Enlace" }], { link: "javascript:alert(1)" })).toMatch("https");
    expect(formError([], { starts_on: "2027-02-02", ends_on: "2027-02-01" })).toMatch("antes");
    expect(formError([{ name: "sort_order", label: "Orden", required: true }], { sort_order: 0 })).toBeNull();
  });
});

describe("errores", () => {
  it("no muestra detalles internos", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const text = errorText({ code: "42P01", message: 'relation "secreta" does not exist' });
    expect(text).not.toMatch("secreta");
    expect(text).toMatch(/ref\. /);
    expect(errorText({ code: "P0001", message: "Ya recibimos tus mensajes." })).toBe("Ya recibimos tus mensajes.");
  });
});
