// Multiplicação para quem os líderes liberam no Painel de acesso.
//
// Os dados da multiplicação ficam no documento dos líderes, que só eles abrem. Para liberar a um cargo ou
// função, os aparelhos de líder publicam uma cópia de cada parte, cifrada com uma chave só dela, e mandam essa
// chave embrulhada para cada pessoa liberada (ECDH com a chave da pessoa). Quem não foi liberado não abre nada,
// nem mexendo no site. Quando alguém perde o acesso, a chave da parte é trocada.
//
// Quem pode mexer escreve no próprio documento, cifrado com a chave da parte; os aparelhos de líder conferem o
// acesso (montarVisao) e guardam no documento dos líderes.
//
// Os aparelhos de líder também (ver rodar):
// - guardam nos documentos deles o que as pessoas fizeram com acesso (agenda, semana, palavras...), marcado com
//   "@<quem criou>": assim, se o acesso for tirado depois, o que já foi feito continua (e de quem é não muda);
// - mandam a chave dos líderes para quem tem o cargo Líder ou LT e abriu pelo link (LT tem acesso a tudo).
import { deUtf8, deB64u, b64u, utf8 } from "./b64.ts";
import * as C from "./crypto.ts";
import { docValido, mesclar, valor, type Doc, type Entrada } from "./doc.ts";
import type { EntradaDaParte, Funcao, Visao } from "./modelo.ts";
import type { Motor } from "./motor.ts";
import { parteDaChave, PARTES, type Parte } from "./partesChaves.ts";

interface ChaveParte {
  kid: string;
  k: string;
}
/** No documento dos líderes ("mk:<parte>"): a chave de agora, quem a recebeu e as anteriores. */
interface RegistroChave extends ChaveParte {
  para: Record<string, string>;
  antigas: ChaveParte[];
}
interface Embrulhos {
  kid: string;
  epk: JsonWebKey;
  p: Record<string, C.Cifrado & { x: string }>;
}
type Fechado = C.Cifrado & { kid: string };

interface Estado {
  chaves: Map<string, CryptoKey>;
  atual: Map<Parte, string>;
  docs: Map<Parte, { de: unknown; doc: Doc }>;
  /** texto cifrado já tentado -> valor aberto (undefined = não abriu com as chaves que tem) */
  abertas: Map<string, { v: unknown }>;
  embrulho: Map<Parte, unknown>;
  /** embrulho da chave dos líderes que já tentou abrir */
  liderTentado: unknown;
  rodando: Promise<void> | null;
}
const estados = new WeakMap<Motor, Estado>();
function estadoDe(m: Motor): Estado {
  let e = estados.get(m);
  if (!e) estados.set(m, (e = { chaves: new Map(), atual: new Map(), docs: new Map(), abertas: new Map(), embrulho: new Map(), liderTentado: null, rodando: null }));
  return e;
}

const PREFIXO = "mult.";
const fechadoValido = (x: unknown): x is Fechado =>
  !!x && typeof x === "object" && typeof (x as Fechado).kid === "string" && typeof (x as Fechado).iv === "string" && typeof (x as Fechado).ct === "string";
const aadDe = (parte: Parte, chave: string, pessoa: string) => `parte|${parte}|${chave}|${pessoa}`;

const importarChave = (k: string) => C.hkdfAes(deB64u(k), utf8("crm-parte"), "dados");
const chaveDoCanal = async (priv: JsonWebKey, pub: JsonWebKey, kid: string, parte: Parte, pessoa: string) =>
  C.canalCompartilhado(await C.importarDhPriv(priv), await C.importarDhPub(pub), utf8(kid), `crm-parte|${parte}|${pessoa}`);

// ------------------------------------------------------------------ leitura (usada ao montar a visão)

/** Cópia aberta das partes (para quem não é líder), no formato do documento dos líderes. */
export function docDasPartes(m: Motor): Doc | undefined {
  const e = estadoDe(m);
  let out: Doc | undefined;
  for (const { doc } of e.docs.values()) out = { ...(out ?? {}), ...doc };
  return out;
}

export function partesAbertas(m: Motor): ReadonlySet<Parte> {
  return new Set(m.lider ? PARTES : estadoDe(m).docs.keys());
}

/** O que as pessoas liberadas escreveram e este aparelho consegue abrir. */
export function entradasDasPartes(m: Motor): EntradaDaParte[] {
  const e = estadoDe(m);
  const out: EntradaDaParte[] = [];
  for (const [pessoa, doc] of m.docsDo("m"))
    for (const [k, ent] of Object.entries(doc)) {
      const lida = lerChave(k);
      if (!lida || !fechadoValido(ent[2])) continue;
      const a = e.abertas.get(ent[2].ct);
      if (a) out.push({ pessoa, chave: lida.chave, e: [ent[0], ent[1], a.v] });
    }
  return out;
}

function lerChave(k: string): { parte: Parte; chave: string } | null {
  if (!k.startsWith(PREFIXO)) return null;
  const i = k.indexOf("|");
  const parte = k.slice(PREFIXO.length, i) as Parte;
  const chave = k.slice(i + 1);
  return i > 0 && parteDaChave(chave) === parte ? { parte, chave } : null;
}

// ------------------------------------------------------------------ escrita de quem não é líder

export function escreverNaParte(m: Motor, chave: string, v: unknown): Promise<void> {
  const parte = parteDaChave(chave);
  const e = estadoDe(m);
  const kid = parte && e.atual.get(parte);
  const k = kid ? e.chaves.get(kid) : undefined;
  const eu = m.eu;
  if (!parte || !kid || !k || !eu) throw new Error("O acesso ainda não chegou neste aparelho. Ele chega quando um líder abrir o site.");
  return (async () => {
    const c = await C.cifrar(k, utf8(JSON.stringify(v)), aadDe(parte, chave, eu.id));
    e.abertas.set(c.ct, { v });
    m.escrever(m.t.m(eu.id), { [`${PREFIXO}${parte}|${chave}`]: { kid, ...c } satisfies Fechado });
  })();
}

// ------------------------------------------------------------------ manutenção (roda quando algo muda)

/** Abre o que chegou e, nos aparelhos de líder, distribui as chaves, guarda as mudanças e atualiza as cópias. */
export async function manterPartes(m: Motor, visao: () => Visao): Promise<void> {
  const e = estadoDe(m);
  while (e.rodando) await e.rodando;
  e.rodando = rodar(m, e, visao).finally(() => (e.rodando = null));
  return e.rodando;
}

async function rodar(m: Motor, e: Estado, visao: () => Visao) {
  conferirCargoDoLider(m, visao());
  if (m.lider) await entregarChaveDosLideres(m, visao());
  else await receberChaveDosLideres(m, e, visao());
  let mudou = false;
  if (m.lider) {
    for (const parte of PARTES) {
      const r = registro(m, parte);
      if (r) for (const c of [r, ...r.antigas]) if (!e.chaves.has(c.kid)) e.chaves.set(c.kid, await importarChave(c.k));
      if (r) e.atual.set(parte, r.kid);
    }
  } else for (const parte of PARTES) mudou = (await receber(m, e, parte)) || mudou;
  mudou = (await abrirEntradas(m, e)) || mudou;
  if (mudou) m.avisarMudanca();
  if (m.lider) {
    guardarMudancas(m, visao());
    guardarDasPessoas(m, visao());
    const v = visao();
    for (const parte of PARTES) await distribuir(m, e, parte, v);
  } else limparMinhas(m, e);
}

const registro = (m: Motor, parte: Parte) => valor<RegistroChave>(m.doc(m.t.lid), `mk:${parte}`);

async function abrirEntradas(m: Motor, e: Estado): Promise<boolean> {
  let mudou = false;
  for (const [pessoa, doc] of m.docsDo("m"))
    for (const [k, ent] of Object.entries(doc)) {
      const lida = lerChave(k);
      const c = ent[2];
      if (!lida || !fechadoValido(c) || e.abertas.has(c.ct)) continue;
      const chave = e.chaves.get(c.kid);
      if (!chave) continue;
      try {
        e.abertas.set(c.ct, { v: JSON.parse(deUtf8(await C.decifrar(chave, c, aadDe(lida.parte, lida.chave, pessoa)))) });
        mudou = true;
      } catch {
        /* não é desta chave ou foi mexido: ignora */
      }
    }
  return mudou;
}

/** Pessoa: abre a chave embrulhada para ela e a cópia da parte. */
async function receber(m: Motor, e: Estado, parte: Parte): Promise<boolean> {
  const esquecer = () => {
    e.atual.delete(parte);
    return e.docs.delete(parte);
  };
  const w = valor<Embrulhos>(m.doc(m.t.mu(`${parte}-w`)), "w");
  const meu = m.eu && w?.p?.[m.eu.id];
  if (!w || !m.eu || !meu) return esquecer();
  if (!e.chaves.has(w.kid)) {
    if (e.embrulho.get(parte) === w) return false; // já tentou e não abriu
    e.embrulho.set(parte, w);
    try {
      const canal = await chaveDoCanal(m.eu.priv, w.epk, w.kid, parte, m.eu.id);
      e.chaves.set(w.kid, await importarChave(deUtf8(await C.decifrar(canal, meu, `chave|${parte}`))));
    } catch {
      return esquecer();
    }
  }
  e.atual.set(parte, w.kid);
  const d = valor<Fechado>(m.doc(m.t.mu(parte)), "d");
  if (!d || e.docs.get(parte)?.de === d) return false;
  const doc = await abrirCopia(e, parte, d);
  if (!doc) return false; // a cópia com a chave nova ainda não chegou: fica a que já tinha
  e.docs.set(parte, { de: d, doc });
  return true;
}

async function abrirCopia(e: Estado, parte: Parte, d: Fechado | undefined): Promise<Doc | null> {
  const chave = d && e.chaves.get(d.kid);
  if (!d || !chave) return null;
  try {
    const x: unknown = JSON.parse(deUtf8(await C.decifrar(chave, d, `copia|${parte}`)));
    return docValido(x) ? x : null;
  } catch {
    return null;
  }
}

/** Pessoa: o que já está na cópia dos líderes não precisa mais ficar no documento dela. */
function limparMinhas(m: Motor, e: Estado) {
  if (!m.eu) return;
  const t = m.t.m(m.eu.id);
  const fora: string[] = [];
  for (const [k, ent] of Object.entries(m.doc(t) ?? {})) {
    const lida = lerChave(k);
    const la = lida && e.docs.get(lida.parte)?.doc[lida.chave];
    if (la && la[0] >= ent[0]) fora.push(k);
  }
  m.podar(t, fora);
}

/** Líder: o que as pessoas liberadas mudaram passa para o documento dos líderes (com a data de quem escreveu). */
function guardarMudancas(m: Motor, v: Visao) {
  const novas: Doc = {};
  for (const [k, c] of v.mult) if (c.pessoa !== null) novas[k] = c.e;
  if (Object.keys(novas).length) m.espelhar(m.t.lid, novas);
}

/** O que vai na cópia de uma parte. */
export function copiaDaParte(v: Visao, parte: Parte): Doc {
  const out: Doc = {};
  for (const [k, { e }] of v.mult) {
    if (parteDaChave(k) !== parte) continue;
    // o destino (fica ou vai) é da outra parte: não vaza por aqui
    out[k] = parte === "caminhada" && e[2] ? ([e[0], e[1], { ...(e[2] as object), destino: "" }] as Entrada) : e;
  }
  return out;
}

async function distribuir(m: Motor, e: Estado, parte: Parte, v: Visao) {
  const para: Record<string, string> = {};
  for (const [id, p] of v.pessoas) if (p.ativo && p.chave?.x && v.acesso(id).pode(parte, "ler")) para[id] = p.chave.x;
  const ids = Object.keys(para);
  let r = registro(m, parte);
  if (!r && !ids.length) return;
  const perdeu = r ? Object.entries(r.para).some(([id, x]) => para[id] !== x) : true;
  if (!r || perdeu) {
    const antigas = r ? [{ kid: r.kid, k: r.k }, ...r.antigas].slice(0, 8) : [];
    r = { kid: C.idAleatorio(6), k: b64u(C.aleatorio(32)), para, antigas };
    m.escrever(m.t.lid, { [`mk:${parte}`]: r });
  } else if (ids.some((id) => !r!.para[id])) m.escrever(m.t.lid, { [`mk:${parte}`]: { ...r, para } satisfies RegistroChave });
  if (!e.chaves.has(r.kid)) e.chaves.set(r.kid, await importarChave(r.k));
  e.atual.set(parte, r.kid);

  const w = valor<Embrulhos>(m.doc(m.t.mu(`${parte}-w`)), "w");
  if (w?.kid !== r.kid || Object.keys(w.p).length !== ids.length || ids.some((id) => w.p[id]?.x !== para[id].slice(0, 10))) {
    const par = await C.gerarParDh();
    const p: Embrulhos["p"] = {};
    for (const id of ids) {
      try {
        const canal = await chaveDoCanal(par.priv, v.pessoas.get(id)!.chave!, r.kid, parte, id);
        p[id] = { x: para[id].slice(0, 10), ...(await C.cifrar(canal, utf8(r.k), `chave|${parte}`)) };
      } catch {
        /* chave estranha: esta pessoa fica sem */
      }
    }
    m.escrever(m.t.mu(`${parte}-w`), { w: { kid: r.kid, epk: par.pub, p } satisfies Embrulhos });
  }

  const d = valor<Fechado>(m.doc(m.t.mu(parte)), "d");
  const antes = await abrirCopia(e, parte, d);
  const { doc, mudou } = mesclar(antes ?? {}, copiaDaParte(v, parte));
  if (mudou || !antes || d?.kid !== r.kid)
    m.escrever(m.t.mu(parte), { d: { kid: r.kid, ...(await C.cifrar(e.chaves.get(r.kid)!, utf8(JSON.stringify(doc)), `copia|${parte}`)) } satisfies Fechado });
}

// ------------------------------------------------------------------ o que as pessoas fizeram com acesso

/** Líder: o que as pessoas fizeram e vale agora vai para os documentos dos líderes, com o autor ("@<pessoa>"). */
function guardarDasPessoas(m: Motor, v: Visao) {
  const grupos = new Map<string, Doc>();
  for (const x of v.escritos()) {
    if (x.alvo === "org") {
      // responsáveis trocados por quem tem acesso: ficam na própria função
      if (!x.chave.startsWith("fx:")) continue;
      const fid = x.chave.slice(3);
      const f = v.funcoes.find((y) => y.id === fid);
      const doLider = valor<Funcao>(m.doc(m.t.org), `f:${fid}`);
      if (f && doLider && JSON.stringify(doLider.resp ?? []) !== JSON.stringify(f.resp)) m.escrever(m.t.org, { [`f:${fid}`]: { ...doLider, resp: f.resp } });
      continue;
    }
    const topico = x.alvo === "cal" ? m.t.cal : x.alvo === "bib" ? m.t.bib : x.alvo.startsWith("sem:") ? m.t.sem(x.alvo.slice(4)) : null;
    if (!topico) continue;
    const g = grupos.get(topico) ?? {};
    g[x.chave] = [x.e[0], `@${x.criador ?? ""}`, x.e[2]];
    grupos.set(topico, g);
  }
  for (const [t, g] of grupos) {
    try {
      m.espelhar(t, g);
    } catch {
      /* documento que este aparelho não escreve: fica para o próximo */
    }
  }
}

// ------------------------------------------------------------------ chave dos líderes para o Líder e o LT

const CARGOS_COM_CHAVE: ReadonlySet<string> = new Set(["lider", "lt"]);
interface EmbrulhoLider {
  epk: JsonWebKey;
  p: Record<string, C.Cifrado & { x: string }>;
}
const canalLider = async (priv: JsonWebKey, pub: JsonWebKey, id: string) =>
  C.canalCompartilhado(await C.importarDhPriv(priv), await C.importarDhPub(pub), utf8("lider"), `crm-lider|${id}`);

/** Líder: embrulha a chave dos líderes para cada Líder e LT (pela chave pessoal de cada um). */
async function entregarChaveDosLideres(m: Motor, v: Visao) {
  if (!m.lider) return;
  const para = new Map<string, JsonWebKey>();
  for (const [id, p] of v.pessoas) if (p.ativo && CARGOS_COM_CHAVE.has(p.cargo) && p.chave?.x) para.set(id, p.chave);
  const w = valor<EmbrulhoLider>(m.doc(m.t.mu("lider-w")), "w");
  const igual = w && Object.keys(w.p).length === para.size && [...para].every(([id, k]) => w.p[id]?.x === (k.x as string).slice(0, 10));
  if (igual || (!w && !para.size)) return;
  const par = await C.gerarParDh();
  const p: EmbrulhoLider["p"] = {};
  const segredo = utf8(JSON.stringify(m.lider));
  for (const [id, k] of para) {
    try {
      p[id] = { x: (k.x as string).slice(0, 10), ...(await C.cifrar(await canalLider(par.priv, k, id), segredo, `lider|${id}`)) };
    } catch {
      /* chave estranha: fica sem */
    }
  }
  m.escrever(m.t.mu("lider-w"), { w: { epk: par.pub, p } satisfies EmbrulhoLider });
}

/** Líder ou LT que abriu pelo link: recebe a chave dos líderes. Se deixar de ser Líder ou LT, sai do modo líder. */
async function receberChaveDosLideres(m: Motor, e: Estado, v: Visao) {
  const eu = m.eu;
  const p = eu ? v.pessoas.get(eu.id) : undefined;
  if (!eu || !p || !p.ativo || !CARGOS_COM_CHAVE.has(p.cargo)) return;
  const w = valor<EmbrulhoLider>(m.doc(m.t.mu("lider-w")), "w");
  const meu = w?.p?.[eu.id];
  if (!w || !meu || e.liderTentado === w) return;
  e.liderTentado = w;
  try {
    const s = JSON.parse(deUtf8(await C.decifrar(await canalLider(eu.priv, w.epk, eu.id), meu, `lider|${eu.id}`)));
    if (s?.sig?.d && s.dh?.d && typeof s.lk === "string") await m.receberLideranca(s);
  } catch {
    /* não é para este aparelho */
  }
}

/** Aparelho que virou líder pelo cargo: se o cargo deixou de ser Líder ou LT, sai do modo líder. */
export function conferirCargoDoLider(m: Motor, v: Visao): void {
  const p = m.eu ? v.pessoas.get(m.eu.id) : undefined;
  if (m.lider && m.liderPeloCargo && p && !(p.ativo && CARGOS_COM_CHAVE.has(p.cargo))) m.sairDoModoLider();
}
