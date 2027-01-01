import { parseLabValue } from "./lab";
import { formatRatio, param, type ParamKey } from "./lab-chart";
import { PH_MAX, PH_MIN } from "./map";

type Fraction = "total" | "dissolved" | "unspecified";
export type CanalKey = Extract<
  ParamKey,
  | "ph"
  | "manganese_mg_l"
  | "copper_mg_l"
  | "iron_mg_l"
  | "sulfate_mg_l"
  | "arsenic_mg_l"
  | "cadmium_mg_l"
  | "aluminum_mg_l"
>;

export interface CanalSample {
  id: string;
  institution: string;
  canal: string;
  point: string;
  commune: string | null;
  region: string;
  date: string;
  values: Partial<Record<CanalKey, Partial<Record<Fraction, string>>>>;
}

export interface CanalValue {
  text: string;
  amount: number;
  mark: string;
  belowDetection: boolean;
  exceeds: boolean;
}

export type CalendarSample = Pick<
  CanalSample,
  "id" | "date" | "point" | "values"
> & { origin: string };

export interface CalendarCanal {
  name: string;
  samples: CalendarSample[];
}

export const CANAL_KEYS: CanalKey[] = [
  "manganese_mg_l",
  "copper_mg_l",
  "iron_mg_l",
  "aluminum_mg_l",
  "arsenic_mg_l",
  "cadmium_mg_l",
  "sulfate_mg_l",
  "ph",
];

export const CLOSED = "2026-12-19";
export const REOPENED = "2026-12-25";

const MARKS = { total: "", dissolved: "d", unspecified: "n" };
const NEUTRAL_PH = 7;
const BARELY_OVER = 1.05;

export function readCanalValue(
  sample: Pick<CanalSample, "values">,
  key: CanalKey,
): CanalValue | null {
  const values = sample.values[key];
  const fraction = (["total", "unspecified", "dissolved"] as const).find(
    (name) => values?.[name],
  );
  if (!values || !fraction) return null;
  const { kind, value, display } = parseLabValue(values[fraction]!);
  const limit = param(key).limit;
  const exceeds =
    kind === "number" &&
    value !== null &&
    (key === "ph"
      ? value < PH_MIN || value > PH_MAX
      : limit !== null && value > limit);
  return {
    text: display,
    amount: value ?? 0,
    mark: MARKS[fraction],
    belowDetection: kind === "below",
    exceeds,
  };
}

export function highestValue(
  samples: Pick<CanalSample, "values">[],
  key: CanalKey,
): CanalValue | null {
  const values = samples.flatMap((sample) => readCanalValue(sample, key) ?? []);
  if (key === "ph")
    return (
      values.toSorted(
        (a, b) =>
          Math.abs(b.amount - NEUTRAL_PH) - Math.abs(a.amount - NEUTRAL_PH),
      )[0] ?? null
    );
  return (
    values.toSorted(
      (a, b) =>
        Number(a.belowDetection) - Number(b.belowDetection) ||
        b.amount - a.amount,
    )[0] ?? null
  );
}

const ratioToLimit = (key: CanalKey, value: CanalValue) =>
  value.amount / param(key).limit!;

export function canalLevel(key: CanalKey, value: CanalValue | null) {
  if (!value) return "none";
  if (!value.exceeds) return "within";
  if (key === "ph") return "2";
  const ratio = ratioToLimit(key, value);
  if (ratio <= 2) return "1";
  if (ratio <= 5) return "2";
  return ratio <= 20 ? "3" : "4";
}

export function describeCanalValue(key: CanalKey, value: CanalValue) {
  if (key === "ph")
    return `${value.text}, ${value.exceeds ? "fuera" : "dentro"} del rango`;
  const reading = `${value.text} mg/L`;
  if (!value.exceeds) return `${reading}, dentro del límite`;
  const ratio = ratioToLimit(key, value);
  return ratio < BARELY_OVER
    ? `${reading}, justo sobre el límite`
    : `${reading}, ${formatRatio(ratio)} veces el límite`;
}

export const canalLimit = (key: CanalKey) =>
  key === "ph"
    ? "5,5 a 9"
    : `${param(key).limit!.toLocaleString("es-CL")} mg/L`;
