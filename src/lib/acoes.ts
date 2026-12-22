// Ações do CRM. Cada uma decide onde escrever:
// - aparelho de líder: direto nos documentos da célula;
// - aparelho de uma pessoa: no documento dela ("<alvo>|<chave>"), que só vale onde ela tem permissão.
import { b64u, deUtf8, utf8 } from "./b64.ts";
import { linkPessoal, type ChavePessoal } from "./celula.ts";
import * as C from "./crypto.ts";
import { valor } from "./doc.ts";
import { montarAcesso, regrasParaGravar, type Acao, type Acesso, type Dono, type Papel, type Regras, type TabelaId } from "./acessos.ts";
import {
  caminhadaDe,
  hojeISO,
  momentosDoPadrao,
  montarVisao,
  somarDias,
  type Anfitriao,
  type Avaliacao,
  type Aula,
  type Caminhada,
  type Cargo,
  type Deus,
  type Grupo,
  type Lado,
  type CabSemana,
  type Curso,
  type Evento,
  type Funcao,
  type FuncaoSemana,
  type Momento,
  type NotaCifrada,
  type Padrao,
  type Palavra,
  type Pessoa,
  type Visao,
} from "./modelo.ts";
import type { Motor } from "./motor.ts";

export type Alvo = "org" | "cal" | "bib" | `sem:${string}`;

export function fontesDe(m: Motor) {
  return {
    cfg: m.doc(m.t.cfg),
    org: m.doc(m.t.org),
    cal: m.doc(m.t.cal),
    bib: m.doc(m.t.bib),
    lid: m.doc(m.t.lid),
    semanas: m.docsDo("sem"),
    presencas: m.docsDo("lp"),
    pessoas: m.docsDo("m"),
  };
}

const cacheVisao = new WeakMap<Motor, { versao: number; visao: Visao }>();

/** Visão da célula (refeita só quando algo muda). */
export function visaoDe(m: Motor): Visao {
  const c = cacheVisao.get(m);
  if (c && c.versao === m.versao) return c.visao;
  const visao = montarVisao(fontesDe(m));
  cacheVisao.set(m, { versao: m.versao, visao });
  return visao;
}

/** Visão nova, sem cache (para usar logo depois de escrever). */
export function visaoAgora(m: Motor): Visao {
  return montarVisao(fontesDe(m));
}

export const novoId = () => C.idAleatorio(6);

function topicoDoAlvo(m: Motor, alvo: Alvo): string {
  if (alvo.startsWith("sem:")) return m.t.sem(alvo.slice(4));
  return m.t[alvo as "org" | "cal" | "bib"];
}

/** Escreve no alvo: líder direto; pessoa pelo próprio documento. */
export function escreverEm(m: Motor, alvo: Alvo, valores: Record<string, unknown>): void {
  if (m.lider) {
    m.escrever(topicoDoAlvo(m, alvo), valores);
    return;
  }
  if (!m.eu) throw new Error("Abra pelo seu link de convite para poder editar.");
  const meus: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(valores)) meus[`${alvo}|${k}`] = v;
  m.escrever(m.t.m(m.eu.id), meus);
}

/** Coisas só da pessoa (ideia, voto, confirmação, notas). */
function escreverMeu(m: Motor, valores: Record<string, unknown>): void {
  if (!m.eu) throw new Error("Abra pelo seu link de convite para poder fazer isso.");
  m.escrever(m.t.m(m.eu.id), valores);
}

function soLider(m: Motor) {
  if (!m.lider) throw new Error("Só líderes");
}

// ------------------------------------------------------------------ quem é quem

export interface Quem {
  /** aparelho com a chave dos líderes (Líder ou LT): tudo liberado */
  lider: boolean;
  /** aparelho do LT (chave dos líderes, ligado a um líder em treinamento): mexe no acesso de todos, menos no do Líder */
  lt: boolean;
  eu: string | null;
  pessoa: Pessoa | null;
  /** funções em que é responsável */
  funcoes: string[];
  /** o que pode ver e fazer, pelo Painel de acesso (cargo + funções) */
  acesso: Acesso;
  /** atalho: pode fazer a ação na tabela? (com o dono, confere o "só o dele") */
  pode(t: TabelaId, a: Acao, dono?: Dono): boolean;
}

export function quemSou(m: Motor, v: Visao): Quem {
  const eu = m.eu && m.conviteValido() !== false ? m.eu.id : null;
  const pessoa = eu ? (v.pessoas.get(eu) ?? null) : null;
  const lider = !!m.lider;
  const funcoes = eu ? v.funcoes.filter((f) => f.resp.includes(eu)).map((f) => f.id) : [];
  // Sem entrar como ninguém (só com o link), vale o que o cargo Visitante vê.
  const acesso =
    eu && !lider
      ? v.acesso(eu)
      : montarAcesso({
          pessoa: eu,
          cargo: lider ? (pessoa?.cargo ?? null) : "visitante",
          funcoes,
          ativo: lider ? !!pessoa : true,
          lider,
          regrasDe: v.regras,
        });
  return { lider, lt: lider && pessoa?.cargo === "lt", eu, pessoa, funcoes, acesso, pode: acesso.pode };
}

// ------------------------------------------------------------------ o LT e o acesso do Líder

const SO_O_LIDER = "Só o Líder mexe no acesso do Líder.";

function cargoNoDoc(m: Motor, id: string | null | undefined): Cargo | null {
  if (!id) return null;
  return valor<Pessoa>(m.doc(m.t.org), `p:${id}`)?.cargo ?? null;
}

/** Aparelho do LT: tem a chave dos líderes, mas quem está nele é um líder em treinamento. */
export function souLT(m: Motor): boolean {
  return !!m.lider && cargoNoDoc(m, m.eu?.id) === "lt";
}

/**
 * O LT muda o acesso de todos, menos o do Líder: senha, cargo, link e tirar da célula do Líder só o
 * próprio Líder mexe. (Na tela: com a visão já pronta, use naoMexeNoLider.)
 */
export function ltNaoMexe(m: Motor, alvo: string): boolean {
  return souLT(m) && cargoNoDoc(m, alvo) === "lider";
}

/** Para as telas: o aparelho é do LT e a pessoa é o Líder. */
export function naoMexeNoLider(quem: Quem, v: Visao, alvo: string | null | undefined): boolean {
  return quem.lt && !!alvo && v.pessoas.get(alvo)?.cargo === "lider";
}

/** Erro padrão quando o LT tenta mexer no acesso do Líder. */
export function conferirLT(m: Motor, alvo: string): void {
  if (ltNaoMexe(m, alvo)) throw new Error(SO_O_LIDER);
}

// ------------------------------------------------------------------ painel de acesso (só líderes)

/** Grava as regras de um cargo ou função (Líder e LT). */
export function salvarRegras(m: Motor, papel: Papel, regras: Regras): void {
  soLider(m);
  if (papel === "cargo:lider" || papel === "cargo:lt") throw new Error("Líder e LT têm acesso total.");
  m.escrever(m.t.cfg, { [`acesso:${papel}`]: regrasParaGravar(regras) });
}

/** Volta um cargo ou função para o padrão (apaga o que foi gravado). */
export function voltarAoPadrao(m: Motor, papel: Papel): void {
  soLider(m);
  m.escrever(m.t.cfg, { [`acesso:${papel}`]: null });
}

/** Quando as regras de um papel foram mudadas pela última vez (null = nunca, vale o padrão). */
export function mudadoEm(m: Motor, papel: Papel): number | null {
  const e = m.doc(m.t.cfg)?.[`acesso:${papel}`];
  return e && e[2] ? e[0] : null;
}

// ------------------------------------------------------------------ pessoas e convites

export function salvarPessoa(m: Motor, id: string, dados: Partial<Pessoa>): void {
  soLider(m);
  const atual = valor<Pessoa>(m.doc(m.t.org), `p:${id}`);
  // o LT edita o Líder (nome, WhatsApp...), mas não muda o cargo nem tira da célula; e não põe ninguém como Líder
  if ((dados.cargo !== undefined || dados.ativo === false) && souLT(m)) {
    if (atual?.cargo === "lider" && ((dados.cargo !== undefined && dados.cargo !== "lider") || dados.ativo === false)) throw new Error(SO_O_LIDER);
    if (dados.cargo === "lider" && atual?.cargo !== "lider") throw new Error("Só o Líder põe alguém como Líder.");
  }
  const p: Pessoa = {
    nome: "",
    whats: "",
    aniv: "",
    cargo: "membro",
    chave: null,
    discipulador: null,
    ativo: true,
    obs: "",
    criadoEm: Date.now(),
    ...(atual ?? {}),
    ...dados,
  };
  m.escrever(m.t.org, { [`p:${id}`]: p });
}

export function apagarPessoa(m: Motor, id: string): void {
  soLider(m);
  conferirLT(m, id);
  m.escrever(m.t.org, { [`p:${id}`]: null });
  m.escrever(m.t.lid, { [`cv:${id}`]: null, [`av:${id}`]: null, [`cam:${id}`]: null });
}

/** Meninos ou meninas ("" = sem lado). */
export function definirGrupo(m: Motor, id: string, grupo: Grupo | ""): void {
  salvarPessoa(m, id, { grupo });
}

/** Chave do convite guardada para os líderes (para reenviar o link). */
export function chaveDoConvite(m: Motor, id: string): JsonWebKey | null {
  const k = valor<JsonWebKey>(m.doc(m.t.lid), `cv:${id}`);
  const p = valor<Pessoa>(m.doc(m.t.org), `p:${id}`);
  if (!k?.d || !p?.chave?.x || p.chave.x !== k.x) return null;
  return k;
}

/** Cria (ou troca, revogando o anterior) o convite de uma pessoa. */
export async function gerarConvite(m: Motor, id: string): Promise<JsonWebKey> {
  soLider(m);
  // trocar o link cancela o antigo: o do Líder, o LT não troca
  if (chaveDoConvite(m, id)) conferirLT(m, id);
  const par = await C.gerarParAssinatura();
  salvarPessoa(m, id, { chave: par.pub });
  m.escrever(m.t.lid, { [`cv:${id}`]: par.priv });
  return par.priv;
}

/** Endereço do site sem o "#..." */
export function enderecoBase(): string {
  if (typeof location === "undefined") return "https://05pedroleonel.github.io/crm-da-celula/";
  return location.origin + location.pathname;
}

export function linkDaCelula(m: Motor, extra = "", base = enderecoBase()): string {
  return `${base}#c=${m.celula.token}${extra}`;
}

/** Link pessoal (entra já como a pessoa). null = ainda sem convite. */
export function linkConvite(m: Motor, id: string, extra = "", base = enderecoBase()): string | null {
  const k = chaveDoConvite(m, id);
  return k ? linkDaCelula(m, `&eu=${linkPessoal(id, k)}${extra}`, base) : null;
}

/** Líder diz "este aparelho também sou eu" (para escrever ideias, notas e confirmações). */
export async function serEstaPessoa(m: Motor, id: string): Promise<boolean> {
  const k = chaveDoConvite(m, id);
  if (!k) return false;
  const eu: ChavePessoal = { id, priv: k };
  await m.definirPessoa(eu);
  return true;
}

// ------------------------------------------------------------------ funções

export function salvarFuncao(m: Motor, id: string, dados: Partial<Funcao> | null): void {
  soLider(m);
  if (!dados) {
    m.escrever(m.t.org, { [`f:${id}`]: null });
    return;
  }
  const atual = valor<Funcao>(m.doc(m.t.org), `f:${id}`);
  const v = visaoDe(m);
  const respAtual = v.funcoes.find((f) => f.id === id)?.resp ?? atual?.resp ?? [];
  m.escrever(m.t.org, {
    [`f:${id}`]: { nome: "", ordem: 99, tipo: "comum", ...(atual ?? {}), resp: respAtual, ...dados },
  });
}

/** Troca os responsáveis fixos de uma função (quem tem "Responsáveis das funções → Trocar"). */
export function definirResponsaveis(m: Motor, fid: string, resp: string[]): void {
  if (!quemSou(m, visaoDe(m)).pode("responsaveis", "editar", { funcao: fid }))
    throw new Error("Você não tem acesso para trocar os responsáveis desta função.");
  if (m.lider) salvarFuncao(m, fid, { resp });
  else escreverEm(m, "org", { [`fx:${fid}`]: resp });
}

// ------------------------------------------------------------------ semanas

export function abrirSemana(m: Motor, data: string): string {
  const v = visaoDe(m);
  const id = data;
  const cab: CabSemana = { data, inicio: v.padrao.inicio, fim: v.padrao.fim, local: v.padrao.local, obs: "" };
  escreverEm(m, "cal", { [`s:${id}`]: { data } });
  escreverEm(m, `sem:${id}`, { cab, ...momentosDoPadrao(v.padrao) });
  return id;
}

export function salvarCabecalho(m: Motor, sid: string, cab: CabSemana): void {
  escreverEm(m, `sem:${sid}`, { cab });
}

export function salvarMomento(m: Motor, sid: string, mid: string, momento: Momento | null): void {
  escreverEm(m, `sem:${sid}`, { [`m:${mid}`]: momento });
}

export function salvarFuncaoSemana(m: Motor, sid: string, fid: string, f: FuncaoSemana): void {
  escreverEm(m, `sem:${sid}`, { [`f:${fid}`]: f });
}

export function apagarSemana(m: Motor, sid: string): void {
  const sc = visaoDe(m).semanas.find((s) => s.id === sid)?.semCelula;
  escreverEm(m, "cal", { [`s:${sid}`]: null, ...(sc ? { [`sc:${sid}`]: null } : {}) });
}

/**
 * Não teve (ou não vai ter) célula nesta semana: Natal, Ano Novo, feriado… A semana fica na lista, mas sai da
 * presença, da frequência e das submetas. Serve também para uma data que ainda não foi aberta.
 */
export function marcarSemCelula(m: Motor, sid: string, motivo: string): void {
  const v = visaoDe(m);
  const quem = quemSou(m, v);
  if (!quem.pode("semana", "cancelar")) throw new Error("Você não tem acesso para marcar semana sem célula. Quem libera é o líder, no Painel de acesso.");
  const existe = v.semanas.some((s) => s.id === sid);
  if (!existe && !quem.pode("semana", "criar")) throw new Error("Você não tem acesso para abrir semanas.");
  escreverEm(m, "cal", { ...(existe ? {} : { [`s:${sid}`]: { data: sid } }), [`sc:${sid}`]: { motivo: motivo.trim().slice(0, 60) } });
}

/** Teve (ou vai ter) célula sim: desfaz a marca. Se a semana nunca foi aberta, abre com o padrão. */
export function desfazerSemCelula(m: Motor, sid: string): void {
  const v = visaoDe(m);
  if (!quemSou(m, v).pode("semana", "cancelar")) throw new Error("Você não tem acesso para marcar semana sem célula. Quem libera é o líder, no Painel de acesso.");
  escreverEm(m, "cal", { [`sc:${sid}`]: null });
  const s = v.semana(sid);
  if (!s.momentos.length && !s.autores.has("cab")) {
    const cab: CabSemana = { data: s.cab.data, inicio: v.padrao.inicio, fim: v.padrao.fim, local: v.padrao.local, obs: "" };
    escreverEm(m, `sem:${sid}`, { cab, ...momentosDoPadrao(v.padrao) });
  }
}

/**
 * Líder: copia para o documento da semana o que as pessoas preencheram e marca a semana como
 * fechada no índice. Depois disso os aparelhos das pessoas podem apagar a cópia delas.
 */
export function consolidarSemana(m: Motor, sid: string): void {
  soLider(m);
  const v = visaoAgora(m);
  const s = v.semana(sid);
  const valores: Record<string, unknown> = { cab: s.cab };
  for (const mo of s.momentos) {
    const { id, ...resto } = mo;
    valores[`m:${id}`] = resto;
  }
  for (const [fid, f] of s.funcoes) valores[`f:${fid}`] = f;
  m.escrever(m.t.sem(sid), valores);
  m.escrever(m.t.cal, { [`s:${sid}`]: { data: s.cab.data, consolidada: true } });
}

/** Líder: consolida as semanas que já passaram há mais de 7 dias. */
export function consolidarAntigas(m: Motor, hoje = hojeISO()): number {
  if (!m.lider) return 0;
  const v = visaoAgora(m);
  let n = 0;
  for (const s of v.semanas) {
    if (!s.consolidada && s.data < somarDias(hoje, -7)) {
      consolidarSemana(m, s.id);
      n++;
    }
  }
  return n;
}

/** Pessoa: apaga do próprio documento o que já foi consolidado há mais de 4 semanas. */
export function limparAntigos(m: Motor, hoje = hojeISO()): number {
  if (!m.eu) return 0;
  const topico = m.t.m(m.eu.id);
  const doc = m.doc(topico);
  if (!doc) return 0;
  const v = visaoAgora(m);
  const limite = somarDias(hoje, -28);
  const consolidadas = new Set(v.semanas.filter((s) => s.consolidada && s.data < limite).map((s) => s.id));
  const eventosVelhos = new Set(v.eventos.filter((e) => e.data < somarDias(hoje, -60)).map((e) => e.id));
  const fora: string[] = [];
  for (const k of Object.keys(doc)) {
    const sem = /^sem:([^|]+)\|/.exec(k);
    if (sem && consolidadas.has(sem[1])) fora.push(k);
    const conf = /^conf\|(.+)$/.exec(k);
    if (conf && eventosVelhos.has(conf[1])) fora.push(k);
    if (doc[k][2] === null && doc[k][0] < Date.parse(limite)) fora.push(k);
  }
  m.podar(topico, fora);
  return fora.length;
}

// ------------------------------------------------------------------ presença e liderança (só líderes)

/**
 * Presença de um lado (meninos, meninas ou todos): a marca de cada pessoa que este lado cuida e o que o lado
 * anota (visitantes, observações e se a presença de Deus foi nítida). Cada pessoa tem a própria marca, então
 * os dois lados salvam ao mesmo tempo sem um apagar o do outro.
 */
export function salvarPresencaDoLado(
  m: Motor,
  sid: string,
  lado: Lado,
  marcas: Record<string, boolean>,
  dados: { visitantes: string; obs: string; deus: Deus | "" },
): void {
  soLider(m);
  const valores: Record<string, unknown> = {};
  for (const [id, sim] of Object.entries(marcas)) valores[`pr:${id}`] = sim;
  valores[`l:${lado}`] = { visitantes: dados.visitantes.trim().slice(0, 2000), obs: dados.obs.trim().slice(0, 2000), deus: dados.deus, marcada: true };
  m.escrever(m.t.lp(sid), valores);
}

/** Só a pergunta da semana: a presença de Deus foi nítida? (não marca a presença) */
export function responderPresencaDeDeus(m: Motor, sid: string, lado: Lado, deus: Deus | ""): void {
  soLider(m);
  const atual = valor<Record<string, unknown>>(m.doc(m.t.lp(sid)), `l:${lado}`) ?? {};
  m.escrever(m.t.lp(sid), { [`l:${lado}`]: { visitantes: "", obs: "", marcada: false, ...atual, deus } });
}

export function salvarAvaliacao(m: Motor, id: string, a: Avaliacao): void {
  soLider(m);
  m.escrever(m.t.lid, { [`av:${id}`]: a });
}

/** Potencial marcado na Liderança (futuro LT ou futuro anfitrião), sem mexer no resto da avaliação. */
export function salvarPotencial(m: Motor, id: string, potencial: Avaliacao["potencial"]): void {
  soLider(m);
  const atual = valor<Avaliacao>(m.doc(m.t.lid), `av:${id}`);
  m.escrever(m.t.lid, { [`av:${id}`]: { fortes: "", fracos: "", desenvolver: [], ...(atual ?? {}), potencial } satisfies Avaliacao });
}

// ------------------------------------------------------------------ multiplicação (só líderes)

/** Etapa, batismo, cursos e destino de uma pessoa (só o que mudou; o resto fica como está). */
export function salvarCaminhada(m: Motor, id: string, dados: Partial<Caminhada>): void {
  soLider(m);
  const atual = caminhadaDe(valor(m.doc(m.t.lid), `cam:${id}`));
  m.escrever(m.t.lid, { [`cam:${id}`]: { ...atual, ...dados, cursos: { ...atual.cursos, ...(dados.cursos ?? {}) } } satisfies Caminhada });
}

export function salvarDataDeMultiplicacao(m: Motor, data: string): void {
  soLider(m);
  m.escrever(m.t.lid, { "mult:data": data });
}

export function salvarAnfitriao(m: Motor, a: Anfitriao): void {
  soLider(m);
  m.escrever(m.t.lid, { "mult:anfitriao": { ...a, nome: a.nome.trim().slice(0, 80), endereco: a.endereco.trim().slice(0, 200) } });
}

/** Quantas pessoas o lado quer ter para multiplicar. */
export function salvarMeta(m: Motor, lado: Lado, n: number): void {
  soLider(m);
  m.escrever(m.t.lid, { [`mult:meta:${lado}`]: Math.max(0, Math.min(999, Math.round(n) || 0)) });
}

/** Separar (ou não) a presença e o planejamento entre meninos e meninas. */
export function definirSeparacao(m: Motor, separar: boolean): void {
  soLider(m);
  m.escrever(m.t.cfg, { separar });
}

// ------------------------------------------------------------------ agenda e extracélula

export function salvarEvento(m: Motor, id: string, e: Evento | null): void {
  escreverEm(m, "cal", { [`e:${id}`]: e });
}

export function confirmar(m: Motor, eventoId: string, vou: boolean): void {
  escreverMeu(m, { [`conf|${eventoId}`]: vou });
}

export function novaIdeia(m: Motor, texto: string): void {
  escreverMeu(m, { [`ideia|${novoId()}`]: { texto: texto.trim(), criadoEm: Date.now() } });
}

export function apagarIdeia(m: Motor, ideiaId: string): void {
  // ideiaId = "<autor>.<id>"
  const [autor, id] = ideiaId.split(".");
  if (m.eu?.id === autor) escreverMeu(m, { [`ideia|${id}`]: null });
  else escreverEm(m, "cal", { [`x:${ideiaId}`]: true });
}

export function votar(m: Motor, ideiaId: string, sim: boolean): void {
  escreverMeu(m, { [`voto|${ideiaId}`]: sim });
}

// ------------------------------------------------------------------ palavras e cursos

export function salvarPalavra(m: Motor, id: string, p: Palavra | null): void {
  escreverEm(m, "bib", { [`w:${id}`]: p });
}

export function salvarCurso(m: Motor, id: string, c: Curso | null): void {
  escreverEm(m, "bib", { [`k:${id}`]: c });
}

export function salvarAula(m: Motor, id: string, a: Aula | null): void {
  escreverEm(m, "bib", { [`a:${id}`]: a });
}

export function marcarAssistida(m: Motor, aulaId: string, sim: boolean): void {
  escreverMeu(m, { [`vi|${aulaId}`]: sim });
}

export function aulasAssistidas(m: Motor): Set<string> {
  const out = new Set<string>();
  const doc = m.eu ? m.doc(m.t.m(m.eu.id)) : undefined;
  if (doc) for (const k of Object.keys(doc)) if (k.startsWith("vi|") && doc[k][2] === true) out.add(k.slice(3));
  return out;
}

// ------------------------------------------------------------------ configuração (só líderes)

export function salvarConfig(m: Motor, dados: { nome?: string; padrao?: Padrao; foto?: string | null }): void {
  soLider(m);
  m.escrever(m.t.cfg, dados);
}

// ------------------------------------------------------------------ discipulado

export function definirDiscipulador(m: Motor, pessoaId: string, discipulador: string | null): void {
  salvarPessoa(m, pessoaId, { discipulador });
}

interface CofreNotas {
  sal: string;
  iv: string;
  ct: string;
  it: number;
}

const ITER_NOTAS = 300_000;

async function chaveNotas(pessoa: string, senha: string, sal: string, it: number): Promise<CryptoKey> {
  const s = await C.sha256(utf8(`notas|${pessoa}|${sal}`));
  return C.pbkdf2Aes(senha, s, it);
}

export function temSenhaDasNotas(m: Motor): boolean {
  return !!(m.eu && valor<CofreNotas>(m.doc(m.t.m(m.eu.id)), "notas-cofre"));
}

/** Cria a senha das anotações (só a pessoa sabe; nem os líderes conseguem ler). */
export async function criarSenhaDasNotas(m: Motor, senha: string, iteracoes = ITER_NOTAS): Promise<CryptoKey> {
  if (!m.eu) throw new Error("Abra pelo seu link de convite.");
  const sal = b64u(C.aleatorio(16));
  const chave = await chaveNotas(m.eu.id, senha, sal, iteracoes);
  const { iv, ct } = await C.cifrar(chave, utf8("ok"), "notas-verif");
  m.escrever(m.t.m(m.eu.id), { "notas-cofre": { sal, iv, ct, it: iteracoes } satisfies CofreNotas });
  return chave;
}

export async function abrirNotas(m: Motor, senha: string): Promise<CryptoKey | null> {
  if (!m.eu) return null;
  const cofre = valor<CofreNotas>(m.doc(m.t.m(m.eu.id)), "notas-cofre");
  if (!cofre) return null;
  try {
    const chave = await chaveNotas(m.eu.id, senha, cofre.sal, cofre.it);
    const ok = deUtf8(await C.decifrar(chave, cofre, "notas-verif"));
    return ok === "ok" ? chave : null;
  } catch {
    return null;
  }
}

export async function salvarNota(
  m: Motor,
  chave: CryptoKey,
  discipulo: string,
  id: string,
  data: string,
  texto: string,
): Promise<void> {
  const c = await C.cifrar(chave, utf8(texto), `nota|${discipulo}|${id}`);
  escreverMeu(m, { [`nota|${discipulo}|${id}`]: { data, c } satisfies NotaCifrada });
}

export function apagarNota(m: Motor, discipulo: string, id: string): void {
  escreverMeu(m, { [`nota|${discipulo}|${id}`]: null });
}

export async function lerNota(chave: CryptoKey, n: NotaCifrada & { discipulo: string; id: string }): Promise<string> {
  try {
    return deUtf8(await C.decifrar(chave, { iv: n.c.iv, ct: n.c.ct }, `nota|${n.discipulo}|${n.id}`));
  } catch {
    return "";
  }
}

/** Última data de encontro de discipulado de cada discípulo (o líder vê só isso, não o conteúdo). */
export function ultimosEncontros(v: Visao): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, p] of v.pessoas) {
    if (!p.discipulador) continue;
    let ultimo = "";
    for (const n of v.notas(p.discipulador).values()) if (n.discipulo === id && n.data > ultimo) ultimo = n.data;
    if (ultimo) out.set(id, ultimo);
  }
  return out;
}

// ------------------------------------------------------------------ backup

// ------------------------------------------------------------------ cópia de segurança (backup)

export interface UltimoBackup {
  t: number;
  /** quem baixou (null = aparelho de líder sem pessoa) */
  por: string | null;
}

/** Quando a última cópia foi baixada. Fica no documento dos líderes: todos os aparelhos de líder sabem. */
export function ultimoBackup(m: Motor): UltimoBackup | null {
  const b = valor<UltimoBackup>(m.doc(m.t.lid), "backup");
  return b && typeof b.t === "number" ? b : null;
}

/** Baixa a cópia de segurança e anota a data (o lembrete do Início volta 30 dias depois). */
export function baixarBackup(m: Motor): void {
  soLider(m);
  baixarJson(`gestao-celula-${hojeISO()}.json`, m.exportarBackup());
  m.escrever(m.t.lid, { backup: { t: Date.now(), por: m.eu?.id ?? null } satisfies UltimoBackup });
}

/** Dias desde o último backup (null = nunca). */
export function diasSemBackup(m: Motor, agora = Date.now()): number | null {
  const b = ultimoBackup(m);
  return b ? Math.max(0, Math.floor((agora - b.t) / 86_400_000)) : null;
}

export function baixarJson(nome: string, dados: unknown): void {
  const blob = new Blob([JSON.stringify(dados)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}


// ------------------------------------------------------------------ perfil e favoritas

export function salvarPerfil(m: Motor, dados: { foto?: string | null; frase?: string; sobre?: string; aniv?: string }): void {
  const valores: Record<string, unknown> = {};
  if (dados.foto !== undefined) valores["perfil|foto"] = dados.foto;
  if (dados.frase !== undefined) valores["perfil|frase"] = dados.frase.trim().slice(0, 300);
  if (dados.sobre !== undefined) valores["perfil|sobre"] = dados.sobre.trim().slice(0, 600);
  if (dados.aniv !== undefined) valores["perfil|aniv"] = dados.aniv;
  escreverMeu(m, valores);
}

export function favoritar(m: Motor, palavraId: string, sim: boolean): void {
  escreverMeu(m, { [`fav|${palavraId}`]: sim });
}

export function favoritas(m: Motor): Set<string> {
  const out = new Set<string>();
  const doc = m.eu ? m.doc(m.t.m(m.eu.id)) : undefined;
  if (doc) for (const k of Object.keys(doc)) if (k.startsWith("fav|") && doc[k][2] === true) out.add(k.slice(4));
  return out;
}

/** Semanas em que a pessoa preencheu (ela mesma) alguma das funções dela. */
export function semanasServindo(v: Visao, id: string): number {
  let n = 0;
  for (const s of v.semanas) {
    const sem = v.semana(s.id);
    if ([...sem.autores.entries()].some(([k, autor]) => autor === id && (k.startsWith("f:") || k.startsWith("m:")))) n++;
  }
  return n;
}

/** Reduz uma foto para um quadrado pequeno (JPEG ~ 10 KB), para caber no documento da pessoa. */
export function reduzirFoto(arquivo: File, lado = 160, limite = 40_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = lado;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("sem canvas"));
      const menor = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - menor) / 2, (img.height - menor) / 2, menor, menor, 0, 0, lado, lado);
      URL.revokeObjectURL(url);
      let q = 0.82;
      let d = c.toDataURL("image/jpeg", q);
      while (d.length > limite && q > 0.35) {
        q -= 0.1;
        d = c.toDataURL("image/jpeg", q);
      }
      resolve(d);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não consegui abrir essa foto."));
    };
    img.src = url;
  });
}
