import type { EmergencyData, PressNewsItem } from "./types";

export const SECTIONS = {
  oficial: { label: "Oficial", href: "/prensa", about: "Organismos públicos y prensa chilena." },
  extranjera: { label: "Extranjera", href: "/prensa/extranjera", about: "Lo que publican medios de otros países." },
  calle: { label: "La Calle", href: "/prensa/calle", about: "Lo que graban y publican las personas. Este sitio no verifica su contenido." },
} as const;
export type Section = keyof typeof SECTIONS;

interface RawItem { url: string; section: string; source?: string; title?: string; text?: string; published_at?: string }
export interface FeedItem extends Omit<RawItem, "section"> {
  kind: "x" | "instagram" | "article";
  id: string;
  section: Section;
  handle?: string;
}

const X_POST = /https:\/\/(?:x|twitter)\.com\/(\w+)\/status\/(\d+)/;
const INSTAGRAM_POST = /https:\/\/(?:www\.)?instagram\.com\/(?:p|reel)\/([\w-]+)/;
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// Los id de X y de Instagram contienen la hora de publicación.
const xDate = (id: string) => new Date(Number((BigInt(id) >> 22n) + 1288834974657n)).toISOString();
function instagramDate(code: string) {
  const id = [...code].reduce((sum, char) => sum * 64n + BigInt(BASE64.indexOf(char)), 0n);
  return new Date(Number((id >> 23n) + 1314220021721n)).toISOString();
}

function read(item: RawItem): FeedItem {
  if (!(item.section in SECTIONS)) throw new Error(`press_feed.json: section "${item.section}" no existe (${item.url})`);
  const section = item.section as Section;
  const x = item.url.match(X_POST);
  if (x) return { ...item, section, kind: "x", id: x[2], handle: x[1], published_at: xDate(x[2]) };
  const instagram = item.url.match(INSTAGRAM_POST);
  if (instagram) return { ...item, section, kind: "instagram", id: instagram[1], published_at: instagramDate(instagram[1]) };
  return { ...item, section, kind: "article", id: item.url };
}

function urlsOf(note: PressNewsItem): string[] {
  return [note.article_url, note.x_post_url, note.instagram_post_url].filter((url): url is string => Boolean(url));
}

/** Sección a partir de category/country de press_news. */
export function sectionFromPressMeta(note: Pick<PressNewsItem, "category" | "country">): Section | null {
  const category = (note.category ?? "").toLowerCase();
  if (category.includes("extranjera")) return "extranjera";
  if (category.includes("redes") || category.includes("calle")) return "calle";
  const country = (note.country ?? "").trim().toLowerCase();
  if (country && country !== "chile") return "extranjera";
  return null;
}

function pressNotes(dataset: unknown): PressNewsItem[] {
  if (!dataset || typeof dataset !== "object" || !("press_news" in dataset)) return [];
  const notes = (dataset as EmergencyData).press_news;
  return Array.isArray(notes) ? notes : [];
}

function sectionForLinkedUrl(url: string, notes: PressNewsItem[]): Section {
  const note = notes.find((item) => urlsOf(item).includes(url));
  return (note && sectionFromPressMeta(note)) ?? "oficial";
}

/** press_feed.json más los tweets e Instagram enlazados en el dataset, sin repetir y del más nuevo al más antiguo. Sin fecha, al final. */
export function buildFeed(dataset: unknown, items: RawItem[]): FeedItem[] {
  const notes = pressNotes(dataset);
  const serialized = JSON.stringify(dataset);
  const linkedX = [...serialized.matchAll(new RegExp(X_POST, "g"))].map(([url]) => ({
    url,
    section: sectionForLinkedUrl(url, notes),
  }));
  const linkedInstagram = [...serialized.matchAll(new RegExp(INSTAGRAM_POST, "g"))].map(([url]) => ({
    url,
    section: sectionForLinkedUrl(url, notes),
  }));
  const feed = new Map<string, FeedItem>();
  for (const item of [...items, ...linkedX, ...linkedInstagram].map(read)) if (!feed.has(item.id)) feed.set(item.id, item);
  const time = (item: FeedItem) => (item.published_at ? Date.parse(item.published_at) : 0);
  return [...feed.values()].sort((a, b) => time(b) - time(a));
}

/** Sección de una nota de press_news: category/country, o el post en press_feed.json. */
export function noteSection(feed: FeedItem[], note: PressNewsItem): Section {
  const fromMeta = sectionFromPressMeta(note);
  if (fromMeta) return fromMeta;
  for (const url of urlsOf(note)) {
    const match = feed.find((item) => item.url === url);
    if (match) return match.section;
  }
  return "oficial";
}
