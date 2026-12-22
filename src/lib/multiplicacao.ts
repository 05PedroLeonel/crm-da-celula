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

/** Um critério da submeta: o que já tem (ok) e o que falta. */
export interface ItemSubmeta {
  ok: boolean;
  texto: string;
  detalhe?: string;
  /** de que lado é (na célula toda, os itens aparecem separados por lado) */
  lado?: Lado;
  /** só informação: não conta para a submeta ficar pronta */
  info?: boolean;
}

export interface Submeta {
  id: SubmetaId;
  nome: string;
  /** nome curto, para o resumo das 5 */
  curto: string;
  /** pronta quando todos os critérios (itens que não são info) estão ok */
  status: StatusSubmeta;
  /** como está, numa linha */
  texto: string;
  /** o que é esta submeta */
  sobre: string;
  itens: ItemSubmeta[];
  /** o próximo passo, quando ainda não está pronta */
  falta: string;
  /** texto do botão que resolve */
  acao: string;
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

/**
 * Para quem os líderes liberaram no Painel: sem lado marcado, mexe nos dois (o acesso tem que valer). Líder sem
 * lado escolhe o dele na própria tela.
 */
export function liberadoNoLado(v: Visao, lider: boolean, temAcesso: boolean, meu: Grupo | null, lado: Lado): boolean {
  return temAcesso && ((!lider && !meu) || podeNoLado(v, true, meu, lado));
}

/** Quem tem o acesso (líder, ou liberado no Painel) pode alterar este lado? Separando, cada um altera só o seu. */
export function podeNoLado(v: Visao, temAcesso: boolean, meu: Grupo | null, lado: Lado): boolean {
  if (!temAcesso) return false;
  if (!v.separarGrupos || lado === "todos") return true;
  return meu === lado;
}

// ------------------------------------------------------------------ presença

/** A presença desta semana foi marcada para o lado? (a lista antiga vale para todos; quem está sem lado, qualquer lado) */
export function marcadaNoLado(pr: Presenca, lado: Lado): boolean {
  if (pr.antiga || pr.lados[lado].marcada) return true;
  return lado === "todos" && (pr.lados.meninos.marcada || pr.lados.meninas.marcada);
}

/** Células que já aconteceram (hoje incluído), da mais nova para a mais velha. Semanas sem célula ficam de fora. */
export function semanasPassadas(v: Visao, hoje = hojeISO()) {
  return v.semanas.filter((s) => s.data <= hoje && !s.semCelula);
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
  // sem separar, a resposta fica no lado "todos"
  const lados: Lado[] = !v.separarGrupos ? ["todos"] : filtro === "celula" ? ["meninos", "meninas"] : [filtro];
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

const SOBRE: Record<SubmetaId, string> = {
  anfitriao: "Uma casa aberta para a célula nova se reunir.",
  deus: "A presença de Deus nítida nas células, semana após semana.",
  lt: "Alguém preparado para liderar a célula nova.",
  membros: "Gente suficiente para as duas células seguirem fortes depois de multiplicar.",
  data: "Um alvo no calendário para a célula toda caminhar junto.",
};

/** Lados que a submeta olha: na célula toda, os lados que têm gente. */
export function ladosDoFiltro(v: Visao, filtro: Filtro): Lado[] {
  if (!v.separarGrupos) return ["todos"];
  if (filtro === "celula") return (["meninos", "meninas"] as Lado[]).filter((l) => pessoasDo(v, l).length > 0);
  return [filtro];
}

/** "Meninos: " quando a submeta mostra mais de um lado. */
const prefixo = (lados: Lado[], l: Lado) => (lados.length > 1 && l !== "todos" ? `${l === "meninos" ? "Meninos" : "Meninas"}: ` : "");

function statusDe(itens: ItemSubmeta[], comecou: boolean): StatusSubmeta {
  const criterios = itens.filter((i) => !i.info);
  if (criterios.length && criterios.every((i) => i.ok)) return "pronta";
  return comecou || criterios.some((i) => i.ok) ? "andando" : "falta";
}

const nomes = (v: Visao, ids: string[]) => juntarNomes(ids.map((id) => nomeCurto(v, id)));

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O que falta no preparo de quem vai liderar (batismo, Encontro, Mova 1 e 2). */
export function preparoDe(v: Visao, id: string): { ok: string[]; falta: string[] } {
  const c = v.caminhada(id);
  const itens: Array<[boolean, string]> = [
    [batizado(c.batismo), "batismo"],
    [c.cursos.encontro === "feito", "Encontro com Deus"],
    [c.cursos.mova1 === "feito", "Mova 1"],
    [c.cursos.mova2 === "feito", "Mova 2"],
  ];
  return { ok: itens.filter((x) => x[0]).map((x) => x[1]), falta: itens.filter((x) => !x[0]).map((x) => x[1]) };
}

/** semCaminhada: para quem não vê etapa, batismo e cursos (Painel de acesso). */
export function submetas(v: Visao, filtro: Filtro, hoje = hojeISO(), semCaminhada = false): Submeta[] {
  const mult = v.multiplicacao;
  const ids = pessoasDo(v, filtro);
  const naMeta = ids.filter((id) => contaNaMeta(v, id));
  const lados = ladosDoFiltro(v, filtro);
  const out: Submeta[] = [];

  // 1) anfitrião (um para a célula toda)
  {
    const a = mult.anfitriao;
    const nome = a.pessoa ? (v.pessoas.get(a.pessoa)?.nome ?? a.nome) : a.nome;
    const possiveis = [...v.pessoas.entries()].filter(([id, p]) => p.ativo && v.avaliacao(id).potencial === "anfitriao").map(([id]) => id);
    const itens: ItemSubmeta[] = [
      { ok: possiveis.length > 0 || !!nome, texto: "Possíveis anfitriões marcados", detalhe: possiveis.length ? nomes(v, possiveis) : nome ? undefined : "ninguém ainda" },
      { ok: !!nome, texto: "Anfitrião escolhido", detalhe: nome || undefined },
      { ok: !!nome && a.status === "confirmado", texto: "Casa confirmada", detalhe: nome && a.status === "conversando" ? "conversando" : a.endereco || undefined },
    ];
    out.push({
      id: "anfitriao",
      nome: "Anfitrião",
      curto: "Anfitrião",
      status: statusDe(itens, false),
      texto: nome ? `${nome} · ${a.status === "confirmado" ? "confirmado" : a.status === "conversando" ? "conversando" : "falta confirmar"}` : possiveis.length ? `Possíveis: ${nomes(v, possiveis)}` : "Ninguém escolhido ainda",
      sobre: SOBRE.anfitriao,
      itens,
      falta: !nome && !possiveis.length ? "Marcar quem pode abrir a casa (futuro anfitrião)" : !nome ? "Escolher o anfitrião entre os possíveis" : `Confirmar com ${primeiroNome(nome)}`,
      acao: nome ? "Atualizar o anfitrião" : "Escolher o anfitrião",
      geral: true,
    });
  }

  // 2) presença de Deus: pelo menos 3 das últimas 4 células respondidas com presença nítida
  {
    const passadas = semanasPassadas(v, hoje);
    const respostas = passadas.map((s) => deusNaSemana(v, s.id, filtro)).filter((d): d is Deus => !!d);
    const ult = respostas.slice(0, 4);
    const sim = ult.filter((d) => d === "sim").length;
    const ok = ult.length >= 3 && sim >= 3;
    const ultima = passadas[0];
    const semResposta = ultima && !deusNaSemana(v, ultima.id, filtro);
    const itens: ItemSubmeta[] = [
      { ok, texto: "Nítida em pelo menos 3 das últimas 4 células", detalhe: ult.length ? `${sim} de ${ult.length} até agora` : "nenhuma resposta ainda" },
    ];
    const faltam = Math.max(1, 3 - sim);
    out.push({
      id: "deus",
      nome: "Presença de Deus",
      curto: "Presença de Deus",
      status: statusDe(itens, respostas.length > 0),
      texto: !ult.length
        ? "Responda depois de cada célula, na presença"
        : ult.length === 1
          ? `${{ sim: "Nítida", parcial: "Em parte", nao: "Não foi nítida" }[ult[0]]} na última célula respondida`
          : `Nítida em ${sim} das últimas ${ult.length} células`,
      sobre: SOBRE.deus,
      itens,
      falta: semResposta
        ? `Responder na presença se foi nítida na célula de ${dataBR(ultima.data).slice(0, 5)}`
        : !respostas.length
          ? "Responder depois de cada célula, na presença"
          : `Mais ${faltam} ${faltam === 1 ? "célula" : "células"} com a presença de Deus nítida`,
      acao: "Ver as células",
      geral: false,
    });
  }

  // 3) líder em treinamento: cada lado forma o seu
  {
    const itens: ItemSubmeta[] = [];
    const faltas: string[] = [];
    let faltaMarcar = false;
    for (const l of lados) {
      const { lts, futuros } = ltsDo(v, l);
      const quem = [...lts, ...futuros];
      const um = l === "meninas" ? "uma futura LT" : "um futuro LT";
      itens.push({ lado: l, ok: quem.length > 0, texto: l === "meninas" ? "Futura LT marcada" : "Futuro LT marcado", detalhe: quem.length ? nomes(v, quem) : "ninguém ainda" });
      itens.push({
        lado: l,
        ok: lts.length > 0,
        texto: l === "meninas" ? "Já é LT" : "Já é LT",
        detalhe: lts.length ? nomes(v, lts) : futuros.length ? "falta mudar o cargo em Pessoas" : undefined,
      });
      if (!semCaminhada) for (const id of quem) {
        const p = preparoDe(v, id);
        itens.push({ lado: l, info: true, ok: !p.falta.length, texto: `Preparo de ${nomeCurto(v, id)}`, detalhe: p.falta.length ? `falta ${juntarNomes(p.falta)}` : "batismo, Encontro, Mova 1 e 2 em dia" });
      }
      if (!quem.length) {
        faltas.push(`${prefixo(lados, l)}marcar ${um}`);
        faltaMarcar = true;
      } else if (!lts.length) faltas.push(`${prefixo(lados, l)}${nomes(v, futuros)} ainda não ${futuros.length > 1 ? "são" : "é"} LT (mude o cargo em Pessoas)`);
    }
    if (!lados.length) itens.push({ ok: false, texto: "Futuro LT marcado", detalhe: "ninguém na célula ainda" });
    const porLado = lados.map((l) => ({ l, ...ltsDo(v, l) }));
    const linha = (x: (typeof porLado)[number]) => (x.lts.length ? `LT: ${nomes(v, x.lts)}` : x.futuros.length ? `Futuro LT: ${nomes(v, x.futuros)}` : "falta o LT");
    out.push({
      id: "lt",
      nome: "Líder em treinamento",
      curto: "LT",
      status: statusDe(itens, false),
      texto: !porLado.length
        ? "Ninguém neste lado ainda"
        : porLado.length === 1
          ? porLado[0].lts.length
            ? `${nomes(v, porLado[0].lts)} é LT`
            : porLado[0].futuros.length
              ? `Futuro LT: ${nomes(v, porLado[0].futuros)}. Falta virar LT`
              : "Ninguém marcado como futuro LT"
          : porLado.map((x) => `${x.l === "meninos" ? "Meninos" : "Meninas"}: ${linha(x)}`).join(" · "),
      sobre: v.separarGrupos ? `${SOBRE.lt} Um LT para os meninos e uma LT para as meninas.` : SOBRE.lt,
      itens,
      falta: maiuscula(faltas.join(" · ")) || "Marcar um futuro LT",
      acao: faltaMarcar ? "Marcar futuro LT" : "Ver os LTs",
      geral: false,
    });
  }

  // 4) membros novos: cada lado com a sua meta de pessoas (os líderes não contam)
  const meta = metaDo(v, filtro);
  {
    const itens: ItemSubmeta[] = [];
    const faltas: string[] = [];
    for (const l of lados) {
      const tem = pessoasDo(v, l).filter((id) => contaNaMeta(v, id)).length;
      const m = v.multiplicacao.metas[l];
      itens.push({ lado: l, ok: m > 0, texto: "Meta definida", detalhe: m ? `${m} ${m === 1 ? "pessoa" : "pessoas"}` : "ainda não" });
      itens.push({ lado: l, ok: m > 0 && tem >= m, texto: "Meta batida", detalhe: m ? `${tem} de ${m}${tem < m ? ` · ${m - tem === 1 ? "falta 1" : `faltam ${m - tem}`}` : ""}` : `${tem} hoje` });
      if (!m) faltas.push(`${prefixo(lados, l)}definir a meta de pessoas`);
      else if (tem < m) faltas.push(`${prefixo(lados, l)}convidar mais ${m - tem === 1 ? "1 pessoa" : `${m - tem} pessoas`} para bater a meta`);
    }
    const etapas = contarEtapas(v, ids, hoje);
    if (!semCaminhada) itens.push({ info: true, ok: true, texto: "Por etapa", detalhe: ETAPAS.map((e) => `${e.nome} ${etapas[e.id].length}`).join(" · ") });
    const novos = novosDo(v, filtro, hoje);
    itens.push({ info: true, ok: novos.length > 0, texto: "Chegaram nos últimos 3 meses", detalhe: novos.length ? nomes(v, novos) : "ninguém" });
    const semLado = filtro === "celula" && v.separarGrupos ? pessoasDo(v, "todos").filter((id) => contaNaMeta(v, id)).length : 0;
    if (semLado) itens.push({ info: true, ok: false, texto: "Sem lado", detalhe: `${semLado} ${semLado === 1 ? "pessoa" : "pessoas"} (não entram na conta)` });
    const porLado = lados.map((l) => ({ l, tem: pessoasDo(v, l).filter((id) => contaNaMeta(v, id)).length, meta: v.multiplicacao.metas[l] }));
    const tem = naMeta.length;
    out.push({
      id: "membros",
      nome: "Membros novos",
      curto: "Membros novos",
      status: statusDe(itens, false),
      texto:
        porLado.length > 1
          ? [...porLado.map((x) => `${x.l === "meninos" ? "Meninos" : "Meninas"}: ${x.meta ? `${x.tem} de ${x.meta}` : `${x.tem}, sem meta`}`), ...(semLado ? [`${semLado} sem lado`] : [])].join(" · ")
          : !meta
            ? `${tem} ${tem === 1 ? "pessoa" : "pessoas"}. Defina a meta para multiplicar`
            : tem >= meta
              ? `${tem} de ${meta} · meta batida`
              : `${tem} de ${meta} · ${meta - tem === 1 ? "falta 1" : `faltam ${meta - tem}`}`,
      sobre: SOBRE.membros,
      itens,
      falta: maiuscula(faltas.join(" · ")) || "Definir a meta de pessoas",
      acao: "Ajustar a meta",
      geral: false,
    });
  }

  // 5) data (a mesma para a célula toda), com o ritmo de quem está chegando
  out.push(submetaData(v, filtro, naMeta.length, meta, hoje));
  return out;
}

function submetaData(v: Visao, filtro: Filtro, tem: number, meta: number, hoje: string): Submeta {
  const d = v.multiplicacao.data;
  const semanas = d ? Math.ceil((dataDeISO(d).getTime() - dataDeISO(hoje).getTime()) / (7 * 86_400_000)) : 0;
  const quando = d ? `${dataBR(d)} · ${d < hoje ? "já passou" : semanas <= 1 ? "esta semana" : `faltam ${semanas} semanas`}` : "";
  const itens: ItemSubmeta[] = [{ ok: !!d && d >= hoje, texto: "Data marcada", detalhe: quando || "ainda não" }];
  let ritmoOk = true;
  let texto = quando || "Sem data ainda";
  if (!meta) itens.push({ info: true, ok: false, texto: "Ritmo de gente nova", detalhe: "defina a meta de pessoas para ver se dá tempo" });
  else if (tem >= meta) itens.push({ ok: true, texto: "Meta de pessoas", detalhe: "já batida" });
  else {
    const ritmo = ritmoDe(v, filtro, hoje);
    const porMes = Math.round(ritmo * 4.3 * 10) / 10;
    const precisa = ritmo ? Math.ceil((meta - tem) / ritmo) : Infinity;
    ritmoOk = !!d && d >= hoje && precisa <= semanas;
    const chega = ritmo ? mesAno(somarDias(hoje, precisa * 7)) : "";
    itens.push({
      ok: ritmoOk,
      texto: "No ritmo de agora, dá tempo",
      detalhe: ritmo ? `${porMes} ${porMes === 1 ? "pessoa nova" : "pessoas novas"} por mês · a meta chega em ${chega}` : "ninguém novo nos últimos 3 meses",
    });
    if (d && d >= hoje) texto = ritmoOk ? `${quando}. No ritmo de agora, dá tempo` : ritmo ? `${quando}. No ritmo de agora, a meta só chega em ${chega}` : `${quando}. Ninguém novo nos últimos 3 meses: convidem!`;
  }
  return {
    id: "data",
    nome: "Data de multiplicação",
    curto: "Data",
    status: statusDe(itens, !!d),
    texto,
    sobre: SOBRE.data,
    itens,
    falta: !d ? "Definir a data da multiplicação" : d < hoje ? "Definir a próxima data" : "Convidar mais gente ou rever a data",
    acao: d ? "Mudar a data" : "Definir a data",
    geral: true,
  };
}

/** Pessoas novas por semana, pelos últimos 3 meses (0 = ninguém chegou). */
export function ritmoDe(v: Visao, filtro: Filtro, hoje = hojeISO()): number {
  return novosDo(v, filtro, hoje).length / 13;
}

/** "14/06/2027" */
export const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

// ------------------------------------------------------------------ divisão da célula

/** Como fica um lado quando multiplicar: quem lidera hoje, quem lidera a nova, e quem fica ou vai. */
export interface LadoDivisao {
  lado: Lado;
  /** líderes de hoje (continuam com a célula de hoje) */
  hoje: string[];
  /** quem vai liderar a célula nova: os LTs do lado (ou, sem LT, os futuros LTs) */
  nova: string[];
  /** quem lidera a nova ainda é só futuro LT */
  novaFutura: boolean;
  ficam: string[];
  vao: string[];
  aDefinir: string[];
}

/** Líderes de hoje e da célula nova de um lado. */
export function lideresDoLado(v: Visao, lado: Lado) {
  const ids = pessoasDo(v, lado);
  const { lts, futuros } = ltsDo(v, lado);
  return { hoje: ids.filter((id) => v.pessoas.get(id)?.cargo === "lider"), nova: lts.length ? lts : futuros, novaFutura: !lts.length && futuros.length > 0 };
}

export function divisao(v: Visao, filtro: Filtro): LadoDivisao[] {
  const lados: Lado[] = !v.separarGrupos ? ["todos"] : filtro === "celula" ? ["meninos", "meninas", "todos"] : [filtro];
  const out: LadoDivisao[] = [];
  for (const lado of lados) {
    const ids = pessoasDo(v, lado);
    if (!ids.length && (lado === "todos" || filtro === "celula")) continue;
    const l = lideresDoLado(v, lado);
    const resto = ids.filter((id) => !l.hoje.includes(id) && !l.nova.includes(id));
    const destino = (id: string) => v.caminhada(id).destino;
    out.push({
      lado,
      ...l,
      ficam: resto.filter((id) => destino(id) === "fica"),
      vao: resto.filter((id) => destino(id) === "vai"),
      aDefinir: resto.filter((id) => !destino(id)),
    });
  }
  return out;
}

/** "o LT dos meninos", "a LT das meninas" */
export const oLtDo = (lado: Lado) => (lado === "meninas" ? "a LT das meninas" : lado === "meninos" ? "o LT dos meninos" : "o LT");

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
    if (semLado) out.push({ id: "sem-lado", texto: `${semLado} ${semLado === 1 ? "pessoa está" : "pessoas estão"} sem lado (homem ou mulher)`, ir: "folha:separar" });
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
