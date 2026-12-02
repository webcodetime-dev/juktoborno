import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: "admin",
  envDir: "..",
  publicDir: "public",
  base: process.env.VITE_BASE ?? "/",
  plugins: [react()],
  resolve: { alias: { "@shared": fileURLToPath(new URL("./shared", import.meta.url)), "@site": fileURLToPath(new URL("../web/src", import.meta.url)) } },
  build: { outDir: "../dist/admin", emptyOutDir: true },
});
