import { partesAbertas } from "../lib/partes.ts";
import { Check, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { definirGrupo, responderPresencaDeDeus, salvarPresencaDoLado } from "../lib/acoes.ts";
import { DEUS, GRUPOS, dataLonga, dosLado, hojeISO, nomeLado, type Deus, type Grupo, type Lado, type Visao } from "../lib/modelo.ts";
import { grupoDaPessoa, liderancaDo, ladoDe, marcadaNoLado, podeNoLado } from "../lib/multiplicacao.ts";
import { Botao, Campo, Cartao, FotoPessoa, Opcoes, Secao, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { FolhaSeparar } from "./Multiplicacao.tsx";
import { BotaoSemCelula, SemanaSemCelula } from "./SemCelula.tsx";

const COR_DEUS = { sim: "verde", parcial: "amarela", nao: "vermelha" } as const;
const OPCOES_DEUS = DEUS.map((d) => ({ valor: d.id as Deus | "", nome: d.nome, cor: COR_DEUS[d.id] }));

interface DadosLado {
  visitantes: string;
  obs: string;
  deus: Deus | "";
}

/** Pessoas ativas de um lado: quem é da célula primeiro (por nome), depois os visitantes (os mais novos primeiro). */
function pessoasDoLado(v: Visao, lado: Lado): string[] {
  const ids = [...v.pessoas.entries()].filter(([id, p]) => p.ativo && ladoDe(v, id) === lado);
  const membros = ids.filter(([, p]) => p.cargo !== "visitante").sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const visitantes = ids.filter(([, p]) => p.cargo === "visitante").sort((a, b) => b[1].criadoEm - a[1].criadoEm);
  return [...membros, ...visitantes].map(([id]) => id);
}

/**
 * Presença e faltas: só líderes. Separando meninos e meninas, cada lado marca a sua (o líder os meninos, a
 * líder as meninas); o outro lado aparece, com cadeado. Na mesma tela, a pergunta da semana: a presença de Deus
 * foi nítida?
 */
export function Presenca({ sid }: { sid?: string }) {
  const { m, v, quem, ir, avisar } = useCelula();
  const acao = useAcao();
  const semana = v.semanas.find((s) => s.id === sid);
  const salva = sid ? v.presenca(sid) : null;
  const meu = grupoDaPessoa(quem.pessoa);
  const separar = v.separarGrupos;
  const meuLado: Lado | null = separar ? meu : "todos";
  const editaveis = (sid ? [...v.pessoas.keys()] : []).filter((id) => v.pessoas.get(id)?.ativo && podeNoLado(v, quem.lider, meu, ladoDe(v, id)));
  const inicial = () => ({
    marcas: Object.fromEntries(editaveis.map((id) => [id, !!salva?.presentes.includes(id)])) as Record<string, boolean>,
    dados: { visitantes: "", obs: "", deus: "" as Deus | "", ...(meuLado && salva ? { ...salva.lados[meuLado] } : {}) } as DadosLado,
  });
  const [estado, setEstado] = useState(inicial);
  const [mexeu, setMexeu] = useState(false);
  const [separando, setSeparando] = useState(false);
  const chave = JSON.stringify([salva, editaveis]);
  useEffect(() => {
    if (!mexeu && salva) setEstado(inicial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  if (!quem.lider)
    return (
      <Tela titulo="Presença" voltar={() => history.back()}>
        <Vazio>Só os líderes marcam e veem a presença.</Vazio>
      </Tela>
    );
  if (!semana || !sid || !salva)
    return (
      <Tela titulo="Presença" voltar={() => ir("/semana")}>
        <Vazio>Semana não encontrada.</Vazio>
      </Tela>
    );
  if (semana.semCelula)
    return (
      <Tela titulo="Presença" subtitulo={dataLonga(semana.data)} voltar={() => ir(`/semana/${sid}`)}>
        <p className="dica">Não precisa marcar a presença desta semana.</p>
        <SemanaSemCelula s={v.semana(sid)} />
      </Tela>
    );

  const marcou = (id: string) => (id in estado.marcas ? estado.marcas[id] : salva.presentes.includes(id));
  const alternar = (id: string) => {
    if (!(id in estado.marcas)) {
      avisar(`Só ${liderancaDo(ladoDe(v, id))} marca a presença de ${v.pessoas.get(id)?.nome.split(" ")[0] ?? "quem é desse lado"}.`, "erro");
      return;
    }
    setMexeu(true);
    setEstado({ ...estado, marcas: { ...estado.marcas, [id]: !estado.marcas[id] } });
  };
  const mudarDados = (d: Partial<DadosLado>) => (setMexeu(true), setEstado({ ...estado, dados: { ...estado.dados, ...d } }));
  // Quem faltou nas duas últimas células do lado dela (antes desta).
  const anteriores = (lado: Lado) =>
    v.semanas.filter((s) => s.data < semana.data && !s.semCelula && marcadaNoLado(v.presenca(s.id), lado)).slice(0, 2);
  const faltouSeguido = (id: string) => {
    const a = anteriores(ladoDe(v, id));
    return a.length === 2 && a.every((s) => !v.presenca(s.id).presentes.includes(id));
  };

  const ordem: Lado[] = separar ? [...(meu ? [meu] : []), ...GRUPOS.map((g) => g.id).filter((g) => g !== meu), "todos"] : ["todos"];
  const salvar = () =>
    acao(() => {
      if (!meuLado) throw new Error("Escolha primeiro se você cuida dos meninos ou das meninas.");
      salvarPresencaDoLado(m, sid, meuLado, estado.marcas, estado.dados);
      setMexeu(false);
    }, separar && meu ? `Presença ${dosLado(meu)} salva` : "Presença salva");

  return (
    <Tela titulo="Presença" subtitulo={dataLonga(semana.data)} voltar={() => ir(`/semana/${sid}`)}>
      <p className="dica">
        Só os líderes veem esta tela.
        {separar ? " Cada lado marca a sua presença: o outro lado aparece com cadeado." : ""}
      </p>
      <div className="presenca-sem-celula">
        <BotaoSemCelula s={v.semana(sid)} />
      </div>
      {separar && !meu && <EscolherMeuLado />}

      {ordem.map((lado) => {
        const ids = pessoasDoLado(v, lado);
        if (lado === "todos" && separar && !ids.length) return null;
        const pode = podeNoLado(v, quem.lider, meu, lado);
        const vieram = ids.filter(marcou).length;
        const titulo = lado === "todos" ? (separar ? "Ainda sem lado" : "Quem veio") : nomeLado(lado);
        const dadosDoLado = lado === meuLado ? estado.dados : salva.lados[lado];
        return (
          <Secao
            key={lado}
            titulo={`${titulo}${ids.length ? ` · ${vieram} de ${ids.length}` : ""}`}
            acao={!pode && <Trancado texto={`Só ${liderancaDo(lado)} altera`} />}
            dica={
              lado === "todos" && separar ? (
                <>
                  Qualquer líder marca.{" "}
                  <button type="button" className="link-botao" onClick={() => setSeparando(true)}>
                    Dizer quem é homem ou mulher
                  </button>
                </>
              ) : !pode ? (
                `Quem marca é ${liderancaDo(lado)}${marcadaNoLado(salva, lado) ? "" : " (ainda não marcou)"}.`
              ) : undefined
            }
          >
            {ids.length ? (
              <div className={`lista-presenca${pode ? "" : " lista-presenca-trancada"}`}>
                {ids.map((id) => {
                  const x = v.pessoas.get(id);
                  if (!x) return null;
                  const veio = marcou(id);
                  return (
                    <button key={id} type="button" className={`presenca${veio ? " presenca-sim" : ""}`} aria-pressed={veio} onClick={() => alternar(id)}>
                      <FotoPessoa id={id} nome={x.nome} />
                      <span className="presenca-nome">
                        {x.nome}
                        {x.cargo === "visitante" && <Tag cor="amarela">visitante</Tag>}
                      </span>
                      {!veio && pode && faltouSeguido(id) && <span className="tag tag-amarela">faltou as 2 últimas</span>}
                      <span className="presenca-marca">{veio && <Check size={18} aria-hidden />}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <Vazio>{lado === "todos" ? "Cadastre as pessoas primeiro." : `Ninguém marcado como ${lado === "meninos" ? "menino" : "menina"} ainda.`}</Vazio>
            )}
            {lado !== "todos" || !separar ? (
              pode && lado === meuLado ? (
                <Cartao>
                  <div className="campo">
                    <span className="campo-rotulo">A presença de Deus foi nítida?</span>
                    <Opcoes rotulo="A presença de Deus foi nítida?" valor={estado.dados.deus} mudar={(deus) => mudarDados({ deus })} opcoes={OPCOES_DEUS} largo />
                  </div>
                  <Campo rotulo="Outros visitantes" valor={estado.dados.visitantes} mudar={(x) => mudarDados({ visitantes: x })} placeholder="Nomes de quem visitou sem cadastro" multilinha linhas={2} />
                  <Campo rotulo="Observações" valor={estado.dados.obs} mudar={(x) => mudarDados({ obs: x })} multilinha linhas={2} />
                </Cartao>
              ) : (
                (dadosDoLado.deus || dadosDoLado.visitantes || dadosDoLado.obs) && (
                  <Cartao>
                    {dadosDoLado.deus && (
                      <p>
                        Presença de Deus: <Tag cor={COR_DEUS[dadosDoLado.deus]}>{DEUS.find((d) => d.id === dadosDoLado.deus)?.nome}</Tag>
                      </p>
                    )}
                    {dadosDoLado.visitantes && <p className="dica texto-quebra">Visitantes: {dadosDoLado.visitantes}</p>}
                    {dadosDoLado.obs && <p className="dica texto-quebra">{dadosDoLado.obs}</p>}
                  </Cartao>
                )
              )
            ) : null}
          </Secao>
        );
      })}

      {meuLado && (
        <div className="rodape-fixo">
          <Botao tipo="primario" largo onClick={salvar}>
            {separar ? `Salvar presença ${dosLado(meuLado)}` : "Salvar presença"}
          </Botao>
        </div>
      )}
      {separando && <FolhaSeparar fechar={() => setSeparando(false)} />}
    </Tela>
  );
}

/** Líder ainda sem lado: escolhe se cuida dos meninos ou das meninas (fica na pessoa dele). */
export function EscolherMeuLado() {
  const { m, quem, ir } = useCelula();
  const acao = useAcao();
  if (!quem.eu)
    return (
      <Cartao className="cartao-espera">
        <div className="linha-icone">
          <Users size={22} aria-hidden />
          <div>
            <strong>Quem é você neste aparelho?</strong>
            <div className="dica">Ligue este aparelho à sua pessoa para marcar a presença e planejar o seu lado (meninos ou meninas).</div>
          </div>
        </div>
        <Botao tipo="primario" onClick={() => ir("/config")}>
          Escolher em Configurações
        </Botao>
      </Cartao>
    );
  return (
    <Cartao className="cartao-espera">
      <div className="linha-icone">
        <Users size={22} aria-hidden />
        <div>
          <strong>Você cuida dos meninos ou das meninas?</strong>
          <div className="dica">É o seu lado: você marca a presença e planeja dele. O outro lado você vê, mas não altera.</div>
        </div>
      </div>
      <div className="botoes">
        {GRUPOS.map((g) => (
          <Botao key={g.id} tipo="primario" onClick={() => acao(() => definirGrupo(m, quem.eu as string, g.id), `Você cuida ${g.dos}`)}>
            {g.nome}
          </Botao>
        ))}
      </div>
    </Cartao>
  );
}

/** Na semana: a pergunta rápida "a presença de Deus foi nítida?" do lado de quem está no aparelho. */
export function PerguntaDeus({ sid }: { sid: string }) {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const semana = v.semanas.find((s) => s.id === sid);
  if (!quem.pode("multiplicacao", "deus") || !partesAbertas(m).has("multiplicacao") || !semana || semana.data > hojeISO()) return null;
  const meu = grupoDaPessoa(quem.pessoa);
  // quem foi liberado e não tem lado responde pelos dois; líder sem lado escolhe o dele na presença
  const lados: Lado[] = !v.separarGrupos ? ["todos"] : meu ? [meu] : quem.lider ? [] : GRUPOS.map((g) => g.id);
  const pr = v.presenca(sid);
  const outros = v.separarGrupos ? GRUPOS.map((g) => g.id).filter((g) => !lados.includes(g)) : [];
  return (
    <Cartao>
      {!lados.length && <span className="dica">A presença de Deus foi nítida? Escolha primeiro, na presença, se você cuida dos meninos ou das meninas.</span>}
      {lados.map((lado) => (
        <div key={lado} className="campo">
          <span className="campo-rotulo">A presença de Deus foi nítida{lado !== "todos" ? ` (${lado})` : ""}?</span>
          <Opcoes
            rotulo="A presença de Deus foi nítida?"
            valor={pr.lados[lado].deus}
            mudar={(d) => acao(() => responderPresencaDeDeus(m, sid, lado, d), "Resposta salva")}
            opcoes={OPCOES_DEUS}
            largo
          />
        </div>
      ))}
      {outros.map((g: Grupo) => {
        const d = pr.lados[g].deus;
        return (
          <p key={g} className="dica">
            {nomeLado(g)}: {d ? <Tag cor={COR_DEUS[d]}>{DEUS.find((x) => x.id === d)?.nome}</Tag> : "ainda não respondeu"}
          </p>
        );
      })}
    </Cartao>
  );
}
