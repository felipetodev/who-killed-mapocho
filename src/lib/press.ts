import {
  buildFeed,
  linkedUrls,
  type FeedItem,
  type RawFeedItem,
  type Section,
} from "./feed";
import { hostFromUrl, shortSource } from "./format";

export const TABS = {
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
  social: {
    label: "RRSS",
    href: "/prensa/rrss",
    about: "Publicaciones en X e Instagram.",
  },
} as const;
export type Tab = keyof typeof TABS;

export interface Note {
  id: string;
  kind: FeedItem["kind"];
  section: Section;
  outlet: string;
  source: string;
  title: string;
  summary?: string;
  text?: string;
  highlights: string[];
  day: string;
  time?: string;
  links: { text: string; url: string }[];
}
export interface DayGroup {
  day: string;
  notes: Note[];
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Santiago",
  dateStyle: "short",
});
const TIME_FORMAT = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const NO_TIME = "00:00";
const NO_DATE = "0-sin-fecha";
const NETWORKS = { x: "X", instagram: "Instagram" } as const;

function toNote(item: FeedItem): Note {
  const source = item.source ?? item.handle ?? hostFromUrl(item.url);
  const account = source.match(/^X \((@\w+)\)$/)?.[1];
  const outlet = account ?? shortSource(source);
  const date = item.published_at ? new Date(item.published_at) : undefined;
  const time = date && TIME_FORMAT.format(date);
  const links = new Map<string, string>();
  for (const url of linkedUrls(item)) {
    const host = hostFromUrl(url);
    links.set(
      url,
      host === "x.com" || host === "twitter.com"
        ? "Ver publicación en X"
        : host === "instagram.com"
          ? "Ver publicación en Instagram"
          : `Leer nota en ${outlet}`,
    );
  }
  return {
    id: item.id,
    kind: item.kind,
    section: item.section,
    outlet,
    source,
    title:
      item.title ??
      item.text ??
      (item.kind === "article"
        ? `Nota de ${source}`
        : `Publicación de ${source} en ${NETWORKS[item.kind]}`),
    summary: item.title ? (item.summary ?? item.text) : undefined,
    text: item.title ? (item.text ?? item.summary) : undefined,
    highlights: item.highlights ?? [],
    day: date ? DAY_FORMAT.format(date) : (item.date ?? NO_DATE),
    time: time === NO_TIME ? undefined : time,
    links: [...links].map(([url, text]) => ({ url, text })),
  };
}

export function notesByTab(items: RawFeedItem[]): Record<Tab, Note[]> {
  const notes = buildFeed(items).map(toNote);
  const bySection = (section: Section) =>
    notes.filter((note) => note.kind === "article" && note.section === section);
  return {
    oficial: bySection("oficial"),
    extranjera: bySection("extranjera"),
    social: notes.filter((note) => note.kind !== "article"),
  };
}

export function groupByDay(notes: Note[]): DayGroup[] {
  const days = new Map<string, Note[]>();
  for (const note of notes)
    days.set(note.day, [...(days.get(note.day) ?? []), note]);
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayNotes]) => ({
      day,
      notes: [
        ...dayNotes.filter((note) => note.time),
        ...dayNotes.filter((note) => !note.time),
      ],
    }));
}

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("es-CL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
export function dayName(day: string) {
  if (day === NO_DATE) return "Sin fecha";
  const text = WEEKDAY_FORMAT.format(new Date(`${day}T12:00:00Z`)).replace(
    ",",
    "",
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export const countNotes = (n: number) => `${n} ${n === 1 ? "nota" : "notas"}`;
