import type { APIRoute } from "astro";
import emergencyData from "../../data/emergency_data.json";

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(emergencyData, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
};
