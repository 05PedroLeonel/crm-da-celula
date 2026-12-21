// Cadastro pelo QR Code da célula.
//
// A pessoa abre o QR Code do líder, preenche nome, celular, e-mail e data de nascimento e já entra.
// O aparelho dela cria a chave dela e manda o cadastro cifrado só para os líderes (ECDH com a chave
// pública dos líderes): ninguém mais lê o e-mail, o celular ou a data de nascimento.
// O primeiro aparelho de líder que estiver com o site aberto aceita sozinho: põe a pessoa na célula
// e guarda o cadastro no documento dos líderes, para passar para o célula.in depois.
//
// Três casos:
// - novo: pessoa nova (visitante na primeira vez; membro se já era da célula mas não estava na lista);
// - reivindica: já estava na lista (cadastrada pelo líder) e entra pela primeira vez por este aparelho;
// - atualiza: já entrou antes (o aparelho tem a chave dela) e só manda os dados.
import { deUtf8, utf8 } from "./b64.ts";
import type { ChavePessoal } from "./celula.ts";
import * as C from "./crypto.ts";
import { valor } from "./doc.ts";
import { batismoValido, BATISMOS, batizado, caminhadaDe, grupoValido, hojeISO, lideraACelula, type Batismo, type Cargo, type Grupo, type Pessoa } from "./modelo.ts";
import type { Motor } from "./motor.ts";

export interface FormularioCadastro {
  /** nome completo */
  nome: string;
  /** como chamam a pessoa na célula (opcional) */
  apelido: string;
  celular: string;
  email: string;
  /** "AAAA-MM-DD" */
  nascimento: string;
  convidou: string;
  /** menino ou menina: quem cuida da presença e do planejamento */
  grupo: Grupo | "";
  /** batizado na Central, em outra igreja, ou ainda não */
  batismo: Batismo | "";
}

export type TipoCadastro = "novo" | "reivindica" | "atualiza";

interface CorpoCadastro extends FormularioCadastro {
  id: string;
  tipo: TipoCadastro;
  /** cargo pedido para quem é novo: visitante (primeira vez) ou membro */
  cargo: "visitante" | "membro";
  pub: JsonWebKey;
  t: number;
}

/** O que fica guardado para os líderes (documento só dos líderes). */
export interface CadastroGuardado extends FormularioCadastro {
  tipo: TipoCadastro;
  t: number;
  /** já foi passado para o célula.in */
  celulaIn: boolean;
}

interface EnvelopeCadastro {
  epk: JsonWebKey;
  iv: string;
  ct: string;
}

interface Conteudo {
  /** JSON do corpo (assinado como texto) */
  corpo: string;
  ass: string;
  /** chave privada nova (só no novo e no reivindica: os líderes guardam, como a de todo mundo) */
  priv?: JsonWebKey;
}

/** Pelo QR Code só dá para "ser" alguém da lista que entra pela senha da sala (membro ou visitante). */
export const CARGOS_DA_LISTA: ReadonlySet<Cargo> = new Set(["membro", "visitante"]);

// ------------------------------------------------------------------ validação

export const limparEspacos = (s: string) => s.replace(/\s+/g, " ").trim();
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
export const celularValido = (c: string) => {
  const d = c.replace(/\D/g, "");
  return d.length >= 10 && d.length <= 13;
};

export function nascimentoValido(d: string, hoje = hojeISO()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const ano = Number(d.slice(0, 4));
  return d <= hoje && ano >= Number(hoje.slice(0, 4)) - 110;
}

/** Idade em anos completos. */
export function idade(nascimento: string, hoje = hojeISO()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) return null;
  let anos = Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4));
  if (hoje.slice(5) < nascimento.slice(5)) anos--;
  return anos >= 0 && anos < 130 ? anos : null;
}

/** "2007-03-25" -> "25/03/2007" */
export const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

/** "(31) 99999-8888" a partir do que a pessoa digitou */
export function celularBonito(c: string): string {
  let d = c.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return c.trim();
}

/** O que falta no formulário (vazio = pode mandar). Para o líder, o batismo já vem marcado (todo líder é batizado). */
export function errosDoFormulario(f: FormularioCadastro, opcoes: { lider?: boolean } = {}): string[] {
  const e: string[] = [];
  if (limparEspacos(f.nome).length < 3) e.push("nome");
  if (!celularValido(f.celular)) e.push("celular");
  if (!emailValido(f.email)) e.push("email");
  if (!nascimentoValido(f.nascimento)) e.push("nascimento");
  if (!grupoValido(f.grupo)) e.push("grupo");
  if (!opcoes.lider && !batismoValido(f.batismo)) e.push("batismo");
  return e;
}

function normalizar(f: FormularioCadastro): FormularioCadastro {
  return {
    nome: limparEspacos(f.nome).slice(0, 80),
    apelido: limparEspacos(f.apelido).slice(0, 40),
    celular: celularBonito(f.celular).slice(0, 30),
    email: f.email.trim().toLowerCase().slice(0, 120),
    nascimento: f.nascimento.slice(0, 10),
    convidou: limparEspacos(f.convidou).slice(0, 80),
    grupo: grupoValido(f.grupo) ? f.grupo : "",
    batismo: batismoValido(f.batismo) ? f.batismo : "",
  };
}

// ------------------------------------------------------------------ envio (aparelho da pessoa)

async function cifrarParaLideres(dhLideres: JsonWebKey, topico: string, conteudo: Conteudo): Promise<EnvelopeCadastro> {
  const efemera = await C.gerarParDh();
  const chave = await C.canalCompartilhado(await C.importarDhPriv(efemera.priv), await C.importarDhPub(dhLideres), utf8(topico), "cadastro");
  const { iv, ct } = await C.cifrar(chave, utf8(JSON.stringify(conteudo)), topico);
  return { epk: C.pubCanonica(efemera.pub), iv, ct };
}

export interface PedidoCadastro {
  tipo: TipoCadastro;
  /** pessoa da lista (reivindica) */
  id?: string;
  /** primeira vez na célula (novo): entra como visitante */
  primeiraVez?: boolean;
}

/**
 * Manda o cadastro para os líderes. No novo e no reivindica, liga este aparelho à pessoa na hora
 * (ela já vê tudo; o que ela escrever passa a valer quando um líder abrir o site).
 */
export async function enviarCadastro(m: Motor, formulario: FormularioCadastro, pedido: PedidoCadastro): Promise<string> {
  const lideres = m.chavesPublicasLider();
  if (!lideres?.dh?.x) throw new Error("Ainda carregando a célula. Espere uns segundos e tente de novo.");
  const f = normalizar(formulario);
  let id: string;
  let eu: ChavePessoal;
  let priv: JsonWebKey | undefined;
  const pendente = m.meuCadastro();
  const naLista = (x: string) => !!valor(m.doc(m.t.org), `p:${x}`);
  if (pedido.tipo === "atualiza") {
    if (!m.eu || m.conviteValido() !== true) throw new Error("Este aparelho ainda não está ligado a ninguém da célula.");
    id = m.eu.id;
    eu = m.eu;
  } else {
    const alvo = pedido.tipo === "reivindica" && pedido.id ? pedido.id : null;
    // Corrigindo um cadastro que ainda não foi aceito: mesma pessoa, mesma chave (substitui o que foi mandado).
    const mesmo =
      !!pendente &&
      !!m.eu &&
      pendente.topico === m.t.cad(m.eu.id) &&
      m.conviteValido() !== true &&
      (alvo ? m.eu.id === alvo : !naLista(m.eu.id));
    if (mesmo && m.eu) {
      id = m.eu.id;
      eu = m.eu;
    } else {
      id = alvo ?? C.idAleatorio(6);
      const par = await C.gerarParAssinatura();
      eu = { id, priv: par.priv };
    }
    priv = eu.priv;
  }
  const corpo: CorpoCadastro = {
    ...f,
    id,
    tipo: pedido.tipo,
    cargo: pedido.primeiraVez ? "visitante" : "membro",
    pub: C.pubCanonica(eu.priv),
    t: Date.now(),
  };
  const texto = JSON.stringify(corpo);
  const ass = await C.assinar(await C.importarAssinaturaPriv(eu.priv), utf8(texto));
  const topico = m.t.cad(id);
  const env = await cifrarParaLideres(lideres.dh, topico, { corpo: texto, ass, ...(priv ? { priv } : {}) });
  // Se tinha outro cadastro esperando (outra pessoa da lista), ele sai dos relays.
  if (pendente && pendente.topico !== topico) m.publicarRetido(pendente.topico, "");
  if (pedido.tipo !== "atualiza" && (m.eu?.id !== eu.id || m.eu.priv.d !== eu.priv.d)) await m.definirPessoa(eu);
  m.definirMeuCadastro({ topico, env, nome: f.apelido || f.nome, t: corpo.t });
  return id;
}

// ------------------------------------------------------------------ recebimento (aparelho de líder)

interface CadastroAberto {
  corpo: CorpoCadastro;
  priv?: JsonWebKey;
}

export async function abrirCadastro(dhPriv: JsonWebKey, topico: string, env: unknown): Promise<CadastroAberto | null> {
  const e = env as Partial<EnvelopeCadastro> | null;
  if (!e || typeof e.iv !== "string" || typeof e.ct !== "string" || !e.epk?.x || !e.epk.y || e.ct.length > 60_000) return null;
  try {
    const chave = await C.canalCompartilhado(await C.importarDhPriv(dhPriv), await C.importarDhPub(e.epk), utf8(topico), "cadastro");
    const conteudo = JSON.parse(deUtf8(await C.decifrar(chave, { iv: e.iv, ct: e.ct }, topico))) as Partial<Conteudo>;
    if (typeof conteudo.corpo !== "string" || typeof conteudo.ass !== "string") return null;
    const c = JSON.parse(conteudo.corpo) as Partial<CorpoCadastro>;
    const id = topico.slice(topico.lastIndexOf("/") + 1);
    if (c.id !== id || !c.pub?.x || !c.pub.y || !["novo", "reivindica", "atualiza"].includes(c.tipo as string)) return null;
    // Assinado pela chave que vem junto: quem mandou tem a chave (e a privada bate com a pública).
    const ver = await C.importarAssinaturaPub(c.pub);
    if (!(await C.verificar(ver, conteudo.ass, utf8(conteudo.corpo)))) return null;
    let priv: JsonWebKey | undefined;
    if (conteudo.priv) {
      const p = conteudo.priv;
      if (!p.d || p.x !== c.pub.x || p.y !== c.pub.y) return null;
      priv = { kty: "EC", crv: "P-256", x: p.x, y: p.y, d: p.d };
    }
    const f = normalizar({
      nome: String(c.nome ?? ""),
      apelido: String(c.apelido ?? ""),
      celular: String(c.celular ?? ""),
      email: String(c.email ?? ""),
      nascimento: String(c.nascimento ?? ""),
      convidou: String(c.convidou ?? ""),
      grupo: grupoValido(c.grupo) ? c.grupo : "",
      batismo: batismoValido(c.batismo) ? c.batismo : "",
    });
    if (!f.nome) return null;
    return {
      corpo: {
        ...f,
        id,
        tipo: c.tipo as TipoCadastro,
        cargo: c.cargo === "visitante" ? "visitante" : "membro",
        pub: C.pubCanonica(c.pub),
        t: Math.min(Number(c.t) || Date.now(), Date.now()),
      },
      priv,
    };
  } catch {
    return null;
  }
}

/** "03-25" a partir de "2007-03-25" */
const anivDe = (nascimento: string) => (/^\d{4}-\d{2}-\d{2}$/.test(nascimento) ? nascimento.slice(5) : "");

function guardar(m: Motor, id: string, f: FormularioCadastro, tipo: TipoCadastro, t: number, priv?: JsonWebKey, celulaIn = false) {
  const antes = valor<CadastroGuardado>(m.doc(m.t.lid), `cad:${id}`);
  m.escrever(m.t.lid, {
    ...(priv ? { [`cv:${id}`]: priv } : {}),
    [`cad:${id}`]: {
      ...f,
      tipo: antes && antes.tipo !== "atualiza" ? antes.tipo : tipo,
      t,
      celulaIn: antes?.celulaIn ?? celulaIn,
    } satisfies CadastroGuardado,
  });
}

/**
 * O batismo que a pessoa contou vai para a caminhada dela (só líderes), sem desfazer o que o líder já marcou:
 * entra quando ainda não sabíamos, ou quando ela conta que já foi batizada.
 */
function guardarBatismo(m: Motor, id: string, batismo: Batismo | "") {
  if (!batismo) return;
  const atual = caminhadaDe(valor(m.doc(m.t.lid), `cam:${id}`));
  if (atual.batismo === batismo || (atual.batismo && !(atual.batismo === "nao" && batismo !== "nao"))) return;
  m.escrever(m.t.lid, { [`cam:${id}`]: { ...atual, batismo } });
}

/** Põe na célula (ou atualiza) quem mandou o cadastro. Devolve se aceitou. */
function aplicar(m: Motor, a: CadastroAberto): boolean {
  const { corpo: c, priv } = a;
  const org = m.doc(m.t.org);
  const existente = valor<Pessoa>(org, `p:${c.id}`);
  // O lado (menino/menina) que a pessoa escolheu vale se o líder ainda não tinha colocado.
  const grupo = existente && grupoValido(existente.grupo) ? existente.grupo : c.grupo;
  const dados = { whats: c.celular, aniv: anivDe(c.nascimento), ...(grupo ? { grupo } : {}) };
  if (existente) {
    const mesmaChave = existente.chave?.x === c.pub.x && existente.chave?.y === c.pub.y;
    if (mesmaChave) {
      m.escrever(m.t.org, { [`p:${c.id}`]: { ...existente, ...dados } satisfies Pessoa });
      guardar(m, c.id, c, c.tipo === "novo" ? "novo" : c.tipo, c.t, priv);
      guardarBatismo(m, c.id, c.batismo);
      return true;
    }
    // Já estava na lista: a pessoa entra com a chave nova (o link antigo dela para de valer).
    // Só membro e visitante (quem tem senha própria entra pela senha dela).
    if (c.tipo === "reivindica" && priv && CARGOS_DA_LISTA.has(existente.cargo)) {
      m.escrever(m.t.org, { [`p:${c.id}`]: { ...existente, ...dados, chave: c.pub, ativo: true } satisfies Pessoa });
      guardar(m, c.id, c, "reivindica", c.t, priv);
      guardarBatismo(m, c.id, c.batismo);
      return true;
    }
    return false;
  }
  if (!priv || c.tipo === "atualiza") return false;
  m.escrever(m.t.org, {
    [`p:${c.id}`]: {
      nome: c.apelido || c.nome,
      ...dados,
      cargo: c.cargo,
      chave: c.pub,
      discipulador: null,
      ativo: true,
      obs: c.convidou ? `Convidado(a) por ${c.convidou}` : "",
      criadoEm: c.t,
    } satisfies Pessoa,
  });
  guardar(m, c.id, c, "novo", c.t, priv);
  guardarBatismo(m, c.id, c.batismo);
  return true;
}

let aceitando = false;

/** Aparelho de líder: aceita os cadastros que chegaram. Devolve quem entrou (ou mandou os dados de novo). */
export async function aceitarCadastros(m: Motor): Promise<Array<{ nome: string; tipo: TipoCadastro }>> {
  if (aceitando || !m.lider || !m.doc(m.t.org)) return [];
  aceitando = true;
  const aceitos: Array<{ nome: string; tipo: TipoCadastro }> = [];
  try {
    for (const [topico, env] of m.cadastrosRecebidos()) {
      const lider = m.lider;
      if (!lider) break;
      const a = await abrirCadastro(lider.dh, topico, env);
      if (a && aplicar(m, a)) aceitos.push({ nome: a.corpo.apelido || a.corpo.nome, tipo: a.corpo.tipo });
      m.esquecerCadastroRecebido(topico);
    }
  } finally {
    aceitando = false;
  }
  return aceitos;
}

/** Aviso para o líder quando cadastros chegam. */
export function avisoDeCadastros(aceitos: Array<{ nome: string; tipo: TipoCadastro }>): string | null {
  if (!aceitos.length) return null;
  if (aceitos.length > 1) return `${aceitos.length} cadastros chegaram: ${aceitos.map((a) => a.nome).join(", ")}`;
  const { nome, tipo } = aceitos[0];
  if (tipo === "atualiza") return `${nome} mandou os dados de novo`;
  if (tipo === "reivindica") return `${nome} entrou pelo QR Code`;
  return `${nome} se cadastrou e entrou na célula`;
}

/**
 * O cadastro de quem usa um aparelho de líder (o próprio líder, ou o LT com a senha de líder): grava direto, sem
 * passar pelo QR Code. Fica no perfil (celular, aniversário, lado) e na lista de cadastros. Para quem lidera a
 * célula, o batismo já vem marcado na caminhada e o cadastro já conta como passado para o célula.in.
 */
export function salvarCadastroDoLider(m: Motor, id: string, formulario: FormularioCadastro): void {
  if (!m.lider) throw new Error("Só líderes");
  const p = valor<Pessoa>(m.doc(m.t.org), `p:${id}`);
  if (!p) throw new Error("Pessoa não encontrada.");
  const lider = lideraACelula(p);
  // O lado já definido (o do líder vem de quando criou a gestão) vale: o formulário só preenche se faltar.
  const grupo = grupoValido(p.grupo) ? p.grupo : formulario.grupo;
  const erros = errosDoFormulario({ ...formulario, grupo }, { lider });
  if (erros.length) throw new Error("Falta preencher: " + erros.join(", ") + ".");
  const f = normalizar(formulario);
  m.escrever(m.t.org, { [`p:${id}`]: { ...p, whats: f.celular, aniv: anivDe(f.nascimento), ...(grupo ? { grupo } : {}) } satisfies Pessoa });
  const batismo = lider && !batizado(f.batismo) ? "" : f.batismo;
  guardar(m, id, { ...f, grupo, batismo }, "atualiza", Date.now(), undefined, lider);
  if (!lider) guardarBatismo(m, id, f.batismo);
}

/** Líder cadastrando alguém pelo próprio aparelho (quem está sem celular na hora). */
export async function cadastrarAMao(m: Motor, formulario: FormularioCadastro, primeiraVez: boolean): Promise<string> {
  if (!m.lider) throw new Error("Só líderes");
  const f = normalizar(formulario);
  const id = C.idAleatorio(6);
  const par = await C.gerarParAssinatura();
  aplicar(m, {
    corpo: { ...f, id, tipo: "novo", cargo: primeiraVez ? "visitante" : "membro", pub: C.pubCanonica(par.pub), t: Date.now() },
    priv: par.priv,
  });
  return id;
}

// ------------------------------------------------------------------ lista para os líderes

export type CadastroDaLista = CadastroGuardado & { id: string };

/** Cadastros guardados para os líderes (mais novos primeiro). */
export function cadastrosGuardados(m: Motor): CadastroDaLista[] {
  const lid = m.doc(m.t.lid);
  const out: CadastroDaLista[] = [];
  if (!lid) return out;
  for (const k of Object.keys(lid)) {
    if (!k.startsWith("cad:")) continue;
    const v = lid[k][2] as CadastroGuardado | null;
    if (v && typeof v.nome === "string") out.push({ ...v, id: k.slice(4) });
  }
  return out.sort((a, b) => b.t - a.t);
}

export function cadastroDe(m: Motor, id: string): CadastroGuardado | null {
  return valor<CadastroGuardado>(m.doc(m.t.lid), `cad:${id}`) ?? null;
}

export function marcarNoCelulaIn(m: Motor, id: string, sim: boolean): void {
  if (!m.lider) throw new Error("Só líderes");
  const c = cadastroDe(m, id);
  if (c) m.escrever(m.t.lid, { [`cad:${id}`]: { ...c, celulaIn: sim } });
}

export function apagarCadastro(m: Motor, id: string): void {
  if (!m.lider) throw new Error("Só líderes");
  m.escrever(m.t.lid, { [`cad:${id}`]: null });
}

/** Texto para copiar e colar no célula.in. */
export function textoDoCadastro(c: FormularioCadastro): string {
  const anos = idade(c.nascimento);
  return [
    `Nome: ${c.nome}`,
    c.apelido && c.apelido !== c.nome ? `Como chamam: ${c.apelido}` : "",
    `Celular: ${c.celular}`,
    `E-mail: ${c.email}`,
    `Nascimento: ${dataBR(c.nascimento)}${anos !== null ? ` (${anos} anos)` : ""}`,
    c.batismo ? `Batizado(a): ${BATISMOS.find((b) => b.id === c.batismo)?.nome ?? ""}` : "",
    c.convidou ? `Convidado(a) por: ${c.convidou}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Endereço do QR Code: abre a célula direto no cadastro. */
export function linkDeCadastro(m: Motor, base: string): string {
  return `${base}#c=${m.celula.token}&cad=1`;
}
