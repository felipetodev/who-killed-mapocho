import type { APIRoute } from "astro";
import geometry from "../../data/map_geometry.json";

export const GET: APIRoute = () => Response.json(geometry);
