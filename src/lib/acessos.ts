// Painel de acesso: o que cada cargo e cada função pode ver e fazer em cada tabela do site.
//
// Cada parte do site é uma "tabela" (Semana, Momentos da noite, Agenda, Mensagens do WhatsApp...).
// Cada tabela tem ações (Ver, Criar, Editar, Remover e as próprias, como "Mandar no grupo"), e cada
// cargo ou função diz, ação por ação, um nível:
//   "nao"  -> não pode;
//   "dele" -> só o dele (a função de que é responsável, ou o que ele mesmo criou);
//   "sim"  -> pode em tudo.
// O acesso de uma pessoa é a soma do cargo dela com as funções de que é responsável: por ação, vale o
// maior nível. Não existe "negar": para tirar um acesso, diminui o nível no cargo ou na função.
// Líder e LT têm acesso total e fixo e são quem mexe no painel: o LT muda o acesso de todos, menos o do
// Líder (senha, cargo e link do Líder só o Líder mexe). Tabelas protegidas com a chave dos líderes
// (presença, caminhada, multiplicação, cadastros...) ficam só com Líder e LT, porque os outros nem
// conseguem abrir os dados; no painel elas aparecem com os campos que têm, com cadeado.
// As regras ficam na configuração da célula ("acesso:<papel>"), que só os líderes gravam. Sem regra
// gravada, vale o padrão abaixo (o mesmo jeito de antes do painel existir).
import type { Cargo, TipoFuncao } from "./modelo.ts";

export type Nivel = "nao" | "dele" | "sim";
export type Acao = "ler" | "criar" | "editar" | "remover" | "enviar" | "cobrar" | "votar" | "confirmar" | "cancelar";

export type TabelaId =
  | "semana"
  | "momentos"
  | "funcoesSemana"
  | "mensagens"
  | "agenda"
  | "ideias"
  | "aniversarios"
  | "pessoas"
  | "contatos"
  | "funcoes"
  | "responsaveis"
  | "palavras"
  | "cursos"
  | "presenca"
  | "caminhada"
  | "multiplicacao"
  | "lideranca"
  | "cadastros"
  | "convites"
  | "senhas"
  | "configuracoes"
  | "painel";

export interface AcaoDef {
  id: Acao;
  nome: string;
  /** níveis que fazem sentido nesta ação, do menor para o maior */
  niveis: Nivel[];
  /** o que "só o dele" quer dizer aqui */
  dele?: string;
  /** ação que só Líder e LT fazem (aparece com cadeado no painel) */
  fixa?: boolean;
  /** observação curta embaixo da ação (ex.: o que o LT não faz) */
  nota?: string;
}

/** Campo de uma tabela que não se configura (fica com cadeado no painel). */
export interface CampoFixo {
  nome: string;
  /** quem faz: "Líder e LT" (padrão), "Todos"... */
  quem?: string;
  nota?: string;
}

export interface TabelaDef {
  id: TabelaId;
  nome: string;
  grupo: string;
  descricao: string;
  acoes: AcaoDef[];
  /** tabela inteira só de Líder e LT: o motivo */
  fixa?: string;
  /** o que a tabela guarda (só para mostrar no painel; não se configura) */
  campos?: CampoFixo[];
}

const SN: Nivel[] = ["nao", "sim"];
const SDN: Nivel[] = ["nao", "dele", "sim"];
const ver = (nome = "Ver"): AcaoDef => ({ id: "ler", nome, niveis: SN });
const SO_LIDERES = "Só Líder e LT: os dados são protegidos com a chave dos líderes.";
const NAO_MEXE_NO_LIDER = "O LT faz em todos, menos no Líder.";

/** Tudo o que o site tem, agrupado por assunto. A ordem é a do painel. */
export const TABELAS: TabelaDef[] = [
  {
    id: "semana",
    nome: "Semana",
    grupo: "Semana",
    descricao: "O dia da célula: abrir a semana, horário, local, recado e as semanas sem célula (Natal, feriado…).",
    acoes: [
      ver("Ver a semana"),
      { id: "criar", nome: "Abrir semana nova", niveis: SN },
      { id: "editar", nome: "Mudar horário, local e recado", niveis: SN },
      { id: "cancelar", nome: "Marcar semana sem célula (Natal, feriado…)", niveis: SN },
      { id: "remover", nome: "Apagar a semana", niveis: SN },
    ],
  },
  {
    id: "momentos",
    nome: "Momentos da noite",
    grupo: "Semana",
    descricao: "Lanche, louvor, palavra… com horário e detalhes.",
    acoes: [
      ver(),
      { id: "criar", nome: "Pôr momento novo", niveis: SN },
      { id: "editar", nome: "Preencher e mudar", niveis: SDN, dele: "Só preenche os momentos ligados à função dele" },
      { id: "remover", nome: "Tirar momento", niveis: SN },
    ],
  },
  {
    id: "funcoesSemana",
    nome: "Funções da semana",
    grupo: "Semana",
    descricao: "Quem vai fazer cada função naquela semana.",
    acoes: [ver(), { id: "editar", nome: "Preencher", niveis: SDN, dele: "Só a função de que é responsável" }],
  },
  {
    id: "mensagens",
    nome: "Mensagens do WhatsApp",
    grupo: "Semana",
    descricao: "A “Organização da Célula” pronta para o grupo, a cobrança das funções e o aviso de semana sem célula.",
    acoes: [
      ver("Ver a mensagem"),
      { id: "enviar", nome: "Mandar no grupo", niveis: SN },
      { id: "cobrar", nome: "Cobrar as funções", niveis: SN },
    ],
  },
  {
    id: "agenda",
    nome: "Agenda",
    grupo: "Célula",
    descricao: "Eventos e extracélulas.",
    acoes: [
      ver(),
      { id: "criar", nome: "Marcar evento", niveis: SN },
      { id: "editar", nome: "Editar evento", niveis: SDN, dele: "Só os eventos que ele marcou" },
      { id: "remover", nome: "Apagar evento", niveis: SDN, dele: "Só os eventos que ele marcou" },
      { id: "confirmar", nome: "Confirmar que vai", niveis: SN },
    ],
  },
  {
    id: "ideias",
    nome: "Ideias de extracélula",
    grupo: "Célula",
    descricao: "Sugestões do que fazer juntos, com votos.",
    acoes: [
      ver(),
      { id: "criar", nome: "Sugerir ideia", niveis: SN },
      { id: "votar", nome: "Votar", niveis: SN },
      { id: "remover", nome: "Tirar ideia", niveis: ["dele", "sim"], dele: "Só as ideias que ele sugeriu" },
    ],
  },
  {
    id: "aniversarios",
    nome: "Aniversários",
    grupo: "Célula",
    descricao: "Quem faz aniversário e o parabéns pelo WhatsApp.",
    acoes: [ver(), { id: "enviar", nome: "Mandar parabéns", niveis: SN }],
  },
  {
    id: "pessoas",
    nome: "Pessoas",
    grupo: "Célula",
    descricao: "A lista de quem é da célula, com cargo e funções.",
    acoes: [
      ver("Ver a lista"),
      { id: "criar", nome: "Cadastrar pessoa", niveis: SN, fixa: true },
      { id: "editar", nome: "Editar pessoa e cargo", niveis: SN, fixa: true, nota: "O LT edita todos, mas não muda o cargo do Líder." },
      { id: "remover", nome: "Tirar pessoa", niveis: SN, fixa: true, nota: "O LT não tira o Líder." },
    ],
  },
  {
    id: "contatos",
    nome: "Contatos e cadastro",
    grupo: "Célula",
    descricao: "WhatsApp, observações e a ficha de cada pessoa (a própria ficha todos veem).",
    acoes: [ver("Ver a ficha dos outros")],
    campos: [{ nome: "Fazer o próprio cadastro (celular, e-mail e nascimento)", quem: "Todos", nota: "Inclusive os líderes." }],
  },
  {
    id: "funcoes",
    nome: "Funções",
    grupo: "Funções",
    descricao: "As funções da célula: Lanche, Louvor, Dinâmica…",
    acoes: [
      ver(),
      { id: "criar", nome: "Criar função", niveis: SN, fixa: true },
      { id: "editar", nome: "Renomear e mudar o tipo", niveis: SN, fixa: true },
      { id: "remover", nome: "Apagar função", niveis: SN, fixa: true },
    ],
  },
  {
    id: "responsaveis",
    nome: "Responsáveis das funções",
    grupo: "Funções",
    descricao: "Quem é o responsável fixo de cada função (quem delega).",
    acoes: [ver(), { id: "editar", nome: "Trocar os responsáveis", niveis: SDN, dele: "Só os responsáveis da função dele" }],
  },
  {
    id: "palavras",
    nome: "Palavras",
    grupo: "Palavras e cursos",
    descricao: "As palavras ministradas, com link e resumo.",
    acoes: [
      ver(),
      { id: "criar", nome: "Pôr palavra", niveis: SN },
      { id: "editar", nome: "Editar palavra", niveis: SDN, dele: "Só as palavras que ele pôs" },
      { id: "remover", nome: "Apagar palavra", niveis: SDN, dele: "Só as palavras que ele pôs" },
    ],
  },
  {
    id: "cursos",
    nome: "Cursos e aulas",
    grupo: "Palavras e cursos",
    descricao: "Os cursos e as aulas gravadas.",
    acoes: [
      ver(),
      { id: "criar", nome: "Criar curso ou aula", niveis: SN },
      { id: "editar", nome: "Editar curso ou aula", niveis: SDN, dele: "Só os que ele criou" },
      { id: "remover", nome: "Apagar curso ou aula", niveis: SDN, dele: "Só os que ele criou" },
    ],
  },
  {
    id: "presenca",
    nome: "Presença e faltas",
    grupo: "Só líderes",
    descricao: "Quem foi em cada semana e se a presença de Deus foi nítida.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [
      { nome: "Marcar quem veio", nota: "Separando meninos e meninas, cada líder marca o seu lado e vê o outro sem mexer." },
      { nome: "A presença de Deus foi nítida?" },
      { nome: "Visitantes da noite" },
      { nome: "Frequência de cada pessoa" },
    ],
  },
  {
    id: "caminhada",
    nome: "Caminhada",
    grupo: "Só líderes",
    descricao: "A etapa, o batismo e os cursos de cada pessoa.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [
      { nome: "Etapa: Ganhar, Consolidar, Discipular ou Enviar" },
      { nome: "Batismo (na Central ou em outra igreja)" },
      { nome: "Cursos: Grande Corrida, Encontro com Deus, Mova 1, Mova 2 e Mova 3" },
      { nome: "Destino na multiplicação: fica ou vai para a célula nova" },
      { nome: "Do Líder: etapa, batismo, Grande Corrida, Encontro e Mova 1 e 2", quem: "Travado", nota: "Todo líder já tem: vem marcado e ninguém muda. O Mova 3 fica livre." },
    ],
  },
  {
    id: "multiplicacao",
    nome: "Multiplicação",
    grupo: "Só líderes",
    descricao: "As 5 submetas e o planejamento da célula nova.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [
      { nome: "As 5 submetas: membros novos, LT, anfitrião, presença de Deus e data" },
      { nome: "Data da multiplicação" },
      { nome: "Anfitrião da célula nova" },
      { nome: "Futuro LT" },
      { nome: "Divisão: quem fica com o líder e quem vai com o LT" },
    ],
  },
  {
    id: "lideranca",
    nome: "Liderança",
    grupo: "Só líderes",
    descricao: "Pontos fortes, pontos fracos e potencial de cada pessoa.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [{ nome: "Pontos fortes e pontos fracos" }, { nome: "Potencial: futuro LT ou futuro anfitrião", nota: "Alimenta as submetas e a divisão da Multiplicação." }],
  },
  {
    id: "cadastros",
    nome: "QR Code e cadastros",
    grupo: "Só líderes",
    descricao: "Quem chegou pelo QR Code e o cadastro de cada um.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [
      { nome: "Mostrar o QR Code para quem chega" },
      { nome: "Ver os cadastros e quem ainda não fez" },
      { nome: "Marcar que já passou para o célula.in" },
    ],
  },
  {
    id: "convites",
    nome: "Links pessoais",
    grupo: "Só líderes",
    descricao: "O link de entrada de cada pessoa.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [{ nome: "Criar e mandar o link de cada um" }, { nome: "Trocar o link (cancela o antigo)", nota: NAO_MEXE_NO_LIDER }],
  },
  {
    id: "senhas",
    nome: "Senhas de entrada",
    grupo: "Só líderes",
    descricao: "Com que senha cada um entra pela página inicial.",
    acoes: [ver()],
    fixa: SO_LIDERES,
    campos: [
      { nome: "Senha da sala (para os membros)" },
      { nome: "Senha de cada pessoa: ver, trocar e tirar", nota: "O LT mexe em todas, menos na do Líder." },
      { nome: "Senhas do botão “Sou líder”" },
    ],
  },
  {
    id: "configuracoes",
    nome: "Configurações",
    grupo: "Só líderes",
    descricao: "Nome, foto, padrão da semana e cópia de segurança.",
    acoes: [ver()],
    fixa: "Só Líder e LT: quem grava a configuração da célula é quem tem a chave dos líderes.",
    campos: [{ nome: "Nome, foto e padrão da semana" }, { nome: "Separar meninos e meninas" }, { nome: "Cópia de segurança (backup)" }],
  },
  {
    id: "painel",
    nome: "Painel de acesso",
    grupo: "Só líderes",
    descricao: "Este painel.",
    acoes: [ver()],
    fixa: "Só Líder e LT mexem nos acessos. O LT muda o de todos, menos o do Líder.",
    campos: [{ nome: "Mudar o acesso de cada cargo e função" }, { nome: "Acesso do Líder", quem: "Ninguém muda", nota: "O Líder tem acesso total, sempre." }],
  },
];

export const GRUPOS = [...new Set(TABELAS.map((t) => t.grupo))];
const POR_ID = new Map(TABELAS.map((t) => [t.id, t]));
export const tabelaDef = (id: TabelaId) => POR_ID.get(id) as TabelaDef;
export const nomeAcao = (t: TabelaId, a: Acao) => tabelaDef(t)?.acoes.find((x) => x.id === a)?.nome ?? a;
export const NOME_NIVEL: Record<Nivel, string> = { nao: "Não", dele: "Só o dele", sim: "Sim" };

/** Ação que o painel deixa configurar (não é fixa de Líder e LT). */
export function configuravel(t: TabelaDef, a: AcaoDef): boolean {
  return !t.fixa && !a.fixa;
}

// ------------------------------------------------------------------ papéis

/** Cargo ("cargo:nucleo") ou função ("funcao:<id da função>"). */
export type Papel = `cargo:${Cargo}` | `funcao:${string}`;

/** Cargos com acesso total e fixo. */
export const CARGOS_TOTAIS: ReadonlySet<Cargo> = new Set(["lider", "lt"]);

export type Regras = Partial<Record<TabelaId, Partial<Record<Acao, Nivel>>>>;

const ORDEM: Record<Nivel, number> = { nao: 0, dele: 1, sim: 2 };
export const maior = (a: Nivel, b: Nivel): Nivel => (ORDEM[a] >= ORDEM[b] ? a : b);

// Padrões: o mesmo jeito do site antes do painel.
const VER_TUDO: Regras = {
  semana: { ler: "sim" },
  momentos: { ler: "sim" },
  funcoesSemana: { ler: "sim" },
  agenda: { ler: "sim", confirmar: "sim" },
  ideias: { ler: "sim", criar: "sim", votar: "sim", remover: "dele" },
  aniversarios: { ler: "sim" },
  pessoas: { ler: "sim" },
  funcoes: { ler: "sim" },
  responsaveis: { ler: "sim" },
  palavras: { ler: "sim" },
  cursos: { ler: "sim" },
};

const ORGANIZA: Regras = {
  semana: { ler: "sim", criar: "sim", editar: "sim", cancelar: "sim", remover: "sim" },
  momentos: { ler: "sim", criar: "sim", editar: "sim", remover: "sim" },
  funcoesSemana: { ler: "sim", editar: "sim" },
  mensagens: { ler: "sim", enviar: "sim", cobrar: "sim" },
  agenda: { ler: "sim", criar: "sim", editar: "sim", remover: "sim", confirmar: "sim" },
  ideias: { ler: "sim", criar: "sim", votar: "sim", remover: "sim" },
  palavras: { ler: "sim", criar: "sim", editar: "sim", remover: "sim" },
  cursos: { ler: "sim", criar: "sim", editar: "sim", remover: "sim" },
};

const RESPONSAVEL: Regras = {
  momentos: { ler: "sim", editar: "dele" },
  funcoesSemana: { ler: "sim", editar: "dele" },
};

function somar(...rs: Regras[]): Regras {
  const out: Regras = {};
  for (const r of rs)
    for (const t of Object.keys(r) as TabelaId[]) {
      const alvo = (out[t] ??= {});
      for (const [a, n] of Object.entries(r[t] ?? {}) as Array<[Acao, Nivel]>) alvo[a] = maior(alvo[a] ?? "nao", n);
    }
  return out;
}

/** Regras padrão de um papel (sem nada gravado no painel). */
export function regrasPadrao(papel: Papel, tipoFuncao?: TipoFuncao): Regras {
  if (papel.startsWith("funcao:")) {
    switch (tipoFuncao) {
      case "lider-funcoes":
        return somar(RESPONSAVEL, ORGANIZA);
      case "midia":
        return somar(RESPONSAVEL, { palavras: ORGANIZA.palavras, cursos: ORGANIZA.cursos });
      case "aniversarios":
        return somar(RESPONSAVEL, { aniversarios: { ler: "sim", enviar: "sim" } });
      default:
        return somar(RESPONSAVEL);
    }
  }
  const cargo = papel.slice(6) as Cargo;
  if (CARGOS_TOTAIS.has(cargo)) return regrasTotais();
  switch (cargo) {
    case "nucleo":
      return somar(VER_TUDO, ORGANIZA, {
        contatos: { ler: "sim" },
        aniversarios: { ler: "sim", enviar: "sim" },
        responsaveis: { ler: "sim", editar: "sim" },
      });
    case "braco":
      return somar(VER_TUDO, { contatos: { ler: "sim" }, aniversarios: { ler: "sim", enviar: "sim" } });
    default:
      // membro e visitante (o visitante já podia o mesmo que o membro antes do painel)
      return somar(VER_TUDO);
  }
}

/** Tudo liberado (Líder e LT). */
export function regrasTotais(): Regras {
  const out: Regras = {};
  for (const t of TABELAS) {
    const r: Partial<Record<Acao, Nivel>> = {};
    for (const a of t.acoes) r[a.id] = a.niveis[a.niveis.length - 1];
    out[t.id] = r;
  }
  return out;
}

/** Nível de uma ação numas regras: só valores válidos; sem "Ver", nada mais vale; o que é fixo de líder é "não". */
export function nivelEm(regras: Regras, t: TabelaDef, a: AcaoDef): Nivel {
  if (!configuravel(t, a)) return "nao";
  const ler = t.acoes.find((x) => x.id === "ler");
  if (ler && a.id !== "ler" && regras[t.id]?.ler !== "sim") return "nao";
  const n = regras[t.id]?.[a.id];
  if (n && a.niveis.includes(n)) return n;
  return a.niveis.includes("nao") ? "nao" : a.niveis[0];
}

/**
 * Regras gravadas no painel para um papel (do jeito que vieram do documento), completando com o
 * padrão o que não estiver gravado (tabela nova, por exemplo) e descartando o que não existe.
 */
export function normalizarRegras(gravadas: unknown, padrao: Regras): Regras {
  const out: Regras = {};
  const g = gravadas && typeof gravadas === "object" ? (gravadas as Record<string, Record<string, unknown>>) : null;
  for (const t of TABELAS) {
    const r: Partial<Record<Acao, Nivel>> = {};
    const gt = g?.[t.id] && typeof g[t.id] === "object" ? g[t.id] : null;
    const valido = (a: AcaoDef, v: unknown): Nivel | undefined => (typeof v === "string" && (a.niveis as string[]).includes(v) ? (v as Nivel) : undefined);
    for (const a of t.acoes) {
      // "Marcar sem célula" era parte de "Mudar a semana": quem já tinha uma regra gravada continua igual
      const antes = t.id === "semana" && a.id === "cancelar" ? valido(a, gt?.editar) : undefined;
      const n = valido(a, gt?.[a.id]) ?? antes ?? padrao[t.id]?.[a.id];
      if (n) r[a.id] = n;
    }
    if (Object.keys(r).length) out[t.id] = r;
  }
  return out;
}

/** Regras no formato de gravar: só as ações configuráveis, com "Ver" mandando nas outras. */
export function regrasParaGravar(regras: Regras): Record<string, Record<string, Nivel>> {
  const out: Record<string, Record<string, Nivel>> = {};
  for (const t of TABELAS) {
    if (t.fixa) continue;
    const r: Record<string, Nivel> = {};
    for (const a of t.acoes) if (configuravel(t, a)) r[a.id] = nivelEm(regras, t, a);
    out[t.id] = r;
  }
  return out;
}

// ------------------------------------------------------------------ acesso de uma pessoa

/** De quem é o registro, para o "só o dele". */
export interface Dono {
  /** função a que o registro pertence (função da semana, momento ligado a uma função) */
  funcao?: string | null;
  /** quem criou o registro (evento, palavra, ideia) */
  autor?: string | null;
}

export interface Acesso {
  /** Líder e LT (ou aparelho de líder): tudo liberado */
  total: boolean;
  /** cargo e funções que somam o acesso */
  papeis: Papel[];
  /** maior nível que a pessoa tem na ação, sem olhar o registro */
  nivel(t: TabelaId, a: Acao): Nivel;
  /** pode fazer a ação? Com o dono, confere o "só o dele"; sem ele, basta ter algum nível. */
  pode(t: TabelaId, a: Acao, dono?: Dono): boolean;
  /** nível que vale para este registro: "sim", "dele" (é dele e só pode o dele) ou "nao" */
  nivelPara(t: TabelaId, a: Acao, dono: Dono): Nivel;
  /** quais papéis liberam a ação (para o painel explicar o porquê) */
  quemLibera(t: TabelaId, a: Acao): Array<{ papel: Papel; nivel: Nivel }>;
}

/**
 * Monta o acesso de uma pessoa.
 * @param regrasDe regras (já normalizadas) de um papel
 * @param funcoes  funções de que a pessoa é responsável
 */
export function montarAcesso(opcoes: {
  pessoa: string | null;
  cargo: Cargo | null;
  funcoes: string[];
  ativo: boolean;
  /** aparelho com a chave dos líderes */
  lider?: boolean;
  regrasDe: (p: Papel) => Regras;
}): Acesso {
  const { pessoa, cargo, funcoes, ativo, lider, regrasDe } = opcoes;
  const total = !!lider || (ativo && !!cargo && CARGOS_TOTAIS.has(cargo));
  const papeis: Papel[] = [];
  if (ativo && cargo) papeis.push(`cargo:${cargo}`);
  if (ativo) for (const f of funcoes) papeis.push(`funcao:${f}`);
  const cache = new Map<Papel, Regras>();
  const regras = (p: Papel) => {
    let r = cache.get(p);
    if (!r) cache.set(p, (r = regrasDe(p)));
    return r;
  };
  const nivelNoPapel = (p: Papel, t: TabelaId, a: Acao): Nivel => {
    const td = tabelaDef(t);
    const ad = td?.acoes.find((x) => x.id === a);
    return td && ad ? nivelEm(regras(p), td, ad) : "nao";
  };
  const ehDele = (p: Papel, dono: Dono): boolean => {
    if (dono.funcao !== undefined) {
      if (!dono.funcao) return false;
      return p.startsWith("funcao:") ? p.slice(7) === dono.funcao : funcoes.includes(dono.funcao);
    }
    if (dono.autor !== undefined) return !!pessoa && dono.autor === pessoa;
    return false;
  };
  return {
    total,
    papeis,
    nivel(t, a) {
      if (total) {
        const ad = tabelaDef(t)?.acoes.find((x) => x.id === a);
        return ad ? ad.niveis[ad.niveis.length - 1] : "nao";
      }
      let n: Nivel = "nao";
      for (const p of papeis) n = maior(n, nivelNoPapel(p, t, a));
      return n;
    },
    pode(t, a, dono) {
      if (total) return !!tabelaDef(t)?.acoes.some((x) => x.id === a);
      for (const p of papeis) {
        const n = nivelNoPapel(p, t, a);
        if (n === "sim") return true;
        if (n === "dele" && (!dono || ehDele(p, dono))) return true;
      }
      return false;
    },
    nivelPara(t, a, dono) {
      if (total) return "sim";
      let n: Nivel = "nao";
      for (const p of papeis) {
        const np = nivelNoPapel(p, t, a);
        if (np === "sim") return "sim";
        if (np === "dele" && ehDele(p, dono)) n = "dele";
      }
      return n;
    },
    quemLibera(t, a) {
      return papeis.map((papel) => ({ papel, nivel: nivelNoPapel(papel, t, a) })).filter((x) => x.nivel !== "nao");
    },
  };
}
