import raw from "../data/canal_samples.json";
import {
  CANAL_KEYS,
  highestValue,
  readCanalValue,
  REOPENED,
  type CalendarCanal,
  type CanalKey,
  type CanalSample,
} from "./canal-values";

const METAL_KEYS = CANAL_KEYS.filter(
  (key) => key !== "ph" && key !== "sulfate_mg_l",
);
const samples = raw.samples as CanalSample[];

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

function latestManganese(canalSamples: CanalSample[]) {
  const latest = canalSamples.find((sample) =>
    readCanalValue(sample, "manganese_mg_l"),
  );
  if (!latest) return { reopened: false, amount: 0 };
  const sameDay = canalSamples.filter(({ date }) => date === latest.date);
  return {
    reopened: latest.date >= REOPENED,
    amount: highestValue(sameDay, "manganese_mg_l")!.amount,
  };
}

const newestFirst = (a: CanalSample, b: CanalSample) =>
  b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

export const canals = [...new Set(samples.map(({ canal }) => canal))]
  .map((name) => {
    const canalSamples = samples
      .filter(({ canal }) => canal === name)
      .toSorted(newestFirst);
    const isCanal = canalSamples.some(({ point }) => /\bCanal /.test(point));
    return {
      name: `${isCanal ? "Canal" : "Bocatoma"} ${name}`,
      latest: latestManganese(canalSamples),
      samples: canalSamples,
    };
  })
  .sort(
    (a, b) =>
      Number(b.latest.reopened) - Number(a.latest.reopened) ||
      b.latest.amount - a.latest.amount ||
      a.name.localeCompare(b.name, "es"),
  );

export const sampleOrigin = ({ commune, institution }: CanalSample) =>
  [commune, institution].filter(Boolean).join(" · ");

export const calendarCanals: CalendarCanal[] = canals.map(
  ({ name, samples: canalSamples }) => ({
    name,
    samples: canalSamples.map((sample) => ({
      id: sample.id,
      date: sample.date,
      point: sample.point,
      origin: sampleOrigin(sample),
      values: sample.values,
    })),
  }),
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
