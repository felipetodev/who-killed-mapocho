import { readFile, writeFile } from "node:fs/promises";
import { leerReporte } from "../src/lib/envivo.ts";
import { conLectura, lecturaDelReporte } from "../src/lib/manganeso.ts";

const { datos, error } = await leerReporte();
if (error) {
  console.error(`No se guardó nada. gob.cl: ${error}`);
  process.exit(1);
}
const reporte = { consultado: new Date().toISOString(), ...datos };
await writeFile(
  new URL("../src/data/estado_dia.json", import.meta.url),
  `${JSON.stringify(reporte, null, 2)}\n`,
);
const historico = new URL(
  "../src/data/manganeso_san_enrique.json",
  import.meta.url,
);
const lecturas = conLectura(
  JSON.parse(await readFile(historico, "utf8")),
  lecturaDelReporte(reporte),
);
await writeFile(historico, `${JSON.stringify(lecturas, null, 2)}\n`);
for (const { titulo, valor, fuente } of reporte.estados)
  console.log(`${titulo}: ${valor} (${fuente})`);
