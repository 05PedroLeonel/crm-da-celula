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
import { regraDaChave } from "./partesChaves.ts";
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
  /** meninos ou meninas: quem cuida da presença e do planejamento dela ("" = ainda sem lado) */
  grupo?: Grupo | "";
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
  /** na visão: não teve (ou não vai ter) célula nesta semana. Gravado à parte, na chave "sc:<id>" do calendário. */
  semCelula?: SemCelula;
}

/** Semana sem célula (Natal, Ano Novo, feriado…): fica na lista, mas não conta na presença nem nas submetas. */
export interface SemCelula {
  motivo: string;
}

/** Motivos mais comuns, para tocar e preencher. */
export const MOTIVOS_SEM_CELULA = ["Natal", "Ano Novo", "Feriado", "Evento da igreja"] as const;

/** Sugestão pelo dia: Natal (22 a 27/12) e Ano Novo (28/12 a 3/1). */
export function motivoSugerido(data: string): string {
  const md = data.slice(5);
  if (md >= "12-22" && md <= "12-27") return "Natal";
  if (md >= "12-28" || md <= "01-03") return "Ano Novo";
  return "";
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

// ------------------------------------------------------------------ meninos e meninas

export type Grupo = "meninos" | "meninas";
/** De quem é a presença e o planejamento: meninos, meninas ou "todos" (sem separar, ou pessoa ainda sem lado). */
export type Lado = Grupo | "todos";
export const GRUPOS: ReadonlyArray<{ id: Grupo; nome: string; um: string; dos: string; lideranca: string }> = [
  { id: "meninos", nome: "Meninos", um: "Homem", dos: "dos meninos", lideranca: "a liderança dos meninos" },
  { id: "meninas", nome: "Meninas", um: "Mulher", dos: "das meninas", lideranca: "a liderança das meninas" },
];
export const LADOS: readonly Lado[] = ["meninos", "meninas", "todos"];
export const grupoValido = (g: unknown): g is Grupo => g === "meninos" || g === "meninas";
/** "dos meninos", "das meninas" ou "da célula" */
export const dosLado = (l: Lado) => GRUPOS.find((g) => g.id === l)?.dos ?? "da célula";
export const nomeLado = (l: Lado) => (l === "todos" ? "Célula toda" : (GRUPOS.find((g) => g.id === l)?.nome ?? l));

// ------------------------------------------------------------------ caminhada de cada pessoa (só líderes)

/** Etapa da pessoa no caminho da célula (não é cargo: cargo é visitante, membro, núcleo...). */
export type Etapa = "ganhar" | "consolidar" | "servir" | "enviar";
export const ETAPAS: ReadonlyArray<{ id: Etapa; nome: string; texto: string }> = [
  { id: "ganhar", nome: "Ganhar", texto: "Conhecendo Jesus e a célula" },
  { id: "consolidar", nome: "Consolidar", texto: "Firmando a fé e criando raiz na célula" },
  { id: "servir", nome: "Servir", texto: "Serve numa função e cresce no Mova" },
  { id: "enviar", nome: "Enviar", texto: "Pronto para ser enviado: liderar ou abrir a casa" },
];
export const etapaValida = (e: unknown): e is Etapa => ETAPAS.some((x) => x.id === e);

export type Batismo = "central" | "outra" | "nao";
export const BATISMOS: ReadonlyArray<{ id: Batismo; nome: string; opcao: string; curto: string }> = [
  { id: "central", nome: "Sim, na Central", opcao: "Na Central", curto: "Batizado na Central" },
  { id: "outra", nome: "Sim, em outra igreja", opcao: "Outra igreja", curto: "Batizado em outra igreja" },
  { id: "nao", nome: "Ainda não", opcao: "Ainda não", curto: "Ainda não batizado" },
];
export const batismoValido = (b: unknown): b is Batismo => b === "central" || b === "outra" || b === "nao";
/** "sim" = batizado(a) sem dizer onde: é como a caminhada do líder aparece quando ele não contou o lugar. */
export const batizado = (b: Batismo | "sim" | "") => b === "central" || b === "outra" || b === "sim";

export type CursoTrilha = "gc" | "encontro" | "mova1" | "mova2" | "mova3";
/** Os cursos da igreja, na ordem do caminho. Grande Corrida e Encontro com Deus levam ao batismo. */
export const TRILHA: ReadonlyArray<{ id: CursoTrilha; nome: string; texto: string; batismo?: boolean }> = [
  { id: "gc", nome: "Grande Corrida", texto: "Para quem vai se batizar", batismo: true },
  { id: "encontro", nome: "Encontro com Deus", texto: "Também é preciso para batizar", batismo: true },
  { id: "mova1", nome: "Mova nível 1", texto: "Para consolidar" },
  { id: "mova2", nome: "Mova nível 2", texto: "Para preparar" },
  { id: "mova3", nome: "Mova nível 3", texto: "Cursos a mais para edificação" },
];
export type StatusCurso = "" | "fazendo" | "feito";

export interface Caminhada {
  /** "" = o líder ainda não confirmou (vale a sugerida) */
  etapa: Etapa | "";
  /** "" = ainda não sabemos; "sim" só aparece na visão do líder (batizado, sem dizer onde) */
  batismo: Batismo | "sim" | "";
  cursos: Partial<Record<CursoTrilha, StatusCurso>>;
  /** na multiplicação: fica nesta célula ou vai com a nova */
  destino: "" | "fica" | "vai";
}

export function caminhadaDe(x: unknown): Caminhada {
  const c = x && typeof x === "object" ? (x as Partial<Caminhada>) : {};
  const cursos: Caminhada["cursos"] = {};
  if (c.cursos && typeof c.cursos === "object")
    for (const t of TRILHA) {
      const st = (c.cursos as Record<string, unknown>)[t.id];
      if (st === "fazendo" || st === "feito") cursos[t.id] = st;
    }
  return {
    etapa: etapaValida(c.etapa) ? c.etapa : "",
    batismo: batismoValido(c.batismo) ? c.batismo : "",
    cursos,
    destino: c.destino === "fica" || c.destino === "vai" ? c.destino : "",
  };
}

/**
 * O que todo líder já tem, e por isso vem marcado (e travado) na caminhada dele: é batizado (para batizar,
 * fez a Grande Corrida e o Encontro com Deus), fez os Mova 1 e 2 (consolidar e preparar) e já lidera (Enviar).
 * O Mova 3 é a mais, e continua livre.
 */
export const CURSOS_DE_LIDER: readonly CursoTrilha[] = ["gc", "encontro", "mova1", "mova2"];
export const lideraACelula = (p: { cargo: Cargo } | null | undefined) => p?.cargo === "lider";

export function caminhadaDeLider(c: Caminhada): Caminhada {
  const cursos: Caminhada["cursos"] = { ...c.cursos };
  for (const id of CURSOS_DE_LIDER) cursos[id] = "feito";
  return { ...c, etapa: "enviar", batismo: batizado(c.batismo) ? c.batismo : "sim", cursos };
}

// ------------------------------------------------------------------ presença (só líderes)

/** A presença de Deus foi nítida na célula? */
export type Deus = "sim" | "parcial" | "nao";
export const DEUS: ReadonlyArray<{ id: Deus; nome: string }> = [
  { id: "sim", nome: "Sim, nítida" },
  { id: "parcial", nome: "Em parte" },
  { id: "nao", nome: "Não" },
];
export const deusValido = (d: unknown): d is Deus => d === "sim" || d === "parcial" || d === "nao";

/** O que cada lado anota na presença da semana. */
export interface LadoPresenca {
  visitantes: string;
  obs: string;
  deus: Deus | "";
  /** a liderança deste lado salvou a presença (responder só a presença de Deus não conta) */
  marcada: boolean;
}

export interface Presenca {
  presentes: string[];
  /** visitantes e observações de todos os lados juntos */
  visitantes: string;
  obs: string;
  lados: Record<Lado, LadoPresenca>;
  /** presença marcada no formato antigo (uma lista só): vale para a célula toda */
  antiga: boolean;
}

// ------------------------------------------------------------------ multiplicação (só líderes)

export type StatusAnfitriao = "" | "conversando" | "confirmado";
export interface Anfitriao {
  /** pessoa da célula (ou null, se é alguém de fora) */
  pessoa: string | null;
  /** nome de quem abre a casa (quando não é da lista) */
  nome: string;
  endereco: string;
  status: StatusAnfitriao;
}

export interface Multiplicacao {
  /** "AAAA-MM-DD" ou "" (a mesma para a célula toda) */
  data: string;
  /** um para a célula toda */
  anfitriao: Anfitriao;
  /** quantas pessoas cada lado quer ter para multiplicar (0 = ainda não definiu) */
  metas: Record<Lado, number>;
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

/** A próxima semana aberta (hoje incluído) que vai ter célula. */
export function proximaCelula(v: Visao, hoje = hojeISO()): ({ id: string } & IndiceSemana) | undefined {
  return [...v.semanas].filter((s) => s.data >= hoje && !s.semCelula).sort((a, b) => a.data.localeCompare(b.data))[0];
}

/** Semanas sem célula de hoje em diante, até a data pedida (sem ela), da mais perto para a mais longe. */
export function semCelulaAte(v: Visao, ate: string, hoje = hojeISO()): Array<{ id: string } & IndiceSemana> {
  return [...v.semanas].filter((s) => s.semCelula && s.data >= hoje && s.data < ate).sort((a, b) => a.data.localeCompare(b.data));
}

/** Próximo dia de célula (no dia do padrão) a partir da data, pulando as semanas marcadas sem célula. */
export function proximaDataLivre(v: Visao, de = hojeISO()): string {
  let d = proximoDia(v.padrao.dia, de);
  for (let i = 0; i < 12 && v.semanas.some((s) => s.data === d && s.semCelula); i++) d = somarDias(d, 7);
  return d;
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
  /** configuração (inclui "separar": separar meninos e meninas, padrão sim) */
  cfg?: Doc;
  org?: Doc;
  cal?: Doc;
  bib?: Doc;
  lid?: Doc;
  semanas: Map<string, Doc>;
  /** presença por semana (só líderes) */
  presencas: Map<string, Doc>;
  pessoas: Map<string, Doc>;
  /** o que as pessoas liberadas mudaram na multiplicação, já aberto (ver partes.ts) */
  partes?: EntradaDaParte[];
}

export interface Escrito {
  /** "cal", "bib", "org" ou "sem:<semana>" */
  alvo: string;
  chave: string;
  e: Entrada;
  pessoa: string;
  /** quem criou o registro (null = líder) */
  criador: string | null;
}

export interface EntradaDaParte {
  pessoa: string;
  chave: string;
  e: Entrada;
}

export interface SemanaVista {
  id: string;
  cab: CabSemana;
  /** não teve (ou não vai ter) célula nesta semana */
  semCelula: SemCelula | null;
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
  /** etapa, batismo, cursos e destino de uma pessoa (só líderes) */
  caminhada(id: string): Caminhada;
  /** data, anfitrião e metas da multiplicação (só líderes) */
  multiplicacao: Multiplicacao;
  /** registros da multiplicação que valem, com quem escreveu (null = líder) */
  mult: Map<string, { e: Entrada; pessoa: string | null }>;
  /** o que as pessoas escreveram e vale agora (para os líderes guardarem) */
  escritos(): Escrito[];
  /** presença e planejamento separados entre meninos e meninas */
  separarGrupos: boolean;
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
  grupo: "",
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
  return { ...PESSOA_VAZIA, ...p, nome: p.nome, grupo: grupoValido(p.grupo) ? p.grupo : "" } as Pessoa;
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
          // "@<criador>": o que uma pessoa fez com acesso e um líder guardou; o registro continua sendo de quem criou
          // ("@" sozinho = criado por um líder), para o "só o dele" valer igual
          const marcado = typeof c.e[1] === "string" && c.e[1].startsWith("@") ? c.e[1].slice(1) || null : undefined;
          atual = { e: c.e, pessoa: null, criador: marcado !== undefined ? marcado : vivo ? vivo.criador : null };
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
    // marcar (ou desfazer) que não teve célula: "Marcar semana sem célula" no Painel de acesso
    if (chave.startsWith("sc:")) return ac.pode("semana", "cancelar");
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
    // apagada: o índice ficou vazio (o documento da semana continua, mas ela não volta)
    if (semanas.some((s) => s.id === id) || cal.has(`s:${id}`)) continue;
    const cab = valor<CabSemana>(d, "cab");
    if (cab?.data) semanas.push({ id, data: cab.data });
  }
  // Semanas sem célula: a marca fica numa chave própria ("sc:<id>"), para não mexer no índice da semana.
  for (const s of semanas) {
    const sc = cal.get(`sc:${s.id}`)?.e[2] as Partial<SemCelula> | null | undefined;
    if (sc && typeof sc === "object") s.semCelula = { motivo: typeof sc.motivo === "string" ? sc.motivo.trim().slice(0, 60) : "" };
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

  const juntadosSem = new Map<string, Map<string, Candidata>>();
  function semana(id: string): SemanaVista {
    const alvo = `sem:${id}`;
    const docLider = f.semanas.get(id);
    const juntado = juntar(alvo, docLider, (pessoa, chave, novo, atual) => {
      const ac = acesso(pessoa);
      const acao = acaoDe(novo, atual);
      if (chave === "cab") {
        if (acao === "remover") return false;
        // quem abre a semana grava o cabeçalho junto; quem desfaz a "semana sem célula" de uma data que nunca abriu também
        return ac.pode("semana", "editar") || (acao === "criar" && (ac.pode("semana", "criar") || ac.pode("semana", "cancelar")));
      }
      if (chave.startsWith("f:")) return ac.pode("funcoesSemana", "editar", { funcao: chave.slice(2) });
      if (chave.startsWith("m:")) {
        // quem abre a semana (ou desfaz a "semana sem célula" de uma data que nunca abriu) cria os momentos do padrão
        if (acao === "criar") return ac.pode("momentos", "criar") || ac.pode("semana", "criar") || ac.pode("semana", "cancelar");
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
    juntadosSem.set(id, juntado);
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
    return { id, cab, semCelula: indice.get(id)?.semCelula ?? null, momentos, funcoes: funcoesSem, autores, consolidada: !!indice.get(id)?.consolidada };
  }

  // Presença da semana: cada pessoa tem a marca dela ("pr:<id>") e cada lado anota visitantes, observações e a
  // presença de Deus ("l:<lado>"). Semanas de antes guardavam uma lista só ("p"), que vale para todo mundo.
  // Multiplicação: o que os líderes têm mais o que as pessoas liberadas mudaram (cada ação conferida no Painel).
  const multLider: Doc = {};
  const maisNovaEm = (k: string, e: Entrada) => {
    if (!multLider[k] || maisNova(e, multLider[k])) multLider[k] = e;
  };
  for (const [k, e] of Object.entries(f.lid ?? {})) {
    if (regraDaChave(k)) maisNovaEm(k, e);
    else if (k.startsWith("av:") && e[2]) maisNovaEm(`pot:${k.slice(3)}`, [e[0], e[1], (e[2] as Partial<Avaliacao>).potencial ?? ""]);
    // antes o destino ficava dentro da caminhada: vale enquanto não tem o registro próprio
    if (k.startsWith("cam:") && e[2] && !f.lid?.[`dest:${k.slice(4)}`]) {
      const d = (e[2] as Partial<Caminhada>).destino;
      if (d) maisNovaEm(`dest:${k.slice(4)}`, [e[0], e[1], d]);
    }
  }
  for (const [sid, doc] of f.presencas)
    for (const l of LADOS) {
      const e = doc[`l:${l}`];
      if (e?.[2] && dataValida(sid)) maisNovaEm(`deus:${sid}:${l}`, [e[0], e[1], (e[2] as Partial<LadoPresenca>).deus ?? ""]);
    }
  for (const x of f.partes ?? []) if (ativo(x.pessoa)) porAlvo.set("mult", [...(porAlvo.get("mult") ?? []), x]);
  const mult = juntar("mult", multLider, (pessoa, chave, novo, atual) => {
    const r = regraDaChave(chave);
    if (!r || !acesso(pessoa).pode(r.parte, r.acao)) return false;
    // quem mexe na caminhada não vê o destino antigo guardado nela: ele fica como estava
    if (r.parte === "caminhada") return { valor: { ...caminhadaDe(novo), destino: caminhadaDe(atual?.e[2]).destino } };
    return true;
  });
  const multDe = <X,>(k: string) => (mult.get(k)?.e[2] ?? undefined) as X | undefined;

  const presencasLidas = new Map<string, Presenca>();
  function presenca(id: string): Presenca {
    const pronta = presencasLidas.get(id);
    if (pronta) return pronta;
    const doc = f.presencas.get(id);
    const velhaE = doc?.p;
    const velha = velhaE && velhaE[2] && typeof velhaE[2] === "object" ? (velhaE[2] as Record<string, unknown>) : null;
    const presentes = new Set<string>(Array.isArray(velha?.presentes) ? (velha.presentes as unknown[]).filter((x): x is string => typeof x === "string") : []);
    if (doc)
      for (const k of Object.keys(doc)) {
        if (!k.startsWith("pr:")) continue;
        if (velhaE && velha && !maisNova(doc[k], velhaE)) continue; // a lista antiga é mais nova: ela vale
        if (doc[k][2] === true) presentes.add(k.slice(3));
        else presentes.delete(k.slice(3));
      }
    const texto = (x: unknown) => (typeof x === "string" ? x.slice(0, 2000) : "");
    const lados = {} as Record<Lado, LadoPresenca>;
    for (const l of LADOS) {
      const x = valor<Record<string, unknown>>(doc, `l:${l}`);
      const deus = multDe<unknown>(`deus:${id}:${l}`);
      lados[l] = { visitantes: texto(x?.visitantes), obs: texto(x?.obs), deus: deusValido(deus) ? deus : "", marcada: x?.marcada === true };
    }
    if (velha) {
      if (!lados.todos.visitantes) lados.todos.visitantes = texto(velha.visitantes);
      if (!lados.todos.obs) lados.todos.obs = texto(velha.obs);
    }
    const juntar = (k: "visitantes" | "obs") =>
      LADOS.map((l) => lados[l][k].trim())
        .filter(Boolean)
        .join(" · ");
    const out: Presenca = { presentes: [...presentes], visitantes: juntar("visitantes"), obs: juntar("obs"), lados, antiga: !!velha };
    presencasLidas.set(id, out);
    return out;
  }

  function caminhada(id: string): Caminhada {
    const c = caminhadaDe(multDe(`cam:${id}`));
    const d = multDe<unknown>(`dest:${id}`);
    c.destino = d === "fica" || d === "vai" ? d : "";
    return lideraACelula(pessoas.get(id)) ? caminhadaDeLider(c) : c;
  }

  const anf = multDe<Partial<Anfitriao>>("mult:anfitriao");
  const multiplicacao: Multiplicacao = {
    data: (() => {
      const d = multDe<string>("mult:data");
      return typeof d === "string" && dataValida(d) ? d : "";
    })(),
    anfitriao: {
      pessoa: typeof anf?.pessoa === "string" && pessoas.has(anf.pessoa) ? anf.pessoa : null,
      nome: typeof anf?.nome === "string" ? anf.nome.slice(0, 80) : "",
      endereco: typeof anf?.endereco === "string" ? anf.endereco.slice(0, 200) : "",
      status: anf?.status === "conversando" || anf?.status === "confirmado" ? anf.status : "",
    },
    metas: Object.fromEntries(
      LADOS.map((l) => {
        const n = Number(multDe(`mult:meta:${l}`));
        return [l, Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 999) : 0];
      }),
    ) as Record<Lado, number>,
  };

  function avaliacao(id: string): Avaliacao {
    const v = valor<Avaliacao>(f.lid, `av:${id}`);
    const pot = multDe<unknown>(`pot:${id}`);
    return { fortes: "", fracos: "", desenvolver: [], ...(v ?? {}), potencial: pot === "lt" || pot === "anfitriao" ? pot : "" };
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

  /** O que as pessoas escreveram e vale agora: os aparelhos de líder guardam nos documentos deles (ver partes.ts). */
  function escritos(): Escrito[] {
    const out: Escrito[] = [];
    const de = (alvo: string, mapa: Map<string, Candidata> | undefined) => {
      for (const [chave, c] of mapa ?? []) if (c.pessoa) out.push({ alvo, chave, e: c.e, pessoa: c.pessoa, criador: c.criador });
    };
    de("cal", cal);
    de("bib", bib);
    de("org", org);
    for (const alvo of porAlvo.keys())
      if (alvo.startsWith("sem:")) {
        semana(alvo.slice(4));
        de(alvo, juntadosSem.get(alvo.slice(4)));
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
    caminhada,
    multiplicacao,
    mult,
    escritos,
    separarGrupos: valor<boolean>(f.cfg, "separar") !== false,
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
