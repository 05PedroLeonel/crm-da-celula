// Acrescenta senhas de líder a public/lideres.json sem mexer nas que já estão lá (mesmo sal, mesmas iterações).
// Não precisa das outras senhas: só das novas. Elas liberam o "Criar a gestão" na página inicial.
//
// Uso:  node scripts/adicionar-senha-lider.ts < arquivo-com-as-senhas-novas
// Uma senha por linha; linhas que começam com "geral:" são senhas gerais (gestões temporárias, de 3 dias).
// As senhas nunca são gravadas: o arquivo só ganha cofres cifrados. Senha que já vale é pulada.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizarSenha } from "../src/lib/celula.ts";
import { acrescentarLideres, arquivoLideresValido } from "../src/lib/porteiro.ts";

let entrada = "";
for await (const parte of process.stdin) entrada += parte;
const senhas = entrada
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => (/^geral:/i.test(l) ? { senha: l.replace(/^geral:\s*/i, ""), tipo: "geral" as const } : { senha: l, tipo: "pessoal" as const }));
if (!senhas.length || senhas.some((s) => normalizarSenha(s.senha).length < 8)) {
  console.error("Mande as senhas novas, uma por linha, cada uma com 8 caracteres ou mais (sem contar espaços).");
  process.exit(1);
}

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arquivo = path.join(raiz, "public", "lideres.json");
const atual: unknown = JSON.parse(await readFile(arquivo, "utf8"));
if (!arquivoLideresValido(atual)) {
  console.error("public/lideres.json não está no formato esperado. Use scripts/senhas-lideres.ts para montar do zero.");
  process.exit(1);
}
const { arquivo: novo, novas } = await acrescentarLideres(atual, senhas);
await writeFile(arquivo, JSON.stringify(novo));
console.log(`${novas} ${novas === 1 ? "senha nova" : "senhas novas"} (${senhas.length - novas} já valiam). Agora são ${novo.cofres.length} cofres.`);
