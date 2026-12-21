// Teste de ponta a ponta pelos relays (públicos de verdade ou locais), sem navegador.
// Simula o líder e três pessoas em aparelhos diferentes numa célula descartável, e apaga tudo no fim.
// Rode com: node tests/rede.integracao.ts
// (com brokers locais: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/rede.integracao.ts)
import assert from "node:assert/strict";
import mqtt from "mqtt";
import * as Acoes from "../src/lib/acoes.ts";
import { abrirToken, chavePessoalDoEndereco } from "../src/lib/celula.ts";
import { criarGenese } from "../src/lib/genese.ts";
import { aCobrar, mensagemDoGrupo } from "../src/lib/mensagem.ts";
import { Motor } from "../src/lib/motor.ts";
import { RELAYS_PADRAO } from "../src/lib/relay.ts";

const inicio = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - inicio) / 1000).toFixed(1)}s]`, ...a);

async function esperar(desc: string, cond: () => boolean, ms = 25_000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`Tempo esgotado esperando: ${desc}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  log("ok:", desc, `(${Date.now() - t0} ms)`);
}

const URLS = process.env.RELAYS ? process.env.RELAYS.split(",").filter(Boolean) : RELAYS_PADRAO;
const SID = "2026-12-18";

const g = await criarGenese("Célula de teste", ["Lider Um Teste"], {
  iteracoes: 5_000,
  pessoas: [
    { nome: "Pedro", cargo: "lider" },
    { nome: "Karine", funcoes: ["lanche"] },
    { nome: "Gustavo", funcoes: ["dinamica"] },
    { nome: "Bia", cargo: "nucleo" },
  ],
});
const id = (n: string) => g.ids.get(n) as string;
log("célula", g.celula.id);
const motores: Motor[] = [];
try {
  // Líder: abre pela gênese (como o site faz com o arquivo publicado) e entra com a senha.
  const lider = await Motor.abrir(g.celula, URLS);
  motores.push(lider);
  await lider.carregarGenese({ docs: g.envelopes });
  assert.equal(await lider.entrarComoLider("senha errada"), "senha");
  assert.equal(await lider.entrarComoLider("lider um teste"), "ok");
  lider.conectar();
  await esperar("líder conectado", () => lider.conexao.conectados === URLS.length);

  // Convites para Karine, Gustavo e Bia (o link leva a chave pessoal).
  const links = new Map<string, string>();
  for (const n of ["Karine", "Gustavo", "Bia"]) {
    await Acoes.gerarConvite(lider, id(n));
    links.set(n, Acoes.linkConvite(lider, id(n), "", "https://exemplo/") as string);
  }
  assert.match(links.get("Karine") as string, /#c=.+&eu=/);
  const sid = Acoes.abrirSemana(lider, SID);
  assert.equal(sid, SID);
  await lider.publicarPendentes();

  // Cada pessoa abre o próprio link num aparelho novo (sem gênese: tudo vem pelos relays).
  async function abrirPeloLink(link: string) {
    const hash = link.slice(link.indexOf("#"));
    const cel = await abrirToken(/c=([^&]+)/.exec(hash)?.[1] as string);
    const m = await Motor.abrir(cel, URLS);
    motores.push(m);
    await m.definirPessoa(chavePessoalDoEndereco(hash));
    m.conectar();
    return m;
  }
  const [karine, gustavo, bia] = await Promise.all(["Karine", "Gustavo", "Bia"].map((n) => abrirPeloLink(links.get(n) as string)));
  for (const [nome, m] of [["Karine", karine], ["Gustavo", gustavo], ["Bia", bia]] as const) {
    await esperar(`${nome} recebe a célula e a semana`, () => m.temConfiguracao() && Acoes.visaoDe(m).semanas.some((s) => s.id === SID));
    await esperar(`${nome}: convite válido`, () => m.conviteValido() === true);
  }
  assert.equal(karine.doc(karine.t.lid), undefined, "pessoa não lê o doc dos líderes");

  // Karine preenche o lanche; Gustavo tenta mexer no lanche (não vale) e preenche a dinâmica; Bia muda o local.
  const vk = Acoes.visaoDe(karine);
  const lanche = vk.semana(SID).momentos.find((x) => x.id === "lanche");
  assert.ok(lanche);
  Acoes.salvarFuncaoSemana(karine, SID, "lanche", { quem: "Karine", detalhes: "" });
  Acoes.salvarMomento(karine, SID, "lanche", {
    ...lanche,
    linhas: [
      { rotulo: "organizando", valor: "Karine" },
      { rotulo: "Tipo do lanche", valor: "Churrasco" },
    ],
  });
  Acoes.salvarFuncaoSemana(gustavo, SID, "lanche", { quem: "Gustavo invadindo", detalhes: "" });
  Acoes.salvarFuncaoSemana(gustavo, SID, "dinamica", { quem: "Gustavo", detalhes: "Caça ao tesouro" });
  const cab = Acoes.visaoDe(bia).semana(SID).cab;
  Acoes.salvarCabecalho(bia, SID, { ...cab, local: "Casa da Bia" });
  Acoes.novaIdeia(bia, "Boliche no sábado");
  await Promise.all([karine, gustavo, bia].map((m) => m.publicarPendentes()));

  await esperar("líder vê o lanche, a dinâmica e o local", () => {
    const s = Acoes.visaoDe(lider).semana(SID);
    return (
      s.funcoes.get("lanche")?.quem === "Karine" &&
      s.funcoes.get("dinamica")?.detalhes === "Caça ao tesouro" &&
      s.cab.local === "Casa da Bia" &&
      s.momentos.find((x) => x.id === "lanche")?.linhas[1].valor === "Churrasco"
    );
  });
  const vl = Acoes.visaoDe(lider);
  const msg = mensagemDoGrupo(vl, vl.semana(SID));
  log("mensagem do grupo:\n" + msg);
  assert.match(msg, /Tipo do lanche: Churrasco/);
  assert.match(msg, /📍 Local: Casa da Bia/);
  assert.doesNotMatch(msg, /invadindo/);
  assert.ok(!aCobrar(vl, vl.semana(SID)).some((c) => c.pessoa === id("Karine")), "Karine já preencheu");
  await esperar("ideia da Bia chega na Karine", () => Acoes.visaoDe(karine).ideias.some((i) => i.texto === "Boliche no sábado"));
  const ideia = Acoes.visaoDe(karine).ideias[0];
  Acoes.votar(karine, ideia.id, true);
  await karine.publicarPendentes();
  await esperar("voto chega no líder", () => Acoes.visaoDe(lider).ideias[0]?.votos.includes(id("Karine")));

  // Presença: só líderes leem.
  Acoes.salvarPresencaDoLado(lider, SID, "todos", { [id("Karine")]: true, [id("Bia")]: true }, { visitantes: "Lucas", obs: "", deus: "sim" });
  await lider.publicarPendentes();
  await new Promise((r) => setTimeout(r, 1_500));
  assert.equal(karine.doc(karine.t.lp(SID)), undefined, "pessoa não recebe a presença");
  assert.deepEqual(Acoes.visaoDe(lider).presenca(SID).presentes.sort(), [id("Karine"), id("Bia")].sort());
  assert.equal(Acoes.visaoDe(lider).presenca(SID).lados.todos.deus, "sim");

  // Anotações de discipulado: cifradas com a senha da pessoa (nem o líder lê).
  const chaveNotas = await Acoes.criarSenhaDasNotas(bia, "minha senha", 5_000);
  await Acoes.salvarNota(bia, chaveNotas, id("Karine"), "n1", "2026-12-17", "Conversamos sobre oração");
  await bia.publicarPendentes();
  await esperar("nota (cifrada) chega no líder", () => Acoes.visaoDe(lider).notas(id("Bia")).size === 1);
  const nota = [...Acoes.visaoDe(lider).notas(id("Bia")).values()][0];
  assert.ok(!JSON.stringify(nota).includes("oração"), "o líder só vê a nota cifrada");
  assert.equal(await Acoes.lerNota(chaveNotas, nota), "Conversamos sobre oração");
  assert.equal(await Acoes.abrirNotas(bia, "senha errada"), null);
  assert.ok(await Acoes.abrirNotas(bia, "minha senha"));

  // Revogar o convite do Gustavo: o que ele escreveu deixa de valer (a dinâmica volta ao padrão).
  await Acoes.gerarConvite(lider, id("Gustavo"));
  await lider.publicarPendentes();
  await esperar("dinâmica do Gustavo some no líder", () => !Acoes.visaoDe(lider).semana(SID).funcoes.has("dinamica"));
  await esperar("Gustavo vê que o convite antigo não vale", () => gustavo.conviteValido() === false);

  // Um aparelho novo, sem nada guardado, recebe tudo só pelos relays (caixa postal).
  const novo = await Motor.abrir(await abrirToken(g.celula.token), URLS);
  motores.push(novo);
  novo.conectar();
  await esperar("aparelho novo recebe a semana completa", () => {
    const v = Acoes.visaoDe(novo);
    return v.semana(SID).funcoes.get("lanche")?.quem === "Karine" && v.semana(SID).cab.local === "Casa da Bia";
  });

  // Consolidação: o líder copia a semana para o documento dela.
  Acoes.consolidarSemana(lider, SID);
  await lider.publicarPendentes();
  await esperar("semana consolidada", () => Acoes.visaoDe(karine).semanas.find((s) => s.id === SID)?.consolidada === true);
  const n = Acoes.limparAntigos(karine, "2027-03-01");
  assert.ok(n >= 2, "Karine apaga a cópia dela depois de consolidada");
  await karine.publicarPendentes();
  await new Promise((r) => setTimeout(r, 1_500));
  assert.equal(Acoes.visaoDe(lider).semana(SID).funcoes.get("lanche")?.quem, "Karine", "continua lá pelo doc da semana");

  // Semana sem célula: a Bia (núcleo) marca o Natal, a Karine (membro) não pode, e a marca não desfaz a consolidação.
  assert.throws(() => Acoes.marcarSemCelula(karine, SID, "Folga"), /não tem acesso/);
  Acoes.marcarSemCelula(bia, SID, "Natal");
  await bia.publicarPendentes();
  await esperar("líder vê a semana sem célula, ainda consolidada", () => {
    const s = Acoes.visaoDe(lider).semanas.find((x) => x.id === SID);
    return s?.semCelula?.motivo === "Natal" && s.consolidada === true;
  });
  await esperar("Karine também vê que não teve célula", () => Acoes.visaoDe(karine).semana(SID).semCelula?.motivo === "Natal");
  Acoes.desfazerSemCelula(bia, SID);
  await bia.publicarPendentes();
  await esperar("líder vê desfeito", () => Acoes.visaoDe(lider).semana(SID).semCelula === null);
  // Uma data que nem foi aberta: o líder marca o Ano Novo direto.
  Acoes.marcarSemCelula(lider, "2027-01-01", "Ano Novo");
  await lider.publicarPendentes();
  await esperar("Bia vê o Ano Novo na lista", () => Acoes.visaoDe(bia).semanas.find((x) => x.id === "2027-01-01")?.semCelula?.motivo === "Ano Novo");

  log("TUDO CERTO");
} finally {
  // Apaga a célula de teste dos relays.
  const topicos = new Set<string>();
  for (const m of motores) for (const t of m.docs.keys()) topicos.add(t);
  for (const t of Object.keys(g.envelopes)) topicos.add(`${g.celula.base}/${t}`);
  for (const m of motores) m.fechar();
  await Promise.all(
    URLS.map(
      (url) =>
        new Promise<void>((resolve) => {
          const c = mqtt.connect(url, { connectTimeout: 8_000, reconnectPeriod: 0 });
          const fim = () => {
            c.end(true);
            resolve();
          };
          c.on("connect", () => {
            let falta = topicos.size;
            if (!falta) return fim();
            for (const t of topicos)
              c.publish(t, "", { retain: true, qos: 1 }, () => {
                if (--falta === 0) fim();
              });
          });
          c.on("error", fim);
          setTimeout(fim, 10_000);
        }),
    ),
  );
  log("relays limpos");
}
process.exit(0);
