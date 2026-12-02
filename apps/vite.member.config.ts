import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: "member",
  envDir: "..",
  publicDir: "public",
  base: process.env.VITE_BASE ?? "/",
  plugins: [react()],
  resolve: { alias: { "@shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  build: { outDir: "../dist/member", emptyOutDir: true },
});
