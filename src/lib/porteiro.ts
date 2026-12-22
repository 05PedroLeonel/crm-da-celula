// Senhas de líder do site: liberam o "Criar a gestão" da página inicial (só líderes com senha criam).
// Ficam em public/lideres.json como cofres cifrados, sem chave nenhuma dentro: cada cofre só prova que a
// pessoa sabe a senha. As senhas nunca ficam no código.
// - Senha pessoal (uma por líder): cria a gestão de uma célula, para valer.
// - Senha geral (líder central): cria uma gestão temporária, que dura 3 dias, para testar.
// A senha que liberou não entra em gestão nenhuma: cada gestão tem as senhas dela.
// Todos os cofres usam o mesmo sal, então a senha é derivada uma vez só (rápido mesmo com muitos líderes).
// Sem servidor, isto é uma trava do site: barra o uso normal, não alguém que monte as mensagens à mão.
import { b64u, deB64u, deUtf8, juntar, utf8, type Bytes } from "./b64.ts";
import { normalizarSenha } from "./celula.ts";
import * as C from "./crypto.ts";

export type TipoSenhaLider = "pessoal" | "geral";

export interface ArquivoLideres {
  formato: "lideres-1";
  sal: string;
  it: number;
  cofres: C.Cifrado[];
}

export const ITERACOES_LIDERES = 600_000;
/** Gestões criadas com a senha geral duram 3 dias. */
export const DURACAO_TEMPORARIA = 3 * 24 * 60 * 60 * 1000;
const AAD = "lider-do-site";

async function chaveDaSenha(senha: string, sal: Bytes, it: number): Promise<CryptoKey> {
  return C.pbkdf2Aes(normalizarSenha(senha), await C.sha256(juntar(utf8("lideres|"), sal)), it);
}

/** Monta o arquivo com um cofre por senha (a ordem é embaralhada). */
export async function fecharLideres(
  senhas: Array<{ senha: string; tipo: TipoSenhaLider }>,
  it = ITERACOES_LIDERES,
): Promise<ArquivoLideres> {
  const sal = C.aleatorio(16);
  const cofres: C.Cifrado[] = [];
  for (const s of senhas) {
    if (!normalizarSenha(s.senha)) continue;
    const chave = await chaveDaSenha(s.senha, sal, it);
    cofres.push(await C.cifrar(chave, utf8(JSON.stringify({ tipo: s.tipo })), AAD));
  }
  for (let i = cofres.length - 1; i > 0; i--) {
    const j = C.aleatorio(1)[0] % (i + 1);
    [cofres[i], cofres[j]] = [cofres[j], cofres[i]];
  }
  return { formato: "lideres-1", sal: b64u(sal), it, cofres };
}

/**
 * Acrescenta senhas a um arquivo que já existe, com o mesmo sal e as mesmas iterações: os cofres que já estão lá
 * continuam iguais (não precisa das outras senhas). Senha que já vale fica de fora. O cofre novo entra numa
 * posição sorteada.
 */
export async function acrescentarLideres(
  arquivo: ArquivoLideres,
  senhas: Array<{ senha: string; tipo: TipoSenhaLider }>,
): Promise<{ arquivo: ArquivoLideres; novas: number }> {
  const sal = deB64u(arquivo.sal);
  const cofres = [...arquivo.cofres];
  let novas = 0;
  for (const s of senhas) {
    if (!normalizarSenha(s.senha)) continue;
    if (await conferirSenhaLider({ ...arquivo, cofres }, s.senha)) continue;
    const chave = await chaveDaSenha(s.senha, sal, arquivo.it);
    const cofre = await C.cifrar(chave, utf8(JSON.stringify({ tipo: s.tipo })), AAD);
    cofres.splice(C.aleatorio(1)[0] % (cofres.length + 1), 0, cofre);
    novas++;
  }
  return { arquivo: { ...arquivo, cofres }, novas };
}

export function arquivoLideresValido(x: unknown): x is ArquivoLideres {
  const a = x as ArquivoLideres;
  return (
    !!a &&
    a.formato === "lideres-1" &&
    typeof a.sal === "string" &&
    typeof a.it === "number" &&
    a.it >= 100_000 &&
    a.it <= 5_000_000 &&
    Array.isArray(a.cofres) &&
    a.cofres.every((c) => !!c && typeof c.iv === "string" && typeof c.ct === "string")
  );
}

/** Qual é o tipo desta senha de líder (ou null, se não é senha de líder). Não grava nada. */
export async function conferirSenhaLider(arquivo: ArquivoLideres, senha: string): Promise<TipoSenhaLider | null> {
  if (!normalizarSenha(senha)) return null;
  const chave = await chaveDaSenha(senha, deB64u(arquivo.sal), arquivo.it);
  for (const cofre of arquivo.cofres) {
    try {
      const v = JSON.parse(deUtf8(await C.decifrar(chave, cofre, AAD))) as { tipo?: unknown };
      if (v.tipo === "pessoal" || v.tipo === "geral") return v.tipo;
    } catch {
      /* outra senha */
    }
  }
  return null;
}

/** Baixa o arquivo das senhas de líder publicado com o site (nos testes de tela, outro arquivo: ver e2e/). */
export async function carregarLideres(base: string, nome = "lideres.json"): Promise<ArquivoLideres | null> {
  try {
    const r = await fetch(new URL(nome, base), { cache: "no-cache" });
    if (!r.ok) return null;
    const x: unknown = await r.json();
    return arquivoLideresValido(x) ? x : null;
  } catch {
    return null;
  }
}
