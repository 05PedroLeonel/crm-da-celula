// Grava as senhas de líder do site em public/lideres.json (cofres cifrados; as senhas nunca são gravadas).
// Elas liberam o "Criar a gestão" na página inicial.
//
// Uso:  node scripts/senhas-lideres.ts < arquivo-com-as-senhas
// Uma senha por linha (digitadas ou enviadas por pipe):
// - cada linha comum é uma senha pessoal de líder (cria a gestão de uma célula, para valer);
// - linhas que começam com "geral:" são senhas gerais (criam gestões temporárias, de 3 dias).
// O arquivo novo substitui o antigo: mande sempre a lista inteira.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { normalizarSenha } from "../src/lib/celula.ts";
import { fecharLideres } from "../src/lib/porteiro.ts";

async function lerLinhas(): Promise<string[]> {
  if (!process.stdin.isTTY) {
    let s = "";
    for await (const parte of process.stdin) s += parte;
    return s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lista: string[] = [];
  for (;;) {
    const s = (await rl.question(`Senha ${lista.length + 1} (comece com "geral:" para senha geral; Enter vazio termina): `)).trim();
    if (!s) break;
    lista.push(s);
  }
  rl.close();
  return lista;
}

const linhas = await lerLinhas();
const senhas = linhas.map((l) =>
  /^geral:/i.test(l) ? { senha: l.replace(/^geral:\s*/i, ""), tipo: "geral" as const } : { senha: l, tipo: "pessoal" as const },
);
if (!senhas.length || senhas.some((s) => normalizarSenha(s.senha).length < 8)) {
  console.error("Informe as senhas, cada uma com 8 caracteres ou mais (sem contar espaços).");
  process.exit(1);
}
const unicas = new Set(senhas.map((s) => normalizarSenha(s.senha)));
if (unicas.size !== senhas.length) {
  console.error("Tem senha repetida (maiúsculas, acentos e espaços não fazem diferença).");
  process.exit(1);
}

const arquivo = await fecharLideres(senhas);
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destino = path.join(raiz, "public", "lideres.json");
await writeFile(destino, JSON.stringify(arquivo));
const pessoais = senhas.filter((s) => s.tipo === "pessoal").length;
const gerais = senhas.length - pessoais;
console.log(
  `${path.relative(raiz, destino)}: ${pessoais} ${pessoais === 1 ? "senha pessoal" : "senhas pessoais"} e ${gerais} ${gerais === 1 ? "senha geral" : "senhas gerais"}.`,
);
