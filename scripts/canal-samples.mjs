import { writeFile } from "node:fs/promises";

const SOURCE =
  "https://repositoriodeis.minsal.cl/Publicaciones/vigilancia_calidad_de_aguas.html";
const DATA_PATTERN =
  /<script type="application\/json" id="datos-json">([\s\S]*?)<\/script>/;
const INSTITUTIONS = new Map([
  ["SEREMI", "Seremi de Salud"],
  ["SEREMI de Salud", "Seremi de Salud"],
  ["Ministerio de Agricultura", "Ministerio de Agricultura"],
]);
const STATE_MARKS = "=~!@";
const PARAMETERS = {
  pH: "ph",
  Manganeso: "manganese_mg_l",
  Cobre: "copper_mg_l",
  Hierro: "iron_mg_l",
  Sulfato: "sulfate_mg_l",
  Arsénico: "arsenic_mg_l",
  Cadmio: "cadmium_mg_l",
  Aluminio: "aluminum_mg_l",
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

function unpackResults(packed) {
  const results = [];
  let sampleIndex = -1;
  for (const group of packed.slice(1).split("|")) {
    const [, start, entries] = group.match(/^(?:(\d+):)?(.*)$/);
    sampleIndex = start === undefined ? sampleIndex + 1 : Number(start);
    for (const entry of entries.split(",")) {
      const match = entry.match(/^([0-9a-z]+)([=~!@])([^/]*)(?:\/(.*))?$/);
      if (!match) throw new Error(entry);
      const [, series, mark, value, limit] = match;
      results.push([
        sampleIndex,
        parseInt(series, 36),
        STATE_MARKS.indexOf(mark),
        value ? Number(value) : null,
        limit ? Number(limit) : null,
      ]);
    }
  }
  return results;
}

function parsePage(html) {
  const json = html.match(DATA_PATTERN)?.[1];
  if (!json) fail("la página cambió y no se encontraron los datos");
  try {
    const { M, P, S, E, R, readme } = JSON.parse(json);
    const samples = M.map(([place, id, date]) => {
      const [institution, , region, commune, point] = P[place];
      return { institution, id, region, commune, point, date };
    });
    return {
      samples,
      series: S,
      states: E,
      results: unpackResults(R),
      readme,
    };
  } catch {
    return fail("la página cambió y los datos no se pudieron leer");
  }
}

const response = await fetch(SOURCE, {
  headers: { "User-Agent": "Mozilla/5.0" },
  signal: AbortSignal.timeout(90_000),
}).catch((error) => fail(error.message));
if (!response.ok) fail(`respondió ${response.status}`);
const { samples, series, states, results, readme } = parsePage(
  await response.text(),
);

const canals = new Map();
const names = new Map();
samples.forEach((sample, index) => {
  const { institution, id, region, commune, point, date } = sample;
  const source = INSTITUTIONS.get(institution);
  const name = point
    ?.match(/^(?:Bocatoma, )?(?:Canal|Bocatoma) ([^,—(]+)/)?.[1]
    .trim();
  if (!source || !name) return;
  const key = name.toLowerCase();
  if (!names.has(key)) names.set(key, name);
  canals.set(index, {
    id,
    institution: source,
    canal: names.get(key),
    point,
    commune,
    region,
    date,
    values: {},
  });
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
