import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { dev } from "astro";

const flag = (name, fallback) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1] ??
  fallback;
const theme = flag("tema", "oscuro");
const output = resolve(flag("salida", "public/og.png"));

const chrome = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].find((path) => path && existsSync(path));
if (!chrome)
  throw new Error("No se encontró Chrome. Indica su ruta en CHROME_PATH.");

const tempDir = await mkdtemp(join(tmpdir(), "og-"));
const server = await dev({
  devToolbar: { enabled: false },
  logLevel: "error",
  server: { port: 4399 },
});
try {
  const url = `http://localhost:${server.address.port}/og`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} respondió ${response.status}`);
  const screenshot = join(tempDir, "og.png");
  await promisify(execFile)(
    chrome,
    [
      "--headless=new",
      `--user-data-dir=${join(tempDir, "perfil")}`,
      "--no-first-run",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--force-prefers-reduced-motion",
      "--window-size=1200,630",
      `--blink-settings=preferredColorScheme=${theme === "oscuro" ? 0 : 1}`,
      "--virtual-time-budget=8000",
      `--screenshot=${screenshot}`,
      url,
    ],
    { timeout: 60_000 },
  );
  const png = await readFile(screenshot);
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (width !== 1200 || height !== 630)
    throw new Error(`La captura mide ${width} × ${height}, no 1200 × 630.`);
  await writeFile(output, png);
  console.log(`Imagen guardada en ${output}`);
} finally {
  await server.stop();
  await rm(tempDir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
