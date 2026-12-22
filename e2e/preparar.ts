// Gera public/lideres-e2e.json com uma senha de líder só de teste (a de E2E_SENHA_LIDER).
// O site lê esse arquivo no lugar de public/lideres.json quando roda com VITE_ARQUIVO_LIDERES=lideres-e2e.json
// (só no modo de desenvolvimento). O arquivo fica fora do Git e o e2e/rodar.sh apaga no fim.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fecharLideres } from "../src/lib/porteiro.ts";

const senha = process.env.E2E_SENHA_LIDER ?? "";
if (senha.replace(/\s+/g, "").length < 8) {
  console.error("Defina E2E_SENHA_LIDER (8 caracteres ou mais). Rode pelo e2e/rodar.sh.");
  process.exit(1);
}
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destino = path.join(raiz, "public", "lideres-e2e.json");
await writeFile(destino, JSON.stringify(await fecharLideres([{ senha, tipo: "pessoal" }])));
console.log("senha de líder de teste pronta: public/lideres-e2e.json");
