import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Rodando no host, o Django esta em localhost:8000. Dentro do container do
// frontend, "localhost" e o proprio container -- o alvo precisa ser o nome do
// servico do compose. Por isso o valor vem do ambiente, com o caso local como
// padrao: quem roda `npm run dev` na maquina nao precisa configurar nada.
const alvoApi = process.env.VITE_API_PROXY_TARGET ?? "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // A porta e fixa de proposito: se estiver ocupada, falhar e melhor do que o
    // Vite escolher outra em silencio e o CORS/CSRF do Django passar a recusar.
    strictPort: true,
    // Bind mount no Windows nao propaga evento de arquivo para o container; sem
    // polling o HMR fica mudo.
    watch: { usePolling: true, interval: 300 },
    proxy: {
      // O browser enxerga tudo na mesma origem (localhost:5173). Isso evita CORS
      // no desenvolvimento e faz o cookie de sessao do Django fluir naturalmente.
      // changeOrigin fica em false para o Host continuar sendo localhost:5173,
      // que e o valor presente em DJANGO_ALLOWED_HOSTS e CSRF_TRUSTED_ORIGINS.
      "/api": { target: alvoApi, changeOrigin: false },
    },
  },
});
