import type { EmergencyData, LabNumericField, LabSample } from "./types";
import { parseLabValue, sampleSortKey } from "./lab";
import { PARAMETERS, PH_MAX, PH_MIN, addDays, locate } from "./map";

export type ParamKey = Extract<
  LabNumericField,
  | "ph"
  | "manganese_mg_l"
  | "copper_mg_l"
  | "aluminum_mg_l"
  | "iron_mg_l"
  | "zinc_mg_l"
  | "sulfate_mg_l"
  | "arsenic_mg_l"
  | "cadmium_mg_l"
  | "selenium_mg_l"
>;
const mapLimit = (key: ParamKey) =>
  PARAMETERS.find((p) => p.key === key)!.limit;
export const PARAMS: {
  key: ParamKey;
  label: string;
  phrase: string;
  limit: number | null;
}[] = [
  { key: "ph", label: "pH", phrase: "pH", limit: null },
  {
    key: "manganese_mg_l",
    label: "Manganeso",
    phrase: "manganeso",
    limit: mapLimit("manganese_mg_l"),
  },
  {
    key: "copper_mg_l",
    label: "Cobre",
    phrase: "cobre",
    limit: mapLimit("copper_mg_l"),
  },
  {
    key: "aluminum_mg_l",
    label: "Aluminio",
    phrase: "aluminio",
    limit: mapLimit("aluminum_mg_l"),
  },
  {
    key: "iron_mg_l",
    label: "Hierro",
    phrase: "hierro",
    limit: mapLimit("iron_mg_l"),
  },
  { key: "zinc_mg_l", label: "Zinc", phrase: "zinc", limit: 2 },
  {
    key: "sulfate_mg_l",
    label: "Sulfatos",
    phrase: "sulfatos",
    limit: mapLimit("sulfate_mg_l"),
  },
  {
    key: "arsenic_mg_l",
    label: "Arsénico",
    phrase: "arsénico",
    limit: 0.1,
  },
  { key: "cadmium_mg_l", label: "Cadmio", phrase: "cadmio", limit: 0.01 },
  { key: "selenium_mg_l", label: "Selenio", phrase: "selenio", limit: 0.02 },
];
export const param = (key: ParamKey) => PARAMS.find((p) => p.key === key)!;

export interface LabValue {
  num: number;
  text: string;
  belowDetection: boolean;
  ratio: number | null;
  exceeds: boolean;
}
export interface Sample {
  id: string;
  date: string;
  time: string;
  place: string;
  name: string;
  literal: string;
  report: string;
  pdf: string;
  values: Partial<Record<ParamKey, LabValue>>;
}

const PLACE_NAMES: Record<string, string> = {
  disputada: "Confluencia La Disputada",
  "05721002": "Río San Francisco",
  "05721001": "Estero Yerba Loca",
  "05720001": "Río Molina",
  "05722002": "Mapocho en Los Almendros",
  "05730060": "Mapocho tras estero Hualtatas",
  "05722001": "Estero Arrayán en La Montosa",
  "05735002": "Colina en Compuerta Vargas",
  "05721018": "Estero Manzanito",
  "05730058": "Mapocho tras estero Colina",
  "05737020": "Mapocho tras Zanjón de la Aguada",
  "05737005": "Mapocho en El Monte",
  naltahua: "Maipo en Naltahua",
  "05748001": "Maipo en Cabimbao",
  "puente-lo-gallardo": "Maipo en puente Lo Gallardo",
  "ma-6": "Maipo en la desembocadura (MA-6)",
  "05748002": "Maipo en la desembocadura",
};

function readValue(sample: LabSample, key: ParamKey): LabValue | undefined {
  const { kind, value, display } = parseLabValue(sample[key]);
  if (value === null) return undefined;
  const belowDetection = kind === "below";
  if (key === "ph")
    return {
      num: value,
      text: display,
      belowDetection,
      ratio: null,
      exceeds: value < PH_MIN || value > PH_MAX,
    };
  const ratio = value / param(key).limit!;
  return {
    num: value,
    text: `${display} mg/L`,
    belowDetection,
    ratio,
    exceeds: !belowDetection && ratio > 1,
  };
}

export const isTapWater = (sample: LabSample) => /^apr\b/i.test(sample.station);

export function buildSamples(data: EmergencyData): Sample[] {
  const stations = data.affected_areas.dga_monitoring_stations;
  const unique = new Map<string, Sample>();
  const ordered = data.measurements_and_impacts.river_water_quality.samples
    .filter((sample) => !isTapWater(sample))
    .sort((a, b) => sampleSortKey(a).localeCompare(sampleSortKey(b)));
  for (const s of ordered) {
    const place = /^confluencia\W+(estero )?la disputada/i.test(s.station)
      ? "disputada"
      : (locate(s, stations)?.id ?? s.station);
    const id = `${place}|${s.sample_date}|${s.sample_time}`;
    const values = Object.fromEntries(
      PARAMS.flatMap(({ key }) => {
        const v = readValue(s, key);
        return v ? [[key, v]] : [];
      }),
    ) as Sample["values"];
    const previous = unique.get(id);
    if (
      previous &&
      Object.keys(previous.values).length >= Object.keys(values).length
    )
      continue;
    unique.set(id, {
      id,
      date: s.sample_date,
      time: s.sample_time,
      place,
      name: PLACE_NAMES[place] ?? s.station,
      literal: s.station,
      report: s.report,
      pdf: s.pdf_url,
      values,
    });
  }
  return [...unique.values()];
}

export function spillWithoutReports(
  data: EmergencyData,
  samples: Sample[],
): string | null {
  const date = data.timeline
    .find((item) => item.event.includes("quinto y más grave vertimiento"))
    ?.date.slice(0, 10);
  return date && samples.every((m) => m.date < date) ? date : null;
}

const oneDecimal = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const threeDecimals = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 3,
});
export const formatRatio = (ratio: number) =>
  (ratio < 10 ? oneDecimal : integer).format(ratio);
export const formatNumber = (n: number) => threeDecimals.format(n);

export function compare(key: ParamKey, v: LabValue): string {
  if (key === "ph")
    return !v.exceeds
      ? "Dentro del rango de riego"
      : v.num < PH_MIN
        ? "Más ácido que el rango de riego"
        : "Más alcalino que el rango de riego";
  if (v.belowDetection) return "Bajo el límite de detección";
  return v.exceeds
    ? `${formatRatio(v.ratio!)} veces el límite de riego`
    : "Dentro del límite de riego";
}

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
];
export const shortMonth = (date: string) =>
  MONTHS[Number(date.slice(5, 7)) - 1];
export const shortDate = (date: string) =>
  `${Number(date.slice(8, 10))} ${shortMonth(date)}`;

export type LabelSpacing = "next" | "previous" | "skip" | undefined;

export function labelSpacing(days: string[]): LabelSpacing[] {
  const isRunStart = (i: number) =>
    i === 0 || addDays(days[i - 1], 1) !== days[i];
  return days.map((_, i) => {
    let start = i;
    while (!isRunStart(start)) start--;
    let end = i;
    while (end + 1 < days.length && !isRunStart(end + 1)) end++;
    if (end === start) return undefined;
    if (end - start === 1) return i === start ? "next" : "previous";
    return (end - i) % 2 ? "skip" : undefined;
  });
}

export function worst(samples: Sample[], key: ParamKey): Sample | undefined {
  const severity = (m: Sample) => (key === "ph" ? -1 : 1) * m.values[key]!.num;
  return samples
    .filter((m) => m.values[key])
    .reduce<Sample | undefined>(
      (a, b) => (!a || severity(b) > severity(a) ? b : a),
      undefined,
    );
}

export function scale(samples: Sample[], key: ParamKey) {
  const nums = samples.flatMap((m) => m.values[key]?.num ?? []);
  if (key === "ph") {
    const lo = Math.min(PH_MIN, ...nums) - 0.6,
      hi = Math.max(PH_MAX, ...nums) + 0.4;
    const ticks = Array.from(
      { length: Math.floor(hi) - Math.ceil(lo) + 1 },
      (_, i) => Math.ceil(lo) + i,
    );
    return { y: (n: number) => (n - lo) / (hi - lo), ticks };
  }
  const limit = param(key).limit!;
  const lo = Math.log10(Math.min(limit, ...nums) / 1.7),
    hi = Math.log10(Math.max(limit, ...nums) * 1.7);
  const ticks = Array.from(
    { length: Math.floor(hi) - Math.ceil(lo) + 1 },
    (_, i) => 10 ** (Math.ceil(lo) + i),
  );
  return { y: (n: number) => (Math.log10(n) - lo) / (hi - lo), ticks };
}

export function dateAxis(samples: Sample[], until: string | null) {
  const days = [...new Set(samples.map((m) => m.date))].sort();
  const start = Date.parse(days[0]),
    end = Date.parse(until ?? days.at(-1)!);
  return {
    days,
    x: (date: string) =>
      3 + ((Date.parse(date) - start) / (end - start || 1)) * 94,
  };
}
