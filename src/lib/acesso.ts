// Entrar sem link: nome da célula + nome da pessoa + senha.
//
// Cada acesso vira (PBKDF2) uma chave e um tópico só dele. Lá fica guardado, cifrado, o que o aparelho
// precisa para entrar na célula:
// - senha da sala (membros): o link da célula e a chave de cada membro, pelo nome;
// - senha por pessoa (líder, LT, núcleo, braço direito): o link da célula, a chave da pessoa e,
//   para líder e LT, as chaves dos líderes.
// Sem a senha certa não dá nem para achar o tópico. A lista dos acessos fica no documento só dos
// líderes, e os aparelhos de líder reenviam tudo aos relays quando conectam.
import * as A from "./armazenamento.ts";
import { deUtf8, hex, juntar, utf8, type Bytes } from "./b64.ts";
import { normalizarSenha, NS, tokenDoEndereco, type SegredosLider } from "./celula.ts";
import * as C from "./crypto.ts";
import { Relay, RELAYS_PADRAO } from "./relay.ts";

export const ITERACOES_ACESSO = 300_000;
export const MIN_SENHA = 6;
export const TOPICO_ACESSO = new RegExp(`^${NS}/acesso/[0-9a-f]{32}$`);

/** "Célula Ágape" = "agape"; "Pedro Alves" = "pedroalves" (maiúsculas, acentos e espaços não importam). */
export function normalizarNome(s: string, prefixo = ""): string {
  let n = s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  if (prefixo && n.startsWith(prefixo) && n.length > prefixo.length) n = n.slice(prefixo.length);
  return n;
}

export const normalizarCelula = (s: string) => normalizarNome(s, "celula");
export const senhaValida = (s: string) => normalizarSenha(s).length >= MIN_SENHA;

async function bitsDeAcesso(celula: string, quem: string | null, senha: string, iteracoes: number): Promise<Bytes> {
  const base = await crypto.subtle.importKey("raw", utf8(normalizarSenha(senha)), "PBKDF2", false, ["deriveBits"]);
  const rotulo = quem === null ? "#sala" : normalizarNome(quem);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: utf8(`${NS}|acesso|${normalizarCelula(celula)}|${rotulo}`), iterations: iteracoes },
      base,
      256,
    ),
  ) as Bytes;
}

export interface ChaveAcesso {
  topico: string;
  chave: CryptoKey;
}

async function acessoDosBits(bits: Bytes): Promise<ChaveAcesso> {
  const id = hex(await C.sha256(juntar(bits, utf8("|topico")))).slice(0, 32);
  return { topico: `${NS}/acesso/${id}`, chave: await C.hkdfAes(bits, utf8(id), "acesso") };
}

/** quem = null: senha da sala (membros). */
export async function chaveDeAcesso(celula: string, quem: string | null, senha: string, iteracoes = ITERACOES_ACESSO): Promise<ChaveAcesso> {
  return acessoDosBits(await bitsDeAcesso(celula, quem, senha, iteracoes));
}

/**
 * Senha da sala: um acesso "geral" (diz que a senha está certa) e um acesso para cada nome, tirado do
 * mesmo segredo sem precisar refazer o PBKDF2. Assim cada mensagem leva só a chave de quem tem aquele
 * nome, e a sala aguenta muita gente (uma mensagem só com todos passaria do limite dos relays).
 */
export interface ChavesDaSala {
  geral: ChaveAcesso;
  doNome(nome: string): Promise<ChaveAcesso>;
}

export async function chavesDaSala(celula: string, senha: string, iteracoes = ITERACOES_ACESSO): Promise<ChavesDaSala> {
  const bits = await bitsDeAcesso(celula, null, senha, iteracoes);
  return {
    geral: await acessoDosBits(bits),
    doNome: async (nome) => acessoDosBits(await C.sha256(juntar(bits, utf8(`|nome|${normalizarNome(nome)}`)))),
  };
}

/** Os nomes com que se entra pela senha da sala: o nome completo e o primeiro nome. */
export function nomesDeEntrada(nome: string): { completo: string; primeiro: string } {
  return { completo: normalizarNome(nome), primeiro: normalizarNome(nome.trim().split(/\s+/)[0] ?? "") };
}

export interface MembroSala {
  nome: string;
  priv: JsonWebKey;
}

export interface AcessoSala {
  tipo: "sala";
  token: string;
  celula: string;
  /** id da pessoa -> nome e chave (só membros e visitantes). No acesso geral fica vazio: cada nome tem o seu. */
  membros: Record<string, MembroSala>;
  /** acesso de um nome que mais de um membro usa (sem chaves: a pessoa precisa escrever o nome completo) */
  varios?: boolean;
  t: number;
  /** gestão temporária (criada com a senha geral): quando vence */
  expiraEm?: number;
}

export interface AcessoPessoa {
  tipo: "pessoa";
  token: string;
  celula: string;
  pessoa: string;
  nome: string;
  priv: JsonWebKey | null;
  /** líder e LT: as chaves dos líderes */
  lider?: SegredosLider;
  t: number;
  /** gestão temporária (criada com a senha geral): quando vence */
  expiraEm?: number;
}

export type Acesso = AcessoSala | AcessoPessoa;

export function selarAcesso(chave: CryptoKey, topico: string, dados: Acesso): Promise<C.Cifrado> {
  return C.cifrar(chave, utf8(JSON.stringify(dados)), topico);
}

export const cifradoValido = (x: unknown): x is C.Cifrado =>
  !!x &&
  typeof x === "object" &&
  typeof (x as C.Cifrado).iv === "string" &&
  typeof (x as C.Cifrado).ct === "string" &&
  (x as C.Cifrado).ct.length < 120_000;

export async function abrirAcesso(chave: CryptoKey, topico: string, env: unknown): Promise<Acesso | null> {
  if (!cifradoValido(env)) return null;
  try {
    const d = JSON.parse(deUtf8(await C.decifrar(chave, env, topico))) as Partial<Acesso>;
    if (typeof d.token !== "string" || tokenDoEndereco(`#c=${d.token}`) !== d.token) return null;
    const validade = typeof d.expiraEm === "number" && Number.isFinite(d.expiraEm) ? { expiraEm: d.expiraEm } : {};
    if (d.tipo === "sala") {
      const membros: Record<string, MembroSala> = {};
      for (const [id, m] of Object.entries((d as AcessoSala).membros ?? {})) {
        if (m && typeof m.nome === "string" && m.priv?.d && m.priv.x && m.priv.y) membros[id] = { nome: m.nome, priv: m.priv };
      }
      const varios = (d as AcessoSala).varios === true ? { varios: true } : {};
      return { tipo: "sala", token: d.token, celula: String(d.celula ?? ""), membros, t: Number(d.t) || 0, ...varios, ...validade };
    }
    if (d.tipo === "pessoa") {
      const p = d as AcessoPessoa;
      if (typeof p.pessoa !== "string") return null;
      return {
        tipo: "pessoa",
        token: p.token,
        celula: String(p.celula ?? ""),
        pessoa: p.pessoa,
        nome: String(p.nome ?? ""),
        priv: p.priv?.d ? p.priv : null,
        ...(p.lider?.sig?.d && p.lider.dh?.d && typeof p.lider.lk === "string" ? { lider: p.lider } : {}),
        t: Number(p.t) || 0,
        ...validade,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export type ResultadoBusca =
  | { status: "achou"; dados: Acesso }
  /** gestão temporária que já venceu */
  | { status: "expirou" }
  | { status: "nao-achou" }
  | { status: "sem-conexao" };

/** Procura um acesso nos relays: a mensagem fica retida, então chega logo depois de conectar. */
export function buscarAcesso(
  topico: string,
  chave: CryptoKey,
  urls: string[] = RELAYS_PADRAO,
  opcoes: { espera?: number; limite?: number } = {},
): Promise<ResultadoBusca> {
  const espera = opcoes.espera ?? 4_500;
  const limite = opcoes.limite ?? 15_000;
  return new Promise((resolve) => {
    let feito = false;
    let timerEspera: ReturnType<typeof setTimeout> | undefined;
    const fim = (r: ResultadoBusca) => {
      if (feito) return;
      feito = true;
      clearTimeout(timerEspera);
      clearTimeout(timerLimite);
      relay.fechar();
      resolve(r);
    };
    const relay = new Relay(urls, {
      mensagem: (t, carga) => {
        if (t !== topico || !carga.length) return;
        let env: unknown;
        try {
          env = JSON.parse(deUtf8(carga));
        } catch {
          return;
        }
        void abrirAcesso(chave, topico, env).then((dados) => {
          if (dados) fim(dados.expiraEm && dados.expiraEm < Date.now() ? { status: "expirou" } : { status: "achou", dados });
        });
      },
      status: () => {},
      conectou: () => {
        if (!timerEspera) timerEspera = setTimeout(() => fim({ status: "nao-achou" }), espera);
      },
    });
    relay.inscrever([topico]);
    const timerLimite = setTimeout(() => fim({ status: timerEspera ? "nao-achou" : "sem-conexao" }), limite);
  });
}

export type ResultadoEntrar =
  | { status: "pessoa"; dados: AcessoPessoa }
  | { status: "membro"; dados: AcessoSala; pessoa: string; priv: JsonWebKey }
  | { status: "sala-sem-nome"; dados: AcessoSala }
  | { status: "sala-varios"; dados: AcessoSala }
  | { status: "expirou" }
  | { status: "nao-achou" }
  | { status: "sem-conexao" };

/** Qual membro da sala tem esse nome (nome completo, ou só o primeiro nome quando ele é único). */
export function membroPeloNome(
  membros: Record<string, MembroSala>,
  nome: string,
): { status: "um"; id: string; priv: JsonWebKey } | { status: "nenhum" | "varios" } {
  const alvo = normalizarNome(nome);
  const lista = Object.entries(membros);
  let achados = lista.filter(([, m]) => nomesDeEntrada(m.nome).completo === alvo);
  if (!achados.length) achados = lista.filter(([, m]) => nomesDeEntrada(m.nome).primeiro === alvo);
  if (achados.length === 1) return { status: "um", id: achados[0][0], priv: achados[0][1].priv };
  return { status: achados.length ? "varios" : "nenhum" };
}

/**
 * Tenta as duas portas ao mesmo tempo: a senha pessoal (célula + nome + senha) e a senha da sala
 * (célula + senha; o nome acha o acesso daquele membro). Responde assim que uma delas acha a pessoa.
 */
export async function entrar(
  celula: string,
  nome: string,
  senha: string,
  urls: string[] = RELAYS_PADRAO,
  iteracoes = ITERACOES_ACESSO,
): Promise<ResultadoEntrar> {
  const [pessoal, sala] = await Promise.all([chaveDeAcesso(celula, nome, senha, iteracoes), chavesDaSala(celula, senha, iteracoes)]);
  const doNome = await sala.doNome(nome);
  const pp = buscarAcesso(pessoal.topico, pessoal.chave, urls);
  const ps = buscarAcesso(sala.geral.topico, sala.geral.chave, urls);
  const pn = buscarAcesso(doNome.topico, doNome.chave, urls);
  const pela = (rp: ResultadoBusca | null, rs: ResultadoBusca | null, rn: ResultadoBusca | null): ResultadoEntrar | null => {
    if (rp?.status === "achou" && rp.dados.tipo === "pessoa") return { status: "pessoa", dados: rp.dados };
    // o acesso do nome (salas novas) ou a lista inteira no acesso geral (salas de antes)
    const lista = rn?.status === "achou" && rn.dados.tipo === "sala" ? rn.dados : rs?.status === "achou" && rs.dados.tipo === "sala" ? rs.dados : null;
    if (lista) {
      const m = lista.varios ? ({ status: "varios" } as const) : membroPeloNome(lista.membros, nome);
      if (m.status === "um") return { status: "membro", dados: lista, pessoa: m.id, priv: m.priv };
    }
    if (!rp || !rs || !rn) return null; // ainda pode ser a senha pessoal ou o acesso do nome: espera
    const geral = rn.status === "achou" && rn.dados.tipo === "sala" ? rn.dados : rs.status === "achou" && rs.dados.tipo === "sala" ? rs.dados : null;
    if (geral) {
      const varios = geral.varios || (Object.keys(geral.membros).length > 0 && membroPeloNome(geral.membros, nome).status === "varios");
      return { status: varios ? "sala-varios" : "sala-sem-nome", dados: geral };
    }
    const todos = [rp, rs, rn];
    if (todos.some((r) => r.status === "expirou")) return { status: "expirou" };
    if (todos.every((r) => r.status === "sem-conexao")) return { status: "sem-conexao" };
    return { status: "nao-achou" };
  };
  return new Promise((resolve) => {
    let rp: ResultadoBusca | null = null;
    let rs: ResultadoBusca | null = null;
    let rn: ResultadoBusca | null = null;
    let feito = false;
    const ver = () => {
      if (feito) return;
      const r = pela(rp, rs, rn);
      if (r) {
        feito = true;
        resolve(r);
      }
    };
    void pp.then((r) => {
      rp = r;
      ver();
    });
    void ps.then((r) => {
      rs = r;
      ver();
    });
    void pn.then((r) => {
      rn = r;
      ver();
    });
  });
}

// ---------------------------------------------------------------------------
// Células salvas neste aparelho

export interface CelulaSalva {
  id: string;
  token: string;
  nome: string;
  /** quem entrou neste aparelho (nome) */
  quem: string;
  /** foto da célula (miniatura) */
  foto?: string;
  t: number;
}

const CHAVE_SALVAS = "celulas";

export function celulasSalvas(): CelulaSalva[] {
  const l = A.ler<CelulaSalva[]>(CHAVE_SALVAS, true);
  return (Array.isArray(l) ? l.filter((s) => s && typeof s.id === "string" && typeof s.token === "string") : []).sort(
    (a, b) => b.t - a.t,
  );
}

export function lembrarCelula(s: Omit<CelulaSalva, "t">): void {
  const outras = celulasSalvas().filter((x) => x.id !== s.id);
  A.gravar(CHAVE_SALVAS, [{ ...s, t: Date.now() }, ...outras].slice(0, 12), true);
}

/** Tira a célula da lista e apaga deste aparelho tudo o que era dela. */
export function esquecerCelula(id: string): void {
  const salva = celulasSalvas().find((x) => x.id === id);
  A.gravar(
    CHAVE_SALVAS,
    celulasSalvas().filter((x) => x.id !== id),
    true,
  );
  A.apagarComeco(`c.${id}.`);
  if (salva && A.ler<string>("celula", true) === salva.token) A.apagar("celula", true);
}
