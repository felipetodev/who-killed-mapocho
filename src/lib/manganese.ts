import type { DailyReport } from "./live-data";

const REPORT_URL = "https://www.gob.cl/reportemapocho/";
const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DAY_MS = 864e5;

export interface Reading {
  fecha: string;
  valor: string;
  fuente: string;
}

export const parseDecimal = (text: string) => Number(text.replace(",", "."));

export const timestamp = (date: string) =>
  Date.parse(date.includes("T") ? date : `${date}T12:00-03:00`);

export function parseSpanishDate(
  text: string,
  fetchedAt: string,
): string | null {
  const [, day, month] = text.match(/(\d{1,2}) de ([a-z]+)/i) ?? [];
  const index = MONTHS.indexOf(month?.toLowerCase());
  if (index < 0) return null;
  const latestAllowed = Date.parse(fetchedAt) + DAY_MS;
  const inYear = (year: number) =>
    `${year}-${String(index + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  const year = new Date(fetchedAt).getUTCFullYear();
  const date = inYear(year);
  return timestamp(date) > latestAllowed ? inYear(year - 1) : date;
}

function utcOffset(date: string): string {
  const zone = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    timeZoneName: "longOffset",
  })
    .formatToParts(new Date(`${date}T12:00Z`))
    .find(({ type }) => type === "timeZoneName");
  return zone!.value.replace("GMT", "");
}

export function readingFromReport(
  report: Pick<DailyReport, "consultado" | "estados">,
): Reading | null {
  const status = report.estados.find(({ titulo: title }) =>
    /manganeso/i.test(title),
  );
  const value = status?.valor.match(
    /^(\d+(?:,\d+)?)\s*mg\/L.*San Enrique/i,
  )?.[1];
  const day = status && parseSpanishDate(status.fuente, report.consultado);
  if (!value || !day) return null;
  const time = status.fuente.match(/(?:a las|,)\s*(\d{1,2}:\d{2})/)?.[1];
  return {
    fecha: time ? `${day}T${time.padStart(5, "0")}${utcOffset(day)}` : day,
    valor: value,
    fuente: REPORT_URL,
  };
}

export function withReading(
  series: Reading[],
  reading: Reading | null,
): Reading[] {
  if (!reading) return series;
  const duplicate = series.findIndex(
    ({ fecha: date }) => date === reading.fecha,
  );
  if (duplicate >= 0) return series.with(duplicate, reading);
  const last = series.at(-1);
  if (!last) return [reading];
  const day = reading.fecha.slice(0, 10);
  const lastDay = last.fecha.slice(0, 10);
  const hasNoTime = !reading.fecha.includes("T");
  if (hasNoTime && day === lastDay)
    return reading.valor === last.valor ? series : [...series, reading];
  return timestamp(reading.fecha) > timestamp(last.fecha)
    ? [...series, reading]
    : series;
}
