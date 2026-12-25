import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { dev } from "astro";

const opcion = (nombre, defecto) =>
  process.argv.find((arg) => arg.startsWith(`--${nombre}=`))?.split("=")[1] ??
  defecto;
const tema = opcion("tema", "oscuro");
const salida = resolve(opcion("salida", "public/og.png"));

const chrome = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].find((ruta) => ruta && existsSync(ruta));
if (!chrome)
  throw new Error("No se encontró Chrome. Indica su ruta en CHROME_PATH.");

const temporal = await mkdtemp(join(tmpdir(), "og-"));
const servidor = await dev({
  devToolbar: { enabled: false },
  logLevel: "error",
  server: { port: 4399 },
});
try {
  const url = `http://localhost:${servidor.address.port}/og`;
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status}`);
  const captura = join(temporal, "og.png");
  await promisify(execFile)(
    chrome,
    [
      "--headless=new",
      `--user-data-dir=${join(temporal, "perfil")}`,
      "--no-first-run",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--force-prefers-reduced-motion",
      "--window-size=1200,630",
      `--blink-settings=preferredColorScheme=${tema === "oscuro" ? 0 : 1}`,
      "--virtual-time-budget=8000",
      `--screenshot=${captura}`,
      url,
    ],
    { timeout: 60_000 },
  );
  const png = await readFile(captura);
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (width !== 1200 || height !== 630)
    throw new Error(`La captura mide ${width} × ${height}, no 1200 × 630.`);
  await writeFile(salida, png);
  console.log(`Imagen guardada en ${salida}`);
} finally {
  await servidor.stop();
  await rm(temporal, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
