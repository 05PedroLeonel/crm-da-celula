// Multiplicação: presença por lado, etapas, as 5 submetas e os lembretes (sem rede).
import assert from "node:assert/strict";
import { test } from "node:test";
import { agora, type Doc } from "../src/lib/doc.ts";
import { montarVisao, somarDias, type Cargo, type Fontes, type Grupo } from "../src/lib/modelo.ts";
import { divisao, etapaDe, frequencia, ladoDe, marcadaNoLado, pendenciasDaMultiplicacao, podeNoLado, submetas } from "../src/lib/multiplicacao.ts";

const HOJE = "2026-12-20";
const e = (v: unknown, t = agora()): [number, string, unknown] => [t, "x", v];
const dia = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

interface P {
  id: string;
  nome: string;
  cargo?: Cargo;
  grupo?: Grupo | "";
  desde?: string;
}

function celula(pessoas: P[], extra: { lid?: Doc; cfg?: Doc; semanas?: string[]; presencas?: Map<string, Doc>; funcoes?: Record<string, string[]> } = {}): Fontes {
  const org: Doc = {};
  for (const p of pessoas)
    org[`p:${p.id}`] = e({
      nome: p.nome,
      whats: "",
      aniv: "",
      cargo: p.cargo ?? "membro",
      grupo: p.grupo ?? "",
      chave: null,
      discipulador: null,
      ativo: true,
      obs: "",
      criadoEm: dia(p.desde ?? "2026-01-01"),
    });
  for (const [f, resp] of Object.entries(extra.funcoes ?? {})) org[`f:${f}`] = e({ nome: f, ordem: 0, tipo: "comum", resp });
  const cal: Doc = {};
  for (const s of extra.semanas ?? []) cal[`s:${s}`] = e({ data: s });
  return {
    cfg: { nome: e("Soma"), ...(extra.cfg ?? {}) },
    org,
    cal,
    lid: extra.lid ?? {},
    semanas: new Map(),
    presencas: extra.presencas ?? new Map(),
    pessoas: new Map(),
  };
}

const PESSOAS: P[] = [
  { id: "pedro", nome: "Pedro Leonel", cargo: "lider", grupo: "meninos" },
  { id: "cata", nome: "Catarina Vieira", cargo: "lider", grupo: "meninas" },
  { id: "lucas", nome: "Lucas", grupo: "meninos" },
  { id: "tiago", nome: "Tiago", grupo: "meninos" },
  { id: "ana", nome: "Ana", grupo: "meninas" },
  { id: "bia", nome: "Bia", grupo: "meninas", cargo: "lt" },
  { id: "jo", nome: "Jo", cargo: "visitante", grupo: "meninas", desde: "2026-12-10" },
  { id: "caio", nome: "Caio" },
];

test("presença: lista antiga e marcas por pessoa, cada lado com a sua", () => {
  const velho = agora() - 100_000;
  const presencas = new Map<string, Doc>([
    // semana antiga: uma lista só, vale para todo mundo
    ["2026-12-04", { p: e({ presentes: ["lucas", "ana"], visitantes: "Rafa", obs: "" }, velho) }],
    // semana nova: cada lado marca a sua; Ana sai por uma marca mais nova
    [
      "2026-12-11",
      {
        p: e({ presentes: ["ana", "tiago"], visitantes: "", obs: "" }, velho),
        "pr:ana": e(false),
        "pr:lucas": e(true),
        "l:meninos": e({ visitantes: "", obs: "boa", deus: "sim", marcada: true }),
      },
    ],
  ]);
  const v = montarVisao(celula(PESSOAS, { semanas: ["2026-12-04", "2026-12-11"], presencas }));
  const a = v.presenca("2026-12-04");
  assert.deepEqual(a.presentes.sort(), ["ana", "lucas"]);
  assert.ok(a.antiga && marcadaNoLado(a, "meninas") && marcadaNoLado(a, "meninos"));
  assert.equal(a.lados.todos.visitantes, "Rafa");
  const b = v.presenca("2026-12-11");
  assert.deepEqual(b.presentes.sort(), ["lucas", "tiago"], "a marca mais nova vence a lista antiga");
  assert.equal(b.lados.meninos.deus, "sim");
  assert.equal(b.lados.meninas.deus, "");
  // lista antiga escrita depois (aparelho com o site antigo): ela vale
  const c = new Map(presencas);
  c.set("2026-12-11", { "pr:lucas": e(true, velho), p: e({ presentes: ["ana"], visitantes: "", obs: "" }) });
  assert.deepEqual(montarVisao(celula(PESSOAS, { semanas: ["2026-12-11"], presencas: c })).presenca("2026-12-11").presentes, ["ana"]);
});

test("lados: cada liderança altera o seu, a outra vê; sem separar, todos alteram", () => {
  const v = montarVisao(celula(PESSOAS));
  assert.equal(ladoDe(v, "lucas"), "meninos");
  assert.equal(ladoDe(v, "caio"), "todos", "sem lado");
  assert.ok(podeNoLado(v, true, "meninos", "meninos"));
  assert.ok(!podeNoLado(v, true, "meninos", "meninas"), "o líder dos meninos não altera as meninas");
  assert.ok(podeNoLado(v, true, "meninas", "todos"), "quem está sem lado, qualquer líder");
  assert.ok(!podeNoLado(v, true, null, "meninas"), "líder sem lado ainda não altera nenhum lado");
  assert.ok(!podeNoLado(v, false, "meninas", "meninas"), "só líderes");
  const junto = montarVisao(celula(PESSOAS, { cfg: { separar: e(false) } }));
  assert.equal(ladoDe(junto, "lucas"), "todos");
  assert.ok(podeNoLado(junto, true, "meninos", ladoDe(junto, "ana")));
});

test("frequência conta só as semanas marcadas no lado da pessoa, depois que ela chegou", () => {
  const semanas = ["2026-11-20", "2026-11-27", "2026-12-04", "2026-12-11", "2026-12-18"];
  const presencas = new Map<string, Doc>();
  for (const s of semanas) presencas.set(s, { "pr:lucas": e(s !== "2026-11-27"), "l:meninos": e({ marcada: true }) });
  presencas.set("2026-12-18", { "pr:jo": e(true), "l:meninas": e({ marcada: true }) });
  const v = montarVisao(celula(PESSOAS, { semanas, presencas }));
  const f = frequencia(v, "lucas", 8, HOJE);
  assert.deepEqual([f.veio, f.de], [3, 4], "a semana de 18/12 não foi marcada pelos meninos");
  const jo = frequencia(v, "jo", 8, HOJE);
  assert.deepEqual([jo.veio, jo.de], [1, 1], "Jo chegou em dezembro: antes não conta");
  assert.equal(frequencia(v, "ana", 8, HOJE).de, 1, "as meninas só marcaram 18/12");
});

test("etapa: a confirmada pelo líder, ou a que o site sugere", () => {
  const lid: Doc = {
    "cam:ana": e({ etapa: "", batismo: "central", cursos: { mova1: "feito" } }),
    "cam:tiago": e({ etapa: "consolidar", batismo: "nao" }),
    "av:lucas": e({ fortes: "", fracos: "", potencial: "lt", desenvolver: [] }),
    "cam:lucas": e({ cursos: { mova2: "feito" } }),
  };
  const v = montarVisao(celula(PESSOAS, { lid, funcoes: { louvor: ["caio"] } }));
  assert.deepEqual(etapaDe(v, "jo", HOJE), { etapa: "ganhar", sugerida: true, motivo: "Ainda é visitante" });
  assert.equal(etapaDe(v, "ana", HOJE).etapa, "servir", "batizada e com o Mova 1");
  assert.match(etapaDe(v, "caio", HOJE).motivo, /Serve em louvor/);
  assert.equal(etapaDe(v, "lucas", HOJE).etapa, "enviar", "futuro LT com o Mova 2");
  assert.equal(etapaDe(v, "bia", HOJE).etapa, "enviar", "LT");
  assert.deepEqual(etapaDe(v, "tiago", HOJE), { etapa: "consolidar", sugerida: false, motivo: "" });
});

test("as 5 submetas e o que fazer agora", () => {
  const semanas = ["2026-11-27", "2026-12-04", "2026-12-11", "2026-12-18"];
  const presencas = new Map<string, Doc>();
  for (const s of semanas)
    presencas.set(s, {
      "l:meninos": e({ marcada: true, deus: s === "2026-12-04" ? "parcial" : "sim" }),
      "l:meninas": e({ marcada: s !== "2026-12-18", deus: s === "2026-12-18" ? "" : "sim" }),
    });
  const lid: Doc = {
    "mult:meta:meninos": e(4),
    "mult:meta:meninas": e(3),
    "mult:data": e(somarDias(HOJE, 70)),
    "mult:anfitriao": e({ pessoa: "ana", nome: "", endereco: "", status: "conversando" }),
    "av:lucas": e({ fortes: "", fracos: "", potencial: "lt", desenvolver: [] }),
  };
  const v = montarVisao(celula(PESSOAS, { semanas, presencas, lid }));
  const por = (f: Parameters<typeof submetas>[1]) => Object.fromEntries(submetas(v, f, HOJE).map((s) => [s.id, s]));

  const meninos = por("meninos");
  assert.equal(meninos.membros.status, "andando");
  assert.equal(meninos.membros.texto, "2 de 4 · faltam 2", "Lucas e Tiago (o líder não conta)");
  assert.equal(meninos.lt.status, "andando");
  assert.match(meninos.lt.texto, /Futuro LT: Lucas/);
  assert.equal(meninos.deus.status, "pronta", "nítida em 3 das últimas 4");
  assert.equal(meninos.anfitriao.status, "andando");
  assert.match(meninos.anfitriao.texto, /Ana · conversando/);

  // cada submeta diz item por item o que tem e o que falta
  assert.deepEqual(
    meninos.lt.itens.filter((i) => !i.info).map((i) => [i.texto, i.ok]),
    [
      ["Futuro LT marcado", true],
      ["Já é LT", false],
    ],
  );
  assert.match(meninos.lt.falta, /Lucas ainda não é LT/);
  assert.match(meninos.lt.itens.find((i) => i.info)?.detalhe ?? "", /falta batismo, Encontro com Deus, Mova 1 e Mova 2/);
  assert.equal(meninos.anfitriao.falta, "Confirmar com Ana");
  assert.equal(meninos.membros.falta, "Convidar mais 2 pessoas para bater a meta");

  const meninas = por("meninas");
  assert.equal(meninas.membros.status, "pronta", "Ana, Bia e Jo: 3 de 3");
  assert.equal(meninas.lt.status, "pronta", "Bia é LT");
  assert.equal(meninas.deus.texto, "Nítida em 3 das últimas 3 células");

  const toda = por("celula");
  assert.equal(toda.membros.texto, "Meninos: 2 de 4 · Meninas: 3 de 3 · 1 sem lado", "cada lado com a sua meta");
  assert.equal(toda.membros.status, "andando");
  assert.equal(toda.lt.status, "andando");
  assert.match(toda.lt.texto, /Meninos: Futuro LT: Lucas · Meninas: LT: Bia/);
  assert.equal(toda.data.status, "andando", "ninguém novo nos últimos 3 meses... só a Jo: ritmo baixo");

  // divisão: quem fica com os líderes de hoje e quem vai com o LT
  const lid2: Doc = {
    ...lid,
    "cam:tiago": e({ destino: "fica" }),
    "cam:ana": e({ destino: "vai" }),
    "cam:jo": e({ destino: "fica" }),
  };
  const dv = divisao(montarVisao(celula(PESSOAS, { semanas, presencas, lid: lid2 })), "celula");
  const meninosD = dv.find((d) => d.lado === "meninos");
  assert.deepEqual([meninosD?.hoje, meninosD?.nova, meninosD?.novaFutura, meninosD?.ficam, meninosD?.aDefinir], [["pedro"], ["lucas"], true, ["tiago"], []]);
  const meninasD = dv.find((d) => d.lado === "meninas");
  assert.deepEqual([meninasD?.hoje, meninasD?.nova, meninasD?.vao, meninasD?.ficam], [["cata"], ["bia"], ["ana"], ["jo"]]);
  assert.deepEqual(dv.find((d) => d.lado === "todos")?.aDefinir, ["caio"], "quem está sem lado aparece à parte");

  // lembretes: Caio sem lado; as meninas ainda não marcaram 18/12
  const p = pendenciasDaMultiplicacao(v, "meninas", "meninas", HOJE).map((x) => x.id);
  assert.ok(p.includes("sem-lado") && p.includes("presenca"));
  const pm = pendenciasDaMultiplicacao(v, "meninos", "meninos", HOJE).map((x) => x.id);
  assert.ok(!pm.includes("presenca") && !pm.includes("deus"), "os meninos já marcaram e responderam");
  assert.ok(pm.includes("divisao"), "data a 10 semanas e ninguém com destino");
});

test("submetas de uma célula vazia dizem o que fazer", () => {
  const v = montarVisao(celula([{ id: "pedro", nome: "Pedro", cargo: "lider", grupo: "meninos" }]));
  const s = submetas(v, "celula", HOJE);
  assert.deepEqual(
    s.map((x) => x.status),
    ["falta", "falta", "falta", "falta", "falta"],
  );
  assert.equal(s.find((x) => x.id === "data")?.falta, "Definir a data da multiplicação");
  assert.ok(s.every((x) => x.itens.length > 0 && x.sobre && x.acao), "cada submeta diz o que é, o que falta e o que fazer");
});
