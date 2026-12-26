import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  base: "./",
  publicDir: "public",
  server: { allowedHosts: ["terminal.local"] },
  plugins: [tailwindcss(), viteSingleFile()],
  esbuild: { jsx: "automatic" },
});
