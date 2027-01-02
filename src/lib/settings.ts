import { useQuery } from "@tanstack/react-query";
import { db } from "./db";

export const SECTIONS: Record<string, string> = {
  valores: "Franja de valores",
  transmision: "Transmisiones",
  eventos: "Próximos eventos",
  publicaciones: "Últimas publicaciones",
  ministerios: "Ministerios",
  grupos: "Grupos",
  pastor: "Pastor",
  testimonios: "Testimonios",
  mensaje: "Mensaje y contacto",
};

export const DEFAULTS = {
  general: {
    name: "Iglesia Bautista Central", short_name: "IBC", city: "Trujillo",
    address: "Av. España 399, Trujillo", phone: "", email: "", service_times: "Domingos · 10:00 a. m.",
    facebook: "https://www.facebook.com/iebct",
    instagram: "https://www.instagram.com/centraliglesiabautista/",
    youtube: "https://www.youtube.com/@IBCTrujillo",
    x: "https://x.com/IBCentral",
    footer: "Una comunidad de fe, amor y servicio. Bienvenido a nuestra familia.",
  },
  inicio: {
    eyebrow: "Bienvenido a casa",
    title: "Una comunidad de fe, amor y",
    highlight: "servicio.",
    lead: "Somos la Iglesia Bautista Central de Trujillo, dedicada a transformar vidas con la palabra de Dios.",
    verse: "Porque donde están dos o tres congregados en mi nombre, allí estoy yo en medio de ellos.",
    verse_ref: "Mateo 18:20",
    image: "/hero-iglesia.jpg",
    card_title: "Te esperamos este domingo",
  },
  valores: {
    items: [
      { title: "Adoramos", text: "Nos reunimos para dar gloria a Dios." },
      { title: "Crecemos", text: "Estudiamos la Biblia y nos discipulamos." },
      { title: "Servimos", text: "Llevamos el evangelio a nuestra ciudad." },
    ],
  },
  transmision: {
    title: "Acompáñanos en vivo", text: "Sigue nuestros cultos desde donde estés.",
    image: "/transmisiones.jpg", url: "https://www.youtube.com/@IBCTrujillo/streams",
  },
  pastor: {
    name: "José Tello", role: "Pastor", photo: "/pastor.jpg",
    quote: "Obedeced a vuestros pastores, y sujetaos a ellos; porque ellos velan por vuestras almas, como quienes han de dar cuenta.",
    quote_ref: "Hebreos 13:17",
  },
  mensaje: {
    title: "¿Deseas conocer más de Jesús?",
    text: "Escríbenos y alguien de la iglesia se comunicará contigo.",
    items: [
      { title: "Todos hemos fallado", text: "«No hay quien haga lo bueno, no hay ni siquiera uno» (Salmo 14:3)." },
      { title: "Nos hemos apartado", text: "«Todos nosotros nos descarriamos como ovejas» (Isaías 53:6)." },
      { title: "Hay esperanza", text: "«De tal manera amó Dios al mundo, que ha dado a su Hijo unigénito» (Juan 3:16)." },
    ],
  },
  nosotros: {
    title: "¿Quiénes somos?",
    lead: "Somos una comunidad de fe fundada en el amor de Cristo, comprometida con servir y transformar vidas.",
    video: "https://www.youtube.com/embed/LBMO_xPvEZU",
  },
  diseno: {
    accent: "#ffc800", ink: "#111111", paper: "#ffffff", soft: "#fff8dc", blue: "#0a1845",
    heading_font: "Georgia", radius: 14,
    sections: Object.keys(SECTIONS).map((key) => ({ key, visible: true })),
  },
  moderacion: { require_approval: true },
};

export type Settings = typeof DEFAULTS;

export function useSettings() {
  const q = useQuery({
    queryKey: ["site_settings"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await db.from("site_settings").select("*");
      if (error) throw error;
      return data;
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const merged: any = {};
  for (const [k, v] of Object.entries(DEFAULTS))
    merged[k] = { ...v, ...(q.data?.find((r) => r.key === k)?.value ?? {}) };
  return { settings: merged as Settings, loading: q.isLoading };
}
