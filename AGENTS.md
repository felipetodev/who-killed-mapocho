# AGENTS.md

Guía para trabajar en este repositorio: cómo correrlo, cómo está armado y cómo actualizar sus datos.

## Reglas

- **No inventes datos.** Ninguna medición, fecha ni URL que no esté en las fuentes. Si falta un dato, se declara como vacío (ver "Cómo actualizar los datos").
- **Los componentes interactivos se construyen con [UI SDK](https://ui-sdk.dev)**, la base del sistema de diseño: nada de controles nativos sueltos cuando la librería tiene el componente. Antes de usarla, sigue el skill `ui-sdk` (`.claude/skills/ui-sdk`) y lee `node_modules/@ui-sdk/react/docs/llms.txt`.
- **El contenido se tiene que poder leer sin JavaScript.** Cada página es HTML estático; solo `/api/en-vivo.json` se ejecuta en el servidor.
- **Los estilos usan los tokens** de `src/styles/global.css`, no colores sueltos.
- **El código va en inglés; el contenido, en español (`es-CL`).** En inglés: variables, funciones, tipos, componentes, archivos de código, clases CSS y comentarios. En español: los textos del sitio, los mensajes de los scripts, las URL y sus anclas. Los nombres siguen el tema: bocatoma es `intake`; compuerta, `gate`; muestra, `sample`; lectura, `reading`; tramo del río, `reach`.
- **No se traducen los nombres ya publicados o guardados**: los archivos de `src/data/` y sus campos (`estados`, `valor`, `fuente`…), los campos de `/api/en-vivo.json`, los de la DGA, las secciones de `press_feed.json` (`oficial`, `extranjera`, `calle`), los comandos `bun run`, las opciones de `og.mjs` y el tema guardado en `localStorage`. Cambiarlos rompe datos, enlaces o preferencias.

## Requisitos

- Node.js 22.12 o superior (el entorno de Astro 7 pide Node 22).
- [Bun](https://bun.sh) para instalar dependencias y correr los scripts. No se usa npm: el lockfile es `bun.lock`.

## Cómo correrlo en local

```bash
bun install
bun run dev
```

Astro queda disponible en `http://localhost:4321`.

Para revisar tipos y generar el sitio estático:

```bash
bun run build
```

`bun run build` ejecuta `astro check` y luego `astro build`. El resultado queda en `.vercel/output/`. El adaptador de Vercel no admite `astro preview`: para ver la versión de producción se usa el preview que Vercel crea en cada PR.

## Diseño

- Los colores, la tipografía y las piezas comunes (`.headline`, `.row`, `.link`, `.tab-nav`…) están en `src/styles/global.css`. Cada color define su versión clara y oscura con `light-dark()`; los componentes usan los tokens, no colores sueltos.
- El tema sigue al sistema hasta que la persona lo cambia con el botón del encabezado. La elección se guarda en `localStorage` (`tema`).
- Las fuentes (Newsreader y Geist) se configuran en `astro.config.mjs`: se descargan en el build y se sirven desde el propio sitio.
- El río de la portada (`src/components/RiverHero.astro`) se dibuja en el build con `src/data/map_geometry.json`.

## Cómo actualizar los datos

1. Reemplaza `src/data/emergency_data.json` con una nueva versión verificada del mismo esquema.
2. No inventes mediciones, fechas ni URLs. Si un informe aún no está publicado, déjalo fuera o documenta el vacío en los campos `gaps` / `note` del JSON.
3. Si falta un dato, anótalo en `src/data/missing_data.json`. El sitio no responde "sí" o "no" ni deduce nada que no esté escrito en `emergency_data.json`.
4. Ejecuta `bun run snapshot` para guardar el día en `public/data/`.
5. Vuelve a ejecutar `bun run build`.

### Histórico diario

`bun run snapshot` copia `src/data/emergency_data.json` a `public/data/YYYY-MM-DD.json` y regenera `public/data/index.json`. La fecha sale de `metadata.last_updated` en America/Santiago; se puede forzar con `--date=YYYY-MM-DD`. El índice lista las fechas y los meses disponibles para un selector posterior. `bun run build` no escribe estos archivos: el snapshot es un paso explícito.

### Prensa y publicaciones

`/prensa` tiene tres pestañas: Oficial (`/prensa` y `/prensa/oficial`), Extranjera (`/prensa/extranjera`) y RRSS (`/prensa/rrss`). Las dos primeras muestran las notas; RRSS reúne todas las publicaciones de X e Instagram. Se alimentan solo de `src/data/press_feed.json`. Para agregar un tweet, una publicación de Instagram o una nota bastan su `url` y su `section`:

```json
{ "url": "https://www.instagram.com/p/DhTqvgeMWjO/", "section": "calle" }
```

- `section`: `oficial`, `extranjera` o `calle`. En una publicación es su origen, y RRSS permite filtrar por él. `calle` es solo para publicaciones de X o Instagram: si una nota la usa, el build falla. `/prensa/calle` redirige a `/prensa/rrss`.
- `source`, `title` y `text` son opcionales y van copiados literalmente. En X e Instagram son lo que se ve si el widget no carga.
- `published_at` solo hace falta en las notas: en X e Instagram la hora se obtiene del id.

Se usan los widgets oficiales de X e Instagram. `react-tweet` no sirve por ahora: al 23 de diciembre de 2026 X respondía 403 a la API que usa. Las publicaciones nuevas no aparecen solas; hay que agregarlas a la lista.

- `src/components/PressEdition.tsx` muestra un día a la vez: las tres notas con resumen más recientes y el resto por mañana, tarde y noche. Las notas sin `published_at` ni `date` quedan en "Sin fecha", y las que marcan las 00:00 en punto, en "Sin hora registrada".
- `src/components/PressSocial.tsx` muestra las publicaciones con su widget (`PressWidget.tsx`). Si no carga, quedan el texto y el enlace.
- `/prensa#id` y `/prensa/rrss#id` abren esa nota o publicación.
- Sin JavaScript se ve la lista completa, que está en el `<noscript>` de la página.

"Últimas noticias", en la portada (`src/components/LatestNews.astro`), muestra las cuatro entradas más recientes de la sección Oficial y enlaza a cada una en `/prensa`, o en `/prensa/rrss` si es una publicación. Una nota entra si tiene `title`, `published_at` y al menos uno de `category`, `country`, `summary` o `highlights`.

### Mapa de la contaminación (`/mapa`)

| Capa | Fuente | Frecuencia |
| --- | --- | --- |
| Estado del día | `gob.cl/reportemapocho` (se lee el HTML) | Copia manual, con su hora (`bun run estado`) |
| Muestras de agua | JSON del laboratorio de la DGA | Se consulta cada 5 minutos; los informes salen días después |
| Detalle | Esri World Imagery | Imagen de referencia, sin fecha |

- `bun run estado` copia el "Estado del día" del Reporte Mapocho en `src/data/estado_dia.json`. Hay que correrlo desde un computador y subir el cambio: gob.cl no admite consultas desde Vercel (Cloudflare pide verificación). Si la lectura falla, no toca el archivo.
- En la portada, la tarjeta de riego dibuja una barra por bocatoma: se cierran si el reporte dice "N de M bocatomas cerradas" y se abren si dice "N de M bocatomas abiertas" o "Se abren todas las bocatomas". En este último caso el total sale del último "N de M bocatomas" de `agriculture.facts`, en `emergency_data.json`.
- `bun run estado` también agrega la lectura de manganeso en San Enrique a `src/data/manganeso_san_enrique.json`. Hay que subir los dos archivos juntos: si falta el segundo, la portada muestra el último dato, pero pierde los intermedios.
- La tarjeta del manganeso (`ManganeseTrend.astro`) dibuja esas lecturas. El umbral sale del detalle del reporte, si viene en mg/L junto a "límite", "línea de captación" o "captar" (`THRESHOLD`, en `DailyStatus.astro`). El máximo, que va fuera de la escala, sale del último texto de `other_reported_measurements` que diga "manganeso" y "máximo del 19 de diciembre (47,7 mg/L)", con ese formato. Si el reporte informa otro lugar, la tarjeta muestra solo la cifra y el umbral. Si la cifra supera el límite de riego de `map.ts`, la tarjeta agrega "Sobre el límite para riego": es una comparación del sitio, no del reporte.
- La tarjeta "Descarga al estero" agrega "Anglo American sí informó filtraciones en esos días" solo si el reporte dice "Sin derrames al estero entre el 24 y el 27 de diciembre" (`DISPUTED_NO_SPILL`, en `DailyStatus.astro`). Es una aclaración del sitio, no del reporte, y enlaza a "Descargas de la mina" (`#descargas`).
- `/api/en-vivo.json` lee el laboratorio de la DGA. Si falla o cambia de formato, devuelve `null`, deja el motivo en `error` y el mapa usa las muestras de `emergency_data.json`.
- `src/lib/map.ts` tiene los límites de riego (NCh1333), los lugares y la ubicación de cada muestra. Una muestra solo va al mapa si su código o su nombre calzan con un lugar conocido; el resto se lista sin punto.
- Los textos de los lugares se buscan en `emergency_data.json`. Si un texto ya no está, el build falla: hay que actualizar el fragmento en `map.ts`.
- `src/data/map_geometry.json` se regenera con `node scripts/map-geometry.mjs`.

### Cronología (`/cronologia`)

- `src/components/TimelineExplorer.tsx` muestra un punto por hecho y, abajo, un hecho o un día completo. `/cronologia#dia-YYYY-MM-DD` abre ese día.
- La entrada de cada hecho es su primera frase, sin cambiar una palabra (`buildDays`, en `src/lib/timeline.ts`). Conviene que la primera frase de `event` diga lo principal y sea corta.
- Sin JavaScript se ve la lista completa, que está en el `<noscript>` de la página.

### Gráfico del laboratorio (`/laboratorio`)

- `src/lib/lab-chart.ts` compara cada muestra de `emergency_data.json` con el límite para riego. Los límites son los de `map.ts`, más los del zinc, el arsénico, el cadmio y el selenio (NCh1333, Tabla 1).
- Si dos informes repiten una muestra (mismo lugar, día y hora), se usa el que trae más valores. La tabla sí muestra todos. El agua potable rural (`isTapWater`: el nombre empieza con "APR") tampoco va al gráfico, porque no se compara con el límite para riego.
- El arsénico puede venir en dos filas del informe, una por método. Se copia el valor medido, no la marca (`**` o `***`) que remite a la otra fila. En el 407/26, `**` significa que sigue en análisis. En el 429/26, que es preliminar, el selenio viene como `****`: análisis pendiente. En el 428/26, preliminar, ese mismo caso es `**`. En el 430/26, el 431/26, el 432/26, el 433/26, el 439/26, el 440/26, el 441/26 y el 445/26, también preliminares, `*` es un análisis que aún no está listo.
- La línea une solo muestras del mismo lugar. Un lugar escrito de otra forma se reconoce igual si `locate` (`map.ts`) lo calza.
- "Agua en las bocatomas y canales de riego" (`IntakeResults.astro`) muestra `irrigation_monitoring`, de `emergency_data.json`: los totales de la última minuta de ACHIPIA. **Se reemplaza completo con cada minuta nueva.** Va aparte del gráfico y de la tabla, que son solo de la DGA. Lo que la minuta no informa va como `null`.

### Muestras canal por canal (`/laboratorio#canales`)

- `bun run canales` copia las muestras de canales de riego de la [plataforma del Ministerio de Salud](https://repositoriodeis.minsal.cl/Publicaciones/vigilancia_calidad_de_aguas.html) en `src/data/canal_samples.json`. El archivo no se edita a mano. Si la lectura falla o la página cambia, no lo toca. La página pesa unos 3 MB y trae los resultados comprimidos en un solo texto (`unpackResults`).
- Solo se copian los puntos de las Seremi de Salud y del Ministerio de Agricultura cuyo nombre empieza con "Canal" o "Bocatoma". El río, los esteros y el agua potable quedan fuera. Si la plataforma cambia el nombre de una institución, hay que agregarlo en `INSTITUTIONS`.
- `readCanalValue` (`src/lib/canal-values.ts`) elige el metal total; si no viene, el que no precisa la fracción, y si no, el disuelto. El sitio marca los dos últimos con "n" y "d". Los límites son los de `lab-chart.ts`.
- `src/components/CanalCalendar.tsx` muestra un calendario de canales por día: el color dice cuántas veces se supera el límite y, al tocar un día, aparecen sus muestras. Las columnas van de la primera a la última fecha de los datos y se agregan solas. La franja gris es el cierre de las bocatomas del Mapocho (`CLOSED` y `REOPENED`, en `canal-values.ts`).
- Sin JavaScript se ve el calendario del manganeso y la tabla con todas las muestras (`CanalTable.astro`), que está en el `<noscript>`.
- Los totales del texto se calculan solos desde la reapertura, el 25 de diciembre (`REOPENED`). Los de `emergency_data.json` se escriben a mano: hay que actualizarlos si cambian.

### Mapa del río

El trazado de los ríos está en `src/data/river_geometry.json` y viene de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Las estaciones y la faena vienen de `emergency_data.json`.

El endpoint público se genera en el build a partir de ese mismo archivo (`src/pages/api/emergency_data.json.ts`). No hay una segunda copia que mantener.

Campos principales del JSON:

- `metadata`: título, `last_updated` (America/Santiago), estado de la emergencia y resumen.
- `metadata.status`: el estado de este momento, en una a tres frases. La portada muestra solo la primera, que es el estado de la emergencia ("Emergencia activa."); si empieza así, la etiqueta va en rojo. **Se reemplaza en cada actualización; no se le agregan frases.** Lo nuevo va en `timeline` y en `src/data/press_feed.json`.
- `timeline`: hechos con fecha y fuentes. `time` (`HH:MM`, hora de Chile) es opcional. Se pueden agregar al final: `src/lib/timeline.ts` los ordena por fecha y hora, y los que no tienen hora van al final de su día.
- `affected_areas`: origen, cauces, comunas, declaraciones y estaciones DGA.
- `measurements_and_impacts`: agua potable, laboratorio DGA, agricultura, costa y economía.
- `open_data_sources`: catálogo de fuentes oficiales.

Las notas y publicaciones de prensa no van en este archivo: se agregan a `src/data/press_feed.json`.

## API en vivo

`GET /api/en-vivo.json` entrega las muestras de la DGA desde el 25 de noviembre de 2026, leídas del laboratorio. La fuente original es:

```text
https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/datos/informes.json
```
