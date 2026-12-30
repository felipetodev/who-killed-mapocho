import type { LabNumericField, LabSample } from "./types";

export const REPORT_URL = "https://www.gob.cl/reportemapocho/";
export const LAB_URL =
  "https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/datos/informes.json";
const LAB_PDF =
  "https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/informes/";
const SINCE = "2026-11-25";

export interface StatusItem {
  titulo: string;
  valor: string;
  detalle: string;
  fuente: string;
}

export interface DailyReport {
  consultado: string;
  actualizado: string;
  estados: StatusItem[];
}

export interface Laboratory {
  generado: string;
  muestras: LabSample[];
}

export interface LiveData {
  consultado: string;
  error: string | null;
  laboratorio: Laboratory | null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
      if (name) return ENTITIES[name] ?? all;
      const code = dec ? Number(dec) : Number.parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReport(
  html: string,
): Omit<DailyReport, "consultado"> | null {
  const pick = (block: string, pattern: RegExp) =>
    text(block.match(pattern)?.[1] ?? "");
  const visible = html.replace(/<!--[\s\S]*?-->/g, "");
  const statuses = [
    ...visible.matchAll(/<li class=['"]est['"]>([\s\S]*?)<\/li>/g),
  ]
    .map(([, block]) => ({
      titulo: pick(block, /class=['"]et['"]>([\s\S]*?)<\/div>/),
      valor: pick(block, /class=['"]eh['"]>([\s\S]*?)<\/div>/).replace(
        /(\d)(mg\/L)/,
        "$1 $2",
      ),
      detalle: pick(
        block,
        /class=['"]eh['"]>[\s\S]*?<\/div>([\s\S]*?)(?:<small>|$)/,
      ),
      fuente: pick(block, /<small>([\s\S]*?)<\/small>/).replace(
        /^Fuente:\s*/,
        "",
      ),
    }))
    .filter((status) => status.titulo && status.valor);
  if (statuses.length === 0) return null;
  return {
    actualizado: text(html.match(/Actualizado:([^<]*)</)?.[1] ?? ""),
    estados: statuses,
  };
}

const DGA_KEYS: Record<LabNumericField, string> = {
  ph: "ph",
  conductivity_uS_cm: "conductividad",
  sulfate_mg_l: "SO4-2",
  manganese_mg_l: "Mn",
  copper_mg_l: "Cu",
  iron_mg_l: "Fe",
  arsenic_mg_l: "As",
  cadmium_mg_l: "Cd",
  zinc_mg_l: "Zn",
  aluminum_mg_l: "Al",
  selenium_mg_l: "Se",
};

interface DgaReport {
  numero?: unknown;
  tipoMuestra?: unknown;
  procedencia?: unknown;
  fechaEmision?: unknown;
  estaciones?: unknown;
  parametros?: unknown;
}
interface DgaStation {
  nombre?: unknown;
  corto?: unknown;
  codigo?: unknown;
  fecha?: unknown;
  hora?: unknown;
}

const asObjects = <T>(value: unknown): T[] =>
  Array.isArray(value)
    ? value.filter((item) => item && typeof item === "object")
    : [];
const asString = (value: unknown): string =>
  typeof value === "string"
    ? value.trim()
    : typeof value === "number"
      ? String(value)
      : "";
const iso = (value: unknown) => {
  const date = asString(value).match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return date ? `${date[3]}-${date[2]}-${date[1]}` : "";
};

export function parseLaboratory(raw: unknown): Laboratory | null {
  const { generado, informes } = (raw ?? {}) as {
    generado?: unknown;
    informes?: unknown;
  };
  let skipped = 0;
  const samples = asObjects<DgaReport>(informes).flatMap((report) => {
    const reportNumber = asString(report.numero);
    const values = new Map(
      asObjects<{ clave?: unknown; valores?: unknown }>(report.parametros).map(
        (p) => [p.clave, p.valores],
      ),
    );
    const dgaStations = Array.isArray(report.estaciones)
      ? (report.estaciones as (DgaStation | null)[])
      : [];
    return dgaStations.flatMap((dgaStation, i): LabSample[] => {
      const station =
        asString(dgaStation?.corto) || asString(dgaStation?.nombre);
      const sample_date = iso(dgaStation?.fecha);
      if (!reportNumber || !station || !sample_date) {
        skipped += 1;
        return [];
      }
      const fields = Object.fromEntries(
        Object.entries(DGA_KEYS).map(([field, dgaKey]) => {
          const column = values.get(dgaKey);
          return [
            field,
            (Array.isArray(column) && asString(column[i])) || null,
          ];
        }),
      ) as Record<LabNumericField, string | null>;
      return [
        {
          report: reportNumber,
          report_type: asString(report.tipoMuestra),
          report_origin: asString(report.procedencia),
          sample_date,
          sample_time: asString(dgaStation?.hora),
          station,
          station_code: asString(dgaStation?.codigo) || null,
          ...fields,
          report_issued: iso(report.fechaEmision),
          pdf_url: `${LAB_PDF}${encodeURIComponent(`Informe de ensayo ${reportNumber.replace("/", "-")}.pdf`)}`,
        },
      ];
    });
  });
  if (skipped > 0)
    console.error(
      `Laboratorio DGA: ${skipped} muestras omitidas por venir incompletas`,
    );
  const recent = samples.filter((m) => m.sample_date >= SINCE);
  return recent.length > 0
    ? { generado: asString(generado), muestras: recent }
    : null;
}

type ReadResult<T> = { data: T; error: null } | { data: null; error: string };

async function fetchAndParse<T>(
  url: string,
  parse: (response: Response) => Promise<T | null>,
): Promise<ReadResult<T>> {
  let error: string;
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; lector-datos-abiertos/1.0)",
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      const data = await parse(response);
      if (data !== null) return { data, error: null };
      error = "respondió con un formato distinto";
    } else {
      const mitigation = response.headers.get("cf-mitigated");
      error = `HTTP ${response.status}${mitigation ? ` (Cloudflare: ${mitigation})` : ""}`;
    }
  } catch (cause) {
    error =
      cause instanceof Error && cause.name === "TimeoutError"
        ? "no respondió en 8 segundos"
        : "no se pudo conectar o leer";
    console.error(cause);
  }
  console.error(`${url}: ${error}`);
  return { data: null, error };
}

export const readReport = () =>
  fetchAndParse(REPORT_URL, async (response) =>
    parseReport(await response.text()),
  );

export async function readLiveData(): Promise<LiveData> {
  const { data, error } = await fetchAndParse(LAB_URL, async (response) =>
    parseLaboratory(await response.json()),
  );
  return { consultado: new Date().toISOString(), error, laboratorio: data };
}
