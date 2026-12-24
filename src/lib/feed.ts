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

/** press_feed.json más los tweets enlazados en el dataset, sin repetir y del más nuevo al más antiguo. Sin fecha, al final. */
export function buildFeed(dataset: unknown, items: RawItem[]): FeedItem[] {
  const linked = [...JSON.stringify(dataset).matchAll(new RegExp(X_POST, "g"))].map(([url]) => ({ url, section: "oficial" }));
  const feed = new Map<string, FeedItem>();
  for (const item of [...items, ...linked].map(read)) if (!feed.has(item.id)) feed.set(item.id, item);
  const time = (item: FeedItem) => (item.published_at ? Date.parse(item.published_at) : 0);
  return [...feed.values()].sort((a, b) => time(b) - time(a));
}

/** Sección de una nota de press_news: la de su tweet en press_feed.json. */
export const noteSection = (feed: FeedItem[], postUrl: string): Section => feed.find((item) => item.url === postUrl)?.section ?? "oficial";
