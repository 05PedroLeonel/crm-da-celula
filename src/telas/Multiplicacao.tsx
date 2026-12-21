// Multiplicação: a visão do líder para pensar no futuro da célula. As 5 submetas (anfitrião, presença de Deus,
// líder em treinamento, membros novos e data), a etapa de cada pessoa (ganhar, consolidar, servir, enviar) e o
// planejamento da célula nova, tudo ligado ao que a célula já preenche no site. Só líderes.
import { ChevronRight, Circle, CircleAlert, CircleCheck, CircleDot, Minus, Plus } from "lucide-react";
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
  pendenciasDaMultiplicacao,
  pessoasDo,
  podeNoLado,
  ritmoDe,
  semanasPassadas,
  submetas,
  type Filtro,
  type Submeta,
  type SubmetaId,
} from "../lib/multiplicacao.ts";
import { Botao, Campo, Cartao, Folha, FotoPessoa, Opcoes, SemAcesso, Secao, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { EscolherMeuLado } from "./Presenca.tsx";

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

export function Multiplicacao() {
  const { v, quem, ir } = useCelula();
  const meu = grupoDaPessoa(quem.pessoa);
  const [filtro, setFiltro] = useState<Filtro>(() => filtroInicial(v, meu));
  const [folha, setFolha] = useState<FolhaAberta>(null);
  if (!quem.lider)
    return (
      <Tela titulo="Multiplicação">
        <SemAcesso tabela="multiplicacao" />
      </Tela>
    );
  const hoje = hojeISO();
  const f: Filtro = v.separarGrupos ? (filtro === "todos" ? "celula" : filtro) : "todos";
  const sm = submetas(v, f, hoje);
  const prontas = sm.filter((s) => s.status === "pronta").length;
  const faltam = sm.filter((s) => s.status !== "pronta").map((s) => s.nome.toLowerCase().replace("deus", "Deus"));
  const pend = pendenciasDaMultiplicacao(v, meu, f, hoje);
  const ids = pessoasDo(v, f).filter((id) => contaNaMeta(v, id));
  const etapas = contarEtapas(v, ids, hoje);
  const pot = (tipo: "lt" | "anfitriao") => ids.filter((id) => v.avaliacao(id).potencial === tipo);
  const destinos = { fica: 0, vai: 0, "": 0 };
  for (const id of ids) destinos[v.caminhada(id).destino]++;
  const mult = v.multiplicacao;
  const abrirPendencia = (alvo: string) => (alvo.startsWith("folha:") ? setFolha(alvo === "folha:pessoas" ? "sugeridas" : (alvo.slice(6) as FolhaAberta)) : ir(alvo));

  return (
    <Tela titulo="Multiplicação" subtitulo={mult.data ? `Data da multiplicação: ${dataBR(mult.data)}` : "Organizar a semana e planejar o futuro"}>
      {v.separarGrupos && !meu && <EscolherMeuLado />}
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

      <Cartao className="mult-resumo">
        <div className="mult-numero">
          <strong>
            {prontas} de {sm.length}
          </strong>
          <span>submetas prontas{f !== "celula" && f !== "todos" ? ` · ${nomeLado(f).toLowerCase()}` : ""}</span>
        </div>
        <div className="mult-barra" role="img" aria-label={`${prontas} de ${sm.length} submetas prontas`}>
          {sm.map((s) => (
            <span key={s.id} className={`mult-barra-${s.status}`} />
          ))}
        </div>
        <p className="dica">
          {prontas === sm.length
            ? "As 5 submetas estão prontas: hora de conversar com o supervisor sobre a multiplicação!"
            : `Falta: ${juntarNomes(faltam)}.`}
        </p>
      </Cartao>

      <Secao titulo="As 5 submetas">
        <div className="passos">
          {sm.map((s) => (
            <LinhaSubmeta key={s.id} s={s} mostrarGeral={v.separarGrupos && f !== "celula"} onClick={() => setFolha(s.id)} />
          ))}
        </div>
      </Secao>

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

      <Secao titulo="Planejamento" dica={v.separarGrupos ? "Cada lado planeja o seu: o outro lado aparece com cadeado." : undefined}>
        <div className="lista">
          <CartaoPlano titulo="Futuro LT" ids={pot("lt")} vazio="Ninguém marcado ainda" onClick={() => setFolha("pot:lt")} />
          <CartaoPlano titulo="Futuro anfitrião" ids={pot("anfitriao")} vazio="Ninguém marcado ainda" onClick={() => setFolha("pot:anfitriao")} />
          <Cartao onClick={() => setFolha("divisao")}>
            <div className="linha-item">
              <div>
                <strong>Divisão da célula</strong>
                <div className="dica">
                  Fica: {destinos.fica} · Vai com a nova: {destinos.vai}
                  {destinos[""] ? ` · a definir: ${destinos[""]}` : ""}
                </div>
              </div>
              <ChevronRight size={18} aria-hidden className="menu-seta" />
            </div>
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
      {folha === "divisao" && <FolhaDivisao filtro={f} fechar={() => setFolha(null)} />}
      {folha === "separar" && <FolhaSeparar fechar={() => setFolha(null)} />}
    </Tela>
  );
}

function LinhaSubmeta({ s, mostrarGeral, onClick }: { s: Submeta; mostrarGeral: boolean; onClick: () => void }) {
  const Icone = s.status === "pronta" ? CircleCheck : s.status === "andando" ? CircleDot : Circle;
  return (
    <button type="button" className={`passo submeta submeta-${s.status}${s.status === "pronta" ? " passo-feito" : ""}`} onClick={onClick}>
      <Icone size={22} aria-hidden className="passo-icone" />
      <span className="passo-texto">
        <strong>
          {s.nome}
          {mostrarGeral && s.geral && <span className="submeta-geral">célula toda</span>}
        </strong>
        <span>{s.texto}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="menu-seta" />
    </button>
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

function CartaoPlano({ titulo, ids, vazio, onClick }: { titulo: string; ids: string[]; vazio: string; onClick: () => void }) {
  const { v } = useCelula();
  return (
    <Cartao onClick={onClick}>
      <div className="linha-item">
        <div className="cresce">
          <strong>{titulo}</strong>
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
            <div className="dica">{vazio}</div>
          )}
        </div>
        <ChevronRight size={18} aria-hidden className="menu-seta" />
      </div>
    </Cartao>
  );
}

/** Uma pessoa na lista do líder: etapa, presença e cursos (toque abre o perfil). */
function LinhaPessoa({ id, mostrarLado, hoje, extra }: { id: string; mostrarLado?: boolean; hoje: string; extra?: string }) {
  const { v, ir } = useCelula();
  const p = v.pessoas.get(id);
  if (!p) return null;
  const e = etapaDe(v, id, hoje);
  const fr = frequencia(v, id, 8, hoje);
  const c = v.caminhada(id);
  const feitos = TRILHA.filter((t) => c.cursos[t.id] === "feito").length;
  const lado = ladoDe(v, id);
  return (
    <Cartao onClick={() => ir(`/pessoa/${id}`)}>
      <div className="linha-icone">
        <FotoPessoa id={id} nome={p.nome} />
        <div className="cresce">
          <div className="linha-item">
            <strong>{p.nome}</strong>
            <TagEtapa etapa={e.etapa} sugerida={e.sugerida} />
          </div>
          <div className="dica">
            {[
              mostrarLado && lado !== "todos" ? (lado === "meninos" ? "Menino" : "Menina") : mostrarLado ? "Sem lado" : "",
              p.cargo === "visitante" ? "Visitante" : nomeCargo(p.cargo),
              fr.de ? `veio ${fr.veio} de ${fr.de}` : "sem presença ainda",
              `${feitos} de ${TRILHA.length} cursos`,
              batizado(c.batismo) ? "batizado" : c.batismo === "nao" ? "não batizado" : "",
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
        <Botao tipo="primario" largo onClick={() => acao(() => (salvarAnfitriao(m, fora ? { ...a, pessoa: null } : { ...a, nome: "" }), fechar()), "Anfitrião salvo")}>
          Salvar
        </Botao>
      }
    >
      <p className="dica">Quem vai abrir a casa para a célula nova. É um só para a célula toda: qualquer líder altera.</p>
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
  const { v, ir } = useCelula();
  const semanas = semanasPassadas(v).slice(0, 8);
  const lados: Lado[] = v.separarGrupos ? (filtro === "celula" ? ["meninos", "meninas"] : [filtro as Lado]) : ["todos"];
  return (
    <Folha titulo="Presença de Deus" fechar={fechar}>
      <p className="dica">
        Depois de cada célula, na tela de presença, cada lado responde se a presença de Deus foi nítida. A submeta fica pronta quando foi nítida em pelo
        menos 3 das últimas 4 células.
      </p>
      {semanas.length ? (
        <div className="lista">
          {semanas.map((s) => {
            const pr = v.presenca(s.id);
            const geral = deusNaSemana(v, s.id, filtro);
            return (
              <Cartao key={s.id} onClick={() => ir(`/presenca/${s.id}`)}>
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
  const { v, ir } = useCelula();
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
              const itens = [
                { ok: batizado(c.batismo), nome: "Batizado" },
                { ok: c.cursos.encontro === "feito", nome: "Encontro com Deus" },
                { ok: c.cursos.mova1 === "feito", nome: "Mova 1" },
                { ok: c.cursos.mova2 === "feito", nome: "Mova 2" },
                { ok: fr.de > 0 && fr.veio / fr.de >= 0.75, nome: fr.de ? `Presença ${fr.veio}/${fr.de}` : "Presença" },
              ];
              return (
                <Cartao key={id} onClick={() => ir(`/pessoa/${id}`)}>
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
  const meu = grupoDaPessoa(quem.pessoa);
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
            acao(() => {
              for (const l of lados) if (metas[l] !== v.multiplicacao.metas[l] && podeNoLado(v, quem.lider, meu, l)) salvarMeta(m, l, metas[l]);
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
        const pode = podeNoLado(v, quem.lider, meu, l);
        const tem = pessoasDo(v, l).filter((id) => contaNaMeta(v, id)).length;
        return (
          <div key={l} className="linha-meta">
            <div className="cresce">
              <strong>{`Meta ${dosLado(l)}`}</strong>
              <div className="dica">
                Hoje: {tem} {tem === 1 ? "pessoa" : "pessoas"}
                {!pode ? ` · só ${liderancaDo(l)} altera` : ""}
              </div>
            </div>
            {!pode && <Trancado texto={`Só ${liderancaDo(l)} altera`} />}
            <Numero
              rotulo={`Meta ${dosLado(l)}`}
              valor={metas[l] ?? 0}
              mudar={(n) => setMetas({ ...metas, [l]: n })}
              trancado={!pode}
              aoTrancado={() => avisar(`Só ${liderancaDo(l)} altera esta meta.`, "erro")}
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
      <p className="dica">
        {frequentes} {frequentes === 1 ? "vem" : "vêm"} com frequência (3 de cada 4 células) · {novos.length} {novos.length === 1 ? "chegou" : "chegaram"} nos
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
        <Botao tipo="primario" largo onClick={() => acao(() => (salvarDataDeMultiplicacao(m, data), fechar()), data ? "Data salva" : "Data tirada")}>
          Salvar
        </Botao>
      }
    >
      <p className="dica">A data é a mesma para a célula toda: qualquer líder altera.</p>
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
  const { m, v, quem, avisar } = useCelula();
  const acao = useAcao();
  const meu = grupoDaPessoa(quem.pessoa);
  const ids = pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id) && v.pessoas.get(id)?.cargo !== "lt");
  const nome = tipo === "lt" ? "futuro LT" : "futuro anfitrião";
  return (
    <Folha titulo={tipo === "lt" ? "Futuro LT" : "Futuro anfitrião"} fechar={fechar} rodape={<Botao largo onClick={fechar}>Pronto</Botao>}>
      <p className="dica">
        Toque para marcar quem tem potencial de {tipo === "lt" ? "ser líder em treinamento" : "abrir a casa"}. É o mesmo potencial da tela Liderança.
      </p>
      {ids.length ? (
        <div className="chips">
          {ids.map((id) => {
            const sel = v.avaliacao(id).potencial === tipo;
            const lado = ladoDe(v, id);
            const pode = podeNoLado(v, quem.lider, meu, lado);
            return (
              <button
                key={id}
                type="button"
                className={`chip${sel ? " chip-sel" : ""}${pode ? "" : " chip-trancado"}`}
                aria-pressed={sel}
                onClick={() =>
                  pode
                    ? acao(() => salvarPotencial(m, id, sel ? "" : tipo), sel ? `Tirado de ${nome}` : `Marcado como ${nome}`)
                    : avisar(`Só ${liderancaDo(lado)} altera.`, "erro")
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

function FolhaDivisao({ filtro, fechar }: { filtro: Filtro; fechar: () => void }) {
  const { m, v, quem, avisar } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const meu = grupoDaPessoa(quem.pessoa);
  const ids = pessoasDo(v, filtro).filter((id) => contaNaMeta(v, id));
  const vao = ids.filter((id) => v.caminhada(id).destino === "vai");
  const ficam = ids.filter((id) => v.caminhada(id).destino === "fica");
  const fortes = (xs: string[]) => xs.filter((id) => ["servir", "enviar"].includes(etapaDe(v, id, hoje).etapa)).length;
  const OPC = [
    { valor: "" as const, nome: "A definir", cor: "neutra" as const },
    { valor: "fica" as const, nome: "Fica", cor: "azul" as const },
    { valor: "vai" as const, nome: "Vai", cor: "verde" as const },
  ];
  return (
    <Folha titulo="Divisão da célula" fechar={fechar} rodape={<Botao largo onClick={fechar}>Pronto</Botao>}>
      <p className="dica">
        Quem fica nesta célula e quem vai com a nova. Equilibre: quem está em Servir e Enviar ajuda cada célula a começar forte.
      </p>
      <div className="divisao-resumo">
        <div>
          <strong>{ficam.length}</strong>
          <span>ficam · {fortes(ficam)} em servir/enviar</span>
        </div>
        <div>
          <strong>{vao.length}</strong>
          <span>vão · {fortes(vao)} em servir/enviar</span>
        </div>
      </div>
      <div className="lista">
        {ids.map((id) => {
          const p = v.pessoas.get(id);
          const lado = ladoDe(v, id);
          const pode = podeNoLado(v, quem.lider, meu, lado);
          const e = etapaDe(v, id, hoje);
          return (
            <div key={id} className="linha-divisao">
              <FotoPessoa id={id} nome={p?.nome ?? ""} />
              <div className="cresce">
                <strong>{p?.nome}</strong>
                <div>
                  <TagEtapa etapa={e.etapa} sugerida={e.sugerida} />
                </div>
              </div>
              <Opcoes
                rotulo={`Destino de ${p?.nome}`}
                valor={v.caminhada(id).destino}
                mudar={(destino) => acao(() => salvarCaminhada(m, id, { destino }))}
                opcoes={OPC}
                trancado={!pode}
                aoTrancado={() => avisar(`Só ${liderancaDo(lado)} altera.`, "erro")}
              />
            </div>
          );
        })}
      </div>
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
