/// <reference types="vite/client" />

/** Variáveis `VITE_*` que o código lê de `import.meta.env` (definidas nos `.env.*`). */
interface ImportMetaEnv {
  /** `"true"` só no build da versão de testes: liga o botão de feedback. */
  readonly VITE_ENABLE_FEEDBACK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
