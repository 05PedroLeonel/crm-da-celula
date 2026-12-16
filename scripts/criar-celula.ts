// Cria uma célula nova e grava a "gênese" (configuração, funções e pessoas iniciais, cifradas)
// em public/celulas/<id>.json, para o site carregar mesmo que os relays percam as mensagens.
//
// Uso:  node scripts/criar-celula.ts "Nome da célula" [arquivo-de-pessoas.json]
// As senhas de líder são lidas da entrada padrão, uma por linha, e nunca são gravadas.
// O arquivo de pessoas (opcional) é uma lista: [{ "nome": "Karine", "cargo": "membro", "funcoes": ["lanche"] }, ...]
// Funções iniciais: lider-funcoes, lanche, dinamica, louvor, midia, aniversarios, limpeza.
// O comando mostra o link da célula (#c=...). Ele é a chave da célula: não coloque no código.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { normalizarSenha } from "../src/lib/celula.ts";
import { criarGenese, type PessoaInicial } from "../src/lib/genese.ts";

const nome = process.argv[2]?.trim() || "Minha célula";
const arquivoPessoas = process.argv[3];

async function lerLinhas(): Promise<string[]> {
  if (!process.stdin.isTTY) {
    let s = "";
    for await (const parte of process.stdin) s += parte;
    return s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lista: string[] = [];
  for (;;) {
    const s = (await rl.question(`Senha de líder ${lista.length + 1} (Enter vazio termina): `)).trim();
    if (!s) break;
    lista.push(s);
  }
  rl.close();
  return lista;
}

const senhas = await lerLinhas();
if (!senhas.length || senhas.some((s) => normalizarSenha(s).length < 8)) {
  console.error("Informe pelo menos uma senha de líder, cada uma com 8 caracteres ou mais (sem contar espaços).");
  process.exit(1);
}
const pessoas: PessoaInicial[] = arquivoPessoas ? JSON.parse(await readFile(arquivoPessoas, "utf8")) : [];

const g = await criarGenese(nome, senhas, { pessoas });
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pasta = path.join(raiz, "public", "celulas");
await mkdir(pasta, { recursive: true });
const arquivo = path.join(pasta, `${g.celula.id}.json`);
await writeFile(arquivo, JSON.stringify({ formato: "crm-genese-1", docs: g.envelopes }));

console.log(`Célula "${nome}" criada com ${senhas.length} ${senhas.length === 1 ? "senha" : "senhas"} de líder e ${pessoas.length} pessoas.`);
console.log(`Gênese: ${path.relative(raiz, arquivo)}`);
console.log(`Token (secreto): ${g.celula.token}`);
console.log(`Link: https://05pedroleonel.github.io/crm-da-celula/#c=${g.celula.token}`);
