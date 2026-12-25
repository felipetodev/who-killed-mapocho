import {
  AttributionControl,
  Map as MapaBase,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapMouseEvent,
  type StyleSpecification,
} from "maplibre-gl";
import type * as GeoJSON from "geojson";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { ComunaMapa, Lugar, MuestraEnMapa, Punto } from "./mapa";
import { teselasGoes, teselasSentinel, type Pasada } from "./satelite";

type Coleccion = GeoJSON.FeatureCollection;
export interface Geometria {
  cauces: Coleccion;
  canales: Coleccion;
  zonas: Coleccion;
  comunas: Coleccion;
}
export type Seleccion = { tipo: "muestra" | "lugar" | "comuna"; id: string };
export type Imagen =
  | { modo: "detalle" }
  | { modo: "fecha"; pasada: Pasada | null }
  | { modo: "nubes"; hora: string | null };

const INK = "#1b1a16";
const RECIBE = "#ffd23f";
const vacia = (): Coleccion => ({ type: "FeatureCollection", features: [] });
const punto = (
  coordinates: Punto,
  properties: Record<string, unknown>,
): GeoJSON.Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates },
});
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const CUENCA: [Punto, Punto] = [
  [-71.68, -33.8],
  [-70.24, -33.13],
];

const FLUJO = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
];

const texto = (size: number) => ({
  "text-font": ["Noto Sans Bold"],
  "text-size": size,
});
const halo = {
  "text-color": "#ffffff",
  "text-halo-color": INK,
  "text-halo-width": 1.6,
};

function estilo(geo: Geometria, comunas: ComunaMapa[]): StyleSpecification {
  const conImpacto = [
    "in",
    ["get", "nombre"],
    ["literal", comunas.map((c) => c.nombre)],
  ] as unknown as boolean;
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      detalle: {
        type: "raster",
        tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Imagen: Esri, Maxar, Earthstar Geographics",
      },
      relieve: {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        tileSize: 256,
        maxzoom: 13,
        encoding: "terrarium",
        attribution: "Relieve: Mapzen / AWS",
      },
      comunas: {
        type: "geojson",
        data: geo.comunas,
        promoteId: "nombre",
        attribution: "Comunas: IDE SMA",
      },
      canales: {
        type: "geojson",
        data: geo.canales,
        attribution: "Ríos: © OpenStreetMap",
      },
      cauces: { type: "geojson", data: geo.cauces },
      zonas: { type: "geojson", data: geo.zonas },
      muestras: { type: "geojson", data: vacia(), promoteId: "id" },
      lugares: { type: "geojson", data: vacia(), promoteId: "id" },
    },
    layers: [
      {
        id: "fondo",
        type: "background",
        paint: { "background-color": "#20251f" },
      },
      {
        id: "detalle",
        type: "raster",
        source: "detalle",
        paint: { "raster-saturation": -0.15, "raster-brightness-max": 0.88 },
      },
      {
        id: "comunas-rm",
        type: "line",
        source: "comunas",
        paint: {
          "line-color": "#ffffff",
          "line-opacity": 0.22,
          "line-width": 0.75,
        },
      },
      {
        id: "comunas",
        type: "fill",
        source: "comunas",
        filter: conImpacto,
        paint: {
          "fill-color": "#ffffff",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "elegida"], false],
            0.3,
            0.09,
          ],
        },
      },
      {
        id: "comunas-borde",
        type: "line",
        source: "comunas",
        filter: conImpacto,
        paint: {
          "line-color": "#ffffff",
          "line-opacity": 0.85,
          "line-width": [
            "case",
            ["boolean", ["feature-state", "elegida"], false],
            3,
            1.25,
          ],
        },
      },
      {
        id: "canales",
        type: "line",
        source: "canales",
        paint: {
          "line-color": RECIBE,
          "line-width": 2,
          "line-dasharray": [2, 1.5],
        },
      },
      {
        id: "zonas",
        type: "line",
        source: "zonas",
        paint: { "line-color": RECIBE, "line-width": 2 },
      },
      {
        id: "afluentes",
        type: "line",
        source: "cauces",
        filter: ["!", ["get", "recibe"]],
        paint: {
          "line-color": "#9fd3e0",
          "line-width": 1.75,
          "line-opacity": 0.85,
        },
      },
      {
        id: "cauce-borde",
        type: "line",
        source: "cauces",
        filter: ["get", "recibe"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": INK,
          "line-opacity": 0.7,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 14, 9],
        },
      },
      {
        id: "cauce",
        type: "line",
        source: "cauces",
        filter: ["get", "recibe"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": RECIBE,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2.75, 14, 5],
        },
      },
      {
        id: "cauce-flujo",
        type: "line",
        source: "cauces",
        filter: ["get", "recibe"],
        paint: {
          "line-color": "#8a5a00",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 14, 3],
          "line-dasharray": FLUJO[0],
        },
      },
      {
        id: "comunas-nombre",
        type: "symbol",
        source: "comunas",
        filter: conImpacto,
        minzoom: 9,
        layout: {
          ...texto(13),
          "text-field": ["get", "nombre"],
          "text-max-width": 7,
        },
        paint: { ...halo, "text-opacity": 0.9 },
      },
      {
        id: "lugares",
        type: "circle",
        source: "lugares",
        paint: {
          "circle-radius": [
            "case",
            ["boolean", ["feature-state", "elegida"], false],
            9,
            6,
          ],
          "circle-color": INK,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2.5,
        },
      },
      {
        id: "muestras",
        type: "circle",
        source: "muestras",
        layout: { "circle-sort-key": ["get", "nivel"] },
        paint: {
          "circle-radius": [
            "+",
            ["*", 2, ["get", "nivel"]],
            ["case", ["boolean", ["feature-state", "elegida"], false], 12, 8],
          ],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-opacity": ["case", [">", ["get", "dias"], 7], 0.4, 1],
          "circle-stroke-width": [
            "case",
            ["boolean", ["feature-state", "elegida"], false],
            4,
            2,
          ],
        },
      },
      {
        id: "muestras-valor",
        type: "symbol",
        source: "muestras",
        layout: {
          ...texto(14),
          "text-field": [
            "case",
            [">", ["get", "nivel"], 0],
            ["get", "corto"],
            "",
          ],
          "text-variable-anchor": ["left", "right", "bottom", "top"],
          "text-radial-offset": 1.35,
          "symbol-sort-key": ["-", 0, ["get", "nivel"]],
        },
        paint: halo,
      },
      {
        id: "lugares-nombre",
        type: "symbol",
        source: "lugares",
        minzoom: 8.2,
        layout: {
          ...texto(14),
          "text-field": ["get", "nombre"],
          "text-variable-anchor": ["left", "right", "top", "bottom"],
          "text-radial-offset": 0.9,
          "text-max-width": 9,
          "text-justify": "auto",
        },
        paint: halo,
      },
    ],
  };
}

export interface MapaGl {
  muestras(items: MuestraEnMapa[]): void;
  lugares(datos: Record<string, string>): void;
  imagen(imagen: Imagen): void;
  capa(capa: "comunas" | "canales" | "lugares", visible: boolean): void;
  relieve(activo: boolean): void;
  elegir(seleccion: Seleccion | null): void;
  volar(centro: Punto, zoom: number): void;
  verTodo(): void;
  destruir(): void;
}

interface Opciones {
  geometria: Geometria;
  comunas: ComunaMapa[];
  lugares: Lugar[];
  alElegir: (seleccion: Seleccion | null) => void;
}

export function crearMapa(
  container: HTMLElement,
  { geometria, comunas, lugares, alElegir }: Opciones,
): Promise<MapaGl> {
  setWorkerUrl(workerUrl);
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ancho = container.clientWidth > 700;
  const encuadre = {
    padding: {
      top: 56,
      bottom: 48,
      left: ancho ? 40 : 24,
      right: ancho ? 130 : 40,
    },
  };

  return new Promise((resolve, reject) => {
    const map = new MapaBase({
      container,
      style: estilo(geometria, comunas),
      bounds: CUENCA,
      fitBoundsOptions: encuadre,
      maxBounds: [
        [-73, -35],
        [-69, -32],
      ],
      minZoom: 6.5,
      maxZoom: 17,
      maxPitch: 75,
      attributionControl: false,
      cooperativeGestures: true,
      locale: {
        "CooperativeGesturesHandler.WindowsHelpText":
          "Usa Ctrl + rueda para acercar el mapa",
        "CooperativeGesturesHandler.MacHelpText":
          "Usa ⌘ + rueda para acercar el mapa",
        "CooperativeGesturesHandler.MobileHelpText":
          "Usa dos dedos para mover el mapa",
        "NavigationControl.ZoomIn": "Acercar",
        "NavigationControl.ZoomOut": "Alejar",
        "NavigationControl.ResetBearing": "Volver al norte",
        "AttributionControl.ToggleAttribution": "Ver fuentes de las imágenes",
        "Map.Title": "Mapa",
      },
    });
    map.addControl(
      new NavigationControl({ visualizePitch: true }),
      "top-right",
    );
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");

    let cargado = false;
    map.on("error", ({ error }) => {
      if (cargado) return;
      map.remove();
      reject(error);
    });

    map.once("style.load", () => {
      cargado = true;
      let reloj = 0;
      let paso = 0;
      if (!quieto) {
        reloj = window.setInterval(() => {
          if (document.hidden) return;
          paso = (paso + 1) % FLUJO.length;
          map.setPaintProperty("cauce-flujo", "line-dasharray", FLUJO[paso]);
        }, 90);
      }

      const TIPOS = {
        muestras: "muestra",
        lugares: "lugar",
        comunas: "comuna",
      } as const;
      const bajo = ({ point }: MapMouseEvent) => {
        const cerca = map.queryRenderedFeatures(
          [
            [point.x - 10, point.y - 10],
            [point.x + 10, point.y + 10],
          ],
          { layers: ["muestras", "lugares"] },
        );
        const feature =
          cerca.find((f) => f.layer.id === "muestras") ??
          cerca[0] ??
          map.queryRenderedFeatures(point, { layers: ["comunas"] })[0];
        return feature
          ? { tipo: TIPOS[feature.layer.id as keyof typeof TIPOS], feature }
          : null;
      };
      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 16,
        className: "mapa-popup",
      });
      map.on("click", (event) => {
        const hit = bajo(event);
        alElegir(hit && { tipo: hit.tipo, id: String(hit.feature.id) });
      });
      map.on("mousemove", (event) => {
        const hit = bajo(event);
        map.getCanvas().style.cursor = hit ? "pointer" : "";
        if (hit?.tipo !== "muestra") return void popup.remove();
        const { nombre, valor, comparacion } = hit.feature.properties;
        const box = document.createElement("div");
        for (const [tag, content] of [
          ["strong", nombre],
          ["span", valor],
          ["span", comparacion],
        ]) {
          const line = document.createElement(tag);
          line.textContent = content;
          box.append(line);
        }
        popup
          .setLngLat(
            (hit.feature.geometry as GeoJSON.Point).coordinates as Punto,
          )
          .setDOMContent(box)
          .addTo(map);
      });
      map.on("mouseout", () => popup.remove());

      let imagenes: string[] = [];
      let vista = { pitch: 0, bearing: 0 };
      let elegida: { source: string; id: string } | null = null;
      const FUENTES = {
        muestra: "muestras",
        lugar: "lugares",
        comuna: "comunas",
      } as const;

      resolve({
        muestras(items) {
          (map.getSource("muestras") as GeoJSONSource).setData({
            type: "FeatureCollection",
            features: items.map(({ ubicacion, lectura, dias }) =>
              punto(ubicacion.punto, {
                id: ubicacion.id,
                nombre: ubicacion.nombre,
                dias,
                ...lectura,
              }),
            ),
          });
        },
        lugares(datos) {
          (map.getSource("lugares") as GeoJSONSource).setData({
            type: "FeatureCollection",
            features: lugares.map((l) =>
              punto(l.punto, {
                id: l.id,
                nombre: datos[l.id] ? `${l.nombre}\n${datos[l.id]}` : l.nombre,
              }),
            ),
          });
        },
        imagen(nueva) {
          for (const id of imagenes) {
            map.removeLayer(id);
            map.removeSource(id);
          }
          imagenes = [];
          const agregar = (
            id: string,
            source: Parameters<typeof map.addSource>[1],
            paint: object = {},
          ) => {
            map.addSource(id, source);
            map.addLayer(
              {
                id,
                type: "raster",
                source: id,
                paint: {
                  "raster-fade-duration": quieto ? 0 : 300,
                  "raster-brightness-max": 0.88,
                  ...paint,
                },
              },
              "comunas-rm",
            );
            imagenes.push(id);
          };
          if (nueva.modo === "fecha") {
            for (const { id, bbox } of nueva.pasada?.escenas ?? []) {
              agregar(id, {
                type: "raster",
                tiles: [teselasSentinel(id)],
                tileSize: 256,
                minzoom: 7,
                maxzoom: 14,
                bounds: bbox,
                attribution: "Sentinel-2: Copernicus, vía Planetary Computer",
              });
            }
          } else if (nueva.modo === "nubes" && nueva.hora) {
            agregar(
              "goes",
              {
                type: "raster",
                tiles: [teselasGoes(nueva.hora)],
                tileSize: 256,
                maxzoom: 7,
                attribution: "GOES-19: NOAA, vía NASA GIBS",
              },
              { "raster-opacity": 0.78 },
            );
          }
        },
        capa(capa, visible) {
          const ids = {
            comunas: [
              "comunas",
              "comunas-borde",
              "comunas-nombre",
              "comunas-rm",
            ],
            canales: ["canales"],
            lugares: ["lugares", "lugares-nombre", "zonas"],
          }[capa];
          for (const id of ids)
            map.setLayoutProperty(
              id,
              "visibility",
              visible ? "visible" : "none",
            );
        },
        relieve(activo) {
          if (activo === Boolean(map.getTerrain())) return;
          map.setTerrain(
            activo ? { source: "relieve", exaggeration: 1.3 } : null,
          );
          vista = activo
            ? { pitch: 62, bearing: 20 }
            : { pitch: 0, bearing: 0 };
          map.easeTo({ ...vista, duration: quieto ? 0 : 900 });
        },
        elegir(seleccion) {
          if (elegida) map.setFeatureState(elegida, { elegida: false });
          elegida = seleccion && {
            source: FUENTES[seleccion.tipo],
            id: seleccion.id,
          };
          if (elegida) map.setFeatureState(elegida, { elegida: true });
        },
        volar: (center, zoom) =>
          void map.flyTo({
            center,
            zoom,
            ...vista,
            duration: quieto ? 0 : 1800,
          }),
        verTodo: () =>
          void map.fitBounds(CUENCA, {
            ...encuadre,
            ...vista,
            duration: quieto ? 0 : 1200,
          }),
        destruir() {
          clearInterval(reloj);
          map.remove();
        },
      });
    });
  });
}
