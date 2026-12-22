// As partes da multiplicação que os líderes podem liberar, e a que parte (e ação do Painel) cada registro pertence.
import type { Acao } from "./acessos.ts";

/** Mesmos nomes das tabelas do Painel de acesso. */
export type Parte = "multiplicacao" | "caminhada";
export const PARTES: readonly Parte[] = ["multiplicacao", "caminhada"];

const REGRAS: ReadonlyArray<[RegExp, Parte, Acao]> = [
  [/^mult:data$/, "multiplicacao", "data"],
  [/^mult:anfitriao$/, "multiplicacao", "anfitriao"],
  [/^mult:meta:(meninos|meninas|todos)$/, "multiplicacao", "metas"],
  [/^deus:\d{4}-\d{2}-\d{2}:(meninos|meninas|todos)$/, "multiplicacao", "deus"],
  [/^pot:[A-Za-z0-9_-]{1,40}$/, "multiplicacao", "potencial"],
  [/^dest:[A-Za-z0-9_-]{1,40}$/, "multiplicacao", "dividir"],
  [/^cam:[A-Za-z0-9_-]{1,40}$/, "caminhada", "editar"],
];

export function regraDaChave(chave: string): { parte: Parte; acao: Acao } | null {
  const r = REGRAS.find(([re]) => re.test(chave));
  return r ? { parte: r[1], acao: r[2] } : null;
}
export const parteDaChave = (chave: string): Parte | null => regraDaChave(chave)?.parte ?? null;
