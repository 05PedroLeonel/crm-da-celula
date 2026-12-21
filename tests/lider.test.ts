// O que todo líder já tem vem marcado (batismo, etapa e cursos de líder) e o cadastro do líder (sem rede).
import assert from "node:assert/strict";
import { test } from "node:test";
import { errosDoFormulario } from "../src/lib/cadastro.ts";
import { agora, type Doc } from "../src/lib/doc.ts";
import { batizado, montarVisao, type Cargo, type Fontes } from "../src/lib/modelo.ts";
import { etapaDe, pendenciasDaMultiplicacao, preparoDe } from "../src/lib/multiplicacao.ts";

const e = (v: unknown): [number, string, unknown] => [agora(), "x", v];

function celula(lid: Doc = {}): Fontes {
  const org: Doc = {};
  const gente: Array<[string, string, Cargo]> = [
    ["pedro", "Pedro", "lider"],
    ["cata", "Catarina", "lider"],
    ["lucas", "Lucas", "lt"],
    ["ana", "Ana", "membro"],
  ];
  for (const [id, nome, cargo] of gente)
    org[`p:${id}`] = e({ nome, whats: "", aniv: "", cargo, grupo: "", chave: null, discipulador: null, ativo: true, obs: "", criadoEm: 1 });
  return { cfg: { nome: e("Soma"), separar: e(false) }, org, cal: {}, lid, semanas: new Map(), presencas: new Map(), pessoas: new Map() };
}

test("líder: batismo, etapa e cursos de líder vêm marcados, sem ninguém preencher", () => {
  const v = montarVisao(celula());
  const c = v.caminhada("pedro");
  assert.equal(c.etapa, "enviar");
  assert.ok(batizado(c.batismo), "todo líder é batizado");
  assert.equal(c.batismo, "sim", "sem dizer onde");
  for (const k of ["gc", "encontro", "mova1", "mova2"] as const) assert.equal(c.cursos[k], "feito", k);
  assert.equal(c.cursos.mova3, undefined, "o Mova 3 continua livre");
  assert.deepEqual(etapaDe(v, "pedro"), { etapa: "enviar", sugerida: false, motivo: "" });
  assert.deepEqual(preparoDe(v, "pedro").falta, []);
});

test("líder: o que já foi dito continua (onde batizou, Mova 3) e o resto não muda nem se gravarem", () => {
  const v = montarVisao(
    celula({
      "cam:cata": e({ etapa: "ganhar", batismo: "outra", cursos: { mova1: "fazendo", mova3: "feito" } }),
      "cam:pedro": e({ batismo: "nao" }),
    }),
  );
  const c = v.caminhada("cata");
  assert.equal(c.etapa, "enviar");
  assert.equal(c.batismo, "outra", "o lugar que contou fica");
  assert.equal(c.cursos.mova1, "feito");
  assert.equal(c.cursos.mova3, "feito");
  assert.equal(v.caminhada("pedro").batismo, "sim", "líder não fica como não batizado");
});

test("LT e membro continuam como estão (só quem lidera vem travado)", () => {
  const v = montarVisao(celula({ "cam:lucas": e({ batismo: "central", cursos: { gc: "feito" } }) }));
  assert.equal(v.caminhada("lucas").etapa, "");
  assert.deepEqual(v.caminhada("lucas").cursos, { gc: "feito" });
  assert.equal(v.caminhada("ana").batismo, "");
  assert.equal(etapaDe(v, "lucas").sugerida, true);
  // a pendência de etapa só sugerida não conta os líderes
  const p = pendenciasDaMultiplicacao(v, null, "todos").find((x) => x.id === "etapas");
  assert.match(p?.texto ?? "", /^2 pessoas com a etapa/);
});

test("cadastro do líder: não pede batismo; os outros continuam precisando", () => {
  const f = { nome: "Pedro Leonel", apelido: "", celular: "31 99999-8888", email: "pedro@ex.com", nascimento: "2006-03-25", convidou: "", grupo: "meninos" as const, batismo: "" as const };
  assert.deepEqual(errosDoFormulario(f, { lider: true }), []);
  assert.deepEqual(errosDoFormulario(f), ["batismo"]);
  assert.deepEqual(errosDoFormulario({ ...f, email: "" }, { lider: true }), ["email"]);
});
