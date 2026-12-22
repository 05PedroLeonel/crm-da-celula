// Verificação geral do Painel de acesso, de ponta a ponta pelos relays (só relays locais):
// cada ação que dá para liberar, liberada para o cargo Membro, funciona inteira (o celular da Karine faz e o
// líder recebe); tirando o acesso, para de valer. O "Só o dele" também. No fim, o LT que entrou pelo link.
// Rode com: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/painel.integracao.ts
import type { Regras } from "../src/lib/acessos.ts";
import * as Acoes from "../src/lib/acoes.ts";
import { abrirToken } from "../src/lib/celula.ts";
import { revisao } from "../src/lib/doc.ts";
import { criarGestao, definirSenhaDaSala } from "../src/lib/gestao.ts";
import type { Evento, Visao } from "../src/lib/modelo.ts";
import { Motor } from "../src/lib/motor.ts";
import { partesAbertas } from "../src/lib/partes.ts";

const URLS = (process.env.RELAYS ?? "").split(",").filter(Boolean);
if (!URLS.length) throw new Error("Defina RELAYS (só relays locais).");
const so = process.env.SO ? new RegExp(process.env.SO, "i") : null;

const motores: Motor[] = [];
const resultados: Array<{ nome: string; ok: boolean; obs?: string }> = [];
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function esperar(cond: () => boolean, ms = 12_000): Promise<boolean> {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try {
      ok = cond();
    } catch {
      ok = false;
    }
    if (ok) return true;
    if (Date.now() - t0 > ms) return false;
    for (const m of motores) await Acoes.manterLiberados(m).catch(() => undefined);
    await dormir(150);
  }
}
const v = (m: Motor): Visao => Acoes.visaoAgora(m);

// ------------------------------------------------------------------ a célula

const { motor: lider, eu } = await criarGestao({ celula: `Painel ${Date.now()}`, lideres: ["Pedro Lider"], senha: "senha da celula", quem: 0 }, URLS, {
  iteracoes: 3000,
  iteracoesCofre: 3000,
});
const PEDRO = eu.id;
motores.push(lider);
lider.conectar();
await esperar(() => lider.conexao.conectados === URLS.length);

async function aparelho(nome: string, cargo: "membro" | "lt") {
  const id = Acoes.novoId();
  Acoes.salvarPessoa(lider, id, { nome, cargo });
  const priv = await Acoes.gerarConvite(lider, id);
  const m = await Motor.abrir(await abrirToken(lider.celula.token), URLS);
  await m.definirPessoa({ id, priv });
  m.conectar();
  motores.push(m);
  return { id, m };
}
const K = await aparelho("Karine", "membro");
const BIA = Acoes.novoId();
Acoes.salvarPessoa(lider, BIA, { nome: "Bia", cargo: "membro", grupo: "meninas" });
Acoes.definirResponsaveis(lider, "lanche", [K.id]);

const SID = "2027-02-05";
const SID2 = "2027-02-12";
Acoes.abrirSemana(lider, SID);
Acoes.abrirSemana(lider, SID2);
const ev = (titulo: string): Evento => ({ titulo, data: "2027-02-20", hora: "19:00", local: "", descricao: "", tipo: "evento" });
const pal = (titulo: string) => ({ titulo, data: "2026-12-20", quem: "", link: "", resumo: "" });
const cur = (titulo: string) => ({ titulo, descricao: "", ordem: 0 });
const aula = (curso: string, titulo: string) => ({ curso, titulo, link: "", resumo: "", ordem: 0 });
Acoes.salvarEvento(lider, "e1", ev("Evento do Pedro"));
Acoes.salvarEvento(lider, "e2", ev("Outro do Pedro"));
Acoes.salvarPalavra(lider, "w1", pal("Palavra do Pedro"));
Acoes.salvarPalavra(lider, "w2", pal("Outra do Pedro"));
Acoes.salvarCurso(lider, "k1", cur("Curso do Pedro"));
Acoes.salvarAula(lider, "a1", aula("k1", "Aula do Pedro"));
Acoes.novaIdeia(lider, "Ideia do Pedro");
const ideiaPedro = () => v(lider).ideias.find((i) => i.autor === PEDRO)?.id ?? "";
await esperar(() => {
  const x = v(K.m);
  return K.m.conviteValido() === true && x.semanas.length === 2 && x.eventos.length === 2 && x.palavras.length === 2 && x.aulas.length === 1 && x.ideias.length === 1;
});
const IDEIA = ideiaPedro();

// ------------------------------------------------------------------ como cada caso roda

/** Grava as regras do cargo Membro e espera chegar no celular da Karine. */
async function liberar(regras: Regras) {
  Acoes.salvarRegras(lider, "cargo:membro", regras);
  const alvo = () => JSON.stringify(v(lider).regras("cargo:membro"));
  await esperar(() => JSON.stringify(v(K.m).regras("cargo:membro")) === alvo());
}

/** O que a Karine escreveu já chegou no líder (para conferir o que não pode valer). */
const sincronizado = () => esperar(() => revisao(lider.docs.get(lider.t.m(K.id))) >= revisao(K.m.docs.get(K.m.t.m(K.id))));

async function caso(
  nome: string,
  regras: Regras,
  fazer: () => unknown,
  valeu: (x: Visao) => boolean,
  esperado: "vale" | "bloqueia",
  opcoes: { parte?: "multiplicacao" | "caminhada"; mostrar?: (x: Visao) => unknown } = {},
) {
  if (so && !so.test(nome)) return;
  await liberar(regras);
  if (opcoes.parte) await esperar(() => partesAbertas(K.m).has(opcoes.parte!));
  let erro = "";
  try {
    await fazer();
  } catch (e) {
    erro = (e as Error).message;
  }
  let ok: boolean;
  if (esperado === "vale") {
    ok = !erro && (await esperar(() => valeu(v(lider)) && valeu(v(K.m))));
    // o aparelho do líder aberto guarda o que ela fez (como no site)
    await Acoes.manterLiberados(lider);
  }
  else {
    await K.m.publicarPendentes();
    await sincronizado();
    await dormir(300);
    ok = !valeu(v(lider)) && !valeu(v(K.m));
  }
  resultados.push({ nome: `${esperado === "vale" ? "libera" : "bloqueia"} · ${nome}`, ok, obs: ok ? undefined : [erro, opcoes.mostrar && JSON.stringify([opcoes.mostrar(v(lider)), opcoes.mostrar(v(K.m))])].filter(Boolean).join(" ") || undefined });
}

const L = (extra: Record<string, string>) => ({ ler: "sim", ...extra }) as Record<string, "sim" | "dele" | "nao">;
const sem = (x: Visao, id: string) => x.semanas.some((s) => s.id === id);
const mom = (x: Visao, id: string) => x.semana(SID).momentos.find((m) => m.id === id);

// ------------------------------------------------------------------ Semana

await caso("Semana: abrir semana nova", { semana: L({ criar: "sim" }) }, () => Acoes.abrirSemana(K.m, "2027-03-05"), (x) => sem(x, "2027-03-05") && x.semana("2027-03-05").momentos.length === 3, "vale");
await caso("Semana: abrir semana nova", { semana: L({}) }, () => Acoes.abrirSemana(K.m, "2027-03-12"), (x) => sem(x, "2027-03-12"), "bloqueia");
const cabDe = (x: Visao) => x.semana(SID).cab;
await caso("Semana: mudar horário e local", { semana: L({ editar: "sim" }) }, () => Acoes.salvarCabecalho(K.m, SID, { ...cabDe(v(K.m)), local: "Casa da Karine" }), (x) => cabDe(x).local === "Casa da Karine", "vale");
await caso("Semana: mudar horário e local", { semana: L({}) }, () => Acoes.salvarCabecalho(K.m, SID, { ...cabDe(v(K.m)), local: "Outra casa" }), (x) => cabDe(x).local === "Outra casa", "bloqueia");
await caso("Semana: marcar sem célula", { semana: L({ cancelar: "sim" }) }, () => Acoes.marcarSemCelula(K.m, SID, "Feriado"), (x) => x.semana(SID).semCelula?.motivo === "Feriado", "vale");
await caso("Semana: desfazer sem célula", { semana: L({ cancelar: "sim" }) }, () => Acoes.desfazerSemCelula(K.m, SID), (x) => x.semana(SID).semCelula === null, "vale");
await caso("Semana: marcar sem célula", { semana: L({ criar: "sim" }) }, () => Acoes.marcarSemCelula(K.m, SID, "Folga"), (x) => x.semana(SID).semCelula?.motivo === "Folga", "bloqueia");
await caso("Semana: sem célula numa data não aberta", { semana: L({ cancelar: "sim", criar: "sim" }) }, () => Acoes.marcarSemCelula(K.m, "2027-03-19", "Viagem"), (x) => x.semana("2027-03-19").semCelula?.motivo === "Viagem", "vale");
await caso("Semana: desfazer numa data que nunca abriu (volta com os momentos)", { semana: L({ cancelar: "sim" }) }, () => Acoes.desfazerSemCelula(K.m, "2027-03-19"), (x) => x.semana("2027-03-19").semCelula === null && x.semana("2027-03-19").momentos.length === 3, "vale");
await caso("Semana: apagar a semana", { semana: L({}) }, () => Acoes.apagarSemana(K.m, SID2), (x) => !sem(x, SID2), "bloqueia");
await caso("Semana: apagar a semana (aberta pelo líder)", { semana: L({ remover: "sim" }) }, () => Acoes.apagarSemana(K.m, SID2), (x) => !sem(x, SID2), "vale");
await caso("Semana: apagar a semana (aberta por ela)", { semana: L({ remover: "sim" }) }, () => Acoes.apagarSemana(K.m, "2027-03-05"), (x) => !sem(x, "2027-03-05"), "vale");

// ------------------------------------------------------------------ Momentos e funções da semana

const novo = { nome: "Oração", ini: "22:40", fim: "22:50", ordem: 3, funcao: null, linhas: [] };
await caso("Momentos: pôr momento novo", { momentos: L({ criar: "sim" }) }, () => Acoes.salvarMomento(K.m, SID, "mk", novo), (x) => !!mom(x, "mk"), "vale");
await caso("Momentos: pôr momento novo", { momentos: L({}) }, () => Acoes.salvarMomento(K.m, SID, "mk2", novo), (x) => !!mom(x, "mk2"), "bloqueia");
const comLinha = (id: string, valor: string, nome?: string) => {
  const m = mom(v(K.m), id)!;
  const { id: _i, ...resto } = m;
  return { ...resto, ...(nome ? { nome } : {}), linhas: m.linhas.map((l, i) => (i === m.linhas.length - 1 ? { ...l, valor } : l)) };
};
await caso("Momentos: preencher e mudar (Sim)", { momentos: L({ editar: "sim" }) }, () => Acoes.salvarMomento(K.m, SID, "louvor", comLinha("louvor", "Hinos", "Louvor e adoração")), (x) => mom(x, "louvor")?.nome === "Louvor e adoração", "vale");
await caso("Momentos: preencher o da função dela (Só o dele)", { momentos: L({ editar: "dele" }) }, () => Acoes.salvarMomento(K.m, SID, "lanche", comLinha("lanche", "Pizza", "Mudou o nome")), (x) => mom(x, "lanche")?.linhas.some((l) => l.valor === "Pizza") === true && mom(x, "lanche")?.nome === "Lanche", "vale");
await caso("Momentos: preencher de outra função (Só o dele)", { momentos: L({ editar: "dele" }) }, () => Acoes.salvarMomento(K.m, SID, "limpeza", comLinha("limpeza", "Varrer")), (x) => mom(x, "limpeza")?.linhas.some((l) => l.valor === "Varrer") === true, "bloqueia");
await caso("Momentos: tirar momento", { momentos: L({}) }, () => Acoes.salvarMomento(K.m, SID, "mk", null), (x) => !mom(x, "mk"), "bloqueia");
await caso("Momentos: tirar momento", { momentos: L({ remover: "sim" }) }, () => Acoes.salvarMomento(K.m, SID, "mk", null), (x) => !mom(x, "mk"), "vale");
const fs = (x: Visao, f: string) => x.semana(SID).funcoes.get(f)?.quem;
await caso("Funções da semana: preencher qualquer uma (Sim)", { funcoesSemana: L({ editar: "sim" }) }, () => Acoes.salvarFuncaoSemana(K.m, SID, "louvor", { quem: "Karine", detalhes: "" }), (x) => fs(x, "louvor") === "Karine", "vale");
await caso("Funções da semana: a dela (Só o dele)", { funcoesSemana: L({ editar: "dele" }) }, () => Acoes.salvarFuncaoSemana(K.m, SID, "lanche", { quem: "Karine e Bia", detalhes: "" }), (x) => fs(x, "lanche") === "Karine e Bia", "vale");
await caso("Funções da semana: outra (Só o dele)", { funcoesSemana: L({ editar: "dele" }) }, () => Acoes.salvarFuncaoSemana(K.m, SID, "dinamica", { quem: "Karine", detalhes: "" }), (x) => fs(x, "dinamica") === "Karine", "bloqueia");

// ------------------------------------------------------------------ Agenda e ideias

const evt = (x: Visao, id: string) => x.eventos.find((e) => e.id === id);
await caso("Agenda: marcar evento", { agenda: L({ criar: "sim" }) }, () => Acoes.salvarEvento(K.m, "ek", ev("Da Karine")), (x) => evt(x, "ek")?.criador === K.id, "vale");
await caso("Agenda: marcar evento", { agenda: L({}) }, () => Acoes.salvarEvento(K.m, "ek2", ev("Outro da Karine")), (x) => !!evt(x, "ek2"), "bloqueia");
await caso("Agenda: editar o dela (Só o dele)", { agenda: L({ editar: "dele" }) }, () => Acoes.salvarEvento(K.m, "ek", ev("Da Karine (mudado)")), (x) => evt(x, "ek")?.titulo === "Da Karine (mudado)", "vale");
await caso("Agenda: editar o do líder (Só o dele)", { agenda: L({ editar: "dele" }) }, () => Acoes.salvarEvento(K.m, "e1", ev("Mexido")), (x) => evt(x, "e1")?.titulo === "Mexido", "bloqueia");
await caso("Agenda: editar o do líder (Sim)", { agenda: L({ editar: "sim" }) }, () => Acoes.salvarEvento(K.m, "e1", ev("Mexido pela Karine")), (x) => evt(x, "e1")?.titulo === "Mexido pela Karine", "vale");
await caso("Agenda: apagar o do líder (Só o dele)", { agenda: L({ remover: "dele" }) }, () => Acoes.salvarEvento(K.m, "e2", null), (x) => !evt(x, "e2"), "bloqueia");
await caso("Agenda: apagar o dela (Só o dele)", { agenda: L({ remover: "dele" }) }, () => Acoes.salvarEvento(K.m, "ek", null), (x) => !evt(x, "ek"), "vale");
await caso("Agenda: apagar o do líder (Sim)", { agenda: L({ remover: "sim" }) }, () => Acoes.salvarEvento(K.m, "e2", null), (x) => !evt(x, "e2"), "vale");
await caso("Agenda: confirmar que vai", { agenda: L({ confirmar: "sim" }) }, () => Acoes.confirmar(K.m, "e1", true), (x) => (x.confirmados.get("e1") ?? []).includes(K.id), "vale");
await caso("Agenda: confirmar que vai", { agenda: L({}) }, () => Acoes.confirmar(K.m, "e1", true), (x) => (x.confirmados.get("e1") ?? []).includes(K.id), "bloqueia");

const ideia = (x: Visao, texto: string) => x.ideias.find((i) => i.texto === texto && i.autor === K.id);
await caso("Ideias: sugerir", { ideias: L({ criar: "sim", remover: "dele" }) }, () => Acoes.novaIdeia(K.m, "Pizza"), (x) => !!ideia(x, "Pizza"), "vale");
await caso("Ideias: votar", { ideias: L({ criar: "sim", votar: "sim", remover: "dele" }) }, () => Acoes.votar(K.m, IDEIA, true), (x) => (x.ideias.find((i) => i.id === IDEIA)?.votos ?? []).includes(K.id), "vale");
await caso("Ideias: votar", { ideias: L({ criar: "sim", remover: "dele" }) }, () => Acoes.votar(K.m, IDEIA, true), (x) => (x.ideias.find((i) => i.id === IDEIA)?.votos ?? []).includes(K.id), "bloqueia");
await caso("Ideias: tirar a do líder (Só o dele)", { ideias: L({ criar: "sim", remover: "dele" }) }, () => Acoes.apagarIdeia(K.m, IDEIA), (x) => x.ideiasEscondidas.has(IDEIA), "bloqueia");
await caso("Ideias: tirar a dela (Só o dele)", { ideias: L({ criar: "sim", remover: "dele" }) }, () => Acoes.apagarIdeia(K.m, ideia(v(K.m), "Pizza")!.id), (x) => !ideia(x, "Pizza"), "vale");
await caso("Ideias: tirar a do líder (Sim)", { ideias: L({ criar: "sim", remover: "sim" }) }, () => Acoes.apagarIdeia(K.m, IDEIA), (x) => x.ideiasEscondidas.has(IDEIA), "vale");
await caso("Ideias: sugerir", { ideias: L({ remover: "dele" }) }, () => Acoes.novaIdeia(K.m, "Churrasco"), (x) => !!ideia(x, "Churrasco"), "bloqueia");

// ------------------------------------------------------------------ Funções, palavras e cursos

const resp = (x: Visao, f: string) => x.funcoes.find((y) => y.id === f)?.resp ?? [];
await caso("Responsáveis: trocar os da função dela (Só o dele)", { responsaveis: L({ editar: "dele" }) }, () => Acoes.definirResponsaveis(K.m, "lanche", [K.id, BIA]), (x) => resp(x, "lanche").includes(BIA), "vale");
await caso("Responsáveis: trocar os de outra (Só o dele)", { responsaveis: L({ editar: "dele" }) }, () => Acoes.definirResponsaveis(K.m, "dinamica", [K.id]), (x) => resp(x, "dinamica").includes(K.id), "bloqueia");
await caso("Responsáveis: trocar qualquer uma (Sim)", { responsaveis: L({ editar: "sim" }) }, () => Acoes.definirResponsaveis(K.m, "dinamica", [BIA]), (x) => resp(x, "dinamica").includes(BIA), "vale");

for (const [tabela, nomeT, salvar, lista, meu, doLider, outro] of [
  ["palavras", "Palavras", (id: string, t: string | null) => Acoes.salvarPalavra(K.m, id, t === null ? null : pal(t)), (x: Visao) => x.palavras, "wk", "w1", "w2"],
  ["cursos", "Cursos", (id: string, t: string | null) => Acoes.salvarCurso(K.m, id, t === null ? null : cur(t)), (x: Visao) => x.cursos, "kk", "k1", "k1"],
  ["cursos", "Aulas", (id: string, t: string | null) => Acoes.salvarAula(K.m, id, t === null ? null : aula("k1", t)), (x: Visao) => x.aulas, "ak", "a1", "a1"],
] as const) {
  const tem = (x: Visao, id: string) => (lista(x) as Array<{ id: string; titulo: string; criador: string | null }>).find((y) => y.id === id);
  await caso(`${nomeT}: criar`, { [tabela]: L({ criar: "sim" }) }, () => salvar(meu, `${nomeT} da Karine`), (x) => tem(x, meu)?.criador === K.id, "vale");
  await caso(`${nomeT}: criar`, { [tabela]: L({}) }, () => salvar(`${meu}2`, "Outra"), (x) => !!tem(x, `${meu}2`), "bloqueia");
  await caso(`${nomeT}: editar a dela (Só o dele)`, { [tabela]: L({ editar: "dele" }) }, () => salvar(meu, "Mudada"), (x) => tem(x, meu)?.titulo === "Mudada", "vale");
  await caso(`${nomeT}: editar a do líder (Só o dele)`, { [tabela]: L({ editar: "dele" }) }, () => salvar(doLider, "Mexida"), (x) => tem(x, doLider)?.titulo === "Mexida", "bloqueia");
  await caso(`${nomeT}: editar a do líder (Sim)`, { [tabela]: L({ editar: "sim" }) }, () => salvar(doLider, "Mexida pela Karine"), (x) => tem(x, doLider)?.titulo === "Mexida pela Karine", "vale");
  await caso(`${nomeT}: apagar a do líder (Só o dele)`, { [tabela]: L({ remover: "dele" }) }, () => salvar(outro, null), (x) => !tem(x, outro), "bloqueia");
  await caso(`${nomeT}: apagar a dela (Só o dele)`, { [tabela]: L({ remover: "dele" }) }, () => salvar(meu, null), (x) => !tem(x, meu), "vale");
  if (nomeT !== "Cursos") await caso(`${nomeT}: apagar a do líder (Sim)`, { [tabela]: L({ remover: "sim" }) }, () => salvar(outro, null), (x) => !tem(x, outro), "vale");
}

// ------------------------------------------------------------------ o que ela fez com acesso continua depois de tirar

await caso("Agenda: marcar evento (para depois tirar o acesso)", { agenda: L({ criar: "sim", editar: "dele" }) }, () => Acoes.salvarEvento(K.m, "ek3", ev("Fica")), (x) => evt(x, "ek3")?.criador === K.id, "vale");
await caso("Sem acesso nenhum: o evento que ela marcou continua", {}, () => undefined, (x) => evt(x, "ek3")?.titulo === "Fica", "vale");
await caso("Sem acesso nenhum: o local que ela mudou continua", {}, () => undefined, (x) => cabDe(x).local === "Casa da Karine", "vale", { mostrar: (x) => cabDe(x).local });
await caso("Sem acesso nenhum: o momento que ela mudou continua", {}, () => undefined, (x) => mom(x, "louvor")?.nome === "Louvor e adoração", "vale", { mostrar: (x) => mom(x, "louvor")?.nome });
await caso("Sem acesso nenhum: responsáveis que ela trocou continuam", {}, () => undefined, (x) => resp(x, "dinamica").includes(BIA), "vale");
await caso("Volta só o Só o dele: ela edita o evento que é dela", { agenda: L({ editar: "dele" }) }, () => Acoes.salvarEvento(K.m, "ek3", ev("Fica (mudado)")), (x) => evt(x, "ek3")?.titulo === "Fica (mudado)", "vale");

// ------------------------------------------------------------------ Multiplicação e caminhada

const M = (extra: Record<string, string>) => ({ multiplicacao: L(extra) });
const P = { parte: "multiplicacao" as const };
await caso("Multiplicação: mudar a data", M({ data: "sim" }), () => Acoes.salvarDataDeMultiplicacao(K.m, "2027-06-12"), (x) => x.multiplicacao.data === "2027-06-12", "vale", P);
await caso("Multiplicação: mudar a data", M({}), () => Acoes.salvarDataDeMultiplicacao(K.m, "2027-07-01"), (x) => x.multiplicacao.data === "2027-07-01", "bloqueia", P);
await caso("Multiplicação: escolher o anfitrião", M({ anfitriao: "sim" }), () => Acoes.salvarAnfitriao(K.m, { pessoa: BIA, nome: "", endereco: "Rua A", status: "confirmado" }), (x) => x.multiplicacao.anfitriao.pessoa === BIA, "vale", P);
await caso("Multiplicação: ajustar a meta", M({ metas: "sim" }), () => Acoes.salvarMeta(K.m, "meninas", 7), (x) => x.multiplicacao.metas.meninas === 7, "vale", P);
await caso("Multiplicação: ajustar a meta", M({}), () => Acoes.salvarMeta(K.m, "meninos", 9), (x) => x.multiplicacao.metas.meninos === 9, "bloqueia", P);
await caso("Multiplicação: presença de Deus", M({ deus: "sim" }), () => Acoes.responderPresencaDeDeus(K.m, SID, "meninas", "sim"), (x) => x.presenca(SID).lados.meninas.deus === "sim", "vale", P);
await caso("Multiplicação: marcar futuro LT", M({ potencial: "sim" }), () => Acoes.salvarPotencial(K.m, BIA, "lt"), (x) => x.avaliacao(BIA).potencial === "lt", "vale", P);
await caso("Multiplicação: dizer quem fica e quem vai", M({ dividir: "sim" }), () => Acoes.salvarCaminhada(K.m, BIA, { destino: "vai" }), (x) => x.caminhada(BIA).destino === "vai", "vale", P);
await caso("Multiplicação: ver (sem liberar, não abre)", M({}), () => undefined, () => partesAbertas(K.m).has("multiplicacao"), "vale", P);
await caso("Caminhada: mudar etapa, batismo e cursos", { caminhada: L({ editar: "sim" }) }, () => Acoes.salvarCaminhada(K.m, BIA, { etapa: "servir", cursos: { mova1: "feito" } }), (x) => x.caminhada(BIA).etapa === "servir" && x.caminhada(BIA).cursos.mova1 === "feito", "vale", { parte: "caminhada" });
await caso("Caminhada: mudar etapa (sem a ação)", { caminhada: L({}) }, () => Acoes.salvarCaminhada(K.m, BIA, { etapa: "enviar" }), (x) => x.caminhada(BIA).etapa === "enviar", "bloqueia", { parte: "caminhada" });
await caso("Caminhada: o destino não se perde", { caminhada: L({}) }, () => undefined, () => v(lider).caminhada(BIA).destino === "vai" && v(lider).caminhada(BIA).etapa === "servir", "vale");
await caso("Tirar o acesso: a Karine deixa de abrir", {}, () => undefined, () => partesAbertas(K.m).size === 0, "vale");

// ------------------------------------------------------------------ LT que entrou pelo link pessoal (sem senha)

if (!so || so.test("LT")) {
  const LT = await aparelho("Lucas", "lt");
  await esperar(() => LT.m.conviteValido() === true);
  const pronto = await esperar(() => !!LT.m.lider, 15_000);
  resultados.push({ nome: "LT pelo link recebe a chave dos líderes", ok: pronto });
  const tenta = async (nome: string, f: () => unknown, valeu: (x: Visao) => boolean) => {
    let erro = "";
    try {
      await f();
    } catch (e) {
      erro = (e as Error).message;
    }
    resultados.push({ nome: `LT pelo link: ${nome}`, ok: !erro && (await esperar(() => valeu(v(lider)))), obs: erro || undefined });
  };
  await tenta("edita uma pessoa", () => Acoes.salvarPessoa(LT.m, BIA, { nome: "Bia Prado" }), (x) => x.pessoas.get(BIA)?.nome === "Bia Prado");
  await tenta("marca presença", () => Acoes.salvarPresencaDoLado(LT.m, SID, "todos", { [BIA]: true }, { visitantes: "", obs: "", deus: "" }), (x) => x.presenca(SID).presentes.includes(BIA));
  await tenta("muda o acesso do Membro no Painel", () => Acoes.salvarRegras(LT.m, "cargo:membro", { agenda: L({ criar: "sim" }) }), (x) => x.regras("cargo:membro").agenda?.criar === "sim");
  await tenta("cria a senha da sala", () => definirSenhaDaSala(LT.m, "sala do lucas", 3000), () => true);
  let erro = "";
  try {
    Acoes.salvarRegras(LT.m, "cargo:lider", {});
  } catch (e) {
    erro = (e as Error).message;
  }
  resultados.push({ nome: "LT pelo link: não muda os acessos do cargo Líder", ok: !!erro });
}

// ------------------------------------------------------------------ resultado

const falhas = resultados.filter((r) => !r.ok);
for (const r of resultados) console.log(`${r.ok ? "OK    " : "FALHOU"} ${r.nome}${r.obs ? `  (${r.obs})` : ""}`);
console.log(`${resultados.length - falhas.length} de ${resultados.length} certos`);
if (!falhas.length) console.log("TUDO CERTO");
for (const m of motores) m.fechar();
process.exit(falhas.length ? 1 : 0);
