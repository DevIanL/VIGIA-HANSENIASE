import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // O browser enxerga tudo na mesma origem (localhost:5173). Isso evita CORS
      // no desenvolvimento e faz o cookie de sessao do Django fluir naturalmente.
      "/api": { target: "http://localhost:8000", changeOrigin: false },
    },
  },
});
