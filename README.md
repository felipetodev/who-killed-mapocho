# Mapocho Status

Tablero cívico de datos abiertos sobre la emergencia ambiental de la mina Los Bronces (Anglo American) y el río Mapocho, en la Región Metropolitana de Chile. Cada cifra, fecha y enlace sale de fuentes oficiales y de prensa; si un dato está pendiente, el tablero lo muestra como vacío.

<img width="1200" height="630" alt="og" src="https://github.com/user-attachments/assets/40a8850d-836d-4384-94a4-f346af0945f4" />

Es un proyecto independiente: **no** es un sitio oficial del Gobierno de Chile ni de ninguna empresa.

## Qué incluye

- **Estado de la emergencia** (`/`): el estado del día, agua de la llave, recomendaciones y el recorrido del agua de la mina al mar, comuna por comuna.
- **Mapa** (`/mapa`): la contaminación sobre imágenes de satélite, con muestras de agua, comunas afectadas y línea de tiempo.
- **Impacto** (`/impacto`): agua potable, agricultura, ecosistema costero y economía, con sus fuentes y los vacíos declarados.
- **Laboratorio** (`/laboratorio`): las muestras del Laboratorio Ambiental de la DGA, con filtros y un gráfico de pH y metales frente al límite para riego.
- **Prensa** (`/prensa`): notas oficiales y extranjeras por día, y publicaciones de X e Instagram.
- **Cronología y fuentes** (`/cronologia`, `/fuentes`): los hechos verificados y el catálogo de fuentes usadas.

## API abierta

El dataset completo se sirve como JSON, con `Access-Control-Allow-Origin: *` para usarlo desde otros sitios. También hay un histórico diario en `/data/index.json`.

```bash
curl -sS "http://localhost:4321/api/emergency_data.json"
```

## Colaborar

Para correrlo en local necesitas [Bun](https://bun.sh) y Node.js 22.12 o superior:

```bash
bun install
bun run dev
```

## Créditos

El trazado de los ríos viene de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Cuando las fuentes discrepan, por ejemplo en superficie agrícola, el tablero reproduce las diferencias en lugar de elegir una sola cifra.
