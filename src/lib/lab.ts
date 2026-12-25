import type { LabNumericField, LabSample } from "./types";

export const LAB_FIELDS: {
  key: LabNumericField;
  label: string;
  unit: string;
}[] = [
  { key: "ph", label: "pH", unit: "" },
  { key: "manganese_mg_l", label: "Manganeso", unit: "mg/L" },
  { key: "copper_mg_l", label: "Cobre", unit: "mg/L" },
  { key: "iron_mg_l", label: "Hierro", unit: "mg/L" },
  { key: "aluminum_mg_l", label: "Aluminio", unit: "mg/L" },
  { key: "zinc_mg_l", label: "Zinc", unit: "mg/L" },
  { key: "sulfate_mg_l", label: "Sulfatos", unit: "mg/L" },
  { key: "conductivity_uS_cm", label: "Conductividad", unit: "µS/cm" },
  { key: "arsenic_mg_l", label: "Arsénico", unit: "mg/L" },
  { key: "cadmium_mg_l", label: "Cadmio", unit: "mg/L" },
  { key: "selenium_mg_l", label: "Selenio", unit: "mg/L" },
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
    (latest, sample) =>
      sample.sample_date > latest ? sample.sample_date : latest,
    samples[0]?.sample_date ?? "",
  );
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "es"));
}
