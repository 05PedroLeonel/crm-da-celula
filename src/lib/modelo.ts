// A gestão da célula: tipos, permissões por cargo e função, e a "visão" que junta tudo.
//
// Os líderes escrevem direto nos documentos da célula (org, cal, bib, sem/<id>).
// Cada pessoa escreve só no próprio documento (m/<id>), com chaves no formato "<alvo>|<chave>":
//   "sem:<semana>|f:<funcao>"  -> a parte da função dela naquela semana
//   "sem:<semana>|m:<momento>" -> um momento da noite
//   "sem:<semana>|cab"         -> início, fim, local da semana
//   "cal|s:<semana>"           -> abrir uma semana nova
//   "cal|e:<evento>"           -> agenda e extracélula
//   "org|fx:<funcao>"          -> quem são os responsáveis de uma função
//   "bib|w:<id>" / "bib|k:<id>" / "bib|a:<id>" -> palavras, cursos e aulas
// e coisas só dela: "conf|<evento>", "ideia|<id>", "voto|<ideia>", "nota|<discípulo>|<id>".
// A visão aceita o que a pessoa escreveu só onde o Painel de acesso (src/lib/acessos.ts) permite ao cargo
// ou às funções dela: criar, editar ou remover, tudo ou só o dela. As entradas são aplicadas em ordem de
// tempo, então "criar" e "editar" se distinguem, e o "só o dele" olha quem criou cada registro.
// Sem servidor, isso é uma trava do site: barra o uso normal, não alguém que monte as mensagens à mão.
import {
  montarAcesso,
  normalizarRegras,
  regrasPadrao,
  type Acao,
  type Acesso,
  type Papel,
  type Regras,
} from "./acessos.ts";
import { maisNova, valor, type Doc, type Entrada } from "./doc.ts";

// ------------------------------------------------------------------ tipos

export type Cargo = "lider" | "lt" | "nucleo" | "braco" | "membro" | "visitante";

export const CARGOS: Array<{ id: Cargo; nome: string; descricao: string }> = [
  { id: "lider", nome: "Líder", descricao: "Acesso total; marca presença e faltas" },
  { id: "lt", nome: "Líder em treinamento", descricao: "Acesso total; em formação para liderar" },
  { id: "nucleo", nome: "Núcleo", descricao: "Organiza a célula e atribui as funções" },
  { id: "braco", nome: "Braço direito", descricao: "Apoia o líder; vê a organização" },
  { id: "membro", nome: "Membro", descricao: "Vê a organização; edita só a sua função" },
  { id: "visitante", nome: "Visitante", descricao: "Só no cadastro" },
];

export const nomeCargo = (c: Cargo | undefined) => CARGOS.find((x) => x.id === c)?.nome ?? "Membro";

export interface Pessoa {
  nome: string;
  whats: string;
  /** "MM-DD" */
  aniv: string;
  cargo: Cargo;
  /** chave pública do convite (null = ainda sem convite) */
  chave: JsonWebKey | null;
  discipulador: string | null;
  ativo: boolean;
  obs: string;
  criadoEm: number;
}

export type TipoFuncao = "comum" | "lider-funcoes" | "midia" | "aniversarios";

export interface Funcao {
  nome: string;
  ordem: number;
  tipo: TipoFuncao;
  /** responsáveis fixos (ids de pessoas) */
  resp: string[];
}

export interface Linha {
  rotulo: string;
  valor: string;
}

export interface Momento {
  nome: string;
  ini: string;
  fim: string;
  ordem: number;
  /** função ligada a este momento: quem tem a função também edita o momento */
  funcao: string | null;
  linhas: Linha[];
}

export interface CabSemana {
  data: string;
  inicio: string;
  fim: string;
  local: string;
  obs: string;
}

export interface FuncaoSemana {
  /** quem vai ficar com a função nesta semana (texto livre: "Gustavo", "Julia e Bernard") */
  quem: string;
  detalhes: string;
}

export interface IndiceSemana {
  data: string;
  consolidada?: boolean;
}

export interface Evento {
  titulo: string;
  data: string;
  hora: string;
  local: string;
  descricao: string;
  tipo: "extra" | "evento";
}

export interface Ideia {
  texto: string;
  criadoEm: number;
}

export interface Palavra {
  titulo: string;
  data: string;
  quem: string;
  link: string;
  resumo: string;
}

export interface Curso {
  titulo: string;
  descricao: string;
  ordem: number;
}

export interface Aula {
  curso: string;
  titulo: string;
  link: string;
  resumo: string;
  ordem: number;
}

export interface Presenca {
  presentes: string[];
  visitantes: string;
  obs: string;
}

export interface Avaliacao {
  fortes: string;
  fracos: string;
  potencial: "" | "lt" | "anfitriao";
  desenvolver: Array<{ texto: string; feito: boolean }>;
}

export interface Padrao {
  /** 0 = domingo ... 6 = sábado */
  dia: number;
  inicio: string;
  fim: string;
  local: string;
  momentos: Array<Momento & { id: string }>;
}

/** O que a própria pessoa coloca no perfil dela (no documento dela). */
export interface PerfilPessoa {
  /** foto pequena (data URL JPEG) */
  foto?: string;
  /** versículo ou frase favorita */
  frase?: string;
  sobre?: string;
  /** "MM-DD" (vale quando o líder ainda não cadastrou) */
  aniv?: string;
}

export interface NotaCifrada {
  data: string;
  c: { iv: string; ct: string };
}

// ------------------------------------------------------------------ padrões da célula nova

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export const FUNCOES_INICIAIS: Array<{ id: string; nome: string; tipo: TipoFuncao }> = [
  { id: "lider-funcoes", nome: "Líder de Funções", tipo: "lider-funcoes" },
  { id: "lanche", nome: "Lanche", tipo: "comum" },
  { id: "dinamica", nome: "Dinâmica", tipo: "comum" },
  { id: "louvor", nome: "Louvor", tipo: "comum" },
  { id: "midia", nome: "Mídia", tipo: "midia" },
  { id: "aniversarios", nome: "Aniversários", tipo: "aniversarios" },
  { id: "limpeza", nome: "Limpeza", tipo: "comum" },
];

export const PADRAO_INICIAL: Padrao = {
  dia: 5,
  inicio: "20:00",
  fim: "22:30",
  local: "",
  momentos: [
    {
      id: "lanche",
      nome: "Lanche",
      ini: "20:00",
      fim: "21:30",
      ordem: 0,
      funcao: "lanche",
      linhas: [
        { rotulo: "organizando", valor: "" },
        { rotulo: "Tipo do lanche", valor: "" },
      ],
    },
    {
      id: "louvor",
      nome: "Louvor",
      ini: "21:30",
      fim: "22:30",
      ordem: 1,
      funcao: "louvor",
      linhas: [
        { rotulo: "Conduzindo", valor: "" },
        { rotulo: "Ministrações", valor: "" },
      ],
    },
    {
      id: "limpeza",
      nome: "Limpeza",
      ini: "22:30",
      fim: "22:40",
      ordem: 2,
      funcao: "limpeza",
      linhas: [{ rotulo: "Limpar", valor: "" }],
    },
  ],
};

// ------------------------------------------------------------------ datas

const z2 = (n: number) => String(n).padStart(2, "0");

export function hojeISO(d = new Date()): string {
  return `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
}

export function dataDeISO(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, (m || 1) - 1, d || 1, 12);
}

export function somarDias(iso: string, dias: number): string {
  const d = dataDeISO(iso);
  d.setDate(d.getDate() + dias);
  return hojeISO(d);
}

/** Próxima data (hoje incluído) que cai no dia da semana pedido. */
export function proximoDia(dia: number, de = hojeISO()): string {
  const d = dataDeISO(de);
  const falta = (dia - d.getDay() + 7) % 7;
  return somarDias(de, falta);
}

export function diaDaSemana(iso: string): string {
  return DIAS[dataDeISO(iso).getDay()];
}

/** "18/12" */
export function dataCurta(iso: string): string {
  const [, m, d] = iso.split("-");
  return d && m ? `${d}/${m}` : iso;
}

/** "Sexta, 18/12" */
export function dataLonga(iso: string): string {
  return `${diaDaSemana(iso)}, ${dataCurta(iso)}`;
}

/** "20:00" -> "20h", "22:30" -> "22h30" */
export function horaCurta(h: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) return h;
  return m[2] === "00" ? `${Number(m[1])}h` : `${Number(m[1])}h${m[2]}`;
}

export const horaValida = (h: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h);
export const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

// ------------------------------------------------------------------ leitura dos documentos

function lerPrefixo<T>(doc: Doc | undefined, prefixo: string): Map<string, { v: T; e: Entrada }> {
  const out = new Map<string, { v: T; e: Entrada }>();
  if (!doc) return out;
  for (const k of Object.keys(doc)) {
    if (!k.startsWith(prefixo)) continue;
    out.set(k.slice(prefixo.length), { v: doc[k][2] as T, e: doc[k] });
  }
  return out;
}

/** Valor final de uma chave: a entrada do líder ou a mais nova de quem tinha permissão. */
interface Candidata {
  e: Entrada;
  /** quem escreveu a entrada que vale (null = líder) */
  pessoa: string | null;
  /** quem criou o registro (null = líder), para o "só o dele" */
  criador: string | null;
}

/** O que a entrada faz com o registro: cria (não existia), remove (valor vazio) ou edita. */
function acaoDe(novo: unknown, atual: Candidata | undefined): Acao {
  if (novo === null || novo === undefined) return "remover";
  return atual ? "editar" : "criar";
}

/** "Só o dele" num momento: a pessoa só preenche os detalhes; nome, horário, linhas e função ficam como estavam. */
function preencherSo(atual: Momento, novo: unknown): Momento {
  const n = novo && typeof novo === "object" ? (novo as Partial<Momento>) : {};
  const linhasNovas = Array.isArray(n.linhas) ? n.linhas : [];
  const linhas = (Array.isArray(atual.linhas) ? atual.linhas : []).map((l, i) => {
    const mesma = linhasNovas.find((x) => x && x.rotulo === l.rotulo) ?? linhasNovas[i];
    const valor = mesma && typeof mesma.valor === "string" ? mesma.valor.slice(0, 300) : l.valor;
    return { rotulo: l.rotulo, valor };
  });
  return { ...atual, linhas };
}

export interface Fontes {
  cfg?: Doc;
  org?: Doc;
  cal?: Doc;
  bib?: Doc;
  lid?: Doc;
  semanas: Map<string, Doc>;
  /** presença por semana (só líderes) */
  presencas: Map<string, Doc>;
  pessoas: Map<string, Doc>;
}

export interface SemanaVista {
  id: string;
  cab: CabSemana;
  momentos: Array<Momento & { id: string }>;
  funcoes: Map<string, FuncaoSemana>;
  /** quem escreveu por último cada coisa (null = líder) */
  autores: Map<string, string | null>;
  consolidada: boolean;
}

export interface Visao {
  nome: string;
  /** foto da célula (data URL) */
  foto?: string;
  padrao: Padrao;
  pessoas: Map<string, Pessoa>;
  funcoes: Array<Funcao & { id: string }>;
  semanas: Array<{ id: string } & IndiceSemana>;
  /** criador: quem marcou (null = líder), para o "só o dele" */
  eventos: Array<Evento & { id: string; criador: string | null }>;
  ideias: Array<Ideia & { id: string; autor: string; votos: string[] }>;
  confirmados: Map<string, string[]>;
  palavras: Array<Palavra & { id: string; criador: string | null }>;
  cursos: Array<Curso & { id: string; criador: string | null }>;
  aulas: Array<Aula & { id: string; criador: string | null }>;
  semana(id: string): SemanaVista;
  presenca(id: string): Presenca;
  avaliacao(id: string): Avaliacao;
  /** notas de discipulado de uma pessoa (cifradas) */
  notas(autor: string): Map<string, NotaCifrada & { discipulo: string; id: string }>;
  ideiasEscondidas: Set<string>;
  /** o que cada pessoa colocou no próprio perfil */
  perfis: Map<string, PerfilPessoa>;
  /** regras do Painel de acesso de um cargo ou função (gravadas ou o padrão) */
  regras(papel: Papel): Regras;
  /** o que uma pessoa pode ver e fazer (cargo + funções dela) */
  acesso(pessoa: string): Acesso;
}

const PESSOA_VAZIA: Pessoa = {
  nome: "",
  whats: "",
  aniv: "",
  cargo: "membro",
  chave: null,
  discipulador: null,
  ativo: true,
  obs: "",
  criadoEm: 0,
};

export function pessoaDe(x: unknown): Pessoa | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Partial<Pessoa>;
  if (typeof p.nome !== "string" || !p.nome.trim()) return null;
  return { ...PESSOA_VAZIA, ...p, nome: p.nome } as Pessoa;
}

export function montarVisao(f: Fontes): Visao {
  // 1) pessoas e funções como os líderes deixaram
  const pessoas = new Map<string, Pessoa>();
  for (const [id, { v }] of lerPrefixo<unknown>(f.org, "p:")) {
    const p = pessoaDe(v);
    if (p) pessoas.set(id, p);
  }
  const perfis = new Map<string, PerfilPessoa>();
  for (const [id, doc] of f.pessoas) {
    if (!pessoas.has(id)) continue;
    const pf: PerfilPessoa = {};
    const foto = doc["perfil|foto"]?.[2];
    if (typeof foto === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) && foto.length < 60_000) pf.foto = foto;
    const frase = doc["perfil|frase"]?.[2];
    if (typeof frase === "string" && frase.trim()) pf.frase = frase.slice(0, 300);
    const sobre = doc["perfil|sobre"]?.[2];
    if (typeof sobre === "string" && sobre.trim()) pf.sobre = sobre.slice(0, 600);
    const aniv = doc["perfil|aniv"]?.[2];
    if (typeof aniv === "string" && /^\d{2}-\d{2}$/.test(aniv)) {
      pf.aniv = aniv;
      const p = pessoas.get(id);
      if (p && !p.aniv) pessoas.set(id, { ...p, aniv });
    }
    if (Object.keys(pf).length) perfis.set(id, pf);
  }
  const funcoesLider = new Map<string, Funcao>();
  for (const [id, { v }] of lerPrefixo<Funcao>(f.org, "f:")) {
    if (v && typeof v === "object" && typeof v.nome === "string")
      funcoesLider.set(id, { ...v, resp: Array.isArray(v.resp) ? v.resp : [] });
  }
  const cargo = (id: string): Cargo => pessoas.get(id)?.cargo ?? "visitante";
  const ativo = (id: string) => pessoas.has(id) && pessoas.get(id)?.ativo !== false;

  // Regras do Painel de acesso: o que está gravado na configuração, ou o padrão do cargo / tipo da função.
  const regrasCache = new Map<Papel, Regras>();
  const regras = (papel: Papel): Regras => {
    let r = regrasCache.get(papel);
    if (!r) {
      const tipo = papel.startsWith("funcao:") ? funcoesLider.get(papel.slice(7))?.tipo : undefined;
      r = normalizarRegras(f.cfg?.[`acesso:${papel}`]?.[2], regrasPadrao(papel, tipo));
      regrasCache.set(papel, r);
    }
    return r;
  };
  const acessoCom = (funcoesDe: (id: string) => string[]) => {
    const cache = new Map<string, Acesso>();
    return (id: string): Acesso => {
      let a = cache.get(id);
      if (!a) {
        a = montarAcesso({ pessoa: id, cargo: cargo(id), funcoes: funcoesDe(id), ativo: ativo(id), regrasDe: regras });
        cache.set(id, a);
      }
      return a;
    };
  };
  // Para trocar responsáveis vale o que os líderes deixaram (sem depender da própria troca).
  const acessoBase = acessoCom((id) => [...funcoesLider].filter(([, fn]) => fn.resp.includes(id)).map(([fid]) => fid));

  // 2) entradas das pessoas, por alvo
  const porAlvo = new Map<string, Array<{ chave: string; e: Entrada; pessoa: string }>>();
  for (const [pessoa, doc] of f.pessoas) {
    if (!ativo(pessoa)) continue;
    for (const k of Object.keys(doc)) {
      const i = k.indexOf("|");
      if (i <= 0) continue;
      const alvo = k.slice(0, i);
      const lista = porAlvo.get(alvo) ?? [];
      lista.push({ chave: k.slice(i + 1), e: doc[k], pessoa });
      porAlvo.set(alvo, lista);
    }
  }

  /**
   * Junta o documento dos líderes com o que as pessoas escreveram, em ordem de tempo. A entrada do líder
   * sempre vale; a de uma pessoa só vale se "decidir" deixar (pode devolver um valor ajustado).
   * "atual" é o registro como está antes da entrada (undefined se não existe ou foi removido).
   */
  function juntar(
    alvo: string,
    docLider: Doc | undefined,
    decidir: (pessoa: string, chave: string, novo: unknown, atual: Candidata | undefined) => boolean | { valor: unknown },
  ): Map<string, Candidata> {
    const lista = new Map<string, Array<{ e: Entrada; pessoa: string | null }>>();
    if (docLider) for (const k of Object.keys(docLider)) lista.set(k, [{ e: docLider[k], pessoa: null }]);
    for (const x of porAlvo.get(alvo) ?? []) {
      const l = lista.get(x.chave) ?? [];
      l.push({ e: x.e, pessoa: x.pessoa });
      lista.set(x.chave, l);
    }
    const out = new Map<string, Candidata>();
    for (const [k, l] of lista) {
      l.sort((a, b) => (maisNova(a.e, b.e) ? 1 : maisNova(b.e, a.e) ? -1 : 0));
      let atual: Candidata | undefined;
      for (const c of l) {
        const vivo = atual && atual.e[2] !== null && atual.e[2] !== undefined ? atual : undefined;
        if (c.pessoa === null) {
          atual = { e: c.e, pessoa: null, criador: vivo ? vivo.criador : null };
          continue;
        }
        const d = decidir(c.pessoa, k, c.e[2], vivo);
        if (d === false) continue;
        const e: Entrada = d === true ? c.e : [c.e[0], c.e[1], d.valor];
        atual = { e, pessoa: c.pessoa, criador: vivo ? vivo.criador : c.pessoa };
      }
      if (atual) out.set(k, atual);
    }
    return out;
  }

  // 3) funções com os responsáveis trocados por quem tem acesso (Responsáveis das funções → Trocar)
  const org = juntar(
    "org",
    f.org,
    (pessoa, chave) => chave.startsWith("fx:") && acessoBase(pessoa).pode("responsaveis", "editar", { funcao: chave.slice(3) }),
  );
  const funcoes: Array<Funcao & { id: string }> = [];
  for (const [id, fn] of funcoesLider) {
    const fx = org.get(`fx:${id}`);
    const doLider = f.org?.[`f:${id}`];
    let resp = fn.resp;
    if (fx && fx.pessoa && Array.isArray(fx.e[2]) && (!doLider || maisNova(fx.e, doLider))) resp = fx.e[2] as string[];
    funcoes.push({ ...fn, id, resp: resp.filter((r) => pessoas.has(r)) });
  }
  funcoes.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));

  // Acesso final de cada pessoa: cargo + funções de que é responsável.
  const acesso = acessoCom((id) => funcoes.filter((fn) => fn.resp.includes(id)).map((fn) => fn.id));

  // 4) agenda e índice das semanas
  const cal = juntar("cal", f.cal, (pessoa, chave, novo, atual) => {
    const ac = acesso(pessoa);
    const acao = acaoDe(novo, atual);
    if (chave.startsWith("s:")) {
      // só o líder marca a semana como consolidada
      if (novo && typeof novo === "object" && (novo as IndiceSemana).consolidada) return false;
      return ac.pode("semana", acao);
    }
    if (chave.startsWith("e:")) return ac.pode("agenda", acao, acao === "criar" ? undefined : { autor: atual?.criador ?? null });
    if (chave.startsWith("x:")) return ac.pode("ideias", "remover", { autor: chave.slice(2).split(".")[0] });
    return false;
  });
  const semanas: Array<{ id: string } & IndiceSemana> = [];
  const eventos: Visao["eventos"] = [];
  const ideiasEscondidas = new Set<string>();
  for (const [k, c] of cal) {
    const v = c.e[2];
    if (v === null || v === undefined) continue;
    if (k.startsWith("s:") && typeof (v as IndiceSemana).data === "string") semanas.push({ id: k.slice(2), ...(v as IndiceSemana) });
    else if (k.startsWith("e:") && typeof (v as Evento).titulo === "string") eventos.push({ id: k.slice(2), ...(v as Evento), criador: c.criador });
    else if (k.startsWith("x:") && v) ideiasEscondidas.add(k.slice(2));
  }
  // Semanas que existem só como documento (abertas antes do índice chegar) também aparecem.
  for (const [id, d] of f.semanas) {
    if (semanas.some((s) => s.id === id)) continue;
    const cab = valor<CabSemana>(d, "cab");
    if (cab?.data) semanas.push({ id, data: cab.data });
  }
  semanas.sort((a, b) => b.data.localeCompare(a.data));
  eventos.sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));

  // 5) biblioteca
  const bib = juntar("bib", f.bib, (pessoa, chave, novo, atual) => {
    const tabela = chave.startsWith("w:") ? "palavras" : chave.startsWith("k:") || chave.startsWith("a:") ? "cursos" : null;
    if (!tabela) return false;
    const acao = acaoDe(novo, atual);
    return acesso(pessoa).pode(tabela, acao, acao === "criar" ? undefined : { autor: atual?.criador ?? null });
  });
  const palavras: Visao["palavras"] = [];
  const cursos: Visao["cursos"] = [];
  const aulas: Visao["aulas"] = [];
  for (const [k, c] of bib) {
    const v = c.e[2] as Record<string, unknown> | null;
    if (!v || typeof v !== "object" || typeof v.titulo !== "string") continue;
    if (k.startsWith("w:")) palavras.push({ id: k.slice(2), ...(v as unknown as Palavra), criador: c.criador });
    else if (k.startsWith("k:")) cursos.push({ id: k.slice(2), ...(v as unknown as Curso), criador: c.criador });
    else if (k.startsWith("a:")) aulas.push({ id: k.slice(2), ...(v as unknown as Aula), criador: c.criador });
  }
  palavras.sort((a, b) => b.data.localeCompare(a.data));
  cursos.sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo));
  aulas.sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo));

  // 6) coisas de cada pessoa
  const ideias: Visao["ideias"] = [];
  const votos = new Map<string, string[]>();
  const confirmados = new Map<string, string[]>();
  for (const [pessoa, doc] of f.pessoas) {
    if (!ativo(pessoa)) continue;
    const ac = acesso(pessoa);
    for (const k of Object.keys(doc)) {
      const v = doc[k][2];
      if (k.startsWith("ideia|")) {
        if (!ac.pode("ideias", "criar")) continue;
        const i = v as Ideia | null;
        if (i && typeof i.texto === "string" && i.texto.trim()) ideias.push({ ...i, id: `${pessoa}.${k.slice(6)}`, autor: pessoa, votos: [] });
      } else if (k.startsWith("voto|") && v === true && ac.pode("ideias", "votar")) {
        const alvo = k.slice(5);
        votos.set(alvo, [...(votos.get(alvo) ?? []), pessoa]);
      } else if (k.startsWith("conf|") && v === true && ac.pode("agenda", "confirmar")) {
        const alvo = k.slice(5);
        confirmados.set(alvo, [...(confirmados.get(alvo) ?? []), pessoa]);
      }
    }
  }
  for (const i of ideias) i.votos = votos.get(i.id) ?? [];
  ideias.sort((a, b) => b.votos.length - a.votos.length || b.criadoEm - a.criadoEm);

  const padraoBruto = valor<Padrao>(f.cfg, "padrao");
  const padrao: Padrao = padraoBruto && Array.isArray(padraoBruto.momentos) ? padraoBruto : PADRAO_INICIAL;
  const indice = new Map(semanas.map((s) => [s.id, s]));

  function semana(id: string): SemanaVista {
    const alvo = `sem:${id}`;
    const docLider = f.semanas.get(id);
    const juntado = juntar(alvo, docLider, (pessoa, chave, novo, atual) => {
      const ac = acesso(pessoa);
      const acao = acaoDe(novo, atual);
      if (chave === "cab") {
        if (acao === "remover") return false;
        // quem abre a semana grava o cabeçalho junto
        return ac.pode("semana", "editar") || (acao === "criar" && ac.pode("semana", "criar"));
      }
      if (chave.startsWith("f:")) return ac.pode("funcoesSemana", "editar", { funcao: chave.slice(2) });
      if (chave.startsWith("m:")) {
        // quem abre a semana também cria os momentos do padrão
        if (acao === "criar") return ac.pode("momentos", "criar") || ac.pode("semana", "criar");
        if (acao === "remover") return ac.pode("momentos", "remover");
        const mo = atual?.e[2] as Momento;
        const nivel = ac.nivelPara("momentos", "editar", { funcao: mo?.funcao ?? null });
        if (nivel === "sim") return true;
        if (nivel === "dele") return { valor: preencherSo(mo, novo) };
        return false;
      }
      return false;
    });
    const data = indice.get(id)?.data ?? id;
    const cabV = juntado.get("cab")?.e[2] as CabSemana | null | undefined;
    const cab: CabSemana = {
      data,
      inicio: padrao.inicio,
      fim: padrao.fim,
      local: padrao.local,
      obs: "",
      ...(cabV && typeof cabV === "object" ? cabV : {}),
    };
    const momentos: Array<Momento & { id: string }> = [];
    const funcoesSem = new Map<string, FuncaoSemana>();
    const autores = new Map<string, string | null>();
    for (const [k, c] of juntado) {
      autores.set(k, c.pessoa);
      const v = c.e[2];
      if (v === null || v === undefined) continue;
      if (k.startsWith("m:") && typeof (v as Momento).nome === "string")
        momentos.push({ ...(v as Momento), linhas: Array.isArray((v as Momento).linhas) ? (v as Momento).linhas : [], id: k.slice(2) });
      else if (k.startsWith("f:")) {
        const fs = v as Partial<FuncaoSemana>;
        funcoesSem.set(k.slice(2), { quem: typeof fs.quem === "string" ? fs.quem : "", detalhes: typeof fs.detalhes === "string" ? fs.detalhes : "" });
      }
    }
    momentos.sort((a, b) => a.ini.localeCompare(b.ini) || a.ordem - b.ordem);
    return { id, cab, momentos, funcoes: funcoesSem, autores, consolidada: !!indice.get(id)?.consolidada };
  }

  function presenca(id: string): Presenca {
    const v = valor<Presenca>(f.presencas.get(id), "p");
    return { presentes: [], visitantes: "", obs: "", ...(v ?? {}) };
  }

  function avaliacao(id: string): Avaliacao {
    const v = valor<Avaliacao>(f.lid, `av:${id}`);
    return { fortes: "", fracos: "", potencial: "", desenvolver: [], ...(v ?? {}) };
  }

  function notas(autor: string) {
    const out = new Map<string, NotaCifrada & { discipulo: string; id: string }>();
    const doc = f.pessoas.get(autor);
    if (!doc) return out;
    for (const k of Object.keys(doc)) {
      if (!k.startsWith("nota|")) continue;
      const [, discipulo, id] = k.split("|");
      const v = doc[k][2] as NotaCifrada | null;
      if (v && discipulo && id && v.c?.iv) out.set(`${discipulo}|${id}`, { ...v, discipulo, id });
    }
    return out;
  }

  const fotoCelula = valor<string>(f.cfg, "foto");
  return {
    nome: valor<string>(f.cfg, "nome") ?? "Célula",
    foto: typeof fotoCelula === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(fotoCelula) ? fotoCelula : undefined,
    padrao,
    pessoas,
    funcoes,
    semanas,
    eventos,
    ideias,
    confirmados,
    palavras,
    cursos,
    aulas,
    semana,
    presenca,
    avaliacao,
    notas,
    ideiasEscondidas,
    perfis,
    regras,
    acesso,
  };
}


// ------------------------------------------------------------------ ajudas

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

export function nomesDe(v: Visao, ids: string[]): string {
  return juntarNomes(ids.map((id) => v.pessoas.get(id)?.nome).filter((n): n is string => !!n));
}

export function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Quem fica com a função na semana: o que foi preenchido, ou os responsáveis fixos. */
export function quemNaSemana(v: Visao, sem: SemanaVista, fid: string): string {
  const preenchido = sem.funcoes.get(fid)?.quem?.trim();
  if (preenchido) return preenchido;
  const fn = v.funcoes.find((f) => f.id === fid);
  return fn ? nomesDe(v, fn.resp) : "";
}

/** A função foi preenchida nesta semana (por alguém, não só o padrão)? */
export function funcaoPreenchida(sem: SemanaVista, fid: string): boolean {
  return !!sem.funcoes.get(fid)?.quem?.trim();
}

/** Momento com alguma linha ainda vazia. */
export function momentoIncompleto(m: Momento): boolean {
  return m.linhas.some((l) => !l.valor.trim());
}

export function aniversariantes(v: Visao, de: string, dias: number): Array<{ id: string; pessoa: Pessoa; data: string }> {
  const out: Array<{ id: string; pessoa: Pessoa; data: string }> = [];
  for (let i = 0; i < dias; i++) {
    const d = somarDias(de, i);
    const md = d.slice(5);
    for (const [id, p] of v.pessoas) if (p.ativo && p.aniv === md) out.push({ id, pessoa: p, data: d });
  }
  return out;
}

/** Momentos de uma semana nova, a partir do padrão. */
export function momentosDoPadrao(p: Padrao): Record<string, Momento> {
  const out: Record<string, Momento> = {};
  for (const m of p.momentos) {
    const { id, ...resto } = m;
    out[`m:${id}`] = { ...resto, linhas: resto.linhas.map((l) => ({ ...l, valor: "" })) };
  }
  return out;
}
