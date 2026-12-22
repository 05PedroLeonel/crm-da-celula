import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { ORIGENS_DOS_RELAYS } from "./src/lib/relays.ts";

// Política de segurança de conteúdo do site publicado: só scripts próprios
// e conexões com o próprio site e os relays (a mesma lista que o transporte usa).
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${ORIGENS_DOS_RELAYS.join(" ")}`,
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
].join("; ");

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "crm-csp",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler: () => [
          { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" },
        ],
      },
    },
  ],
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 900 },
  server: { host: "127.0.0.1", port: 4331, strictPort: true },
});
