// Semana sem célula (Natal, Ano Novo, feriado…): leitura, quem pode marcar e o que deixa de contar (sem rede).
import assert from "node:assert/strict";
import { test } from "node:test";
import { agora, type Doc } from "../src/lib/doc.ts";
import { mensagemSemCelula } from "../src/lib/mensagem.ts";
import { montarVisao, motivoSugerido, proximaCelula, proximaDataLivre, semCelulaAte, type Cargo, type Fontes } from "../src/lib/modelo.ts";
import { frequencia, pendenciasDaMultiplicacao, semanasPassadas, submetas } from "../src/lib/multiplicacao.ts";

const e = (v: unknown, t = agora()): [number, string, unknown] => [t, "x", v];

function celula(cal: Doc, pessoas: Map<string, Doc> = new Map(), presencas: Map<string, Doc> = new Map()): Fontes {
  const org: Doc = {};
  const gente: Array<[string, string, Cargo]> = [
    ["pedro", "Pedro", "lider"],
    ["bia", "Bia", "nucleo"],
    ["karine", "Karine", "membro"],
    ["lucas", "Lucas", "membro"],
  ];
  for (const [id, nome, cargo] of gente)
    org[`p:${id}`] = e({ nome, whats: "", aniv: "", cargo, grupo: "", chave: null, discipulador: null, ativo: true, obs: "", criadoEm: new Date("2026-01-01T12:00:00").getTime() });
  return { cfg: { nome: e("Soma"), separar: e(false) }, org, cal, lid: {}, semanas: new Map(), presencas, pessoas };
}

// Sextas: 18/12 teve célula, 25/12 (Natal) e 01/01 (Ano Novo) não, 08/01 volta.
const CAL: Doc = {
  "s:2026-12-18": e({ data: "2026-12-18", consolidada: true }),
  "s:2026-12-25": e({ data: "2026-12-25" }),
  "sc:2026-12-25": e({ motivo: "Natal" }),
  "s:2027-01-01": e({ data: "2027-01-01" }),
  "sc:2027-01-01": e({ motivo: "  Ano Novo  " }),
  "s:2027-01-08": e({ data: "2027-01-08" }),
};

test("a marca fica à parte do índice: a semana continua na lista e consolidada", () => {
  const v = montarVisao(celula({ ...CAL, "sc:2026-12-18": e({ motivo: "Feriado" }) }));
  assert.equal(v.semanas.length, 4);
  assert.equal(v.semanas.find((s) => s.id === "2026-12-25")?.semCelula?.motivo, "Natal");
  assert.equal(v.semana("2027-01-01").semCelula?.motivo, "Ano Novo", "sem espaços sobrando");
  assert.equal(v.semana("2027-01-08").semCelula, null);
  const d18 = v.semanas.find((s) => s.id === "2026-12-18");
  assert.ok(d18?.consolidada && d18.semCelula?.motivo === "Feriado", "marcar não desfaz a consolidação");
  // desfazer: a chave vira null
  const v2 = montarVisao(celula({ ...CAL, "sc:2026-12-25": e(null) }));
  assert.equal(v2.semana("2026-12-25").semCelula, null);
});

test("só quem pode mudar a semana marca sem célula", () => {
  const cal: Doc = { "s:2026-12-18": e({ data: "2026-12-18" }), "s:2026-12-25": e({ data: "2026-12-25" }) };
  const pessoas = new Map<string, Doc>([
    ["karine", { "cal|sc:2026-12-18": e({ motivo: "Karine queria folga" }) }],
    ["bia", { "cal|sc:2026-12-25": e({ motivo: "Natal" }) }],
  ]);
  const v = montarVisao(celula(cal, pessoas));
  assert.equal(v.semana("2026-12-18").semCelula, null, "membro sem acesso: não vale");
  assert.equal(v.semana("2026-12-25").semCelula?.motivo, "Natal", "núcleo muda a semana: vale");
  // a Bia desfaz depois
  const depois = new Map(pessoas);
  depois.set("bia", { "cal|sc:2026-12-25": e(null, agora() + 10) });
  assert.equal(montarVisao(celula(cal, depois)).semana("2026-12-25").semCelula, null);
});

test("a próxima célula pula o Natal e o Ano Novo", () => {
  const v = montarVisao(celula(CAL));
  assert.equal(proximaCelula(v, "2026-12-21")?.id, "2027-01-08");
  assert.deepEqual(
    semCelulaAte(v, "2027-01-08", "2026-12-21").map((s) => s.id),
    ["2026-12-25", "2027-01-01"],
  );
  assert.equal(proximaDataLivre(v, "2026-12-21"), "2027-01-08", "sexta livre depois das duas marcadas");
  assert.equal(proximaDataLivre(v, "2026-12-14"), "2026-12-18");
  // sem a semana de 08/01 aberta, a data livre continua sendo 08/01
  const { "s:2027-01-08": _, ...semOito } = CAL;
  void _;
  const v2 = montarVisao(celula(semOito));
  assert.equal(proximaCelula(v2, "2026-12-21"), undefined);
  assert.equal(proximaDataLivre(v2, "2026-12-21"), "2027-01-08");
});

test("semana sem célula não conta na presença, na frequência nem nas submetas", () => {
  const presencas = new Map<string, Doc>([
    ["2026-12-18", { "pr:lucas": e(true), "l:todos": e({ visitantes: "", obs: "", deus: "sim", marcada: true }) }],
    // marcaram presença no Natal e depois viram que não teve célula: não conta
    ["2026-12-25", { "pr:karine": e(true), "l:todos": e({ visitantes: "", obs: "", deus: "nao", marcada: true }) }],
  ]);
  const v = montarVisao(celula(CAL, new Map(), presencas));
  assert.deepEqual(
    semanasPassadas(v, "2027-01-02").map((s) => s.id),
    ["2026-12-18"],
  );
  assert.deepEqual(frequencia(v, "lucas", 8, "2027-01-02"), { veio: 1, de: 1, semanas: [{ id: "2026-12-18", data: "2026-12-18", veio: true }] });
  assert.equal(frequencia(v, "karine", 8, "2027-01-02").veio, 0, "a marca do Natal não conta");
  // depois do Natal, não pede para marcar a presença do Natal (a de 18/12 já foi marcada)
  const pend = pendenciasDaMultiplicacao(v, null, "todos", "2026-12-26");
  assert.ok(!pend.some((p) => p.id === "presenca" || p.id === "deus"), JSON.stringify(pend));
  // presença de Deus: só a de 18/12 (nítida), o "não" do Natal fica de fora
  const deus = submetas(v, "todos", "2027-01-02").find((s) => s.id === "deus");
  assert.match(deus?.texto ?? "", /^Nítida na última célula/);
});

test("aviso para o grupo e o motivo sugerido pela data", () => {
  const v = montarVisao(celula(CAL));
  const natal = mensagemSemCelula(v.semana("2026-12-25"), { data: "2027-01-08", inicio: "20:00", local: "Casa da Bia" });
  assert.equal(
    natal,
    "Pessoal, na sexta (25/12) não vai ter célula por causa do Natal. Feliz Natal! 🎄\n\nA próxima célula é na sexta (08/01), às 20h, em Casa da Bia.",
  );
  const outro = mensagemSemCelula({ ...v.semana("2027-01-08"), semCelula: { motivo: "Retiro" } }, null);
  assert.equal(outro, "Pessoal, na sexta (08/01) não vai ter célula (Retiro).");
  assert.equal(motivoSugerido("2026-12-25"), "Natal");
  assert.equal(motivoSugerido("2027-01-01"), "Ano Novo");
  assert.equal(motivoSugerido("2026-12-31"), "Ano Novo");
  assert.equal(motivoSugerido("2026-12-18"), "");
});

test("Painel de acesso: 'Marcar semana sem célula' é uma ação à parte de 'Mudar a semana'", () => {
  const cal: Doc = { "s:2026-12-18": e({ data: "2026-12-18" }), "s:2026-12-25": e({ data: "2026-12-25" }) };
  const pessoas = new Map<string, Doc>([
    ["karine", { "cal|sc:2026-12-18": e({ motivo: "Feriado" }) }],
    ["bia", { "cal|sc:2026-12-25": e({ motivo: "Natal" }) }],
  ]);
  const com = (regras: Record<string, unknown>): Fontes => {
    const f = celula(cal, pessoas);
    const cfg: Doc = { ...(f.cfg ?? {}) };
    for (const [papel, r] of Object.entries(regras)) cfg[`acesso:${papel}`] = e(r);
    return { ...f, cfg };
  };
  // o membro ganha só "Marcar semana sem célula"; o núcleo perde só ela
  const v = montarVisao(com({ "cargo:membro": { semana: { ler: "sim", cancelar: "sim" } }, "cargo:nucleo": { semana: { ler: "sim", editar: "sim", cancelar: "nao" } } }));
  assert.equal(v.semana("2026-12-18").semCelula?.motivo, "Feriado", "membro com a ação: vale");
  assert.equal(v.semana("2026-12-25").semCelula, null, "núcleo sem a ação: não vale, mesmo mudando a semana");
  assert.equal(v.acesso("karine").pode("semana", "editar"), false, "marcar sem célula não libera mudar horário e local");
  // regra gravada antes da ação existir: quem mudava a semana continua marcando
  const antiga = montarVisao(com({ "cargo:membro": { semana: { ler: "sim", editar: "sim" } } }));
  assert.equal(antiga.semana("2026-12-18").semCelula?.motivo, "Feriado");
  assert.equal(antiga.acesso("karine").pode("semana", "cancelar"), true);
});

