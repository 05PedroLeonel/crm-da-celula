// Prepara uma célula de teste nos relays locais para conferir o site no navegador.
// Uso: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/semente-local.ts
// Grava a gênese em public/celulas/ e mostra os links (líder e pessoas). Fica rodando (é o "celular do líder").
import { writeFile } from "node:fs/promises";
import * as Acoes from "../src/lib/acoes.ts";
import { criarGenese } from "../src/lib/genese.ts";
import { Motor } from "../src/lib/motor.ts";

const URLS = (process.env.RELAYS ?? "ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt").split(",");
const g = await criarGenese("Célula Soma", ["senha do lider"], {
  iteracoes: 5_000,
  pessoas: [
    { nome: "Pedro", cargo: "lider" },
    { nome: "Vitória", funcoes: ["lider-funcoes"] },
    { nome: "Karine", funcoes: ["lanche"] },
    { nome: "Gustavo", funcoes: ["dinamica"] },
    { nome: "Maddu", funcoes: ["louvor", "midia"] },
    { nome: "Julia", funcoes: ["midia"] },
    { nome: "Bernard", funcoes: ["midia"] },
    { nome: "Alice", funcoes: ["midia"] },
    { nome: "Isa", funcoes: ["midia"] },
    { nome: "Cat", funcoes: ["aniversarios"] },
    { nome: "Nina", funcoes: ["limpeza"] },
    { nome: "Vini" },
    { nome: "Pedrinho" },
  ],
});
await writeFile(new URL(`../public/celulas/${g.celula.id}.json`, import.meta.url), JSON.stringify({ formato: "crm-genese-1", docs: g.envelopes }));
const lider = await Motor.abrir(g.celula, URLS);
await lider.carregarGenese({ docs: g.envelopes });
await lider.entrarComoLider("senha do lider");
lider.conectar();
const base = `http://127.0.0.1:4331/?relay=${URLS.join(",")}`;
const id = (n: string) => g.ids.get(n) as string;
for (const n of ["Karine", "Vitória", "Gustavo", "Pedro"]) await Acoes.gerarConvite(lider, id(n));
Acoes.salvarPessoa(lider, id("Karine"), { whats: "31999990001", aniv: "12-19" });
Acoes.salvarPessoa(lider, id("Nina"), { whats: "31999990002" });
Acoes.salvarPessoa(lider, id("Maddu"), { whats: "31999990003" });
Acoes.salvarPessoa(lider, id("Gustavo"), { whats: "31999990004", discipulador: id("Pedro") });
Acoes.salvarPessoa(lider, id("Karine"), { discipulador: id("Pedro") });
const sid = Acoes.abrirSemana(lider, "2026-12-18");
Acoes.salvarFuncaoSemana(lider, sid, "dinamica", { quem: "Gustavo", detalhes: "Caça ao tesouro" });
Acoes.salvarEvento(lider, "ev1", { titulo: "Boliche da célula", data: "2026-12-27", hora: "19:00", local: "Shopping", descricao: "Cada um paga o seu.", tipo: "extra" });
Acoes.salvarPalavra(lider, "p1", { titulo: "O bom samaritano", data: "2026-12-11", quem: "Pedro", link: "https://youtu.be/exemplo", resumo: "Quem é o meu próximo? Lucas 10." });
await lider.publicarPendentes();
const links = {
  lider: `${base}#c=${g.celula.token}`,
  karine: Acoes.linkConvite(lider, id("Karine"), "", base.replace("?", "?") ),
  vitoria: Acoes.linkConvite(lider, id("Vitória"), "", base),
  gustavo: Acoes.linkConvite(lider, id("Gustavo"), "", base),
};
// linkConvite junta "#c=..." ao endereço: o ?relay= fica antes do #.
await writeFile(new URL("../.test-out/links.json", import.meta.url), JSON.stringify(links, null, 2));
console.log(JSON.stringify(links, null, 2));
console.log("pronto");
setInterval(() => {}, 60_000);
