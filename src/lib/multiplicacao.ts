// As 5 submetas da multiplicação (anfitrião, presença de Deus, líder em treinamento, membros novos e data),
// calculadas com o que a célula já preenche no site: pessoas e cargos, presença de cada semana, a caminhada de
// cada um (etapa, batismo e cursos), o potencial marcado na Liderança e o planejamento da multiplicação.
//
// Meninos e meninas: a presença e o planejamento de cada pessoa são do lado dela. Quem altera é a liderança
// daquele lado (Líder ou LT com o mesmo grupo); a do outro lado vê, mas não altera. Data e anfitrião são da
// célula toda. Pessoa ainda sem lado (ou célula que não separa): qualquer líder altera.
import {
  batizado,
  dataDeISO,
  ETAPAS,
  grupoValido,
  GRUPOS,
  hojeISO,
  juntarNomes,
  primeiroNome,
  somarDias,
  type Deus,
  type Etapa,
  type Grupo,
  type Lado,
  type Pessoa,
  type Presenca,
  type Visao,
} from "./modelo.ts";

/** O que a tela mostra: um lado, ou a célula toda ("celula", juntando meninos e meninas). */
export type Filtro = Lado | "celula";

export type StatusSubmeta = "pronta" | "andando" | "falta";
export type SubmetaId = "anfitriao" | "deus" | "lt" | "membros" | "data";

export interface Submeta {
  id: SubmetaId;
  nome: string;
  status: StatusSubmeta;
  /** o que falta, ou como está (uma linha) */
  texto: string;
  /** vale para a célula toda (não muda com o lado) */
  geral: boolean;
}

// ------------------------------------------------------------------ lados

/** Lado de uma pessoa: o grupo dela (quando a célula separa) ou "todos". */
export function ladoDe(v: Visao, id: string): Lado {
  if (!v.separarGrupos) return "todos";
  const g = v.pessoas.get(id)?.grupo;
  return grupoValido(g) ? g : "todos";
}

/** O lado de quem está no aparelho (null = ainda sem lado). */
export const grupoDaPessoa = (p?: Pessoa | null): Grupo | null => (p && grupoValido(p.grupo) ? p.grupo : null);

/** Os lados com que a célula trabalha: meninos e meninas, ou um só. */
export const ladosDaCelula = (v: Visao): Lado[] => (v.separarGrupos ? ["meninos", "meninas"] : ["todos"]);

/** Filtro de quando a tela abre: o lado de quem está no aparelho (ou a célula toda). */
export function filtroInicial(v: Visao, meu: Grupo | null): Filtro {
  if (!v.separarGrupos) return "todos";
  return meu ?? "celula";
}

/** Pessoas ativas do filtro (na "célula toda", todo mundo). */
export function pessoasDo(v: Visao, filtro: Filtro): string[] {
  const out: string[] = [];
  for (const [id, p] of v.pessoas) {
    if (!p.ativo) continue;
    if (filtro === "celula" || !v.separarGrupos || ladoDe(v, id) === filtro) out.push(id);
  }
  return out.sort((a, b) => (v.pessoas.get(a)?.nome ?? "").localeCompare(v.pessoas.get(b)?.nome ?? ""));
}

/** Quem conta para a meta de pessoas: todo mundo menos os líderes. */
export const contaNaMeta = (v: Visao, id: string) => v.pessoas.get(id)?.cargo !== "lider";

/** Quem cuida de um lado (para os textos do cadeado). */
export function liderancaDo(lado: Lado): string {
  return GRUPOS.find((g) => g.id === lado)?.lideranca ?? "qualquer líder";
}

/** Aparelho de líder pode alterar a presença e o planejamento deste lado? */
export function podeNoLado(v: Visao, lider: boolean, meu: Grupo | null, lado: Lado): boolean {
  if (!lider) return false;
  if (!v.separarGrupos || lado === "todos") return true;
  return meu === lado;
}

// ------------------------------------------------------------------ presença

/** A presença desta semana foi marcada para o lado? (a lista antiga vale para todos; quem está sem lado, qualquer lado) */
export function marcadaNoLado(pr: Presenca, lado: Lado): boolean {
  if (pr.antiga || pr.lados[lado].marcada) return true;
  return lado === "todos" && (pr.lados.meninos.marcada || pr.lados.meninas.marcada);
}

/** Semanas que já aconteceram (hoje incluído), da mais nova para a mais velha. */
export function semanasPassadas(v: Visao, hoje = hojeISO()) {
  return v.semanas.filter((s) => s.data <= hoje);
}

export interface Frequencia {
  veio: number;
  de: number;
  /** da mais velha para a mais nova */
  semanas: Array<{ id: string; data: string; veio: boolean }>;
}

const cacheFreq = new WeakMap<Visao, Map<string, Frequencia>>();

/** Das últimas n células com presença marcada no lado da pessoa (depois que ela chegou), em quantas ela veio. */
export function frequencia(v: Visao, id: string, n = 8, hoje = hojeISO()): Frequencia {
  let cache = cacheFreq.get(v);
  if (!cache) cacheFreq.set(v, (cache = new Map()));
  const chave = `${id}|${n}|${hoje}`;
  const pronta = cache.get(chave);
  if (pronta) return pronta;
  const p = v.pessoas.get(id);
  const lado = ladoDe(v, id);
  const chegou = p?.criadoEm ? hojeISO(new Date(p.criadoEm)) : "";
  const semanas: Frequencia["semanas"] = [];
  for (const s of semanasPassadas(v, hoje)) {
    if (semanas.length >= n) break;
    if (chegou && s.data < somarDias(chegou, -6)) break;
    const pr = v.presenca(s.id);
    if (!marcadaNoLado(pr, lado)) continue;
    semanas.push({ id: s.id, data: s.data, veio: pr.presentes.includes(id) });
  }
  semanas.reverse();
  const f = { veio: semanas.filter((s) => s.veio).length, de: semanas.length, semanas };
  cache.set(chave, f);
  return f;
}

// ------------------------------------------------------------------ etapa de cada pessoa

export interface EtapaVista {
  etapa: Etapa;
  /** o líder ainda não confirmou: é a que o site sugere */
  sugerida: boolean;
  /** por que o site sugeriu */
  motivo: string;
}

/**
 * A etapa confirmada pelo líder ou, se ainda não tem, a que o site sugere pelo que já sabe:
 * cargo, batismo, cursos, se serve numa função, se tem potencial marcado e a frequência.
 */
export function etapaDe(v: Visao, id: string, hoje = hojeISO()): EtapaVista {
  const c = v.caminhada(id);
  if (c.etapa) return { etapa: c.etapa, sugerida: false, motivo: "" };
  const p = v.pessoas.get(id);
  const sug = (etapa: Etapa, motivo: string): EtapaVista => ({ etapa, sugerida: true, motivo });
  if (!p) return sug("ganhar", "");
  if (p.cargo === "lider") return sug("enviar", "É líder");
  if (p.cargo === "lt") return sug("enviar", "É líder em treinamento");
  const feito = (k: keyof typeof c.cursos) => c.cursos[k] === "feito";
  const potencial = v.avaliacao(id).potencial;
  if (potencial && feito("mova2")) return sug("enviar", `${potencial === "lt" ? "Futuro LT" : "Futuro anfitrião"} com o Mova 2`);
  if (p.cargo === "visitante") return sug("ganhar", "Ainda é visitante");
  const funcoes = v.funcoes.filter((f) => f.resp.includes(id)).map((f) => f.nome);
  if (funcoes.length) return sug("servir", `Serve em ${juntarNomes(funcoes)}`);
  if (batizado(c.batismo) && feito("mova1")) return sug("servir", "Batizado e com o Mova 1");
  const fr = frequencia(v, id, 4, hoje);
  if (!batizado(c.batismo) && !feito("gc") && !feito("encontro") && fr.de >= 2 && fr.veio <= 1)
    return sug("ganhar", `Ainda chegando: veio ${fr.veio} das últimas ${fr.de}`);
  if (!batizado(c.batismo)) return sug("consolidar", c.batismo === "nao" ? "No caminho do batismo" : "Membro da célula");
  return sug("consolidar", "Batizado, firmando na célula");
}

/** Quantos em cada etapa (sem contar os líderes). */
export function contarEtapas(v: Visao, ids: string[], hoje = hojeISO()): Record<Etapa, string[]> {
  const out = Object.fromEntries(ETAPAS.map((e) => [e.id, [] as string[]])) as Record<Etapa, string[]>;
  for (const id of ids) if (contaNaMeta(v, id)) out[etapaDe(v, id, hoje).etapa].push(id);
  return out;
}

// ------------------------------------------------------------------ submetas

/** Presença de Deus numa semana, juntando os lados do filtro ("" = ninguém respondeu). */
export function deusNaSemana(v: Visao, sid: string, filtro: Filtro): Deus | "" {
  const lados: Lado[] = filtro === "celula" ? ["meninos", "meninas"] : [filtro];
  const pr = v.presenca(sid);
  const r = lados.map((l) => pr.lados[l].deus).filter((d): d is Deus => !!d);
  if (!r.length) return "";
  if (r.every((d) => d === "sim")) return "sim";
  if (r.every((d) => d === "nao")) return "nao";
  return "parcial";
}

function nomeCurto(v: Visao, id: string) {
  return primeiroNome(v.pessoas.get(id)?.nome ?? "");
}

const mesAno = (iso: string) => dataDeISO(iso).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

/** LTs e futuros LTs de um lado. */
export function ltsDo(v: Visao, lado: Lado) {
  const ids = pessoasDo(v, lado);
  return {
    lts: ids.filter((id) => v.pessoas.get(id)?.cargo === "lt"),
    futuros: ids.filter((id) => v.pessoas.get(id)?.cargo !== "lt" && v.avaliacao(id).potencial === "lt"),
  };
}

/** Meta de pessoas do filtro (na célula toda, a soma dos lados). */
export function metaDo(v: Visao, filtro: Filtro): number {
  const m = v.multiplicacao.metas;
  if (filtro === "celula") return m.meninos + m.meninas;
  return m[filtro];
}

/** Quem chegou nos últimos 3 meses (sem os líderes). */
export function novosDo(v: Visao, filtro: Filtro, hoje = hojeISO()): string[] {
  const desde = dataDeISO(somarDias(hoje, -91)).getTime();
  return pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id) && (v.pessoas.get(id)?.criadoEm ?? 0) >= desde);
}

export function submetas(v: Visao, filtro: Filtro, hoje = hojeISO()): Submeta[] {
  const mult = v.multiplicacao;
  const ids = pessoasDo(v, filtro);
  const naMeta = ids.filter((id) => contaNaMeta(v, id));
  const out: Submeta[] = [];

  // 1) anfitrião (um para a célula toda)
  {
    const a = mult.anfitriao;
    const nome = a.pessoa ? (v.pessoas.get(a.pessoa)?.nome ?? a.nome) : a.nome;
    const possiveis = [...v.pessoas.entries()].filter(([id, p]) => p.ativo && v.avaliacao(id).potencial === "anfitriao").map(([id]) => nomeCurto(v, id));
    let s: Submeta;
    if (nome && a.status === "confirmado") s = { id: "anfitriao", nome: "Anfitrião", status: "pronta", texto: `${nome} · confirmado`, geral: true };
    else if (nome) s = { id: "anfitriao", nome: "Anfitrião", status: "andando", texto: `${nome} · ${a.status === "conversando" ? "conversando" : "falta confirmar"}`, geral: true };
    else if (possiveis.length)
      s = { id: "anfitriao", nome: "Anfitrião", status: "andando", texto: `Possíveis: ${juntarNomes(possiveis)}. Escolha e confirme`, geral: true };
    else s = { id: "anfitriao", nome: "Anfitrião", status: "falta", texto: "Ninguém escolhido. Marque quem pode abrir a casa", geral: true };
    out.push(s);
  }

  // 2) presença de Deus: das últimas 4 células respondidas, pelo menos 3 nítidas
  {
    const respostas = semanasPassadas(v, hoje)
      .map((s) => deusNaSemana(v, s.id, filtro))
      .filter((d): d is Deus => !!d)
      .slice(0, 4);
    const sim = respostas.filter((d) => d === "sim").length;
    const s: Submeta = respostas.length
      ? {
          id: "deus",
          nome: "Presença de Deus",
          status: respostas.length >= 3 && sim >= 3 ? "pronta" : "andando",
          texto:
            respostas.length === 1
              ? `${{ sim: "Nítida", parcial: "Em parte", nao: "Não foi nítida" }[respostas[0]]} na última célula (responda as próximas)`
              : `Nítida em ${sim} das últimas ${respostas.length} células`,
          geral: false,
        }
      : { id: "deus", nome: "Presença de Deus", status: "falta", texto: "Responda depois de cada célula, na presença", geral: false };
    out.push(s);
  }

  // 3) líder em treinamento: cada lado forma o seu
  {
    const lados = (filtro === "celula" ? (["meninos", "meninas"] as Lado[]) : [filtro]).filter((l) => filtro !== "celula" || pessoasDo(v, l).length > 0);
    const porLado = lados.map((l) => ({ l, ...ltsDo(v, l) }));
    const nomes = (xs: string[]) => juntarNomes(xs.map((id) => nomeCurto(v, id)));
    const linha = (x: (typeof porLado)[number]) =>
      x.lts.length ? `LT: ${nomes(x.lts)}` : x.futuros.length ? `Futuro LT: ${nomes(x.futuros)}` : "falta o LT";
    const status: StatusSubmeta =
      porLado.length && porLado.every((x) => x.lts.length)
        ? "pronta"
        : porLado.some((x) => x.lts.length || x.futuros.length)
          ? "andando"
          : "falta";
    const texto = !porLado.length
      ? "Ninguém neste lado ainda"
      : porLado.length === 1
        ? porLado[0].lts.length
          ? `${nomes(porLado[0].lts)} é LT`
          : porLado[0].futuros.length
            ? `Futuro LT: ${nomes(porLado[0].futuros)}. Falta virar LT`
            : "Ninguém marcado como futuro LT"
        : porLado.map((x) => `${x.l === "meninos" ? "Meninos" : "Meninas"}: ${linha(x)}`).join(" · ");
    out.push({ id: "lt", nome: "Líder em treinamento", status, texto, geral: false });
  }

  // 4) membros novos: a meta de pessoas do lado (na célula toda, cada lado com a sua)
  const meta = metaDo(v, filtro);
  if (filtro === "celula") {
    const lados = (["meninos", "meninas"] as Lado[]).filter((l) => pessoasDo(v, l).length > 0);
    const porLado = lados.map((l) => ({ l, tem: pessoasDo(v, l).filter((id) => contaNaMeta(v, id)).length, meta: v.multiplicacao.metas[l] }));
    const nome = (l: Lado) => (l === "meninos" ? "Meninos" : "Meninas");
    const semLado = pessoasDo(v, "todos").filter((id) => contaNaMeta(v, id)).length;
    const texto = porLado.length
      ? [...porLado.map((x) => `${nome(x.l)}: ${x.meta ? `${x.tem} de ${x.meta}` : `${x.tem}, sem meta`}`), ...(semLado ? [`${semLado} sem lado`] : [])].join(" · ")
      : "Ninguém na célula ainda";
    const status: StatusSubmeta =
      porLado.length && porLado.every((x) => x.meta && x.tem >= x.meta) ? "pronta" : porLado.some((x) => x.meta) ? "andando" : "falta";
    out.push({ id: "membros", nome: "Membros novos", status, texto, geral: false });
  } else {
    const tem = naMeta.length;
    const s: Submeta = !meta
      ? { id: "membros", nome: "Membros novos", status: "falta", texto: `${tem} ${tem === 1 ? "pessoa" : "pessoas"}. Defina a meta para multiplicar`, geral: false }
      : tem >= meta
        ? { id: "membros", nome: "Membros novos", status: "pronta", texto: `${tem} de ${meta} · meta batida`, geral: false }
        : { id: "membros", nome: "Membros novos", status: "andando", texto: `${tem} de ${meta} · ${meta - tem === 1 ? "falta 1" : `faltam ${meta - tem}`}`, geral: false };
    out.push(s);
  }

  // 5) data (a mesma para a célula toda), com o ritmo de quem está chegando
  out.push(submetaData(v, filtro, naMeta.length, meta, hoje));
  return out;
}

function submetaData(v: Visao, filtro: Filtro, tem: number, meta: number, hoje: string): Submeta {
  const d = v.multiplicacao.data;
  const base = { id: "data" as const, nome: "Data de multiplicação", geral: true };
  if (!d) return { ...base, status: "falta", texto: "Defina a data da multiplicação" };
  if (d < hoje) return { ...base, status: "andando", texto: `${dataBR(d)} já passou. Multiplicaram? Defina a próxima` };
  const semanas = Math.ceil((dataDeISO(d).getTime() - dataDeISO(hoje).getTime()) / (7 * 86_400_000));
  const quando = `${dataBR(d)} · ${semanas <= 1 ? "esta semana" : `faltam ${semanas} semanas`}`;
  if (!meta || tem >= meta) return { ...base, status: "pronta", texto: quando };
  const ritmo = ritmoDe(v, filtro, hoje);
  if (!ritmo) return { ...base, status: "andando", texto: `${quando}. Ninguém novo nos últimos 3 meses: convidem!` };
  const precisa = Math.ceil((meta - tem) / ritmo);
  if (precisa <= semanas) return { ...base, status: "pronta", texto: `${quando}. No ritmo de agora, a meta chega a tempo` };
  return { ...base, status: "andando", texto: `${quando}. No ritmo de agora, a meta só chega em ${mesAno(somarDias(hoje, precisa * 7))}` };
}

/** Pessoas novas por semana, pelos últimos 3 meses (0 = ninguém chegou). */
export function ritmoDe(v: Visao, filtro: Filtro, hoje = hojeISO()): number {
  return novosDo(v, filtro, hoje).length / 13;
}

/** "14/06/2027" */
export const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

// ------------------------------------------------------------------ o que fazer agora

export interface Pendencia {
  id: string;
  texto: string;
  /** rota para resolver (ou uma folha da tela) */
  ir: string;
}

/** Lembretes da tela de multiplicação para quem está no aparelho (do lado dele). */
export function pendenciasDaMultiplicacao(v: Visao, meu: Grupo | null, filtro: Filtro, hoje = hojeISO()): Pendencia[] {
  const out: Pendencia[] = [];
  const ladoMeu: Lado = v.separarGrupos ? (meu ?? "todos") : "todos";
  if (v.separarGrupos) {
    const semLado = [...v.pessoas.entries()].filter(([, p]) => p.ativo && !grupoValido(p.grupo)).length;
    if (semLado) out.push({ id: "sem-lado", texto: `${semLado} ${semLado === 1 ? "pessoa está" : "pessoas estão"} sem lado (menino ou menina)`, ir: "folha:separar" });
  }
  const ultima = semanasPassadas(v, hoje)[0];
  if (ultima && (!v.separarGrupos || meu)) {
    const pr = v.presenca(ultima.id);
    const quando = `${ultima.data === hoje ? "de hoje" : `de ${dataBR(ultima.data).slice(0, 5)}`}`;
    if (!marcadaNoLado(pr, ladoMeu)) out.push({ id: "presenca", texto: `Marque a presença da célula ${quando}`, ir: `/presenca/${ultima.id}` });
    else if (!pr.lados[ladoMeu].deus) out.push({ id: "deus", texto: `Responda se a presença de Deus foi nítida na célula ${quando}`, ir: `/presenca/${ultima.id}` });
  }
  const ids = pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id));
  const sugeridas = ids.filter((id) => etapaDe(v, id, hoje).sugerida).length;
  if (sugeridas) out.push({ id: "etapas", texto: `${sugeridas} ${sugeridas === 1 ? "pessoa com a etapa" : "pessoas com a etapa"} só sugerida: confirme no perfil`, ir: "folha:pessoas" });
  const d = v.multiplicacao.data;
  if (d && d >= hoje && d <= somarDias(hoje, 70)) {
    const indef = ids.filter((id) => !v.caminhada(id).destino).length;
    if (indef) out.push({ id: "divisao", texto: `Faltam ${Math.ceil((dataDeISO(d).getTime() - dataDeISO(hoje).getTime()) / (7 * 86_400_000))} semanas: defina quem vai com a nova célula (${indef} a definir)`, ir: "folha:divisao" });
  }
  return out;
}
