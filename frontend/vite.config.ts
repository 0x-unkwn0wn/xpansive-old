import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { hostname } from "node:os";

export default defineConfig({
  plugins: [react()],
  // Las variables de entorno pertenecen al despliegue completo, no a un
  // workspace aislado. Vite sólo expone al navegador las que empiezan por
  // VITE_, por lo que las credenciales del backend no entran en el bundle.
  envDir: "..",
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
  },
  server: {
    // Tailscale llega por una interfaz distinta de loopback. Vite escucha solo
    // en localhost por defecto, dejando la API accesible pero no la interfaz.
    host: "0.0.0.0",
    port: 5173,
    // Las IP se admiten de serie; esto cubre tambien MagicDNS con el nombre
    // corto de esta maquina y los nombres completos del tailnet.
    allowedHosts: [hostname().toLowerCase(), ".ts.net"],
    // El backend corre en otro puerto. Con proxy, el frontend pide siempre a
    // /api (mismo origen) y no depende de la cabecera CORS del backend, que solo
    // esta abierta porque el MVP vive en local.
    proxy: {
      "/api": { target: "http://127.0.0.1:3001", changeOrigin: true },
    },
  },
  preview: {
    host: "0.0.0.0",
    allowedHosts: [hostname().toLowerCase(), ".ts.net"],
  },
});
