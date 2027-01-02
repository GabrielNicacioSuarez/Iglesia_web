import { useEffect } from "react";

const SITE = "Iglesia Bautista Central · Trujillo";
const DEFAULT = "Iglesia Bautista Central de Trujillo: publicaciones, ministerios, avisos, eventos y transmisiones.";

function tag(selector: string, create: () => HTMLElement) {
  return document.head.querySelector<HTMLElement>(selector) ?? document.head.appendChild(create());
}
const meta = (attr: "name" | "property", key: string, content: string) =>
  tag(`meta[${attr}="${key}"]`, () => {
    const m = document.createElement("meta");
    m.setAttribute(attr, key);
    return m;
  }).setAttribute("content", content);

/** Título, descripción y dirección canónica de cada página pública. */
export function useMeta(title?: string, description?: string, image?: string) {
  useEffect(() => {
    const full = title ? `${title} · ${SITE}` : SITE;
    const text = (description || DEFAULT).replace(/\s+/g, " ").slice(0, 160);
    const url = location.origin + location.pathname;
    document.title = full;
    meta("name", "description", text);
    meta("property", "og:title", full);
    meta("property", "og:description", text);
    meta("property", "og:url", url);
    meta("property", "og:image", new URL(image || "/hero-iglesia.jpg", location.origin).href);
    meta("name", "twitter:card", "summary_large_image");
    tag('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" })).setAttribute("href", url);
  }, [title, description, image]);
}
