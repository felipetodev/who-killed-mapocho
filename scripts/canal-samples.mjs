import { writeFile } from "node:fs/promises";

const SOURCE =
  "https://repositoriodeis.minsal.cl/Publicaciones/vigilancia_calidad_de_aguas.html";
const DATA_START = "event:cut}=";
const PARAMETERS = {
  pH: "ph",
  Manganeso: "manganese_mg_l",
  Cobre: "copper_mg_l",
  Hierro: "iron_mg_l",
  Sulfato: "sulfate_mg_l",
  Arsénico: "arsenic_mg_l",
  Cadmio: "cadmium_mg_l",
};
const FRACTIONS = {
  "no aplica": "total",
  total: "total",
  disuelta: "dissolved",
  "no especificada": "unspecified",
};
const SIGNS = {
  cuantificado: "",
  "bajo el límite": "< ",
  "sobre el límite": "> ",
};

function fail(reason) {
  console.error(`No se guardó nada. Plataforma del Minsal: ${reason}`);
  process.exit(1);
}

function parsePage(html) {
  const start = html.indexOf(DATA_START);
  if (start < 0) fail("la página cambió y no se encontraron los datos");
  const line = html.slice(start + DATA_START.length).split("\n", 1)[0];
  try {
    return JSON.parse(line.replace(/;\s*$/, ""));
  } catch {
    return fail("la página cambió y los datos no se pudieron leer");
  }
}

const response = await fetch(SOURCE, {
  headers: { "User-Agent": "Mozilla/5.0" },
  signal: AbortSignal.timeout(90_000),
}).catch((error) => fail(error.message));
if (!response.ok) fail(`respondió ${response.status}`);
const {
  M: samples,
  S: series,
  E: states,
  R: results,
  readme,
} = parsePage(await response.text());

const canals = new Map();
samples.forEach(([institution, id, , region, commune, point, date], index) => {
  const canal = point?.match(/^(?:Bocatoma, )?Canal ([^,—]+)/)?.[1].trim();
  if (institution === "SEREMI" && canal)
    canals.set(index, { id, canal, point, commune, region, date, values: {} });
});
for (const [sampleIndex, seriesIndex, state, value, limit] of results) {
  const sample = canals.get(sampleIndex);
  if (!sample) continue;
  const [parameter, fraction, unit] = series[seriesIndex];
  const key = PARAMETERS[parameter];
  if (!key) continue;
  const sign = SIGNS[states[state]];
  const type = FRACTIONS[fraction];
  if (sign === undefined || !type || (key !== "ph" && unit !== "mg/L"))
    fail(`no se reconoce un resultado de ${sample.id} (${parameter})`);
  const number = String(value ?? limit).replace(".", ",");
  sample.values[key] = { ...sample.values[key], [type]: `${sign}${number}` };
}
if (canals.size === 0) fail("no hay muestras de canales");

const updated = readme
  .find(([title]) => title === "Última actualización")?.[2]
  .split("-")
  .reverse()
  .join("-");
if (!/^\d{4}-\d{2}-\d{2}$/.test(updated ?? ""))
  fail("no se encontró la fecha de actualización");

const saved = { source: SOURCE, updated, samples: [...canals.values()] };
await writeFile(
  new URL("../src/data/canal_samples.json", import.meta.url),
  `${JSON.stringify(saved, null, 2)}\n`,
);
console.log(`${canals.size} muestras de canales, actualizadas al ${updated}.`);
