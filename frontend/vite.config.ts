import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // El backend corre en otro puerto. Con proxy, el frontend pide siempre a
    // /api (mismo origen) y no depende de la cabecera CORS del backend, que solo
    // esta abierta porque el MVP vive en local.
    proxy: {
      "/api": { target: "http://localhost:3001", changeOrigin: true },
    },
  },
});
