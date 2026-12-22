// Tópicos MQTT da célula. Todos ficam sob um prefixo derivado (hash) da chave do link,
// então não contêm nomes nem nada legível.

export type Tipo =
  | "cfg" // configuração: chaves dos líderes, cofres das senhas, nome, padrões da semana
  | "org" // cargos e funções (e as pessoas antigas, de antes de existir o "pe")
  | "pe" // uma pessoa da célula (um documento por pessoa: cabe muita gente)
  | "cal" // índice das semanas e agenda (eventos, extracélulas)
  | "bib" // palavras, cursos e aulas
  | "sem" // uma semana: cabeçalho, momentos da noite e funções
  | "lid" // só líderes: senha da sala e o que não é de uma pessoa só
  | "lm" // só líderes, uma pessoa: chave do convite, avaliação, cadastro e acessos dela
  | "lp" // só líderes: presença de uma semana
  | "mu" // cópia de uma parte da multiplicação para quem os líderes liberaram (ver partes.ts)
  | "cad" // cadastro de uma pessoa nova pelo QR Code (cifrado para os líderes)
  | "m"; // documento de uma pessoa (assinado pela chave dela)

export interface Classificado {
  tipo: Tipo;
  /** id da semana (sem, lp) ou da pessoa (m) */
  id?: string;
}

const SEGMENTO = /^[A-Za-z0-9_-]{1,40}$/;

export function topicos(base: string) {
  return {
    base,
    cfg: `${base}/cfg`,
    org: `${base}/org`,
    cal: `${base}/cal`,
    bib: `${base}/bib`,
    lid: `${base}/lid`,
    pe: (id: string) => `${base}/pe/${id}`,
    lm: (id: string) => `${base}/lm/${id}`,
    sem: (id: string) => `${base}/sem/${id}`,
    lp: (id: string) => `${base}/lp/${id}`,
    mu: (id: string) => `${base}/mu/${id}`,
    cad: (id: string) => `${base}/cad/${id}`,
    m: (id: string) => `${base}/m/${id}`,
  };
}
export type Topicos = ReturnType<typeof topicos>;

export function classificar(base: string, topico: string): Classificado | null {
  if (!topico.startsWith(base + "/")) return null;
  const p = topico.slice(base.length + 1).split("/");
  if (!p.every((s) => SEGMENTO.test(s))) return null;
  switch (p[0]) {
    case "cfg":
    case "org":
    case "cal":
    case "bib":
    case "lid":
      return p.length === 1 ? { tipo: p[0] } : null;
    case "pe":
    case "lm":
    case "sem":
    case "lp":
    case "mu":
    case "cad":
    case "m":
      return p.length === 2 ? { tipo: p[0], id: p[1] } : null;
  }
  return null;
}

/** Escritos e assinados pelos líderes. */
export const TIPOS_LIDER: ReadonlySet<Tipo> = new Set(["cfg", "org", "pe", "cal", "bib", "sem", "lid", "lm", "lp", "mu"]);

/** Só os líderes leem (cifrados com a chave dos líderes). */
export const TIPOS_SO_LIDERES: ReadonlySet<Tipo> = new Set(["lid", "lm", "lp"]);

/**
 * Com muita gente, "org" e "lid" passariam do tamanho que os relays aceitam numa mensagem (~100 KB).
 * Por isso o que é de uma pessoa só vai para um documento dela ("pe" e "lm"); quem lê vê tudo junto.
 * Devolve o id da pessoa quando a chave vai para o documento dela.
 */
export function fatiaDe(chave: string, tipo: "pe" | "lm"): string | null {
  const r = tipo === "pe" ? /^p:([A-Za-z0-9_-]{1,40})$/ : /^(?:cv|av|cad|cam|dest|pot|acesso|sn):([A-Za-z0-9_-]{1,40})(?::.*)?$/;
  const x = r.exec(chave);
  if (!x || (tipo === "lm" && x[1] === "sala")) return null;
  return x[1];
}
