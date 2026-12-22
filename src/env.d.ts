// Tipos mínimos do ambiente (sem depender dos tipos do Vite).
declare module "*.css";

interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly BASE_URL: string;
  /** só nos testes de tela: outro arquivo de senhas de líder (ver e2e/rodar.sh) */
  readonly VITE_ARQUIVO_LIDERES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
