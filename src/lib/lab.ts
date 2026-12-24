import type { LabNumericField, LabSample } from "./types";

export const LAB_FIELDS: {
  key: LabNumericField;
  label: string;
  unit: string;
  chart: boolean;
}[] = [
  { key: "ph", label: "pH", unit: "", chart: true },
  { key: "manganese_mg_l", label: "Manganeso", unit: "mg/L", chart: true },
  { key: "copper_mg_l", label: "Cobre", unit: "mg/L", chart: true },
  { key: "iron_mg_l", label: "Hierro", unit: "mg/L", chart: true },
  { key: "aluminum_mg_l", label: "Aluminio", unit: "mg/L", chart: true },
  { key: "zinc_mg_l", label: "Zinc", unit: "mg/L", chart: true },
  { key: "sulfate_mg_l", label: "Sulfatos", unit: "mg/L", chart: true },
  { key: "conductivity_uS_cm", label: "Conductividad", unit: "µS/cm", chart: false },
  { key: "arsenic_mg_l", label: "Arsénico", unit: "mg/L", chart: false },
  { key: "cadmium_mg_l", label: "Cadmio", unit: "mg/L", chart: false },
];

export function parseLabValue(raw: string | null): {
  kind: "number" | "below" | "missing" | "flag";
  value: number | null;
  display: string;
} {
  if (raw == null || raw.trim() === "") {
    return { kind: "missing", value: null, display: "—" };
  }
  const trimmed = raw.trim();
  if (trimmed === "**") {
    return { kind: "flag", value: null, display: "**" };
  }
  if (trimmed.startsWith("<")) {
    const numeric = Number(trimmed.replace("<", "").trim().replace(",", "."));
    return {
      kind: "below",
      value: Number.isFinite(numeric) ? numeric : null,
      display: trimmed,
    };
  }
  const numeric = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(numeric)) {
    return { kind: "flag", value: null, display: trimmed };
  }
  return { kind: "number", value: numeric, display: trimmed };
}

export function sampleSortKey(sample: LabSample): string {
  const time = sample.sample_time.padStart(5, "0");
  return `${sample.sample_date}T${time}`;
}

export function latestSampleDate(samples: LabSample[]): string {
  return samples.reduce(
    (latest, sample) => (sample.sample_date > latest ? sample.sample_date : latest),
    samples[0]?.sample_date ?? "",
  );
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "es"));
}

export interface ChartPoint {
  date: string;
  time: string;
  station: string;
  report: string;
  value: number;
  display: string;
}

export function chartPoints(samples: LabSample[], field: LabNumericField): ChartPoint[] {
  return samples
    .map((sample) => {
      const parsed = parseLabValue(sample[field]);
      if (parsed.kind !== "number" || parsed.value == null) return null;
      return {
        date: sample.sample_date,
        time: sample.sample_time,
        station: sample.station,
        report: sample.report,
        value: parsed.value,
        display: parsed.display,
      };
    })
    .filter((point): point is ChartPoint => point !== null)
    .sort((a, b) => `${a.date}T${a.time.padStart(5, "0")}`.localeCompare(`${b.date}T${b.time.padStart(5, "0")}`));
}

export function dailyExtremes(
  samples: LabSample[],
  field: LabNumericField,
  mode: "max" | "min",
): { date: string; value: number; display: string; station: string }[] {
  const byDate = new Map<string, { value: number; display: string; station: string }>();
  for (const sample of samples) {
    const parsed = parseLabValue(sample[field]);
    if (parsed.kind !== "number" || parsed.value == null) continue;
    const current = byDate.get(sample.sample_date);
    const better =
      !current ||
      (mode === "max" ? parsed.value > current.value : parsed.value < current.value);
    if (better) {
      byDate.set(sample.sample_date, {
        value: parsed.value,
        display: parsed.display,
        station: sample.station,
      });
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, rest]) => ({ date, ...rest }));
}
