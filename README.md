# Who killed Mapocho

Tablero cívico de datos abiertos sobre la emergencia ambiental de la mina Los Bronces (Anglo American) y el río Mapocho, en la Región Metropolitana de Chile.

El sitio está escrito en español (`es-CL`) y se construye con [Astro](https://astro.build). Todas las cifras, fechas y enlaces salen de `src/data/emergency_data.json`. Si un dato está pendiente —por ejemplo, resultados de laboratorio en la desembocadura del Maipo o informes DGA posteriores al 19 de diciembre de 2026— el tablero lo muestra como vacío, sin completar cifras.

Este proyecto **no** es un sitio oficial del Gobierno de Chile ni de la empresa.

## Qué incluye

- Estado actual y KPIs (contención, derrames, manganeso en San Enrique, plantas de agua potable, bocatomas, emergencia agrícola, Tribunal Ambiental y Sernageomin).
- Impacto en agua potable, agricultura, ecosistema costero y economía, con fuentes y vacíos declarados.
- Sección **Prensa**: notas de `press_news`, de la más reciente a la más antigua, con fuente, categoría, hora de Chile, resumen, puntos clave y enlaces al artículo y a X.
- Tabla filtrable de muestras del Laboratorio Ambiental de la DGA, más un resumen visual de pH y metales.
- Cronología de hechos verificados.
- Catálogo de fuentes abiertas oficiales.
- API estática: [`/api/emergency_data.json`](/api/emergency_data.json).

## Requisitos

- Node.js 22.12 o superior (el entorno de Astro 7 pide Node 22).
- npm.

## Cómo correrlo en local

```bash
npm install
npm run dev
```

Astro queda disponible en `http://localhost:4321`.

Para revisar tipos y generar el sitio estático:

```bash
npm run build
npm run preview
```

`npm run build` ejecuta `astro check` y luego `astro build`. El resultado queda en `dist/`.

## Cómo actualizar los datos

1. Reemplaza `src/data/emergency_data.json` con una nueva versión verificada del mismo esquema.
2. No inventes mediciones, fechas ni URLs. Si un informe aún no está publicado, déjalo fuera o documenta el vacío en los campos `gaps` / `note` del JSON.
3. Vuelve a ejecutar `npm run build`.

El endpoint público se genera en el build a partir de ese mismo archivo (`src/pages/api/emergency_data.json.ts`). No hay una segunda copia que mantener.

Campos principales del JSON:

- `metadata`: título, `last_updated` (America/Santiago), estado de contención y resumen.
- `timeline`: hechos con fecha y fuentes.
- `affected_areas`: origen, cauces, comunas, declaraciones y estaciones DGA.
- `measurements_and_impacts`: agua potable, laboratorio DGA, agricultura, costa y economía.
- `open_data_sources`: catálogo de fuentes oficiales.
- `press_news`: notas de prensa (`id`, `published_at`, `source`, `category`, `title`, `summary`, `highlights`, `article_url`, `x_post_url`). El tablero las muestra en la sección Prensa; basta con agregar un ítem al JSON para que aparezca.

## API abierta

El dataset completo se sirve en:

```text
GET /api/emergency_data.json
```

Ejemplo:

```bash
curl -sS "http://localhost:4321/api/emergency_data.json"
```

En producción, reemplaza el origen por la URL pública del sitio. La respuesta es `application/json` e incluye cabecera `Access-Control-Allow-Origin: *` para consumo desde otros orígenes.

La fuente estructurada original de laboratorio DGA es:

```text
https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/datos/informes.json
```

## Aviso

Los datos se recopilaron de fuentes oficiales y de prensa. El propio dataset advierte discrepancias, por ejemplo en superficie agrícola (Gobierno ~12.000 ha; SNA ~35.000 ha). El tablero reproduce esas diferencias en lugar de elegir una sola cifra.
