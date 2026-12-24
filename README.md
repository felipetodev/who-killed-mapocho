# Who killed Mapocho

Tablero cívico de datos abiertos sobre la emergencia ambiental de la mina Los Bronces (Anglo American) y el río Mapocho, en la Región Metropolitana de Chile.

El sitio está escrito en español (`es-CL`) y se construye con [Astro](https://astro.build). Todas las cifras, fechas y enlaces salen de `src/data/emergency_data.json`. Si un dato está pendiente —por ejemplo, resultados de laboratorio en la desembocadura del Maipo o informes DGA posteriores al 19 de diciembre de 2026— el tablero lo muestra como vacío, sin completar cifras.

Este proyecto **no** es un sitio oficial del Gobierno de Chile ni de la empresa.

## Páginas

- `/`: estado, agua de la llave, recomendaciones, descargas y otros temas, con texto literal del JSON; más abajo, el río y las comunas (buscador, cauces, estaciones y última muestra). El buscador es el único componente con React ([UI SDK](https://ui-sdk.dev)) y se carga al llegar a él.
- `/mapa`: mapa satelital de la contaminación, con muestras, lugares y comunas afectadas, línea de tiempo y estado del día en vivo.
- `/impacto`: agua potable, agricultura, ecosistema costero y economía, con fuentes y vacíos declarados; comunas, cauces y declaraciones administrativas.
- `/prensa`, `/prensa/extranjera` y `/prensa/calle`: notas y publicaciones de X e Instagram, de la más reciente a la más antigua.
- `/laboratorio`: muestras del Laboratorio Ambiental de la DGA, con filtros y resumen de pH y metales.
- `/cronologia`: hechos verificados.
- `/fuentes`: catálogo de fuentes, enlaces usados, estaciones DGA y API.
- [`/api/emergency_data.json`](/api/emergency_data.json): API estática.

Cada página es HTML estático e independiente; solo `/api/en-vivo.json` se ejecuta en el servidor (Vercel). El contenido se puede leer sin JavaScript.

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
3. Si falta un dato, anótalo en `src/data/missing_data.json`. El sitio no responde "sí" o "no" ni deduce nada que no esté escrito en `emergency_data.json`.
4. Vuelve a ejecutar `npm run build`.

### Prensa y publicaciones

`/prensa` tiene tres páginas: Oficial (`/prensa`), Extranjera (`/prensa/extranjera`) y La Calle (`/prensa/calle`). Se alimentan de `press_news` y de `src/data/press_feed.json`. Para agregar un tweet, una publicación de Instagram o una nota bastan su `url` y su `section`:

```json
{ "url": "https://www.instagram.com/p/DhTqvgeMWjO/", "section": "calle" }
```

- `section`: `oficial`, `extranjera` o `calle`.
- `source`, `title` y `text` son opcionales y van copiados literalmente. En X e Instagram son lo que se ve si el widget no carga.
- `published_at` solo hace falta en las notas: en X e Instagram la hora se obtiene del id.

Se usan los widgets oficiales de X e Instagram. `react-tweet` no sirve por ahora: al 23 de diciembre de 2026 X respondía 403 a la API que usa. Las publicaciones nuevas no aparecen solas; hay que agregarlas a la lista.

### Mapa de la contaminación (`/mapa`)

| Capa | Fuente | Frecuencia |
| --- | --- | --- |
| Estado del día | `gob.cl/reportemapocho` (se lee el HTML) | Se consulta cada 5 minutos |
| Muestras de agua | JSON del laboratorio de la DGA | Se consulta cada 5 minutos; los informes salen días después |
| Satélite por fecha | Sentinel-2, vía Planetary Computer | Una pasada cada 2 a 5 días |
| Nubes ahora | GOES-19, vía NASA GIBS | Cada 10 minutos |
| Detalle | Esri World Imagery | Imagen de referencia, sin fecha |

- `src/lib/envivo.ts` lee las dos fuentes oficiales para `/api/en-vivo.json`. Si una falla o cambia de formato, devuelve `null` y el mapa muestra los datos guardados, y lo dice.
- `src/lib/mapa.ts` tiene los límites de riego (NCh1333), los lugares y la ubicación de cada muestra. Una muestra solo va al mapa si su código o su nombre calzan con un lugar conocido; el resto se lista sin punto.
- Los textos de los lugares se buscan en `emergency_data.json`. Si un texto ya no está, el build falla: hay que actualizar el fragmento en `mapa.ts` o `mapa.astro`.
- `src/data/map_geometry.json` se regenera con `node scripts/geometria-mapa.mjs`.

### Mapa del río

El trazado de los ríos está en `src/data/river_geometry.json` y viene de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Las estaciones y la faena vienen de `emergency_data.json`.

El endpoint público se genera en el build a partir de ese mismo archivo (`src/pages/api/emergency_data.json.ts`). No hay una segunda copia que mantener.

Campos principales del JSON:

- `metadata`: título, `last_updated` (America/Santiago), estado de contención y resumen.
- `timeline`: hechos con fecha y fuentes.
- `affected_areas`: origen, cauces, comunas, declaraciones y estaciones DGA.
- `measurements_and_impacts`: agua potable, laboratorio DGA, agricultura, costa y economía.
- `open_data_sources`: catálogo de fuentes oficiales.
- `press_news`: notas de prensa (`id`, `published_at`, `source`, `category`, `title`, `summary`, `highlights`, `article_url`, `x_post_url`). El sitio las muestra en `/prensa`; basta con agregar un ítem al JSON para que aparezca.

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

`GET /api/en-vivo.json` entrega el estado del día y las muestras de la DGA desde el 25 de noviembre de 2026, leídos de las fuentes oficiales.

La fuente estructurada original de laboratorio DGA es:

```text
https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/datos/informes.json
```

## Aviso

Los datos se recopilaron de fuentes oficiales y de prensa. El propio dataset advierte discrepancias, por ejemplo en superficie agrícola (Gobierno ~12.000 ha; SNA ~35.000 ha). El tablero reproduce esas diferencias en lugar de elegir una sola cifra.
