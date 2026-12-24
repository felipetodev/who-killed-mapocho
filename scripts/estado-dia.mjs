// Guarda el "Estado del día" del Reporte Mapocho en src/data/estado_dia.json.
// Uso: bun run estado
// Se corre desde un computador: gob.cl no admite consultas desde los servidores de Vercel.
import { writeFile } from "node:fs/promises";
import { leerReporte } from "../src/lib/envivo.ts";

const { datos, error } = await leerReporte();
if (error) {
  console.error(`No se guardó nada. gob.cl: ${error}`);
  process.exit(1);
}
const reporte = { consultado: new Date().toISOString(), ...datos };
await writeFile(new URL("../src/data/estado_dia.json", import.meta.url), `${JSON.stringify(reporte, null, 2)}\n`);
for (const { titulo, valor, fuente } of reporte.estados) console.log(`${titulo}: ${valor} (${fuente})`);
