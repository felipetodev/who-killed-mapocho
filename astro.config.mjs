// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://who-killed-mapocho.local",
  trailingSlash: "never",
  vite: {
    plugins: [tailwindcss()],
  },
});
