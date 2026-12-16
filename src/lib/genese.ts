// Gênese: a célula nova com as chaves, as senhas de líder, as funções e as pessoas iniciais,
// tudo já cifrado e assinado, para o site carregar mesmo que os relays percam as mensagens.
import { chaveDaCelula, fecharCofre, ITERACOES_COFRE, novaCelula, type Celula, type ChavesPublicasLider, type SegredosLider } from "./celula.ts";
import * as C from "./crypto.ts";
import { agora, type Doc } from "./doc.ts";
import { selar, type Envelope } from "./envelope.ts";
import { FUNCOES_INICIAIS, PADRAO_INICIAL, type Cargo, type Funcao, type Pessoa } from "./modelo.ts";
import { topicos } from "./topicos.ts";

export interface PessoaInicial {
  nome: string;
  cargo?: Cargo;
  /** ids das funções em que é responsável */
  funcoes?: string[];
}

export interface Genese {
  celula: Celula;
  segredos: SegredosLider;
  publicas: ChavesPublicasLider;
  docs: Map<string, Doc>;
  /** caminho relativo ("cfg", "org") -> envelope */
  envelopes: Record<string, Envelope>;
  /** nome -> id das pessoas criadas */
  ids: Map<string, string>;
}

export async function criarGenese(
  nome: string,
  senhas: string[],
  opcoes: { pessoas?: PessoaInicial[]; iteracoes?: number; autor?: string } = {},
): Promise<Genese> {
  if (!senhas.length) throw new Error("Informe pelo menos uma senha de líder");
  const { celula, segredos, publicas } = await novaCelula();
  const cofres = [];
  for (const s of senhas) cofres.push(await fecharCofre(celula, segredos, s, opcoes.iteracoes ?? ITERACOES_COFRE));
  const t = agora();
  const autor = opcoes.autor ?? "genese";
  const doc = (valores: Record<string, unknown>): Doc => {
    const d: Doc = {};
    for (const [k, v] of Object.entries(valores)) d[k] = [t, autor, v];
    return d;
  };
  const ids = new Map<string, string>();
  const pessoas: Record<string, unknown> = {};
  for (const p of opcoes.pessoas ?? []) {
    const id = C.idAleatorio(6);
    ids.set(p.nome, id);
    pessoas[`p:${id}`] = {
      nome: p.nome,
      whats: "",
      aniv: "",
      cargo: p.cargo ?? "membro",
      chave: null,
      discipulador: null,
      ativo: true,
      obs: "",
      criadoEm: Date.now(),
    } satisfies Pessoa;
  }
  const funcoes: Record<string, unknown> = {};
  FUNCOES_INICIAIS.forEach((f, ordem) => {
    const resp = (opcoes.pessoas ?? [])
      .filter((p) => p.funcoes?.includes(f.id))
      .map((p) => ids.get(p.nome) as string);
    funcoes[`f:${f.id}`] = { nome: f.nome, tipo: f.tipo, ordem, resp } satisfies Funcao;
  });
  const top = topicos(celula.base);
  const docs = new Map<string, Doc>([
    [top.cfg, doc({ nome, lkeys: publicas, vaults: cofres, criadoEm: Date.now(), padrao: PADRAO_INICIAL })],
    [top.org, doc({ ...funcoes, ...pessoas })],
  ]);
  const chaveCel = await chaveDaCelula(celula);
  const assinante = await C.importarAssinaturaPriv(segredos.sig);
  const envelopes: Record<string, Envelope> = {};
  for (const [topico, d] of docs) envelopes[topico.slice(celula.base.length + 1)] = await selar(topico, d, chaveCel, assinante);
  return { celula, segredos, publicas, docs, envelopes, ids };
}
