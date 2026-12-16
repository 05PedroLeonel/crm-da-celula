// A célula: link, chaves dos líderes e os "cofres" que as senhas de líder abrem.
//
// Link: .../#c=<chave da célula (32 bytes)>.<impressão da chave de assinatura dos líderes (16 bytes)>
// - a chave da célula cifra o que todos da célula leem (pessoas, funções, semanas, agenda...);
// - a impressão fixa quem são os líderes: ninguém se passa por líder trocando a configuração;
// - cada senha de líder abre um cofre (PBKDF2 + AES-GCM) com as chaves privadas dos líderes.
//   A senha nunca fica no código nem trafega: só quem a digita abre o cofre.
import { b64u, deB64u, deUtf8, hex, juntar, utf8, type Bytes } from "./b64.ts";
import * as C from "./crypto.ts";
import { valor, type Doc } from "./doc.ts";

export const NS = "crm-celula/v1";

export interface Celula {
  token: string;
  chave: Bytes;
  fp: Bytes;
  id: string;
  base: string;
}

export async function abrirToken(token: string): Promise<Celula> {
  const m = /^([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{22})$/.exec(token.trim());
  if (!m) throw new Error("Link da célula inválido");
  const chave = deB64u(m[1]);
  const fp = deB64u(m[2]);
  const id = hex(await C.sha256(utf8(`${NS}|celula|${m[1]}`))).slice(0, 24);
  return { token: `${m[1]}.${m[2]}`, chave, fp, id, base: `${NS}/${id}` };
}

export function tokenDoEndereco(hash: string): string | null {
  const m = /[#&]c=([A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{22})/.exec(hash);
  return m ? m[1] : null;
}

export function chaveDaCelula(celula: Celula): Promise<CryptoKey> {
  return C.hkdfAes(celula.chave, utf8(celula.id), "celula");
}

export interface ChavesPublicasLider {
  sig: JsonWebKey;
  dh: JsonWebKey;
}
export interface SegredosLider {
  sig: JsonWebKey;
  dh: JsonWebKey;
  /** chave simétrica só dos líderes (presença, liderança, convites) */
  lk: string;
}
export interface Cofre {
  sal: string;
  iv: string;
  ct: string;
  it: number;
  n?: 1;
}

/** Senha "do jeito que a pessoa digita no celular": sem espaços, sem acentos e minúscula. */
export function normalizarSenha(senha: string): string {
  return senha
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

export const ITERACOES_COFRE = 600_000;

async function chaveDoCofre(celula: Celula, senha: string, sal: Bytes, it: number) {
  const salFinal = await C.sha256(juntar(utf8("cofre|"), celula.chave, sal));
  return C.pbkdf2Aes(senha, salFinal, it);
}

export async function fecharCofre(
  celula: Celula,
  segredos: SegredosLider,
  senha: string,
  iteracoes = ITERACOES_COFRE,
): Promise<Cofre> {
  const sal = C.aleatorio(16);
  const chave = await chaveDoCofre(celula, normalizarSenha(senha), sal, iteracoes);
  const { iv, ct } = await C.cifrar(chave, utf8(JSON.stringify(segredos)), "cofre-lider");
  return { sal: b64u(sal), iv, ct, it: iteracoes, n: 1 };
}

export async function abrirCofre(
  celula: Celula,
  cofre: Cofre,
  senha: string,
  publicas: ChavesPublicasLider,
): Promise<SegredosLider | null> {
  if (!cofre || typeof cofre.it !== "number" || cofre.it < 1_000 || cofre.it > 5_000_000) return null;
  try {
    const chave = await chaveDoCofre(celula, normalizarSenha(senha), deB64u(cofre.sal), cofre.it);
    const s = JSON.parse(deUtf8(await C.decifrar(chave, cofre, "cofre-lider"))) as SegredosLider;
    if (!s?.sig?.d || !s.dh?.d || typeof s.lk !== "string") return null;
    if (s.sig.x !== publicas.sig.x || s.sig.y !== publicas.sig.y) return null;
    return s;
  } catch {
    return null;
  }
}

const cofreValido = (c: unknown): c is Cofre =>
  !!c &&
  typeof c === "object" &&
  typeof (c as Cofre).sal === "string" &&
  typeof (c as Cofre).iv === "string" &&
  typeof (c as Cofre).ct === "string" &&
  typeof (c as Cofre).it === "number";

export function cofresDe(cfg: Doc | undefined): Cofre[] {
  const lista = valor<unknown>(cfg, "vaults");
  return Array.isArray(lista) ? lista.filter(cofreValido) : [];
}

export async function abrirAlgumCofre(
  celula: Celula,
  cofres: Cofre[],
  senha: string,
  publicas: ChavesPublicasLider,
): Promise<{ segredos: SegredosLider; indice: number } | null> {
  const r = await Promise.all(cofres.map((c) => abrirCofre(celula, c, senha, publicas)));
  const indice = r.findIndex((s) => !!s);
  return indice >= 0 ? { segredos: r[indice] as SegredosLider, indice } : null;
}

/** Chave só dos líderes (doc "lid"). */
export function chaveDosLideres(celula: Celula, segredos: SegredosLider): Promise<CryptoKey> {
  return C.hkdfAes(deB64u(segredos.lk), utf8(celula.id), "lideres");
}

export interface NovaCelula {
  celula: Celula;
  segredos: SegredosLider;
  publicas: ChavesPublicasLider;
}

/** Gera as chaves de uma célula nova (os documentos iniciais são montados por quem chama). */
export async function novaCelula(): Promise<NovaCelula> {
  const chave = C.aleatorio(32);
  const sig = await C.gerarParAssinatura();
  const dh = await C.gerarParDh();
  const fp = (await C.impressaoDigital(sig.pub)).slice(0, 16);
  const celula = await abrirToken(`${b64u(chave)}.${b64u(fp)}`);
  return {
    celula,
    segredos: { sig: sig.priv, dh: dh.priv, lk: b64u(C.aleatorio(32)) },
    publicas: { sig: sig.pub, dh: dh.pub },
  };
}

// ------------------------------------------------------------------ chave pessoal (convite)

/** Chave de assinatura de uma pessoa: vai no link de convite dela ("&eu=<id>.<x>.<y>.<d>"). */
export interface ChavePessoal {
  id: string;
  priv: JsonWebKey;
}

export function linkPessoal(id: string, priv: JsonWebKey): string {
  return `${id}.${priv.x}.${priv.y}.${priv.d}`;
}

export function chavePessoalDoEndereco(hash: string): ChavePessoal | null {
  const m = /[#&]eu=([A-Za-z0-9_-]{6,40})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})/.exec(hash);
  if (!m) return null;
  return { id: m[1], priv: { kty: "EC", crv: "P-256", x: m[2], y: m[3], d: m[4] } };
}
