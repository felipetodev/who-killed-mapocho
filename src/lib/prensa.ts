import {
  buildFeed,
  linkedUrls,
  type FeedItem,
  type RawFeedItem,
  type Section,
} from "./feed";
import { hostFromUrl, shortSource } from "./format";

export const PESTANAS = {
  oficial: {
    label: "Oficial",
    href: "/prensa",
    about: "Organismos públicos y prensa chilena.",
  },
  extranjera: {
    label: "Extranjera",
    href: "/prensa/extranjera",
    about: "Lo que publican medios de otros países.",
  },
  rrss: {
    label: "RRSS",
    href: "/prensa/rrss",
    about: "Publicaciones en X e Instagram.",
  },
} as const;
export type Pestana = keyof typeof PESTANAS;

export interface Nota {
  id: string;
  tipo: FeedItem["kind"];
  origen: Section;
  medio: string;
  fuente: string;
  titulo: string;
  resumen?: string;
  texto?: string;
  puntos: string[];
  dia: string;
  hora?: string;
  enlaces: { texto: string; url: string }[];
}
export interface Grupo {
  dia: string;
  notas: Nota[];
}

const DIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Santiago",
  dateStyle: "short",
});
const HORA = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const SIN_HORA = "00:00";
const SIN_FECHA = "0-sin-fecha";
const RED = { x: "X", instagram: "Instagram" } as const;

function aNota(item: FeedItem): Nota {
  const fuente = item.source ?? item.handle ?? hostFromUrl(item.url);
  const cuenta = fuente.match(/^X \((@\w+)\)$/)?.[1];
  const medio = cuenta ?? shortSource(fuente);
  const fecha = item.published_at ? new Date(item.published_at) : undefined;
  const hora = fecha && HORA.format(fecha);
  const enlaces = new Map<string, string>();
  for (const url of linkedUrls(item)) {
    const host = hostFromUrl(url);
    enlaces.set(
      url,
      host === "x.com" || host === "twitter.com"
        ? "Ver publicación en X"
        : host === "instagram.com"
          ? "Ver publicación en Instagram"
          : `Leer nota en ${medio}`,
    );
  }
  return {
    id: item.id,
    tipo: item.kind,
    origen: item.section,
    medio,
    fuente,
    titulo:
      item.title ??
      item.text ??
      (item.kind === "article"
        ? `Nota de ${fuente}`
        : `Publicación de ${fuente} en ${RED[item.kind]}`),
    resumen: item.title ? (item.summary ?? item.text) : undefined,
    texto: item.title ? (item.text ?? item.summary) : undefined,
    puntos: item.highlights ?? [],
    dia: fecha ? DIA.format(fecha) : (item.date ?? SIN_FECHA),
    hora: hora === SIN_HORA ? undefined : hora,
    enlaces: [...enlaces].map(([url, texto]) => ({ url, texto })),
  };
}

export function notasPorPestana(items: RawFeedItem[]): Record<Pestana, Nota[]> {
  const notas = buildFeed(items).map(aNota);
  const de = (origen: Section) =>
    notas.filter((nota) => nota.tipo === "article" && nota.origen === origen);
  return {
    oficial: de("oficial"),
    extranjera: de("extranjera"),
    rrss: notas.filter((nota) => nota.tipo !== "article"),
  };
}

export function porDia(notas: Nota[]): Grupo[] {
  const dias = new Map<string, Nota[]>();
  for (const nota of notas)
    dias.set(nota.dia, [...(dias.get(nota.dia) ?? []), nota]);
  return [...dias]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dia, lista]) => ({
      dia,
      notas: [
        ...lista.filter((nota) => nota.hora),
        ...lista.filter((nota) => !nota.hora),
      ],
    }));
}

const SEMANA = new Intl.DateTimeFormat("es-CL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
export function nombreDia(dia: string) {
  if (dia === SIN_FECHA) return "Sin fecha";
  const texto = SEMANA.format(new Date(`${dia}T12:00:00Z`)).replace(",", "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
export const contarNotas = (n: number) => `${n} ${n === 1 ? "nota" : "notas"}`;
