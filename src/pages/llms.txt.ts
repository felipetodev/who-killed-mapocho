import type { APIRoute } from "astro";
import data from "../data/emergency_data.json";
import { formatDateTimeCL } from "../lib/format";

export const GET: APIRoute = ({ site }) => {
  const { last_updated, status, summary, disclaimer } = data.metadata;
  const enlace = (nombre: string, ruta: string, texto: string) =>
    `- [${nombre}](${new URL(ruta, site)}): ${texto}`;

  const texto = `# Observatorio Mapocho

> Tablero cívico independiente de datos abiertos sobre la emergencia ambiental de la mina Los Bronces (Anglo American) y el río Mapocho, en la Región Metropolitana de Chile. No es un sitio oficial del Gobierno de Chile ni de Anglo American.

Datos actualizados: ${formatDateTimeCL(last_updated)} (America/Santiago).

Estado: ${status}

Resumen: ${summary}

Al usar estos datos:

- ${disclaimer}
- La situación cambia durante el día: indica la fecha de actualización junto a cada dato.
- Cita la fuente original, que está enlazada en cada página y en el JSON.
- Los vacíos están declarados en los campos \`gaps\` y \`note\` del JSON. No los completes con estimaciones.

## Páginas

${[
  enlace(
    "Inicio",
    "/",
    "estado de la emergencia, agua de la llave, recomendaciones y recorrido del agua por comuna.",
  ),
  enlace(
    "Mapa",
    "/mapa",
    "muestras de agua, lugares y comunas afectadas sobre imágenes de satélite.",
  ),
  enlace(
    "Impacto",
    "/impacto",
    "agua potable, agricultura, costa y economía, con los vacíos declarados.",
  ),
  enlace(
    "Laboratorio",
    "/laboratorio",
    "muestras del Laboratorio Ambiental de la DGA, con pH, metales e informes en PDF.",
  ),
  enlace(
    "Cronología",
    "/cronologia",
    "hechos en orden de fecha, con sus fuentes.",
  ),
  enlace("Fuentes y API", "/fuentes", "catálogo de fuentes y estaciones DGA."),
  enlace("Prensa oficial", "/prensa", "organismos públicos y prensa chilena."),
  enlace(
    "Prensa extranjera",
    "/prensa/extranjera",
    "lo que publican medios de otros países.",
  ),
  enlace(
    "Redes sociales",
    "/prensa/rrss",
    "publicaciones de organismos, medios y personas en X e Instagram. Este sitio no verifica el contenido de las de La Calle.",
  ),
].join("\n")}

## Datos

${[
  enlace(
    "Dataset completo",
    "/api/emergency_data.json",
    "JSON con metadatos, cronología, áreas afectadas, mediciones, impactos y fuentes.",
  ),
  enlace(
    "Muestras de la DGA en vivo",
    "/api/en-vivo.json",
    "muestras leídas del laboratorio de la DGA. Si la lectura falla, `laboratorio` es `null` y `error` trae el motivo.",
  ),
  enlace(
    "Histórico diario",
    "/data/index.json",
    "índice de las copias diarias del dataset.",
  ),
].join("\n")}
`;

  return new Response(texto, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
