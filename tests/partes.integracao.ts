// Multiplicação liberada no Painel de acesso, de ponta a ponta: quem foi liberado abre e mexe; quem não foi não
// abre; tirando o acesso, a chave troca. Rode com: RELAYS=ws://127.0.0.1:18831/mqtt node tests/partes.integracao.ts
import assert from "node:assert/strict";
import * as Acoes from "../src/lib/acoes.ts";
import { abrirToken } from "../src/lib/celula.ts";
import { criarGestao } from "../src/lib/gestao.ts";
import { Motor } from "../src/lib/motor.ts";
import { docDasPartes, partesAbertas } from "../src/lib/partes.ts";

const URLS = (process.env.RELAYS ?? "").split(",").filter(Boolean);
if (!URLS.length) throw new Error("Defina RELAYS (só relays locais).");
const motores: Motor[] = [];
async function esperar(desc: string, cond: () => boolean, ms = 25_000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`Tempo esgotado esperando: ${desc}`);
    for (const m of motores) await Acoes.manterMultiplicacao(m);
    await new Promise((r) => setTimeout(r, 200));
  }
  console.log("ok:", desc);
}
const { motor: lider } = await criarGestao({ celula: `Partes ${Date.now()}`, lideres: ["Pedro"], senha: "senha da celula", quem: 0 }, URLS, { iteracoes: 3000, iteracoesCofre: 3000 });
motores.push(lider);
lider.conectar();
await esperar("líder conectado", () => lider.conexao.conectados === URLS.length);
async function aparelho(nome: string, cargo: "membro" | "nucleo" | "lt") {
  const id = Acoes.novoId();
  Acoes.salvarPessoa(lider, id, { nome, cargo });
  const priv = await Acoes.gerarConvite(lider, id);
  const m = await Motor.abrir(await abrirToken(lider.celula.token), URLS);
  await m.definirPessoa({ id, priv });
  m.conectar();
  motores.push(m);
  return { id, m };
}
const bia = await aparelho("Bia", "nucleo");
const karine = await aparelho("Karine", "membro");
const lucas = await aparelho("Lucas", "lt");
await esperar("todos entram", () => [bia, karine, lucas].every((x) => x.m.conviteValido() === true));

Acoes.salvarDataDeMultiplicacao(lider, "2027-06-12");
Acoes.salvarCaminhada(lider, karine.id, { etapa: "consolidar", batismo: "central", destino: "fica" });
const v = (m: Motor) => Acoes.visaoAgora(m);
await esperar("LT sem a chave dos líderes (pelo link) vê e pode tudo na multiplicação", () => v(lucas.m).multiplicacao.data === "2027-06-12" && v(lucas.m).caminhada(karine.id).etapa === "consolidar");
assert.equal(partesAbertas(bia.m).size, 0, "núcleo sem liberar não abre nada");
assert.equal(docDasPartes(bia.m), undefined);
assert.throws(() => Acoes.salvarDataDeMultiplicacao(bia.m, "2027-01-01"), /não tem acesso/);

// libera ao núcleo só as submetas, com a data e a divisão
Acoes.salvarRegras(lider, "cargo:nucleo", { multiplicacao: { ler: "sim", data: "sim", dividir: "sim" } });
await esperar("Bia vê a data", () => v(bia.m).multiplicacao.data === "2027-06-12");
assert.ok(!partesAbertas(bia.m).has("caminhada") && v(bia.m).caminhada(karine.id).etapa === "", "caminhada continua fechada");
assert.equal(v(bia.m).caminhada(karine.id).destino, "fica", "o destino é da divisão");
await Acoes.salvarDataDeMultiplicacao(bia.m, "2027-07-10");
await Acoes.salvarCaminhada(bia.m, karine.id, { destino: "vai" });
assert.throws(() => Acoes.salvarMeta(bia.m, "todos", 20), /não tem acesso/);
await esperar("líder e LT recebem o que a Bia mudou", () => [lider, lucas.m].every((m) => v(m).multiplicacao.data === "2027-07-10" && v(m).caminhada(karine.id).destino === "vai"));
assert.equal(v(lider).caminhada(karine.id).batismo, "central", "o resto da caminhada não se perde");

// o LT muda a caminhada; depois a Bia perde o acesso
await Acoes.salvarCaminhada(lucas.m, karine.id, { etapa: "servir" });
await esperar("líder vê a etapa do LT, sem perder o destino", () => v(lider).caminhada(karine.id).etapa === "servir" && v(lider).caminhada(karine.id).destino === "vai");
Acoes.salvarRegras(lider, "cargo:nucleo", {});
await esperar("Bia perde o acesso", () => partesAbertas(bia.m).size === 0);
Acoes.salvarDataDeMultiplicacao(lider, "2027-08-14");
await esperar("com a chave nova, o LT segue vendo", () => v(lucas.m).multiplicacao.data === "2027-08-14");
assert.equal(v(bia.m).multiplicacao.data, "", "a Bia não vê mais");
assert.equal(v(lider).caminhada(karine.id).destino, "vai", "o que ela fez continua");
assert.equal(partesAbertas(karine.m).size, 0, "membro nunca abriu");
console.log("TUDO CERTO");
for (const m of motores) m.fechar();
process.exit(0);
