// Testes do núcleo (sem rede): rode com `npm test` (Node 22.18+ executa TypeScript direto).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abrirAlgumCofre,
  abrirToken,
  chavePessoalDoEndereco,
  cofresDe,
  linkPessoal,
  normalizarSenha,
  tokenDoEndereco,
} from "../src/lib/celula.ts";
import * as C from "../src/lib/crypto.ts";
import { agora, valor, type Doc } from "../src/lib/doc.ts";
import { criarGenese } from "../src/lib/genese.ts";
import { aCobrar, linkWhats, mensagemDoGrupo, numeroWhats, pendencias } from "../src/lib/mensagem.ts";
import {
  aniversariantes,
  horaCurta,
  momentosDoPadrao,
  montarVisao,
  PADRAO_INICIAL,
  proximoDia,
  quemNaSemana,
  somarDias,
  type Fontes,
  type Momento,
} from "../src/lib/modelo.ts";

const SENHA = "Senha De Teste 1";

async function base() {
  const g = await criarGenese("Célula Soma", [SENHA], {
    iteracoes: 2_000,
    pessoas: [
      { nome: "Pedro", cargo: "lider" },
      { nome: "Vitória", funcoes: ["lider-funcoes"] },
      { nome: "Karine", funcoes: ["lanche"] },
      { nome: "Gustavo", funcoes: ["dinamica"] },
      { nome: "Maddu", funcoes: ["louvor", "midia"] },
      { nome: "Julia", funcoes: ["midia"] },
      { nome: "Nina", funcoes: ["limpeza"] },
      { nome: "Bia", cargo: "nucleo" },
      { nome: "Caio" },
    ],
  });
  const id = (nome: string) => g.ids.get(nome) as string;
  const t = (n: number): Doc[string][0] => n;
  return { g, id, t };
}

function fontes(g: Awaited<ReturnType<typeof criarGenese>>, extra: Partial<Fontes> = {}): Fontes {
  const [cfg, org] = [...g.docs.values()];
  return { cfg, org, semanas: new Map(), presencas: new Map(), pessoas: new Map(), ...extra };
}

const entrada = (v: unknown, t = agora(), por = "x"): [number, string, unknown] => [t, por, v];

test("link da célula, senha normalizada e cofre do líder", async () => {
  const { g } = await base();
  assert.equal(tokenDoEndereco(`#c=${g.celula.token}&ir=x`), g.celula.token);
  const c = await abrirToken(g.celula.token);
  assert.equal(c.id, g.celula.id);
  assert.equal(normalizarSenha("Sénha De  Teste"), "senhadeteste");
  const cfg = [...g.docs.values()][0];
  const r = await abrirAlgumCofre(g.celula, cofresDe(cfg), "senha de teste 1", g.publicas);
  assert.ok(r, "a senha abre o cofre (sem diferenciar maiúsculas e espaços)");
  assert.equal(await abrirAlgumCofre(g.celula, cofresDe(cfg), "outra senha", g.publicas), null);
});

test("link pessoal leva a chave de assinatura da pessoa", async () => {
  const par = await C.gerarParAssinatura();
  const link = `#c=abc&eu=${linkPessoal("Pessoa_1", par.priv)}&ir=sem-2026-12-18`;
  const k = chavePessoalDoEndereco(link);
  assert.ok(k);
  assert.equal(k.id, "Pessoa_1");
  assert.equal(k.priv.d, par.priv.d);
  const assinante = await C.importarAssinaturaPriv(k.priv);
  const verif = await C.importarAssinaturaPub(par.pub);
  const sig = await C.assinar(assinante, new Uint8Array([1, 2, 3]));
  assert.ok(await C.verificar(verif, sig, new Uint8Array([1, 2, 3])));
});

test("gênese: funções e pessoas iniciais", async () => {
  const { g, id } = await base();
  const v = montarVisao(fontes(g));
  assert.equal(v.nome, "Célula Soma");
  assert.deepEqual(
    v.funcoes.map((f) => f.nome),
    ["Líder de Funções", "Lanche", "Dinâmica", "Louvor", "Mídia", "Aniversários", "Limpeza"],
  );
  assert.deepEqual(v.funcoes.find((f) => f.id === "midia")?.resp.sort(), [id("Maddu"), id("Julia")].sort());
  assert.equal(v.pessoas.get(id("Pedro"))?.cargo, "lider");
  const ac = (nome: string) => v.acesso(id(nome));
  assert.ok(ac("Vitória").pode("semana", "editar"), "Líder de Funções organiza a semana");
  assert.ok(ac("Bia").pode("semana", "editar"), "núcleo organiza a semana");
  assert.ok(!ac("Karine").pode("semana", "editar"));
  assert.ok(ac("Karine").pode("funcoesSemana", "editar", { funcao: "lanche" }), "Karine preenche o lanche");
  assert.ok(!ac("Karine").pode("funcoesSemana", "editar", { funcao: "louvor" }), "mas não o louvor");
  assert.ok(ac("Julia").pode("palavras", "criar"), "Mídia põe palavras");
  assert.ok(!ac("Caio").pode("mensagens", "enviar"), "membro não manda no grupo");
  assert.ok(ac("Bia").pode("mensagens", "enviar"), "núcleo manda no grupo");
  assert.ok(!ac("Vitória").pode("responsaveis", "editar", { funcao: "lanche" }), "Líder de Funções não troca responsáveis");
  assert.ok(ac("Pedro").total, "líder tem tudo");
});

test("cada um só edita a parte que o cargo ou a função permite", async () => {
  const { g, id } = await base();
  const sid = "2026-12-18";
  const semLider: Doc = {
    cab: entrada({ data: sid, inicio: "20:00", fim: "22:30", local: "", obs: "" }),
    ...Object.fromEntries(Object.entries(momentosDoPadrao(PADRAO_INICIAL)).map(([k, v]) => [k, entrada(v)])),
  };
  const lanche: Momento = { ...momentosDoPadrao(PADRAO_INICIAL)["m:lanche"] };
  lanche.linhas = [
    { rotulo: "organizando", valor: "Karine" },
    { rotulo: "Tipo do lanche", valor: "Churrasco" },
  ];
  const pessoas = new Map<string, Doc>([
    // Karine (Lanche): a função dela e o momento ligado a ela valem; o louvor não.
    [
      id("Karine"),
      {
        [`sem:${sid}|f:lanche`]: entrada({ quem: "Karine", detalhes: "" }),
        [`sem:${sid}|m:lanche`]: entrada(lanche),
        [`sem:${sid}|f:louvor`]: entrada({ quem: "Karine invadindo", detalhes: "" }),
        [`sem:${sid}|cab`]: entrada({ data: sid, inicio: "19:00", fim: "23:00", local: "Casa da Karine", obs: "" }),
      },
    ],
    // Bia (núcleo): muda o cabeçalho e os responsáveis da dinâmica.
    [
      id("Bia"),
      {
        [`sem:${sid}|cab`]: entrada({ data: sid, inicio: "20:30", fim: "22:30", local: "Casa da Bia", obs: "" }),
        [`org|fx:dinamica`]: entrada([id("Caio")]),
      },
    ],
    // Caio (membro sem função): nada vale.
    [id("Caio"), { [`sem:${sid}|f:limpeza`]: entrada({ quem: "Caio", detalhes: "" }) }],
  ]);
  const v = montarVisao(fontes(g, { semanas: new Map([[sid, semLider]]), pessoas }));
  const s = v.semana(sid);
  assert.equal(s.funcoes.get("lanche")?.quem, "Karine");
  assert.equal(s.funcoes.has("louvor"), false, "Karine não mexe no louvor");
  assert.equal(s.funcoes.has("limpeza"), false, "Caio não tem a função");
  assert.equal(s.cab.local, "Casa da Bia", "núcleo muda o cabeçalho; Karine não");
  assert.equal(s.cab.inicio, "20:30");
  assert.equal(s.momentos.find((m) => m.id === "lanche")?.linhas[1].valor, "Churrasco");
  assert.equal(s.autores.get("f:lanche"), id("Karine"));
  assert.deepEqual(v.funcoes.find((f) => f.id === "dinamica")?.resp, [id("Caio")], "núcleo troca responsáveis");
  // Agora Caio é da dinâmica: pode preencher a dele.
  pessoas.set(id("Caio"), { [`sem:${sid}|f:dinamica`]: entrada({ quem: "Caio", detalhes: "quebra-gelo" }) });
  const v2 = montarVisao(fontes(g, { semanas: new Map([[sid, semLider]]), pessoas }));
  assert.equal(v2.semana(sid).funcoes.get("dinamica")?.detalhes, "quebra-gelo");
  assert.equal(quemNaSemana(v2, v2.semana(sid), "limpeza"), "Nina", "sem preencher, aparecem os responsáveis fixos");
});

test("o mais novo vence, e pessoa desativada não vale", async () => {
  const { g, id } = await base();
  const sid = "2026-12-18";
  const velho = agora() - 10_000;
  const semLider: Doc = { [`f:lanche`]: entrada({ quem: "Pedro trocou", detalhes: "" }) };
  const pessoas = new Map<string, Doc>([[id("Karine"), { [`sem:${sid}|f:lanche`]: entrada({ quem: "Karine", detalhes: "" }, velho) }]]);
  const v = montarVisao(fontes(g, { semanas: new Map([[sid, semLider]]), pessoas }));
  assert.equal(v.semana(sid).funcoes.get("lanche")?.quem, "Pedro trocou");
  // Karine escreve depois: vence.
  pessoas.set(id("Karine"), { [`sem:${sid}|f:lanche`]: entrada({ quem: "Karine de novo", detalhes: "" }) });
  assert.equal(montarVisao(fontes(g, { semanas: new Map([[sid, semLider]]), pessoas })).semana(sid).funcoes.get("lanche")?.quem, "Karine de novo");
  // Desativada pelos líderes: some.
  const org = { ...[...g.docs.values()][1] };
  const k = org[`p:${id("Karine")}`];
  org[`p:${id("Karine")}`] = entrada({ ...(k[2] as object), ativo: false });
  const v3 = montarVisao({ ...fontes(g, { semanas: new Map([[sid, semLider]]), pessoas }), org });
  assert.equal(v3.semana(sid).funcoes.get("lanche")?.quem, "Pedro trocou");
});

test("mensagem do grupo no formato da célula, pendências e cobrança", async () => {
  const { g, id } = await base();
  const sid = "2026-12-18";
  const momentos = momentosDoPadrao(PADRAO_INICIAL);
  momentos["m:lanche"].linhas = [
    { rotulo: "organizando", valor: "Karine" },
    { rotulo: "Tipo do lanche", valor: "Churrasco" },
  ];
  momentos["m:louvor"].linhas = [
    { rotulo: "Conduzindo", valor: "Vini, Bernard, Júlia" },
    { rotulo: "Ministrações", valor: "Gustavo, Vitória, Pedrinho" },
  ];
  const semLider: Doc = {
    cab: entrada({ data: sid, inicio: "20:00", fim: "22:30", local: "", obs: "" }),
    ...Object.fromEntries(Object.entries(momentos).map(([k, v]) => [k, entrada(v)])),
    "f:lanche": entrada({ quem: "Karine", detalhes: "" }),
    "f:dinamica": entrada({ quem: "Gustavo", detalhes: "" }),
  };
  const v = montarVisao(fontes(g, { semanas: new Map([[sid, semLider]]) }));
  const s = v.semana(sid);
  const msg = mensagemDoGrupo(v, s);
  assert.match(msg, /^Organização da Célula Sexta \(18\/12\)\n🕗 Início: 20h\n🕙 Término previsto: 22h30\n/);
  assert.match(msg, /20:00 – 21:30 \| Lanche\norganizando: Karine\nTipo do lanche: Churrasco/);
  assert.match(msg, /Conduzindo: Vini, Bernard, Júlia\nMinistrações: Gustavo, Vitória, Pedrinho/);
  assert.match(msg, /22:30 – 22:40 \| Limpeza\nLimpar: a definir/);
  assert.match(msg, /📋 Funções\nLíder de Funções: Vitória\nLanche: Karine\nDinâmica: Gustavo\nLouvor: Maddu\nMídia: Maddu e Julia\nAniversários: a definir\nLimpeza: Nina/);
  const p = pendencias(v, s).map((x) => x.nome);
  assert.ok(p.includes("Limpeza") && p.includes("Louvor") && !p.includes("Lanche"));
  const cobrar = aCobrar(v, s);
  const nomes = cobrar.map((c) => v.pessoas.get(c.pessoa)?.nome);
  assert.ok(nomes.includes("Nina") && nomes.includes("Maddu") && !nomes.includes("Karine"));
  assert.deepEqual(cobrar.find((c) => c.pessoa === id("Maddu"))?.funcoes.sort(), ["louvor", "midia"]);
});

test("WhatsApp: número com DDI e link wa.me", () => {
  assert.equal(numeroWhats("(31) 99876-5432"), "5531998765432");
  assert.equal(numeroWhats("+55 31 99876-5432"), "5531998765432");
  assert.equal(numeroWhats("123"), null);
  assert.equal(linkWhats("31998765432", "Oi, tudo bem?"), "https://wa.me/5531998765432?text=Oi%2C%20tudo%20bem%3F");
});

test("datas e horas", () => {
  assert.equal(horaCurta("20:00"), "20h");
  assert.equal(horaCurta("22:30"), "22h30");
  assert.equal(proximoDia(5, "2026-12-16"), "2026-12-18", "próxima sexta");
  assert.equal(proximoDia(3, "2026-12-16"), "2026-12-16", "hoje conta");
  assert.equal(somarDias("2026-12-30", 3), "2027-01-02");
});

test("aniversariantes da semana", async () => {
  const { g, id } = await base();
  const org = { ...[...g.docs.values()][1] };
  const k = org[`p:${id("Nina")}`];
  org[`p:${id("Nina")}`] = entrada({ ...(k[2] as object), aniv: "12-20" });
  const v = montarVisao({ ...fontes(g), org });
  const a = aniversariantes(v, "2026-12-16", 7);
  assert.equal(a.length, 1);
  assert.equal(a[0].pessoa.nome, "Nina");
  assert.equal(a[0].data, "2026-12-20");
  assert.equal(valor<string>(org, "nada"), undefined);
});

test("acesso por nome e senha: normalização, chave e envelope", async () => {
  const { chaveDeAcesso, normalizarCelula, normalizarNome, selarAcesso, abrirAcesso } = await import("../src/lib/acesso.ts");
  assert.equal(normalizarCelula("Célula Soma"), "soma");
  assert.equal(normalizarCelula("soma"), "soma");
  assert.equal(normalizarNome("  Pedro  Alves "), "pedroalves");
  const a = await chaveDeAcesso("Célula Soma", "Pedro", "Minha Senha 1", 2_000);
  const b = await chaveDeAcesso("SOMA", "pedro", "minhasenha1", 2_000);
  const c = await chaveDeAcesso("Soma", null, "minhasenha1", 2_000);
  assert.equal(a.topico, b.topico, "maiúsculas, acentos e espaços não importam");
  assert.notEqual(a.topico, c.topico, "a senha da sala tem outro tópico");
  const { g } = await base();
  const env = await selarAcesso(a.chave, a.topico, { tipo: "pessoa", token: g.celula.token, celula: "Soma", pessoa: "p1", nome: "Pedro", priv: null, t: 1 });
  const aberto = await abrirAcesso(b.chave, b.topico, env);
  assert.equal(aberto?.tipo, "pessoa");
  assert.equal(await abrirAcesso(c.chave, c.topico, env), null, "outra chave não abre");
});

test("senhas de líder do site: pessoal, geral e validade nos acessos", async () => {
  const { arquivoLideresValido, conferirSenhaLider, fecharLideres } = await import("../src/lib/porteiro.ts");
  const { chaveDeAcesso, selarAcesso, abrirAcesso } = await import("../src/lib/acesso.ts");
  const arq = await fecharLideres(
    [
      { senha: "Ana Lider-1", tipo: "pessoal" },
      { senha: "BetoLider-2", tipo: "pessoal" },
      { senha: "Geral da Rede", tipo: "geral" },
    ],
    100_000,
  );
  assert.ok(arquivoLideresValido(JSON.parse(JSON.stringify(arq))));
  assert.equal(arq.cofres.length, 3);
  assert.equal(await conferirSenhaLider(arq, "analider-1"), "pessoal", "espaços e maiúsculas não importam");
  assert.equal(await conferirSenhaLider(arq, "BetoLider-2"), "pessoal");
  assert.equal(await conferirSenhaLider(arq, "geraldarede"), "geral");
  assert.equal(await conferirSenhaLider(arq, "BetoLider-3"), null);
  assert.equal(await conferirSenhaLider(arq, ""), null);
  assert.ok(!arquivoLideresValido({ ...arq, it: 10 }), "iterações fora do limite");

  // Senha nova acrescentada sem as outras: os cofres antigos ficam iguais e todas continuam valendo.
  const { acrescentarLideres } = await import("../src/lib/porteiro.ts");
  const mais = await acrescentarLideres(arq, [
    { senha: "Carla-Lider-13", tipo: "pessoal" },
    { senha: "betolider-2", tipo: "pessoal" },
  ]);
  assert.equal(mais.novas, 1, "a que já valia fica de fora");
  assert.equal(mais.arquivo.cofres.length, 4);
  assert.equal(mais.arquivo.sal, arq.sal);
  assert.ok(arq.cofres.every((c) => mais.arquivo.cofres.includes(c)), "os cofres antigos continuam os mesmos");
  assert.equal(await conferirSenhaLider(mais.arquivo, "Carla-Lider-13"), "pessoal");
  assert.equal(await conferirSenhaLider(mais.arquivo, "Ana Lider-1"), "pessoal");
  assert.equal(await conferirSenhaLider(mais.arquivo, "Geral da Rede"), "geral");
  assert.equal(await conferirSenhaLider(mais.arquivo, "Carla-Lider-14"), null);

  // Acesso de gestão temporária: abre com a validade; vencido, a busca diz que expirou.
  const g = await criarGenese("Teste", ["senha-1234"], { iteracoes: 100_000 });
  const a = await chaveDeAcesso("Teste", "Ana", "senha-1234", 1_000);
  const env = await selarAcesso(a.chave, a.topico, { tipo: "pessoa", token: g.celula.token, celula: "Teste", pessoa: "p1", nome: "Ana", priv: null, t: 1, expiraEm: 123 });
  const aberto = await abrirAcesso(a.chave, a.topico, env);
  assert.equal(aberto?.expiraEm, 123);
});

test("Painel de acesso: regras gravadas mudam o que cada cargo e função grava", async () => {
  const { g, id } = await base();
  const sid = "2026-12-18";
  const [cfg0, org] = [...g.docs.values()];
  const momentos = momentosDoPadrao(PADRAO_INICIAL);
  const semLider: Doc = {
    cab: entrada({ data: sid, inicio: "20:00", fim: "22:30", local: "", obs: "" }, agora() - 5_000),
    ...Object.fromEntries(Object.entries(momentos).map(([k, v]) => [k, entrada(v, agora() - 5_000)])),
  };
  const calLider: Doc = { "e:festa": entrada({ titulo: "Festa", data: "2026-12-20", hora: "", local: "", descricao: "", tipo: "evento" }, agora() - 5_000) };
  const cfg: Doc = {
    ...cfg0,
    // Membro: pode mandar no grupo e marcar eventos (editar só os dele); sem ver a semana, editar não vale.
    "acesso:cargo:membro": entrada({
      mensagens: { ler: "sim", enviar: "sim", cobrar: "nao" },
      agenda: { ler: "sim", criar: "sim", editar: "dele", remover: "dele", confirmar: "sim" },
      semana: { ler: "nao", editar: "sim" },
    }),
    // Lanche: não preenche mais a função da semana.
    "acesso:funcao:lanche": entrada({ funcoesSemana: { ler: "sim", editar: "nao" }, momentos: { ler: "sim", editar: "dele" } }),
  };
  const lanche = { ...momentos["m:lanche"], nome: "Lanche trocado", ini: "19:00", linhas: [{ rotulo: "organizando", valor: "Karine" }, { rotulo: "Tipo do lanche", valor: "Pizza" }] };
  const pessoas = new Map<string, Doc>([
    [
      id("Caio"),
      {
        "cal|e:meu": entrada({ titulo: "Boliche", data: "2026-12-21", hora: "", local: "", descricao: "", tipo: "extra" }, agora() - 2_000),
        "cal|e:festa": entrada({ titulo: "Festa do Caio", data: "2026-12-20", hora: "", local: "", descricao: "", tipo: "evento" }),
      },
    ],
    [
      id("Karine"),
      {
        [`sem:${sid}|f:lanche`]: entrada({ quem: "Karine", detalhes: "" }),
        [`sem:${sid}|m:lanche`]: entrada(lanche),
      },
    ],
  ]);
  const v = montarVisao({ cfg, org, cal: calLider, semanas: new Map([[sid, semLider]]), presencas: new Map(), pessoas });
  const caio = v.acesso(id("Caio"));
  assert.ok(caio.pode("mensagens", "enviar"), "membro agora manda no grupo");
  assert.ok(!caio.pode("mensagens", "cobrar"));
  assert.ok(!caio.pode("semana", "editar"), "sem ver a semana, editar não vale");
  assert.equal(v.eventos.find((e) => e.id === "meu")?.titulo, "Boliche", "membro marca evento");
  assert.equal(v.eventos.find((e) => e.id === "meu")?.criador, id("Caio"));
  assert.equal(v.eventos.find((e) => e.id === "festa")?.titulo, "Festa", "mas não edita o evento do líder (só os dele)");
  const s = v.semana(sid);
  assert.equal(s.funcoes.has("lanche"), false, "a função Lanche não preenche mais a função da semana");
  const mo = s.momentos.find((m) => m.id === "lanche");
  assert.equal(mo?.linhas[1].valor, "Pizza", "só o dele: preenche os detalhes");
  assert.equal(mo?.nome, "Lanche", "mas não muda o nome");
  assert.equal(mo?.ini, "20:00", "nem o horário");
  // Voltar ao padrão: sem regra gravada, vale o jeito de antes.
  const v2 = montarVisao({ cfg: cfg0, org, cal: calLider, semanas: new Map([[sid, semLider]]), presencas: new Map(), pessoas });
  assert.ok(!v2.acesso(id("Caio")).pode("mensagens", "enviar"));
  assert.equal(v2.eventos.some((e) => e.id === "meu"), false, "membro não marca evento no padrão");
  assert.equal(v2.semana(sid).funcoes.get("lanche")?.quem, "Karine");
});

test("relays: a CSP do site libera exatamente os relays que o transporte usa", async () => {
  const { ORIGENS_DOS_RELAYS, RELAYS_PADRAO } = await import("../src/lib/relays.ts");
  assert.equal(RELAYS_PADRAO.length, 3, "três relays públicos");
  assert.deepEqual(ORIGENS_DOS_RELAYS, ["wss://broker.emqx.io:8084", "wss://test.mosquitto.org:8081", "wss://mqtt.eclipseprojects.io"]);
  const { readFile } = await import("node:fs/promises");
  const config = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(config, /connect-src 'self' \$\{ORIGENS_DOS_RELAYS\.join\(" "\)\}/, "a CSP vem da mesma lista (nada escrito à mão)");
});
