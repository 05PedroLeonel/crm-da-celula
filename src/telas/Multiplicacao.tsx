// Multiplicação: a visão do líder para pensar no futuro da célula. As 5 submetas (anfitrião, presença de Deus,
// líder em treinamento, membros novos e data), a etapa de cada pessoa (ganhar, consolidar, servir, enviar) e o
// planejamento da célula nova, tudo ligado ao que a célula já preenche no site. Líderes veem e mexem em tudo;
// os outros, no que os líderes liberarem no Painel de acesso (Multiplicação).
import { CalendarDays, ChevronRight, Circle, CircleAlert, CircleCheck, Flame, House, Info, Minus, Plus, UserPlus, UserRoundCheck, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { definirGrupo, salvarAnfitriao, salvarCaminhada, salvarDataDeMultiplicacao, salvarMeta, salvarPotencial } from "../lib/acoes.ts";
import {
  batizado,
  dataCurta,
  dosLado,
  ETAPAS,
  GRUPOS,
  hojeISO,
  juntarNomes,
  nomeCargo,
  nomeLado,
  primeiroNome,
  TRILHA,
  type Anfitriao,
  type Cargo,
  type Etapa,
  type Grupo,
  type Lado,
  type StatusAnfitriao,
  type Visao,
} from "../lib/modelo.ts";
import {
  contaNaMeta,
  contarEtapas,
  dataBR,
  deusNaSemana,
  divisao,
  etapaDe,
  filtroInicial,
  frequencia,
  grupoDaPessoa,
  liderancaDo,
  ladoDe,
  ladosDaCelula,
  ltsDo,
  metaDo,
  novosDo,
  oLtDo,
  pendenciasDaMultiplicacao,
  pessoasDo,
  liberadoNoLado,
  ritmoDe,
  semanasPassadas,
  submetas,
  type Filtro,
  type ItemSubmeta,
  type LadoDivisao,
  type Submeta,
  type SubmetaId,
} from "../lib/multiplicacao.ts";
import type { Acao } from "../lib/acessos.ts";
import { partesAbertas } from "../lib/partes.ts";
import { Botao, Campo, Cartao, EsperandoAcesso, Folha, FotoPessoa, Opcoes, SemAcesso, semAcesso, Secao, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { EscolherMeuLado, PerguntaDeus } from "./Presenca.tsx";

export const COR_ETAPA: Record<Etapa, "roxa" | "azul" | "verde" | "amarela"> = { ganhar: "roxa", consolidar: "azul", servir: "verde", enviar: "amarela" };
const COR_DEUS = { sim: "verde", parcial: "amarela", nao: "vermelha" } as const;
const NOME_DEUS = { sim: "Nítida", parcial: "Em parte", nao: "Não" } as const;

type FolhaAberta = SubmetaId | `etapa:${Etapa}` | "sugeridas" | "pot:lt" | "pot:anfitriao" | "divisao" | "separar" | null;

/** Etiqueta da etapa (tracejada quando é só a sugestão do site). */
export function TagEtapa({ etapa, sugerida }: { etapa: Etapa; sugerida?: boolean }) {
  return (
    <span className={`tag tag-${COR_ETAPA[etapa]}${sugerida ? " tag-sugerida" : ""}`} title={sugerida ? "Sugerida pelo site: confirme no perfil" : undefined}>
      {ETAPAS.find((e) => e.id === etapa)?.nome}
      {sugerida ? "?" : ""}
    </span>
  );
}

/** O que este aparelho pode na multiplicação, e o texto do cadeado (falta o acesso, ou é do outro lado). */
function useAcessoMult() {
  const { v, quem } = useCelula();
  const meu = grupoDaPessoa(quem.pessoa);
  const pode = (a: Acao) => quem.pode("multiplicacao", a);
  return {
    meu,
    pode,
    verCaminhada: quem.pode("caminhada", "ler"),
    noLado: (a: Acao, lado: Lado) => liberadoNoLado(v, quem.lider, pode(a), meu, lado),
    porque: (a: Acao, lado?: Lado) => (pode(a) && lado ? `Só ${liderancaDo(lado)} altera.` : semAcesso("multiplicacao", a)),
  };
}

/** Embaixo de uma folha: salvar, ou o cadeado de quem só vê. */
function SalvarOuCadeado({ acao: a, onClick }: { acao: Acao; onClick: () => void }) {
  const { pode, porque } = useAcessoMult();
  return pode(a) ? (
    <Botao tipo="primario" largo onClick={onClick}>
      Salvar
    </Botao>
  ) : (
    <span className="trancado-rotulo">
      <Trancado texto={porque(a)} /> Você só vê esta parte
    </span>
  );
}

export function Multiplicacao() {
  const { m, v, quem, ir } = useCelula();
  const { verCaminhada } = useAcessoMult();
  const meu = grupoDaPessoa(quem.pessoa);
  const [filtro, setFiltro] = useState<Filtro>(() => filtroInicial(v, meu));
  const [folha, setFolha] = useState<FolhaAberta>(null);
  if (!quem.pode("multiplicacao", "ler") || !partesAbertas(m).has("multiplicacao"))
    return (
      <Tela titulo="Multiplicação">
        {quem.pode("multiplicacao", "ler") ? <EsperandoAcesso /> : <SemAcesso tabela="multiplicacao" />}
      </Tela>
    );
  const hoje = hojeISO();
  const f: Filtro = v.separarGrupos ? (filtro === "todos" ? "celula" : filtro) : "todos";
  const sm = submetas(v, f, hoje, !verCaminhada);
  const pend = pendenciasDaMultiplicacao(v, meu, f, hoje).filter((p) => quem.lider || p.id === "divisao" || (p.id === "etapas" && verCaminhada));
  const ids = pessoasDo(v, f).filter((id) => contaNaMeta(v, id));
  const etapas = contarEtapas(v, ids, hoje);
  const pot = (tipo: "lt" | "anfitriao") => ids.filter((id) => v.avaliacao(id).potencial === tipo);
  const mult = v.multiplicacao;
  const abrirPendencia = (alvo: string) => (alvo.startsWith("folha:") ? setFolha(alvo === "folha:pessoas" ? "sugeridas" : (alvo.slice(6) as FolhaAberta)) : ir(alvo));

  return (
    <Tela titulo="Multiplicação" subtitulo={mult.data ? `Data da multiplicação: ${dataBR(mult.data)}` : "Organizar a semana e planejar o futuro"}>
      {quem.lider && v.separarGrupos && !meu && <EscolherMeuLado />}
      {v.separarGrupos && (
        <div className="filtro-lados" role="tablist" aria-label="Lado">
          {(["celula", "meninos", "meninas"] as Filtro[]).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={f === x} className={`filtro-lado${f === x ? " filtro-lado-on" : ""}`} onClick={() => setFiltro(x)}>
              {x === "celula" ? "Célula toda" : nomeLado(x as Lado)}
              {x === meu && <span className="filtro-meu">seu</span>}
            </button>
          ))}
        </div>
      )}

      <ResumoSubmetas sm={sm} lado={f} />

      {sm.map((x, n) => (
        <CartaoSubmeta key={x.id} n={n + 1} s={x} filtro={f} mostrarGeral={v.separarGrupos && f !== "celula"} abrir={() => setFolha(x.id === "lt" && x.acao === "Marcar futuro LT" ? "pot:lt" : x.id)} />
      ))}

      {pend.length > 0 && (
        <Secao titulo="Para fazer">
          <div className="passos">
            {pend.map((p) => (
              <button key={p.id} type="button" className="passo passo-aviso" onClick={() => abrirPendencia(p.ir)}>
                <CircleAlert size={22} aria-hidden className="passo-icone" />
                <span className="passo-texto">
                  <strong>{p.texto}</strong>
                </span>
                <ChevronRight size={18} aria-hidden className="menu-seta" />
              </button>
            ))}
          </div>
        </Secao>
      )}

      {verCaminhada && (
      <Secao titulo="Em que etapa está cada um" dica="Ganhar, consolidar, servir e enviar. O “?” é a etapa que o site sugere: confirme no perfil.">
        <Cartao>
          <BarraEtapas v={v} etapas={etapas} />
          <div className="etapas-grade">
            {ETAPAS.map((e) => (
              <button key={e.id} type="button" className={`etapa-botao etapa-${COR_ETAPA[e.id]}`} onClick={() => setFolha(`etapa:${e.id}`)}>
                <strong>{etapas[e.id].length}</strong>
                <span>{e.nome}</span>
              </button>
            ))}
          </div>
        </Cartao>
      </Secao>
      )}

      <Secao titulo="Planejamento" dica={v.separarGrupos ? "Cada lado planeja o seu: o outro lado aparece com cadeado." : undefined}>
        <div className="lista">
          <CartaoPlano titulo="Futuro LT" ids={pot("lt")} vazio="Ninguém marcado ainda" onClick={() => setFolha("pot:lt")} />
          <CartaoPlano
            titulo="Futuro anfitrião"
            ids={pot("anfitriao")}
            vazio="Ninguém marcado ainda"
            extra={mult.anfitriao.pessoa || mult.anfitriao.nome ? `Escolhido: ${mult.anfitriao.pessoa ? (v.pessoas.get(mult.anfitriao.pessoa)?.nome ?? mult.anfitriao.nome) : mult.anfitriao.nome}` : undefined}
            onClick={() => setFolha("pot:anfitriao")}
          />
          <Cartao onClick={() => setFolha("divisao")}>
            <div className="linha-item">
              <strong>Divisão da célula</strong>
              <ChevronRight size={18} aria-hidden className="menu-seta" />
            </div>
            <ResumoDivisao div={divisao(v, f)} />
          </Cartao>
        </div>
      </Secao>

      <Secao titulo={`Como cada um está · ${ids.length}`}>
        {ids.length ? (
          <div className="lista">
            {ids.map((id) => (
              <LinhaPessoa key={id} id={id} mostrarLado={f === "celula"} hoje={hoje} />
            ))}
          </div>
        ) : (
          <Vazio>Ninguém neste lado ainda.</Vazio>
        )}
      </Secao>

      {folha === "anfitriao" && <FolhaAnfitriao fechar={() => setFolha(null)} />}
      {folha === "deus" && <FolhaDeus filtro={f} fechar={() => setFolha(null)} />}
      {folha === "lt" && <FolhaLT filtro={f} fechar={() => setFolha(null)} abrirPotencial={() => setFolha("pot:lt")} />}
      {folha === "membros" && <FolhaMembros filtro={f} fechar={() => setFolha(null)} />}
      {folha === "data" && <FolhaData filtro={f} fechar={() => setFolha(null)} />}
      {folha?.startsWith("etapa:") && <FolhaEtapa filtro={f} etapa={folha.slice(6) as Etapa} fechar={() => setFolha(null)} />}
      {folha === "sugeridas" && <FolhaEtapa filtro={f} fechar={() => setFolha(null)} />}
      {(folha === "pot:lt" || folha === "pot:anfitriao") && <FolhaPotencial filtro={f} tipo={folha.slice(4) as "lt" | "anfitriao"} fechar={() => setFolha(null)} />}
      {folha === "divisao" && <FolhaDivisao filtro={f} fechar={() => setFolha(null)} abrirPotencial={() => setFolha("pot:lt")} />}
      {folha === "separar" && <FolhaSeparar fechar={() => setFolha(null)} />}
    </Tela>
  );
}

const ICONE_SUBMETA: Record<SubmetaId, LucideIcon> = { anfitriao: House, deus: Flame, lt: UserRoundCheck, membros: UserPlus, data: CalendarDays };

/** As 5 submetas de relance: verde quando está pronta, amarela quando falta algo. Toque leva ao cartão. */
export function ResumoSubmetas({ sm, lado }: { sm: Submeta[]; lado: Filtro }) {
  const prontas = sm.filter((s) => s.status === "pronta").length;
  return (
    <Cartao className="mult-resumo">
      <div className="mult-numero">
        <strong>
          {prontas} de {sm.length}
        </strong>
        <span>submetas prontas{lado === "meninos" || lado === "meninas" ? ` · ${lado}` : ""}</span>
      </div>
      <div className="submetas-resumo">
        {sm.map((s) => {
          const ok = s.status === "pronta";
          return (
            <button
              key={s.id}
              type="button"
              className={`submeta-mini ${ok ? "submeta-mini-ok" : "submeta-mini-falta"}`}
              onClick={() => document.getElementById(`submeta-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              {ok ? <CircleCheck size={20} aria-hidden /> : <Circle size={20} aria-hidden />}
              <span>{s.curto}</span>
              <span className="sr-only">{ok ? "pronta" : "incompleta"}</span>
            </button>
          );
        })}
      </div>
      <p className="dica">
        {prontas === sm.length
          ? "As 5 submetas estão prontas: hora de conversar com o supervisor sobre a multiplicação!"
          : `Incompletas: ${juntarNomes(sm.filter((s) => s.status !== "pronta").map((s) => s.nome.toLowerCase().replace("deus", "Deus")))}.`}
      </p>
    </Cartao>
  );
}

/** Uma submeta: o que é, o que já tem, o que falta e o botão para resolver. */
function CartaoSubmeta({ n, s, filtro, mostrarGeral, abrir }: { n: number; s: Submeta; filtro: Filtro; mostrarGeral: boolean; abrir: () => void }) {
  const ok = s.status === "pronta";
  const Icone = ICONE_SUBMETA[s.id];
  // itens agrupados por lado (na célula toda, meninos e meninas separados)
  const grupos: Array<{ lado?: Lado; itens: ItemSubmeta[] }> = [];
  for (const it of s.itens) {
    const g = grupos.find((x) => x.lado === it.lado);
    if (g) g.itens.push(it);
    else grupos.push({ lado: it.lado, itens: [it] });
  }
  const varios = grupos.filter((g) => g.lado && g.lado !== "todos").length > 1;
  return (
    <section id={`submeta-${s.id}`} className={`submeta-cartao ${ok ? "submeta-cartao-ok" : "submeta-cartao-falta"}`} aria-label={`Submeta ${n}: ${s.nome}`}>
      <div className="submeta-topo">
        <span className="submeta-num" aria-hidden>
          <Icone size={20} />
        </span>
        <div className="cresce">
          <span className="submeta-n">Submeta {n}</span>
          <h3>{s.nome}</h3>
        </div>
        <span className={`submeta-selo ${ok ? "submeta-selo-ok" : "submeta-selo-falta"}`}>
          {ok ? <CircleCheck size={15} aria-hidden /> : <CircleAlert size={15} aria-hidden />}
          {ok ? "Pronta" : "Incompleta"}
        </span>
      </div>
      <p className="submeta-sobre">
        {s.sobre}
        {mostrarGeral && s.geral && s.id !== "data" ? " Vale para a célula toda." : ""}
      </p>
      {s.id === "deus" && <UltimasCelulas filtro={filtro} abrir={abrir} />}
      {grupos.map((g, i) => (
        <div key={i} className="submeta-grupo">
          {varios && g.lado && g.lado !== "todos" && <span className="submeta-lado">{nomeLado(g.lado)}</span>}
          {varios && g.lado === undefined && <span className="submeta-lado">Célula toda</span>}
          <ul className="submeta-itens">
            {g.itens.map((it, k) => (
              <li key={k} className={it.info ? "item-info" : it.ok ? "item-ok" : "item-falta"}>
                {it.info ? <Info size={17} aria-hidden /> : it.ok ? <CircleCheck size={17} aria-hidden /> : <Circle size={17} aria-hidden />}
                <span>
                  <strong>{it.texto}</strong>
                  {it.detalhe && <span className="item-detalhe">{it.detalhe}</span>}
                </span>
                <span className="sr-only">{it.info ? "" : it.ok ? "feito" : "falta"}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!ok && (
        <p className="submeta-falta">
          <strong>Falta:</strong> {s.falta}
        </p>
      )}
      <Botao pequeno onClick={abrir}>
        {s.acao}
        <ChevronRight size={16} aria-hidden />
      </Botao>
    </section>
  );
}

/** As últimas 4 células e se a presença de Deus foi nítida em cada uma. */
function UltimasCelulas({ filtro, abrir }: { filtro: Filtro; abrir: () => void }) {
  const { v, ir, quem } = useCelula();
  const ult = semanasPassadas(v).slice(0, 4).reverse();
  if (!ult.length) return null;
  return (
    <div className="ultimas-celulas" aria-label="Últimas células">
      {ult.map((s) => {
        const d = deusNaSemana(v, s.id, filtro);
        return (
          <button key={s.id} type="button" className={`ultima-celula${d ? ` ultima-${COR_DEUS[d]}` : ""}`} onClick={() => (quem.lider ? ir(`/presenca/${s.id}`) : abrir())}>
            <span>{dataCurta(s.data).replace(/^\w+, /, "")}</span>
            <strong>{d ? NOME_DEUS[d] : quem.pode("multiplicacao", "deus") ? "Responder" : "Sem resposta"}</strong>
          </button>
        );
      })}
    </div>
  );
}

/** Célula de hoje × célula nova: quem lidera cada uma e quantos vão para cada lado. */
function ResumoDivisao({ div }: { div: LadoDivisao[] }) {
  const { v } = useCelula();
  const nomes = (ids: string[]) => juntarNomes(ids.map((id) => primeiroNome(v.pessoas.get(id)?.nome ?? "")));
  const comLado = div.filter((d) => d.lado !== "todos" || !v.separarGrupos);
  const hoje = comLado.flatMap((d) => d.hoje);
  const novaCom = comLado.filter((d) => d.nova.length).map((d) => `${nomes(d.nova)}${d.novaFutura ? " (futuro LT)" : ""}`);
  const semLt = comLado.filter((d) => !d.nova.length).map((d) => oLtDo(d.lado));
  const ficam = div.reduce((n, d) => n + d.ficam.length, 0);
  const vao = div.reduce((n, d) => n + d.vao.length, 0);
  const aDefinir = div.reduce((n, d) => n + d.aDefinir.length, 0);
  const a = v.multiplicacao.anfitriao;
  const casa = a.pessoa ? primeiroNome(v.pessoas.get(a.pessoa)?.nome ?? "") : primeiroNome(a.nome);
  const faltaLt = semLt.length > 0;
  return (
    <div className="divisao-bloco">
      <div className="divisao-resumo">
        <div>
          <span className="dr-rotulo">Célula de hoje</span>
          <strong>
            {ficam} {ficam === 1 ? "pessoa" : "pessoas"}
          </strong>
          <span>com {hoje.length ? nomes(hoje) : "os líderes de hoje"}</span>
        </div>
        <div className={faltaLt ? "dr-falta" : undefined}>
          <span className="dr-rotulo">Célula nova</span>
          <strong>
            {vao} {vao === 1 ? "pessoa" : "pessoas"}
          </strong>
          {novaCom.length > 0 && <span>com {novaCom.join(" e ")}</span>}
          {casa && <span>na casa de {casa}</span>}
          {faltaLt && <span className="dr-aviso">Falta {juntarNomes(semLt)}</span>}
        </div>
      </div>
      {aDefinir > 0 && (
        <p className="dica">
          {aDefinir} {aDefinir === 1 ? "pessoa ainda sem destino" : "pessoas ainda sem destino"}.
        </p>
      )}
    </div>
  );
}

function BarraEtapas({ v, etapas }: { v: Visao; etapas: Record<Etapa, string[]> }) {
  const total = ETAPAS.reduce((n, e) => n + etapas[e.id].length, 0);
  void v;
  if (!total) return <p className="dica">Ninguém ainda.</p>;
  return (
    <div
      className="barra-etapas"
      role="img"
      aria-label={ETAPAS.map((e) => `${e.nome}: ${etapas[e.id].length}`).join(", ")}
    >
      {ETAPAS.map((e) =>
        etapas[e.id].length ? <span key={e.id} className={`barra-etapa barra-${COR_ETAPA[e.id]}`} style={{ flexGrow: etapas[e.id].length }} /> : null,
      )}
    </div>
  );
}

function CartaoPlano({ titulo, ids, vazio, extra, onClick }: { titulo: string; ids: string[]; vazio: string; extra?: string; onClick: () => void }) {
  const { v } = useCelula();
  return (
    <Cartao onClick={onClick}>
      <div className="linha-item">
        <div className="cresce">
          <strong>{titulo}</strong>
          {extra && <div className="dica">{extra}</div>}
          {ids.length ? (
            <div className="mini-pessoas">
              {ids.map((id) => (
                <span key={id} className="mini-pessoa">
                  <FotoPessoa id={id} nome={v.pessoas.get(id)?.nome ?? ""} />
                  {primeiroNome(v.pessoas.get(id)?.nome ?? "")}
                </span>
              ))}
            </div>
          ) : (
            !extra && <div className="dica">{vazio}</div>
          )}
        </div>
        <ChevronRight size={18} aria-hidden className="menu-seta" />
      </div>
    </Cartao>
  );
}

/** Uma pessoa na lista do líder: etapa, presença e cursos (toque abre o perfil). */
function LinhaPessoa({ id, mostrarLado, hoje, extra }: { id: string; mostrarLado?: boolean; hoje: string; extra?: string }) {
  const { v, ir, quem } = useCelula();
  const verCaminhada = quem.pode("caminhada", "ler");
  const abre = verCaminhada || quem.pode("contatos", "ler");
  const p = v.pessoas.get(id);
  if (!p) return null;
  const e = etapaDe(v, id, hoje);
  const fr = frequencia(v, id, 8, hoje);
  const c = v.caminhada(id);
  const feitos = TRILHA.filter((t) => c.cursos[t.id] === "feito").length;
  const lado = ladoDe(v, id);
  return (
    <Cartao onClick={abre ? () => ir(`/pessoa/${id}`) : undefined}>
      <div className="linha-icone">
        <FotoPessoa id={id} nome={p.nome} />
        <div className="cresce">
          <div className="linha-item">
            <strong>{p.nome}</strong>
            {verCaminhada && <TagEtapa etapa={e.etapa} sugerida={e.sugerida} />}
          </div>
          <div className="dica">
            {[
              mostrarLado && lado !== "todos" ? (GRUPOS.find((g) => g.id === lado)?.um ?? "") : mostrarLado ? "Sem lado" : "",
              p.cargo === "visitante" ? "Visitante" : nomeCargo(p.cargo),
              !quem.lider ? "" : fr.de ? `veio ${fr.veio} de ${fr.de}` : "sem presença ainda",
              verCaminhada ? `${feitos} de ${TRILHA.length} cursos` : "",
              !verCaminhada ? "" : batizado(c.batismo) ? "batizado" : c.batismo === "nao" ? "não batizado" : "",
              extra ?? "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
      </div>
    </Cartao>
  );
}

// ------------------------------------------------------------------ folhas das submetas

function FolhaAnfitriao({ fechar }: { fechar: () => void }) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const atual = v.multiplicacao.anfitriao;
  const [a, setA] = useState<Anfitriao>(() => ({ ...atual }));
  const [fora, setFora] = useState(!atual.pessoa && !!atual.nome);
  const candidatos = [...v.pessoas.entries()].filter(([id, p]) => p.ativo && v.avaliacao(id).potencial === "anfitriao").map(([id]) => id);
  const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo).sort((x, y) => x[1].nome.localeCompare(y[1].nome));
  const STATUS: ReadonlyArray<{ valor: StatusAnfitriao; nome: string; cor?: "verde" | "amarela" | "neutra" }> = [
    { valor: "", nome: "Ainda não", cor: "neutra" },
    { valor: "conversando", nome: "Conversando", cor: "amarela" },
    { valor: "confirmado", nome: "Confirmado", cor: "verde" },
  ];
  return (
    <Folha
      titulo="Anfitrião"
      fechar={fechar}
      rodape={
        <SalvarOuCadeado acao="anfitriao" onClick={() => acao(async () => (await salvarAnfitriao(m, fora ? { ...a, pessoa: null } : { ...a, nome: "" }), fechar()), "Anfitrião salvo")} />
      }
    >
      <p className="dica">Quem vai abrir a casa para a célula nova. É um só para a célula toda.</p>
      {candidatos.length > 0 && (
        <div className="campo">
          <span className="campo-rotulo">Marcados como futuro anfitrião</span>
          <div className="chips">
            {candidatos.map((id) => (
              <button key={id} type="button" className={`chip${!fora && a.pessoa === id ? " chip-sel" : ""}`} onClick={() => (setFora(false), setA({ ...a, pessoa: id }))}>
                {v.pessoas.get(id)?.nome}
              </button>
            ))}
          </div>
        </div>
      )}
      <Seletor
        rotulo="Quem abre a casa"
        valor={fora ? "__fora" : (a.pessoa ?? "")}
        mudar={(x) => (x === "__fora" ? setFora(true) : (setFora(false), setA({ ...a, pessoa: x || null })))}
        opcoes={[{ valor: "", nome: "Ainda não escolhido" }, ...pessoas.map(([id, p]) => ({ valor: id, nome: p.nome })), { valor: "__fora", nome: "Outra pessoa (não está na lista)" }]}
      />
      {fora && <Campo rotulo="Nome de quem abre a casa" valor={a.nome} mudar={(x) => setA({ ...a, nome: x })} max={80} />}
      <Campo rotulo="Endereço (opcional)" valor={a.endereco} mudar={(x) => setA({ ...a, endereco: x })} max={200} />
      <div className="campo">
        <span className="campo-rotulo">Como está</span>
        <Opcoes rotulo="Como está" valor={a.status} mudar={(status) => setA({ ...a, status })} opcoes={STATUS} largo />
      </div>
    </Folha>
  );
}

function FolhaDeus({ filtro, fechar }: { filtro: Filtro; fechar: () => void }) {
  const { v, ir, quem } = useCelula();
  const semanas = semanasPassadas(v).slice(0, 8);
  const lados: Lado[] = v.separarGrupos ? (filtro === "celula" ? ["meninos", "meninas"] : [filtro as Lado]) : ["todos"];
  return (
    <Folha titulo="Presença de Deus" fechar={fechar}>
      <p className="dica">
        Depois de cada célula, cada lado responde se a presença de Deus foi nítida. A submeta fica pronta quando foi nítida em pelo
        menos 3 das últimas 4 células.
      </p>
      {semanas.length ? (
        <div className="lista">
          {semanas.map((s) => {
            const pr = v.presenca(s.id);
            const geral = deusNaSemana(v, s.id, filtro);
            if (!quem.lider && quem.pode("multiplicacao", "deus"))
              return (
                <div key={s.id} className="campo">
                  <span className="campo-rotulo">Célula de {dataCurta(s.data)}</span>
                  <PerguntaDeus sid={s.id} />
                </div>
              );
            return (
              <Cartao key={s.id} onClick={quem.lider ? () => ir(`/presenca/${s.id}`) : undefined}>
                <div className="linha-item">
                  <strong>{dataCurta(s.data)}</strong>
                  {geral ? <Tag cor={COR_DEUS[geral]}>{NOME_DEUS[geral]}</Tag> : <Tag>sem resposta</Tag>}
                </div>
                {lados.length > 1 && (
                  <div className="dica">
                    {lados
                      .map((l) => `${nomeLado(l)}: ${pr.lados[l].deus ? NOME_DEUS[pr.lados[l].deus as keyof typeof NOME_DEUS].toLowerCase() : "não respondeu"}`)
                      .join(" · ")}
                  </div>
                )}
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>Nenhuma célula aconteceu ainda.</Vazio>
      )}
    </Folha>
  );
}

function FolhaLT({ filtro, fechar, abrirPotencial }: { filtro: Filtro; fechar: () => void; abrirPotencial: () => void }) {
  const { v, ir, quem } = useCelula();
  const { verCaminhada } = useAcessoMult();
  const abre = verCaminhada || quem.pode("contatos", "ler");
  const hoje = hojeISO();
  const lados: Lado[] = v.separarGrupos ? (filtro === "celula" ? ["meninos", "meninas"] : [filtro as Lado]) : ["todos"];
  return (
    <Folha
      titulo="Líder em treinamento"
      fechar={fechar}
      rodape={
        <Botao largo onClick={abrirPotencial}>
          Marcar futuro LT
        </Botao>
      }
    >
      <p className="dica">
        {v.separarGrupos ? "O líder forma um LT entre os meninos e a líder, uma LT entre as meninas. " : ""}Para virar LT, mude o cargo da pessoa em Pessoas.
      </p>
      {lados.map((l) => {
        const { lts, futuros } = ltsDo(v, l);
        return (
          <div key={l} className="campo">
            {lados.length > 1 && <span className="campo-rotulo">{nomeLado(l)}</span>}
            {!lts.length && !futuros.length && <Vazio>Ninguém marcado como futuro LT.</Vazio>}
            {[...lts, ...futuros].map((id) => {
              const c = v.caminhada(id);
              const fr = frequencia(v, id, 8, hoje);
              const itens = !verCaminhada ? [] : [
                { ok: batizado(c.batismo), nome: "Batizado" },
                { ok: c.cursos.encontro === "feito", nome: "Encontro com Deus" },
                { ok: c.cursos.mova1 === "feito", nome: "Mova 1" },
                { ok: c.cursos.mova2 === "feito", nome: "Mova 2" },
                ...(quem.lider ? [{ ok: fr.de > 0 && fr.veio / fr.de >= 0.75, nome: fr.de ? `Presença ${fr.veio}/${fr.de}` : "Presença" }] : []),
              ];
              return (
                <Cartao key={id} onClick={abre ? () => ir(`/pessoa/${id}`) : undefined}>
                  <div className="linha-icone">
                    <FotoPessoa id={id} nome={v.pessoas.get(id)?.nome ?? ""} />
                    <div className="cresce">
                      <div className="linha-item">
                        <strong>{v.pessoas.get(id)?.nome}</strong>
                        <Tag cor={lts.includes(id) ? "azul" : "neutra"}>{lts.includes(id) ? "LT" : "Futuro LT"}</Tag>
                      </div>
                      <div className="checks">
                        {itens.map((i) => (
                          <span key={i.nome} className={`check${i.ok ? " check-ok" : ""}`}>
                            {i.ok ? <CircleCheck size={14} aria-hidden /> : <Circle size={14} aria-hidden />} {i.nome}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </Cartao>
              );
            })}
          </div>
        );
      })}
    </Folha>
  );
}

/** Número com − e +. */
function Numero({ valor, mudar, rotulo, trancado, aoTrancado }: { valor: number; mudar: (n: number) => void; rotulo: string; trancado?: boolean; aoTrancado?: () => void }) {
  const mexer = (n: number) => (trancado ? aoTrancado?.() : mudar(Math.max(0, Math.min(999, n))));
  return (
    <div className={`contador${trancado ? " contador-trancado" : ""}`}>
      <button type="button" aria-label={`Menos (${rotulo})`} onClick={() => mexer(valor - 1)}>
        <Minus size={18} aria-hidden />
      </button>
      <input
        aria-label={rotulo}
        inputMode="numeric"
        value={valor || ""}
        placeholder="0"
        readOnly={trancado}
        onClick={() => trancado && aoTrancado?.()}
        onChange={(e) => mexer(Number(e.target.value.replace(/\D/g, "")) || 0)}
      />
      <button type="button" aria-label={`Mais (${rotulo})`} onClick={() => mexer(valor + 1)}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

const ORDEM_CARGO: Cargo[] = ["visitante", "membro", "braco", "nucleo", "lt"];

function FolhaMembros({ filtro, fechar }: { filtro: Filtro; fechar: () => void }) {
  const { m, v, quem, avisar } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const { noLado, porque, pode: podeFazer, verCaminhada } = useAcessoMult();
  const lados = ladosDaCelula(v);
  const [metas, setMetas] = useState<Record<string, number>>(() => Object.fromEntries(lados.map((l) => [l, v.multiplicacao.metas[l]])));
  const ids = pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id));
  const porCargo = ORDEM_CARGO.map((c) => ({ c, n: ids.filter((id) => v.pessoas.get(id)?.cargo === c).length })).filter((x) => x.n);
  const etapas = contarEtapas(v, ids, hoje);
  const frequentes = ids.filter((id) => {
    const fr = frequencia(v, id, 4, hoje);
    return fr.de >= 2 && fr.veio >= Math.ceil(fr.de * 0.75);
  }).length;
  const novos = novosDo(v, filtro, hoje);
  const mudou = lados.some((l) => metas[l] !== v.multiplicacao.metas[l]);
  return (
    <Folha
      titulo="Membros novos"
      fechar={fechar}
      rodape={
        <Botao
          tipo="primario"
          largo
          desativado={!mudou}
          onClick={() =>
            acao(async () => {
              for (const l of lados) if (metas[l] !== v.multiplicacao.metas[l] && noLado("metas", l)) await salvarMeta(m, l, metas[l]);
              fechar();
            }, "Meta salva")
          }
        >
          Salvar a meta
        </Botao>
      }
    >
      <p className="dica">Quantas pessoas vocês querem ter para multiplicar. Conta todo mundo ativo, menos os líderes.</p>
      {lados.map((l) => {
        const pode = noLado("metas", l);
        const tem = pessoasDo(v, l).filter((id) => contaNaMeta(v, id)).length;
        return (
          <div key={l} className="linha-meta">
            <div className="cresce">
              <strong>{`Meta ${dosLado(l)}`}</strong>
              <div className="dica">
                Hoje: {tem} {tem === 1 ? "pessoa" : "pessoas"}
                {!pode && podeFazer("metas") ? ` · só ${liderancaDo(l)} altera` : ""}
              </div>
            </div>
            {!pode && <Trancado texto={porque("metas", l)} />}
            <Numero
              rotulo={`Meta ${dosLado(l)}`}
              valor={metas[l] ?? 0}
              mudar={(n) => setMetas({ ...metas, [l]: n })}
              trancado={!pode}
              aoTrancado={() => avisar(porque("metas", l), "erro")}
            />
          </div>
        );
      })}
      <div className="campo">
        <span className="campo-rotulo">
          {filtro === "celula" || filtro === "todos" ? "Na célula" : `Entre ${filtro === "meninos" ? "os meninos" : "as meninas"}`}: {ids.length} {ids.length === 1 ? "pessoa" : "pessoas"}
          {metaDo(v, filtro) ? ` de ${metaDo(v, filtro)}` : ""}
        </span>
        <ul className="numeros-lista">
          {porCargo.map((x) => (
            <li key={x.c}>
              <span>{x.c === "visitante" ? "Visitantes" : nomeCargo(x.c)}</span>
              <strong>{x.n}</strong>
            </li>
          ))}
        </ul>
      </div>
      {verCaminhada && (
      <div className="campo">
        <span className="campo-rotulo">Por etapa</span>
        <div className="chips">
          {ETAPAS.map((e) => (
            <span key={e.id} className={`tag tag-${COR_ETAPA[e.id]}`}>
              {e.nome}: {etapas[e.id].length}
            </span>
          ))}
        </div>
      </div>
      )}
      <p className="dica">
        {quem.lider && `${frequentes} ${frequentes === 1 ? "vem" : "vêm"} com frequência (3 de cada 4 células) · `}{novos.length} {novos.length === 1 ? "chegou" : "chegaram"} nos
        últimos 3 meses{novos.length ? `: ${juntarNomes(novos.map((id) => primeiroNome(v.pessoas.get(id)?.nome ?? "")))}` : ""}.
      </p>
    </Folha>
  );
}

function FolhaData({ filtro, fechar }: { filtro: Filtro; fechar: () => void }) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const [data, setData] = useState(v.multiplicacao.data);
  const ritmo = ritmoDe(v, filtro, hoje);
  return (
    <Folha
      titulo="Data de multiplicação"
      fechar={fechar}
      rodape={
        <SalvarOuCadeado acao="data" onClick={() => acao(async () => (await salvarDataDeMultiplicacao(m, data), fechar()), data ? "Data salva" : "Data tirada")} />
      }
    >
      <p className="dica">A data é a mesma para a célula toda.</p>
      <Campo rotulo="Data" tipo="date" valor={data} mudar={setData} />
      {data && (
        <button type="button" className="link-botao" onClick={() => setData("")}>
          Tirar a data
        </button>
      )}
      <p className="dica">
        Ritmo de agora: {ritmo ? `${Math.round(ritmo * 4.3 * 10) / 10} ${ritmo * 4.3 >= 1.05 ? "pessoas novas" : "pessoa nova"} por mês (pelos últimos 3 meses).` : "ninguém novo nos últimos 3 meses."}
      </p>
    </Folha>
  );
}

function FolhaEtapa({ filtro, etapa, fechar }: { filtro: Filtro; etapa?: Etapa; fechar: () => void }) {
  const { v } = useCelula();
  const hoje = hojeISO();
  const ids = pessoasDo(v, filtro).filter((id) => {
    if (!contaNaMeta(v, id)) return false;
    const e = etapaDe(v, id, hoje);
    return etapa ? e.etapa === etapa : e.sugerida;
  });
  const def = etapa ? ETAPAS.find((e) => e.id === etapa) : null;
  return (
    <Folha titulo={def ? def.nome : "Etapas só sugeridas"} fechar={fechar}>
      <p className="dica">{def ? def.texto : "O site sugeriu a etapa destas pessoas. Abra o perfil e confirme (ou troque)."}</p>
      {ids.length ? (
        <div className="lista">
          {ids.map((id) => {
            const e = etapaDe(v, id, hoje);
            return <LinhaPessoa key={id} id={id} hoje={hoje} mostrarLado={filtro === "celula"} extra={e.sugerida ? `sugerida: ${e.motivo.toLowerCase()}` : undefined} />;
          })}
        </div>
      ) : (
        <Vazio>Ninguém nesta etapa agora.</Vazio>
      )}
    </Folha>
  );
}

function FolhaPotencial({ filtro, tipo, fechar }: { filtro: Filtro; tipo: "lt" | "anfitriao"; fechar: () => void }) {
  const { m, v, avisar } = useCelula();
  const acao = useAcao();
  const { noLado, porque } = useAcessoMult();
  const ids = pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id) && v.pessoas.get(id)?.cargo !== "lt");
  const nome = tipo === "lt" ? "futuro LT" : "futuro anfitrião";
  return (
    <Folha titulo={tipo === "lt" ? "Futuro LT" : "Futuro anfitrião"} fechar={fechar} rodape={<Botao largo onClick={fechar}>Pronto</Botao>}>
      <p className="dica">
        Toque para marcar quem tem potencial de {tipo === "lt" ? "ser líder em treinamento" : "abrir a casa"}.
      </p>
      {ids.length ? (
        <div className="chips">
          {ids.map((id) => {
            const sel = v.avaliacao(id).potencial === tipo;
            const lado = ladoDe(v, id);
            const pode = noLado("potencial", lado);
            return (
              <button
                key={id}
                type="button"
                className={`chip${sel ? " chip-sel" : ""}${pode ? "" : " chip-trancado"}`}
                aria-pressed={sel}
                onClick={() =>
                  pode
                    ? acao(() => salvarPotencial(m, id, sel ? "" : tipo), sel ? `Tirado de ${nome}` : `Marcado como ${nome}`)
                    : avisar(porque("potencial", lado), "erro")
                }
              >
                {!pode && <Trancado />}
                {v.pessoas.get(id)?.nome}
              </button>
            );
          })}
        </div>
      ) : (
        <Vazio>Ninguém neste lado ainda.</Vazio>
      )}
    </Folha>
  );
}

function FolhaDivisao({ filtro, fechar, abrirPotencial }: { filtro: Filtro; fechar: () => void; abrirPotencial: () => void }) {
  const { m, v, avisar } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const { noLado, porque, verCaminhada } = useAcessoMult();
  const div = divisao(v, filtro);
  const nome = (id: string) => primeiroNome(v.pessoas.get(id)?.nome ?? "");
  const nomes = (ids: string[]) => juntarNomes(ids.map(nome));
  const a = v.multiplicacao.anfitriao;
  const casa = a.pessoa ? v.pessoas.get(a.pessoa)?.nome : a.nome;
  return (
    <Folha titulo="Divisão da célula" fechar={fechar} rodape={<Botao largo onClick={fechar}>Pronto</Botao>}>
      <p className="dica">
        Quando a célula multiplicar, quem fica continua com os líderes de hoje. Quem vai forma a célula nova com o LT{casa ? `, na casa de ${primeiroNome(casa)}` : ""}.
      </p>
      <ResumoDivisao div={div} />
      {div.map((d) => {
        const pode = noLado("dividir", d.lado);
        const semLado = d.lado === "todos" && v.separarGrupos;
        const pessoas = [...d.aDefinir, ...d.ficam, ...d.vao];
        const comHoje = d.hoje.length ? nome(d.hoje[0]) : "";
        const comNova = d.nova.length ? nome(d.nova[0]) : "";
        return (
          <div key={d.lado} className="divisao-lado">
            {(div.length > 1 || semLado) && <h3 className="divisao-lado-titulo">{semLado ? "Ainda sem lado" : nomeLado(d.lado)}</h3>}
            {semLado ? (
              <p className="dica">
                {nomes(pessoas)}: diga se é homem ou mulher para entrar na divisão de um dos lados.
              </p>
            ) : (
              <>
                <div className="divisao-colunas">
                  <div className="divisao-col">
                    <span className="col-titulo">Ficam com {d.hoje.length ? nomes(d.hoje) : "os líderes de hoje"}</span>
                    <span className="col-nomes">{d.ficam.length ? nomes(d.ficam) : "ninguém ainda"}</span>
                  </div>
                  <div className={`divisao-col divisao-col-nova${d.nova.length ? "" : " divisao-col-sem"}`}>
                    <span className="col-titulo">
                      {d.nova.length ? `Vão com ${nomes(d.nova)}${d.novaFutura ? " (futuro LT)" : " (LT)"}` : "Vão para a célula nova"}
                    </span>
                    {!d.nova.length && <span className="col-aviso">Falta {oLtDo(d.lado)} para liderar</span>}
                    <span className="col-nomes">{d.vao.length ? nomes(d.vao) : "ninguém ainda"}</span>
                  </div>
                </div>
                {!d.nova.length && noLado("potencial", d.lado) && (
                  <Botao pequeno onClick={abrirPotencial}>
                    Marcar {d.lado === "meninas" ? "futura LT" : "futuro LT"}
                  </Botao>
                )}
                {pessoas.length ? (
                  <div className="lista">
                    {pessoas.map((id) => {
                      const p = v.pessoas.get(id);
                      const e = etapaDe(v, id, hoje);
                      const destino = v.caminhada(id).destino;
                      return (
                        <div key={id} className="linha-divisao">
                          <FotoPessoa id={id} nome={p?.nome ?? ""} />
                          <div className="cresce">
                            <strong>{p?.nome}</strong>
                            <div>
                              {verCaminhada && <TagEtapa etapa={e.etapa} sugerida={e.sugerida} />}
                            </div>
                          </div>
                          <Opcoes
                            rotulo={`Com quem ${p?.nome} fica`}
                            valor={destino}
                            mudar={(x) => acao(() => salvarCaminhada(m, id, { destino: x === destino ? "" : x }))}
                            opcoes={[
                              { valor: "fica" as const, nome: comHoje ? `Com ${comHoje}` : "Fica", cor: "azul" as const },
                              { valor: "vai" as const, nome: comNova ? `Com ${comNova}` : "Vai", cor: "verde" as const },
                            ]}
                            trancado={!pode}
                            aoTrancado={() => avisar(porque("dividir", d.lado), "erro")}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <Vazio>Ninguém para dividir neste lado.</Vazio>
                )}
              </>
            )}
          </div>
        );
      })}
    </Folha>
  );
}

/** Dizer quem é menino e quem é menina (qualquer líder). Quem ainda está sem lado aparece primeiro. */
export function FolhaSeparar({ fechar }: { fechar: () => void }) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [todos, setTodos] = useState(false);
  const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo).sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const semLado = pessoas.filter(([, p]) => !p.grupo);
  const lista = todos ? pessoas : semLado;
  const OPC = GRUPOS.map((g) => ({ valor: g.id as Grupo | "", nome: g.um, cor: "azul" as const }));
  return (
    <Folha titulo="Meninos e meninas" fechar={fechar} rodape={<Botao largo onClick={fechar}>Pronto</Botao>}>
      <p className="dica">
        O lado de cada pessoa decide quem marca a presença e planeja: a liderança dos meninos ou a das meninas. Qualquer líder pode dizer o lado.
      </p>
      {lista.length ? (
        <div className="lista">
          {lista.map(([id, p]) => (
            <div key={id} className="linha-divisao">
              <FotoPessoa id={id} nome={p.nome} />
              <div className="cresce">
                <strong>{p.nome}</strong>
              </div>
              <Opcoes rotulo={`Lado de ${p.nome}`} valor={p.grupo ?? ""} mudar={(g) => acao(() => definirGrupo(m, id, g))} opcoes={OPC} />
            </div>
          ))}
        </div>
      ) : (
        <Vazio>Todo mundo já tem lado.</Vazio>
      )}
      {semLado.length !== pessoas.length && (
        <button type="button" className="link-botao" onClick={() => setTodos(!todos)}>
          {todos ? "Ver só quem está sem lado" : "Ver todo mundo (para trocar)"}
        </button>
      )}
    </Folha>
  );
}
