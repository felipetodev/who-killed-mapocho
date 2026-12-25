export const SECTIONS = {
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
  calle: {
    label: "La Calle",
    href: "/prensa/calle",
    about:
      "Lo que graban y publican las personas. Este sitio no verifica su contenido.",
  },
} as const;
export type Section = keyof typeof SECTIONS;

export interface RawFeedItem {
  id?: string;
  url: string;
  section: string;
  source?: string;
  title?: string;
  text?: string;
  summary?: string;
  category?: string;
  country?: string;
  highlights?: string[];
  date?: string;
  published_at?: string;
  article_url?: string;
  x_post_url?: string;
  instagram_post_url?: string;
}

export interface FeedItem extends Omit<RawFeedItem, "section"> {
  kind: "x" | "instagram" | "article";
  id: string;
  section: Section;
  handle?: string;
}

const X_POST = /https:\/\/(?:x|twitter)\.com\/(\w+)\/status\/(\d+)/;
const INSTAGRAM_POST =
  /https:\/\/(?:www\.)?instagram\.com\/(?:p|reel)\/([\w-]+)/;
const BASE64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const xDate = (id: string) =>
  new Date(Number((BigInt(id) >> 22n) + 1288834974657n)).toISOString();
function instagramDate(code: string) {
  const id = [...code].reduce(
    (sum, char) => sum * 64n + BigInt(BASE64.indexOf(char)),
    0n,
  );
  return new Date(Number((id >> 23n) + 1314220021721n)).toISOString();
}

function read(item: RawFeedItem): FeedItem {
  if (!(item.section in SECTIONS))
    throw new Error(
      `press_feed.json: section "${item.section}" no existe (${item.url})`,
    );
  const section = item.section as Section;
  const x = item.url.match(X_POST);
  if (x) {
    return {
      ...item,
      section,
      kind: "x",
      id: x[2],
      handle: x[1],
      published_at: item.published_at ?? xDate(x[2]),
    };
  }
  const instagram = item.url.match(INSTAGRAM_POST);
  if (instagram) {
    return {
      ...item,
      section,
      kind: "instagram",
      id: instagram[1],
      published_at: item.published_at ?? instagramDate(instagram[1]),
    };
  }
  return { ...item, section, kind: "article", id: item.id ?? item.url };
}

export function buildFeed(items: RawFeedItem[]): FeedItem[] {
  const feed = new Map<string, FeedItem>();
  for (const item of items.map(read))
    if (!feed.has(item.id)) feed.set(item.id, item);
  const time = (item: FeedItem) =>
    item.published_at
      ? Date.parse(item.published_at)
      : item.date
        ? Date.parse(item.date)
        : 0;
  return [...feed.values()].sort((a, b) => time(b) - time(a));
}

export function linkedUrls(item: FeedItem): string[] {
  return [
    item.url,
    item.article_url,
    item.x_post_url,
    item.instagram_post_url,
  ].filter((url): url is string => Boolean(url));
}

export function notesForSection(
  feed: FeedItem[],
  section: Section,
): FeedItem[] {
  const items = feed.filter((item) => item.section === section);
  const articleLinks = new Set(
    items
      .filter((item) => item.kind === "article")
      .flatMap((item) => linkedUrls(item)),
  );
  return items.filter((item) => {
    if (!item.title) return false;
    if (item.kind === "article") return true;
    return !articleLinks.has(item.url);
  });
}

export function isRichNote(item: FeedItem): boolean {
  return Boolean(
    item.category ||
    item.country ||
    item.summary ||
    (item.highlights && item.highlights.length > 0),
  );
}

export function latestNotes(
  items: RawFeedItem[],
  section: Section,
  count: number,
): FeedItem[] {
  return notesForSection(buildFeed(items), section)
    .filter((item) => item.published_at && isRichNote(item))
    .slice(0, count);
}

export function postsForSection(
  feed: FeedItem[],
  section: Section,
): FeedItem[] {
  return feed.filter(
    (item) => item.section === section && item.kind !== "article",
  );
}

export function recommendationsFromFeed(items: RawFeedItem[]): {
  text: string;
  source?: string;
  published_at?: string;
  date?: string;
  url: string;
}[] {
  return items.flatMap((item) =>
    (item.highlights ?? [])
      .filter((highlight) => highlight.startsWith("Recomendación"))
      .map((text) => ({
        text,
        source: item.source,
        published_at: item.published_at,
        date: item.date,
        url: item.url,
      })),
  );
}
