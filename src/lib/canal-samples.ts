import raw from "../data/canal_samples.json";
import { param, type ParamKey } from "./lab-chart";
import { parseLabValue } from "./lab";
import { PH_MAX, PH_MIN } from "./map";

type Fraction = "total" | "dissolved" | "unspecified";
type CanalKey = Extract<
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
  fraction: Fraction;
  exceeds: boolean;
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

const METAL_KEYS = CANAL_KEYS.filter(
  (key) => key !== "ph" && key !== "sulfate_mg_l",
);
export const REOPENED = "2026-12-25";
const samples = raw.samples as CanalSample[];

export function readCanalValue(
  sample: CanalSample,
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
  return { text: display, amount: value ?? 0, fraction, exceeds };
}

export function countSinceReopening(key: CanalKey) {
  const values = samples
    .filter(
      ({ date, region }) => date >= REOPENED && region === "Metropolitana",
    )
    .map((sample) => readCanalValue(sample, key))
    .filter((value) => value !== null);
  return {
    measured: values.length,
    exceeding: values.filter(({ exceeds }) => exceeds).length,
  };
}

const hasMetals = (sample: CanalSample) =>
  METAL_KEYS.some((key) => readCanalValue(sample, key) !== null);

function latestWithMetals(canalSamples: CanalSample[]) {
  const measured = canalSamples.filter(hasMetals);
  return measured.filter(({ date }) => date === measured[0].date);
}

const newestFirst = (a: CanalSample, b: CanalSample) =>
  b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

const peakManganese = (canalSamples: CanalSample[]) =>
  Math.max(
    ...canalSamples.map(
      (sample) => readCanalValue(sample, "manganese_mg_l")?.amount ?? 0,
    ),
  );

export const canals = [...new Set(samples.map(({ canal }) => canal))]
  .map((name) => {
    const canalSamples = samples
      .filter(({ canal }) => canal === name)
      .toSorted(newestFirst);
    const isCanal = canalSamples.some(({ point }) => /\bCanal /.test(point));
    return {
      name: `${isCanal ? "Canal" : "Bocatoma"} ${name}`,
      peak: peakManganese(canalSamples),
      latest: latestWithMetals(canalSamples),
      samples: canalSamples,
    };
  })
  .sort((a, b) => b.peak - a.peak || a.name.localeCompare(b.name, "es"));

export const latestSamples = canals
  .flatMap(({ latest }) => latest)
  .sort(
    (a, b) =>
      b.date.localeCompare(a.date) || peakManganese([b]) - peakManganese([a]),
  );

export const metalsWithinLimit = METAL_KEYS.filter((key) => {
  const { measured, exceeding } = countSinceReopening(key);
  return measured > 0 && exceeding === 0;
});

const dates = samples.map(({ date }) => date).toSorted();

export const canalSummary = {
  source: raw.source,
  updated: raw.updated,
  total: samples.length,
  from: dates[0],
  to: dates.at(-1)!,
  withoutMetalsSinceReopening: samples.filter(
    (sample) => sample.date >= REOPENED && !hasMetals(sample),
  ).length,
  sources: Object.entries(
    Object.groupBy(samples, ({ institution }) => institution),
  ).map(([institution, own]) => ({ institution, count: own!.length })),
};
