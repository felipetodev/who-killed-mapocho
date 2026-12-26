import { readFile, writeFile } from "node:fs/promises";
import { readReport } from "../src/lib/live-data.ts";
import { withReading, readingFromReport } from "../src/lib/manganese.ts";

const { data, error } = await readReport();
if (error) {
  console.error(`No se guardó nada. gob.cl: ${error}`);
  process.exit(1);
}
const report = { consultado: new Date().toISOString(), ...data };
await writeFile(
  new URL("../src/data/estado_dia.json", import.meta.url),
  `${JSON.stringify(report, null, 2)}\n`,
);
const historyFile = new URL(
  "../src/data/manganeso_san_enrique.json",
  import.meta.url,
);
const readings = withReading(
  JSON.parse(await readFile(historyFile, "utf8")),
  readingFromReport(report),
);
await writeFile(historyFile, `${JSON.stringify(readings, null, 2)}\n`);
for (const { titulo: title, valor: value, fuente: source } of report.estados)
  console.log(`${title}: ${value} (${source})`);
