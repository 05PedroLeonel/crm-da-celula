// Mensagens do WhatsApp. O site só monta o texto e abre o WhatsApp por link (wa.me):
// quem aperta "enviar" é sempre uma pessoa. Sem API, sem bot, sem custo e sem risco de banimento.
import {
  diaDaSemana,
  dataCurta,
  dataLonga,
  horaCurta,
  primeiroNome,
  quemNaSemana,
  funcaoPreenchida,
  momentoIncompleto,
  juntarNomes,
  type SemanaVista,
  type Visao,
} from "./modelo.ts";

const A_DEFINIR = "a definir";

/** "Organização da Célula Sexta (18/12)" + momentos + funções, no formato que a célula já usa. */
export function mensagemDoGrupo(v: Visao, s: SemanaVista): string {
  const l: string[] = [];
  l.push(`Organização da Célula ${diaDaSemana(s.cab.data)} (${dataCurta(s.cab.data)})`);
  l.push(`🕗 Início: ${horaCurta(s.cab.inicio)}`);
  l.push(`🕙 Término previsto: ${horaCurta(s.cab.fim)}`);
  if (s.cab.local.trim()) l.push(`📍 Local: ${s.cab.local.trim()}`);
  if (s.momentos.length) {
    l.push("", "📌 Momentos da noite:");
    for (const m of s.momentos) {
      l.push("", `${m.ini} – ${m.fim} | ${m.nome}`);
      for (const linha of m.linhas) l.push(`${linha.rotulo}: ${linha.valor.trim() || A_DEFINIR}`);
    }
  }
  if (v.funcoes.length) {
    l.push("", "", "📋 Funções");
    for (const f of v.funcoes) {
      const quem = quemNaSemana(v, s, f.id);
      const det = s.funcoes.get(f.id)?.detalhes?.trim();
      l.push(`${f.nome}: ${quem || A_DEFINIR}${det ? ` (${det})` : ""}`);
    }
  }
  if (s.cab.obs.trim()) l.push("", `📝 ${s.cab.obs.trim()}`);
  return l.join("\n");
}

/** "na sexta (25/12)", "no sábado (26/12)" */
function naData(iso: string): string {
  const dia = diaDaSemana(iso).toLowerCase();
  return `${dia === "sábado" || dia === "domingo" ? "no" : "na"} ${dia} (${dataCurta(iso)})`;
}

const PORQUE: Record<string, string> = {
  natal: " por causa do Natal. Feliz Natal! 🎄",
  "ano novo": " por causa do Ano Novo. Feliz Ano Novo! 🎆",
  feriado: " por causa do feriado.",
  "evento da igreja": " por causa do evento da igreja.",
};

/** Aviso para o grupo: nesta semana não vai ter célula (e quando é a próxima). */
export function mensagemSemCelula(s: SemanaVista, proxima: { data: string; inicio: string; local: string } | null): string {
  const motivo = s.semCelula?.motivo.trim() ?? "";
  const porque = motivo ? (PORQUE[motivo.toLowerCase()] ?? ` (${motivo}).`) : ".";
  const l = [`Pessoal, ${naData(s.cab.data)} não vai ter célula${porque}`];
  if (proxima)
    l.push("", `A próxima célula é ${naData(proxima.data)}, às ${horaCurta(proxima.inicio)}${proxima.local.trim() ? `, em ${proxima.local.trim()}` : ""}.`);
  return l.join("\n");
}

/** O que ainda falta na semana: funções sem ninguém e momentos com linha vazia. */
export function pendencias(v: Visao, s: SemanaVista): Array<{ tipo: "funcao" | "momento"; id: string; nome: string }> {
  const out: Array<{ tipo: "funcao" | "momento"; id: string; nome: string }> = [];
  for (const f of v.funcoes) if (!funcaoPreenchida(s, f.id)) out.push({ tipo: "funcao", id: f.id, nome: f.nome });
  for (const m of s.momentos) if (momentoIncompleto(m)) out.push({ tipo: "momento", id: m.id, nome: m.nome });
  return out;
}

/**
 * Quem cobrar: responsáveis das funções que ainda não foram preenchidas (e dos momentos ligados a elas).
 * Uma entrada por pessoa, com todas as funções dela que faltam.
 */
export function aCobrar(v: Visao, s: SemanaVista): Array<{ pessoa: string; funcoes: string[] }> {
  const falta = new Set<string>();
  for (const f of v.funcoes) if (!funcaoPreenchida(s, f.id)) falta.add(f.id);
  for (const m of s.momentos) if (m.funcao && momentoIncompleto(m)) falta.add(m.funcao);
  const porPessoa = new Map<string, string[]>();
  for (const f of v.funcoes) {
    if (!falta.has(f.id)) continue;
    for (const p of f.resp) {
      if (!v.pessoas.get(p)?.ativo) continue;
      porPessoa.set(p, [...(porPessoa.get(p) ?? []), f.id]);
    }
  }
  return [...porPessoa.entries()]
    .map(([pessoa, funcoes]) => ({ pessoa, funcoes }))
    .sort((a, b) => (v.pessoas.get(a.pessoa)?.nome ?? "").localeCompare(v.pessoas.get(b.pessoa)?.nome ?? ""));
}

export function mensagemDeCobranca(v: Visao, s: SemanaVista, pessoa: string, funcoes: string[], link: string): string {
  const nome = primeiroNome(v.pessoas.get(pessoa)?.nome ?? "");
  const nomes = juntarNomes(funcoes.map((fid) => v.funcoes.find((f) => f.id === fid)?.nome ?? fid));
  return [
    `Oi, ${nome}! Organização da célula de ${dataLonga(s.cab.data).toLowerCase()}.`,
    `Você está em: ${nomes}. Preenche aqui quem vai ficar com isso essa semana:`,
    link,
  ].join("\n");
}

export function mensagemDeConvite(v: Visao, pessoa: string, link: string): string {
  const nome = primeiroNome(v.pessoas.get(pessoa)?.nome ?? "");
  return [
    `Oi, ${nome}! Esse é o seu link do site da ${v.nome}.`,
    "Por ele você vê a organização da semana, a agenda e as palavras, e preenche a sua função.",
    "É só seu: não repassa pra ninguém.",
    link,
  ].join("\n");
}

export function mensagemDeAniversario(nome: string): string {
  return `Feliz aniversário, ${primeiroNome(nome)}! 🎉 A célula toda está celebrando a sua vida hoje. Deus te abençoe muito!`;
}

/** Só os dígitos, com 55 na frente quando o número é brasileiro sem DDI (10 ou 11 dígitos). */
export function numeroWhats(numero: string): string | null {
  const d = numero.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if (d.length >= 12 && d.length <= 15) return d;
  return null;
}

/** Abre a conversa com a pessoa, já com o texto. */
export function linkWhats(numero: string, texto: string): string | null {
  const n = numeroWhats(numero);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : null;
}

/** Abre o WhatsApp para escolher a conversa (o grupo), já com o texto. */
export function linkCompartilhar(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
