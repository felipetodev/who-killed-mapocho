import {
  AttributionControl,
  Map as MapLibreMap,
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
import type { MapCommune, Place, MappedSample, Point } from "./map";
import { goesTiles, sentinelTiles, type SatellitePass } from "./satellite";

type Collection = GeoJSON.FeatureCollection;
export interface MapGeometry {
  cauces: Collection;
  canales: Collection;
  zonas: Collection;
  comunas: Collection;
}
export type Selection = { kind: "sample" | "place" | "commune"; id: string };
export type MapImage =
  | { mode: "detail" }
  | { mode: "date"; pass: SatellitePass | null }
  | { mode: "clouds"; time: string | null };

const INK = "#1b1a16";
const DOWNSTREAM_COLOR = "#ffd23f";
const emptyCollection = (): Collection => ({
  type: "FeatureCollection",
  features: [],
});
const pointFeature = (
  coordinates: Point,
  properties: Record<string, unknown>,
): GeoJSON.Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates },
});
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const BASIN: [Point, Point] = [
  [-71.68, -33.8],
  [-70.24, -33.13],
];

const FLOW = [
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

const labelText = (size: number) => ({
  "text-font": ["Noto Sans Bold"],
  "text-size": size,
});
const halo = {
  "text-color": "#ffffff",
  "text-halo-color": INK,
  "text-halo-width": 1.6,
};

function mapStyle(
  geo: MapGeometry,
  communes: MapCommune[],
): StyleSpecification {
  const affectedOnly = [
    "in",
    ["get", "nombre"],
    ["literal", communes.map((c) => c.name)],
  ] as unknown as boolean;
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      detail: {
        type: "raster",
        tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
        tileSize: 256,
        maxzoom: 18,
        attribution: "Imagen: Esri, Maxar, Earthstar Geographics",
      },
      terrain: {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        tileSize: 256,
        maxzoom: 13,
        encoding: "terrarium",
        attribution: "Relieve: Mapzen / AWS",
      },
      communes: {
        type: "geojson",
        data: geo.comunas,
        promoteId: "nombre",
        attribution: "Comunas: IDE SMA",
      },
      canals: {
        type: "geojson",
        data: geo.canales,
        attribution: "Ríos: © OpenStreetMap",
      },
      courses: { type: "geojson", data: geo.cauces },
      zones: { type: "geojson", data: geo.zonas },
      samples: { type: "geojson", data: emptyCollection(), promoteId: "id" },
      places: { type: "geojson", data: emptyCollection(), promoteId: "id" },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": "#20251f" },
      },
      {
        id: "detail",
        type: "raster",
        source: "detail",
        paint: { "raster-saturation": -0.15, "raster-brightness-max": 0.88 },
      },
      {
        id: "communes-region",
        type: "line",
        source: "communes",
        paint: {
          "line-color": "#ffffff",
          "line-opacity": 0.22,
          "line-width": 0.75,
        },
      },
      {
        id: "communes",
        type: "fill",
        source: "communes",
        filter: affectedOnly,
        paint: {
          "fill-color": "#ffffff",
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            0.3,
            0.09,
          ],
        },
      },
      {
        id: "communes-border",
        type: "line",
        source: "communes",
        filter: affectedOnly,
        paint: {
          "line-color": "#ffffff",
          "line-opacity": 0.85,
          "line-width": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            3,
            1.25,
          ],
        },
      },
      {
        id: "canals",
        type: "line",
        source: "canals",
        paint: {
          "line-color": DOWNSTREAM_COLOR,
          "line-width": 2,
          "line-dasharray": [2, 1.5],
        },
      },
      {
        id: "zones",
        type: "line",
        source: "zones",
        paint: { "line-color": DOWNSTREAM_COLOR, "line-width": 2 },
      },
      {
        id: "tributaries",
        type: "line",
        source: "courses",
        filter: ["!", ["get", "recibe"]],
        paint: {
          "line-color": "#9fd3e0",
          "line-width": 1.75,
          "line-opacity": 0.85,
        },
      },
      {
        id: "course-border",
        type: "line",
        source: "courses",
        filter: ["get", "recibe"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": INK,
          "line-opacity": 0.7,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 14, 9],
        },
      },
      {
        id: "course",
        type: "line",
        source: "courses",
        filter: ["get", "recibe"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": DOWNSTREAM_COLOR,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2.75, 14, 5],
        },
      },
      {
        id: "course-flow",
        type: "line",
        source: "courses",
        filter: ["get", "recibe"],
        paint: {
          "line-color": "#8a5a00",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 14, 3],
          "line-dasharray": FLOW[0],
        },
      },
      {
        id: "communes-name",
        type: "symbol",
        source: "communes",
        filter: affectedOnly,
        minzoom: 9,
        layout: {
          ...labelText(13),
          "text-field": ["get", "nombre"],
          "text-max-width": 7,
        },
        paint: { ...halo, "text-opacity": 0.9 },
      },
      {
        id: "places",
        type: "circle",
        source: "places",
        paint: {
          "circle-radius": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            9,
            6,
          ],
          "circle-color": INK,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2.5,
        },
      },
      {
        id: "samples",
        type: "circle",
        source: "samples",
        layout: { "circle-sort-key": ["get", "level"] },
        paint: {
          "circle-radius": [
            "+",
            ["*", 2, ["get", "level"]],
            ["case", ["boolean", ["feature-state", "selected"], false], 12, 8],
          ],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-opacity": ["case", [">", ["get", "days"], 7], 0.4, 1],
          "circle-stroke-width": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            4,
            2,
          ],
        },
      },
      {
        id: "samples-value",
        type: "symbol",
        source: "samples",
        layout: {
          ...labelText(14),
          "text-field": [
            "case",
            [">", ["get", "level"], 0],
            ["get", "short"],
            "",
          ],
          "text-variable-anchor": ["left", "right", "bottom", "top"],
          "text-radial-offset": 1.35,
          "symbol-sort-key": ["-", 0, ["get", "level"]],
        },
        paint: halo,
      },
      {
        id: "places-name",
        type: "symbol",
        source: "places",
        minzoom: 8.2,
        layout: {
          ...labelText(14),
          "text-field": ["get", "name"],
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

export type MapLayer = "places" | "communes" | "canals";

export interface MapView {
  setSamples(items: MappedSample[]): void;
  setPlaces(labels: Record<string, string>): void;
  setImage(image: MapImage): void;
  setLayerVisible(layer: MapLayer, visible: boolean): void;
  setTerrain(enabled: boolean): void;
  select(selection: Selection | null): void;
  flyTo(center: Point, zoom: number): void;
  fitBasin(): void;
  destroy(): void;
}

interface MapOptions {
  geometry: MapGeometry;
  communes: MapCommune[];
  places: Place[];
  onSelect: (selection: Selection | null) => void;
}

export function createMap(
  container: HTMLElement,
  { geometry, communes, places, onSelect }: MapOptions,
): Promise<MapView> {
  setWorkerUrl(workerUrl);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = container.clientWidth > 700;
  const framing = {
    padding: {
      top: 56,
      bottom: 48,
      left: wide ? 40 : 24,
      right: wide ? 130 : 40,
    },
  };

  return new Promise((resolve, reject) => {
    const map = new MapLibreMap({
      container,
      style: mapStyle(geometry, communes),
      bounds: BASIN,
      fitBoundsOptions: framing,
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

    let loaded = false;
    map.on("error", ({ error }) => {
      if (loaded) return;
      map.remove();
      reject(error);
    });

    map.once("style.load", () => {
      loaded = true;
      let timer = 0;
      let step = 0;
      if (!reducedMotion) {
        timer = window.setInterval(() => {
          if (document.hidden) return;
          step = (step + 1) % FLOW.length;
          map.setPaintProperty("course-flow", "line-dasharray", FLOW[step]);
        }, 90);
      }

      const KIND_BY_LAYER = {
        samples: "sample",
        places: "place",
        communes: "commune",
      } as const;
      const featureAt = ({ point }: MapMouseEvent) => {
        const nearby = map.queryRenderedFeatures(
          [
            [point.x - 10, point.y - 10],
            [point.x + 10, point.y + 10],
          ],
          { layers: ["samples", "places"] },
        );
        const feature =
          nearby.find((f) => f.layer.id === "samples") ??
          nearby[0] ??
          map.queryRenderedFeatures(point, { layers: ["communes"] })[0];
        return feature
          ? {
              kind: KIND_BY_LAYER[
                feature.layer.id as keyof typeof KIND_BY_LAYER
              ],
              feature,
            }
          : null;
      };
      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 16,
        className: "map-popup",
      });
      map.on("click", (event) => {
        const hit = featureAt(event);
        onSelect(hit && { kind: hit.kind, id: String(hit.feature.id) });
      });
      map.on("mousemove", (event) => {
        const hit = featureAt(event);
        map.getCanvas().style.cursor = hit ? "pointer" : "";
        if (hit?.kind !== "sample") return void popup.remove();
        const { name, value, comparison } = hit.feature.properties;
        const box = document.createElement("div");
        for (const [tag, content] of [
          ["strong", name],
          ["span", value],
          ["span", comparison],
        ]) {
          const line = document.createElement(tag);
          line.textContent = content;
          box.append(line);
        }
        popup
          .setLngLat(
            (hit.feature.geometry as GeoJSON.Point).coordinates as Point,
          )
          .setDOMContent(box)
          .addTo(map);
      });
      map.on("mouseout", () => popup.remove());

      let imageIds: string[] = [];
      let camera = { pitch: 0, bearing: 0 };
      let selected: { source: string; id: string } | null = null;
      const SOURCE_BY_KIND = {
        sample: "samples",
        place: "places",
        commune: "communes",
      } as const;

      resolve({
        setSamples(items) {
          (map.getSource("samples") as GeoJSONSource).setData({
            type: "FeatureCollection",
            features: items.map(({ location, reading, days }) =>
              pointFeature(location.point, {
                id: location.id,
                name: location.name,
                days,
                ...reading,
              }),
            ),
          });
        },
        setPlaces(labels) {
          (map.getSource("places") as GeoJSONSource).setData({
            type: "FeatureCollection",
            features: places.map((l) =>
              pointFeature(l.point, {
                id: l.id,
                name: labels[l.id] ? `${l.name}\n${labels[l.id]}` : l.name,
              }),
            ),
          });
        },
        setImage(next) {
          for (const id of imageIds) {
            map.removeLayer(id);
            map.removeSource(id);
          }
          imageIds = [];
          const addRaster = (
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
                  "raster-fade-duration": reducedMotion ? 0 : 300,
                  "raster-brightness-max": 0.88,
                  ...paint,
                },
              },
              "communes-region",
            );
            imageIds.push(id);
          };
          if (next.mode === "date") {
            for (const { id, bbox } of next.pass?.scenes ?? []) {
              addRaster(id, {
                type: "raster",
                tiles: [sentinelTiles(id)],
                tileSize: 256,
                minzoom: 7,
                maxzoom: 14,
                bounds: bbox,
                attribution: "Sentinel-2: Copernicus, vía Planetary Computer",
              });
            }
          } else if (next.mode === "clouds" && next.time) {
            addRaster(
              "goes",
              {
                type: "raster",
                tiles: [goesTiles(next.time)],
                tileSize: 256,
                maxzoom: 7,
                attribution: "GOES-19: NOAA, vía NASA GIBS",
              },
              { "raster-opacity": 0.78 },
            );
          }
        },
        setLayerVisible(layer, visible) {
          const ids = {
            communes: [
              "communes",
              "communes-border",
              "communes-name",
              "communes-region",
            ],
            canals: ["canals"],
            places: ["places", "places-name", "zones"],
          }[layer];
          for (const id of ids)
            map.setLayoutProperty(
              id,
              "visibility",
              visible ? "visible" : "none",
            );
        },
        setTerrain(enabled) {
          if (enabled === Boolean(map.getTerrain())) return;
          map.setTerrain(
            enabled ? { source: "terrain", exaggeration: 1.3 } : null,
          );
          camera = enabled
            ? { pitch: 62, bearing: 20 }
            : { pitch: 0, bearing: 0 };
          map.easeTo({ ...camera, duration: reducedMotion ? 0 : 900 });
        },
        select(selection) {
          if (selected) map.setFeatureState(selected, { selected: false });
          selected = selection && {
            source: SOURCE_BY_KIND[selection.kind],
            id: selection.id,
          };
          if (selected) map.setFeatureState(selected, { selected: true });
        },
        flyTo: (center, zoom) =>
          void map.flyTo({
            center,
            zoom,
            ...camera,
            duration: reducedMotion ? 0 : 1800,
          }),
        fitBasin: () =>
          void map.fitBounds(BASIN, {
            ...framing,
            ...camera,
            duration: reducedMotion ? 0 : 1200,
          }),
        destroy() {
          clearInterval(timer);
          map.remove();
        },
      });
    });
  });
}
