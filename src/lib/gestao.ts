// Gestão dos acessos e criação de uma célula nova pela página inicial.
//
// - Senha da sala: os membros entram com o nome da célula, o próprio nome e essa senha.
// - Senha por pessoa: líder, LT, núcleo e braço direito entram com a senha deles. Líder e LT recebem
//   junto as chaves dos líderes (acesso total).
// Os líderes veem e controlam todas as senhas (ficam no documento só dos líderes, cifrado).
import {
  chaveDeAcesso,
  chavesDaSala,
  ITERACOES_ACESSO,
  nomesDeEntrada,
  normalizarNome,
  selarAcesso,
  type AcessoPessoa,
  type AcessoSala,
} from "./acesso.ts";
import { hex, utf8 } from "./b64.ts";
import { chaveDoConvite, conferirLT, gerarConvite, ltNaoMexe, visaoAgora } from "./acoes.ts";
import { fecharCofre, ITERACOES_COFRE, novaCelula, type ChavePessoal } from "./celula.ts";
import * as C from "./crypto.ts";
import { valor } from "./doc.ts";
import { FUNCOES_INICIAIS, PADRAO_INICIAL, type Cargo, type Funcao, type Grupo, type Pessoa } from "./modelo.ts";
import { Motor } from "./motor.ts";
import { RELAYS_PADRAO } from "./relay.ts";

/** Cargos que entram com senha própria (os outros usam a senha da sala). */
export const CARGOS_COM_SENHA: ReadonlySet<Cargo> = new Set(["lider", "lt", "nucleo", "braco"]);
const CARGOS_LIDER: ReadonlySet<Cargo> = new Set(["lider", "lt"]);

export interface RegistroAcesso {
  /** nome com que a pessoa entra (para a sala: vazio) */
  nome: string;
  topico: string;
  env: C.Cifrado;
  /** a senha fica guardada só para os líderes poderem consultar e refazer */
  senha: string;
  /** o que entrou no acesso (para saber quando refazer) */
  assinatura: string;
  t: number;
}

function soLider(m: Motor) {
  if (!m.lider) throw new Error("Só líderes");
}

/** Gestão temporária (criada com a senha geral): quando vence. */
export function validadeDe(m: Motor): { expiraEm?: number } {
  const v = valor<unknown>(m.doc(m.t.cfg), "expiraEm");
  return typeof v === "number" && Number.isFinite(v) ? { expiraEm: v } : {};
}

/** Nome da célula usado para entrar (fixo desde o primeiro acesso, mesmo que o nome mude depois). */
export function nomeDeEntrada(m: Motor): string {
  return valor<string>(m.doc(m.t.cfg), "nomeEntrada") ?? valor<string>(m.doc(m.t.cfg), "nome") ?? "Célula";
}

export function registroDe(m: Motor, chave: "sala" | string): RegistroAcesso | null {
  const r = valor<RegistroAcesso>(m.doc(m.t.lid), `acesso:${chave}`);
  return r && typeof r.topico === "string" && typeof r.senha === "string" ? r : null;
}

function gravarRegistro(m: Motor, chave: string, r: RegistroAcesso | null) {
  const antigo = registroDe(m, chave);
  m.escrever(m.t.lid, { [`acesso:${chave}`]: r });
  if (antigo && antigo.topico !== r?.topico) m.publicarRetido(antigo.topico, "");
  if (r) m.publicarRetido(r.topico, JSON.stringify(r.env));
}

function fixarNomeDeEntrada(m: Motor) {
  if (!valor<string>(m.doc(m.t.cfg), "nomeEntrada")) m.escrever(m.t.cfg, { nomeEntrada: nomeDeEntrada(m) });
}

/** Garante que a pessoa tem chave (e que os líderes guardam a chave para refazer os acessos). */
async function chaveDaPessoa(m: Motor, id: string): Promise<JsonWebKey> {
  return chaveDoConvite(m, id) ?? (await gerarConvite(m, id));
}

// ------------------------------------------------------------------ senha da sala (membros)

function membrosDaSala(m: Motor): Array<[string, Pessoa]> {
  const v = visaoAgora(m);
  return [...v.pessoas.entries()].filter(([, p]) => p.ativo && !CARGOS_COM_SENHA.has(p.cargo));
}

/** Muda quando muda alguém da sala (nome, chave, entrou, saiu): aí os acessos por nome são refeitos. */
async function assinaturaDaSala(m: Motor): Promise<string> {
  const lista = membrosDaSala(m)
    .map(([id, p]) => `${id}:${p.chave?.x ?? ""}:${normalizarNome(p.nome)}`)
    .sort()
    .join("|");
  return "v2:" + hex(await C.sha256(utf8(`${lista}#${validadeDe(m).expiraEm ?? ""}`))).slice(0, 32);
}

/** Acesso de um nome pela senha da sala (fica no documento dos líderes; os aparelhos de líder reenviam). */
interface AcessoDoNome {
  topico: string;
  env: C.Cifrado;
  /** quem entrou no acesso (para saber quando refazer) */
  a: string;
}

const ehAcessoDoNome = (k: string) => k.startsWith("sn:") || k.startsWith("snv:");

function acessosDosNomes(m: Motor): Map<string, AcessoDoNome> {
  const out = new Map<string, AcessoDoNome>();
  const lid = m.doc(m.t.lid) ?? {};
  for (const k of Object.keys(lid)) {
    if (!ehAcessoDoNome(k)) continue;
    const v = valor<AcessoDoNome>(lid, k);
    if (v && typeof v.topico === "string") out.set(k, v);
  }
  return out;
}

export async function definirSenhaDaSala(m: Motor, senha: string, iteracoes = ITERACOES_ACESSO): Promise<void> {
  soLider(m);
  fixarNomeDeEntrada(m);
  // Quem ainda não tem chave ganha uma agora (quem já tem não muda: o aparelho dela continua valendo).
  for (const [id, p] of membrosDaSala(m)) if (!p.chave) await gerarConvite(m, id);
  const celula = nomeDeEntrada(m);
  const chaves = await chavesDaSala(celula, senha, iteracoes);
  const base = { tipo: "sala" as const, token: m.celula.token, celula, t: Date.now(), ...validadeDe(m) };

  // 1) acesso geral: só diz que a senha está certa (e deixa ver a célula sem ser membro)
  const env = await selarAcesso(chaves.geral.chave, chaves.geral.topico, { ...base, membros: {} });
  gravarRegistro(m, "sala", { nome: "", topico: chaves.geral.topico, env, senha, assinatura: await assinaturaDaSala(m), t: Date.now() });

  // 2) um acesso por nome (completo e primeiro nome), cada um só com a chave de quem tem aquele nome
  type Item = { id: string; nome: string; priv: JsonWebKey; x: string };
  const membros: Item[] = [];
  for (const [id, p] of membrosDaSala(m)) {
    const priv = chaveDoConvite(m, id);
    if (priv) membros.push({ id, nome: p.nome, priv, x: p.chave?.x ?? priv.x ?? "" });
  }
  const completos = new Map<string, Item[]>();
  const primeiros = new Map<string, Item[]>();
  for (const x of membros) {
    const n = nomesDeEntrada(x.nome);
    if (n.completo) completos.set(n.completo, [...(completos.get(n.completo) ?? []), x]);
    if (n.primeiro) primeiros.set(n.primeiro, [...(primeiros.get(n.primeiro) ?? []), x]);
  }
  // o nome completo tem preferência; o primeiro nome só vale quando ninguém tem ele como nome completo
  const grupos = new Map(completos);
  for (const [k, l] of primeiros) if (!grupos.has(k)) grupos.set(k, l);

  const antes = acessosDosNomes(m);
  const gravar: Record<string, AcessoDoNome | null> = {};
  for (const [nome, l] of grupos) {
    const chave = l.length === 1 ? `sn:${l[0].id}:${nome}` : `snv:${nome}`;
    const lista = l
      .map((x) => `${x.id}:${x.x}:${normalizarNome(x.nome)}`)
      .sort()
      .join("|");
    const a = hex(await C.sha256(utf8(lista))).slice(0, 24);
    const ca = await chaves.doNome(nome);
    const atual = antes.get(chave);
    antes.delete(chave);
    if (atual && atual.topico === ca.topico && atual.a === a) continue;
    const dados: AcessoSala =
      l.length === 1 ? { ...base, membros: { [l[0].id]: { nome: l[0].nome, priv: l[0].priv } } } : { ...base, membros: {}, varios: true };
    const envNome = await selarAcesso(ca.chave, ca.topico, dados);
    gravar[chave] = { topico: ca.topico, env: envNome, a };
    if (atual && atual.topico !== ca.topico) m.publicarRetido(atual.topico, "");
    m.publicarRetido(ca.topico, JSON.stringify(envNome));
  }
  // nomes que não existem mais (pessoa saiu, mudou de nome, a senha mudou)
  for (const [chave, r] of antes) {
    gravar[chave] = null;
    m.publicarRetido(r.topico, "");
  }
  if (Object.keys(gravar).length) m.escrever(m.t.lid, gravar);
}

export function tirarSenhaDaSala(m: Motor): void {
  soLider(m);
  gravarRegistro(m, "sala", null);
  const gravar: Record<string, null> = {};
  for (const [chave, r] of acessosDosNomes(m)) {
    gravar[chave] = null;
    m.publicarRetido(r.topico, "");
  }
  if (Object.keys(gravar).length) m.escrever(m.t.lid, gravar);
}

// ------------------------------------------------------------------ senha por pessoa

function assinaturaDaPessoa(m: Motor, id: string): string {
  const p = visaoAgora(m).pessoas.get(id);
  return `${p?.cargo ?? ""}:${p?.chave?.x ?? ""}:${p?.ativo !== false}`;
}

export async function definirSenhaDaPessoa(m: Motor, id: string, senha: string, iteracoes = ITERACOES_ACESSO): Promise<void> {
  soLider(m);
  // a senha do Líder, o LT não troca (refazer com a mesma senha, quando o cargo ou a chave mudam, pode)
  if (ltNaoMexe(m, id) && registroDe(m, id)?.senha !== senha) throw new Error("Só o Líder mexe no acesso do Líder.");
  const p = visaoAgora(m).pessoas.get(id);
  if (!p) throw new Error("Pessoa não encontrada");
  fixarNomeDeEntrada(m);
  const priv = await chaveDaPessoa(m, id);
  const celula = nomeDeEntrada(m);
  const nome = registroDe(m, id)?.nome || p.nome;
  const { topico, chave } = await chaveDeAcesso(celula, nome, senha, iteracoes);
  const dados: AcessoPessoa = {
    tipo: "pessoa",
    token: m.celula.token,
    celula,
    pessoa: id,
    nome,
    priv,
    ...(CARGOS_LIDER.has(p.cargo) && m.lider ? { lider: m.lider } : {}),
    t: Date.now(),
    ...validadeDe(m),
  };
  const env = await selarAcesso(chave, topico, dados);
  gravarRegistro(m, id, { nome, topico, env, senha, assinatura: assinaturaDaPessoa(m, id), t: Date.now() });
}

/** Tira o acesso por senha. Para quem não é líder, troca também a chave (o aparelho antigo para de valer). */
export async function tirarSenhaDaPessoa(m: Motor, id: string): Promise<void> {
  soLider(m);
  conferirLT(m, id);
  const p = visaoAgora(m).pessoas.get(id);
  gravarRegistro(m, id, null);
  if (p && !CARGOS_LIDER.has(p.cargo)) await gerarConvite(m, id);
}

/**
 * Mantém os acessos em dia quando pessoas, cargos ou chaves mudam (roda nos aparelhos de líder):
 * refaz a sala, refaz a senha de quem mudou e tira a senha de quem virou membro.
 */
export async function manterAcessos(m: Motor, iteracoes = ITERACOES_ACESSO): Promise<number> {
  if (!m.lider) return 0;
  let n = 0;
  const sala = registroDe(m, "sala");
  if (sala && sala.assinatura !== (await assinaturaDaSala(m))) {
    await definirSenhaDaSala(m, sala.senha, iteracoes);
    n++;
  }
  const v = visaoAgora(m);
  const lid = m.doc(m.t.lid) ?? {};
  for (const k of Object.keys(lid)) {
    if (!k.startsWith("acesso:") || k === "acesso:sala") continue;
    const id = k.slice(7);
    const r = registroDe(m, id);
    if (!r) continue;
    const p = v.pessoas.get(id);
    if (!p || !p.ativo || !CARGOS_COM_SENHA.has(p.cargo)) {
      gravarRegistro(m, id, null);
      n++;
    } else if (r.assinatura !== assinaturaDaPessoa(m, id)) {
      await definirSenhaDaPessoa(m, id, r.senha, iteracoes);
      n++;
    }
  }
  return n;
}

// ------------------------------------------------------------------ criar uma célula nova

export interface NovaGestao {
  celula: string;
  /** nomes dos líderes (1 ou 2) */
  lideres: string[];
  /** de que lado cada líder cuida (mesma ordem): o líder dos meninos e a líder das meninas */
  grupos?: Array<Grupo | "">;
  senha: string;
  /** qual dos líderes está criando (fica ligado a este aparelho) */
  quem: number;
  /** gestão temporária (criada com a senha geral de líder): quando vence */
  expiraEm?: number;
}

export async function criarGestao(
  g: NovaGestao,
  urls: string[] = RELAYS_PADRAO,
  opcoes: { iteracoes?: number; iteracoesCofre?: number } = {},
): Promise<{ motor: Motor; eu: ChavePessoal }> {
  const nome = g.celula.replace(/\s+/g, " ").trim();
  const lideres = g.lideres.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const grupos = g.lideres.map((l, i) => ({ l: l.replace(/\s+/g, " ").trim(), g: g.grupos?.[i] ?? "" })).filter((x) => x.l).map((x) => x.g);
  if (!nome || !lideres.length) throw new Error("Preencha o nome da célula e o nome do líder.");
  const { celula, segredos, publicas } = await novaCelula();
  const cofre = await fecharCofre(celula, segredos, g.senha, opcoes.iteracoesCofre ?? ITERACOES_COFRE);
  const m = await Motor.abrir(celula, urls);
  await m.assumirLideranca(segredos);
  m.escrever(m.t.cfg, {
    nome,
    nomeEntrada: nome,
    lkeys: publicas,
    vaults: [cofre],
    criadoEm: Date.now(),
    padrao: PADRAO_INICIAL,
    ...(g.expiraEm ? { expiraEm: g.expiraEm, temporaria: true } : {}),
  });
  const org: Record<string, unknown> = {};
  FUNCOES_INICIAIS.forEach((f, ordem) => {
    org[`f:${f.id}`] = { nome: f.nome, tipo: f.tipo, ordem, resp: [] } satisfies Funcao;
  });
  const ids: string[] = [];
  const chaves: Record<string, unknown> = {};
  for (const [i, l] of lideres.entries()) {
    const id = C.idAleatorio(6);
    const par = await C.gerarParAssinatura();
    ids.push(id);
    chaves[`cv:${id}`] = par.priv;
    org[`p:${id}`] = {
      nome: l,
      whats: "",
      aniv: "",
      cargo: "lider",
      grupo: grupos[i] ?? "",
      chave: par.pub,
      discipulador: null,
      ativo: true,
      obs: "",
      criadoEm: Date.now(),
    } satisfies Pessoa;
  }
  m.escrever(m.t.org, org);
  m.escrever(m.t.lid, chaves);
  for (const id of ids) await definirSenhaDaPessoa(m, id, g.senha, opcoes.iteracoes);
  const meu = ids[Math.min(Math.max(g.quem, 0), ids.length - 1)];
  const eu: ChavePessoal = { id: meu, priv: chaveDoConvite(m, meu) as JsonWebKey };
  await m.definirPessoa(eu);
  return { motor: m, eu };
}
