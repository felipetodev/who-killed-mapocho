const SANTIAGO = "America/Santiago";

export function formatDateCL(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("es-CL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateShortCL(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

const MONTH = new Intl.DateTimeFormat("es-CL", {
  month: "long",
  timeZone: "UTC",
});
const DAY_MONTH = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function formatMonthCL(isoDate: string): string {
  const label = MONTH.format(new Date(`${isoDate}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDayMonthCL(isoDate: string): string {
  return DAY_MONTH.format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatDateTimeCL(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: SANTIAGO,
  })
    .format(date)
    .replace(/\s([ap]\.)\s(m\.)/, "\u00a0$1\u00a0$2");
}

const DAY_TIME = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: SANTIAGO,
});

export function formatDayTimeCL(iso: string): string {
  return DAY_TIME.format(new Date(iso));
}

export function formatAsOf(asOf: string): string {
  if (asOf.includes("T")) {
    return formatDateTimeCL(asOf);
  }
  return formatDateCL(asOf);
}

export function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function shortSource(source: string): string {
  return source.replace(/\s*\([^)]*\)\s*$/, "").trim() || source;
}

export function pressArticleLinkLabel(source: string): string {
  return `Leer nota en ${shortSource(source)}`;
}

export function sortPressNewsNewestFirst<
  T extends { published_at?: string; date: string },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aKey = a.published_at ?? a.date;
    const bKey = b.published_at ?? b.date;
    const byPublished = bKey.localeCompare(aKey);
    if (byPublished !== 0) return byPublished;
    return b.date.localeCompare(a.date);
  });
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
