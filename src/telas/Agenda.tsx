import { CalendarDays, Clock, Lightbulb, MapPin, Pencil, Plus, ThumbsUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { apagarIdeia, confirmar, novaIdeia, novoId, salvarEvento, votar } from "../lib/acoes.ts";
import { dataLonga, dataValida, hojeISO, horaCurta, nomesDe, type Evento } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, Folha, Secao, SemAcesso, semAcesso, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const EVENTO_VAZIO: Evento = { titulo: "", data: "", hora: "", local: "", descricao: "", tipo: "extra" };

export function Agenda() {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const [editando, setEditando] = useState<{ id: string; e: Evento; criador: string | null } | null>(null);
  const [ideia, setIdeia] = useState("");
  const [verPassados, setVerPassados] = useState(false);
  const proximos = v.eventos.filter((e) => e.data >= hoje);
  const passados = v.eventos.filter((e) => e.data < hoje).reverse();
  const ideias = v.ideias.filter((i) => !v.ideiasEscondidas.has(i.id));

  if (!quem.pode("agenda", "ler") && !quem.pode("ideias", "ler"))
    return (
      <Tela titulo="Agenda">
        <SemAcesso tabela="agenda" />
      </Tela>
    );
  const verAgenda = quem.pode("agenda", "ler");
  const podeConfirmar = quem.pode("agenda", "confirmar");

  const cartaoEvento = (e: Evento & { id: string; criador: string | null }) => {
    const vao = v.confirmados.get(e.id) ?? [];
    const eu = quem.eu;
    const vou = !!eu && vao.includes(eu);
    return (
      <Cartao key={e.id}>
        <div className="linha-item">
          <div>
            <strong>{e.titulo}</strong>
            {e.tipo === "extra" && (
              <>
                {" "}
                <Tag cor="roxa">Extracélula</Tag>
              </>
            )}
          </div>
          {quem.pode("agenda", "editar", { autor: e.criador }) || quem.pode("agenda", "remover", { autor: e.criador }) ? (
            <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar" onClick={() => setEditando({ id: e.id, e, criador: e.criador })} />
          ) : (
            <Trancado texto={semAcesso("agenda", "editar")} />
          )}
        </div>
        <div className="cab-info">
          <span>
            <CalendarDays size={15} aria-hidden /> {dataLonga(e.data)}
            {e.hora && (
              <>
                {" "}
                <Clock size={15} aria-hidden /> {horaCurta(e.hora)}
              </>
            )}
          </span>
          {e.local && (
            <span>
              <MapPin size={15} aria-hidden /> {e.local}
            </span>
          )}
          {e.descricao && <span className="texto-quebra">{e.descricao}</span>}
        </div>
        <div className="linha-item confirmacao">
          <span className="dica">{vao.length ? `Vão: ${nomesDe(v, vao)}` : "Ninguém confirmou ainda"}</span>
          {eu &&
            e.data >= hoje &&
            (podeConfirmar ? (
              <Botao pequeno tipo={vou ? "primario" : "secundario"} onClick={() => acao(() => confirmar(m, e.id, !vou))}>
                {vou ? "Eu vou ✓" : "Eu vou"}
              </Botao>
            ) : (
              <Trancado texto={semAcesso("agenda", "confirmar")} />
            ))}
        </div>
      </Cartao>
    );
  };

  return (
    <Tela
      titulo="Agenda"
      acoes={
        verAgenda &&
        quem.pode("agenda", "criar") && (
          <Botao pequeno tipo="primario" icone={Plus} onClick={() => setEditando({ id: novoId(), e: { ...EVENTO_VAZIO }, criador: quem.eu })}>
            Evento
          </Botao>
        )
      }
    >
      <Secao titulo="Próximos">
        {!verAgenda ? (
          <SemAcesso tabela="agenda" compacto />
        ) : proximos.length ? (
          <div className="lista">{proximos.map(cartaoEvento)}</div>
        ) : (
          <Vazio>Nada marcado por enquanto.</Vazio>
        )}
      </Secao>

      {!quem.pode("ideias", "ler") ? (
        <Secao titulo="Ideias de extracélula">
          <SemAcesso tabela="ideias" compacto />
        </Secao>
      ) : (
      <Secao titulo="Ideias de extracélula" dica="Sugira o que fazer juntos e vote nas ideias dos outros.">
        {quem.eu && !quem.pode("ideias", "criar") && (
          <p className="dica">
            <Trancado texto={semAcesso("ideias", "criar")} /> Você não tem acesso para sugerir ideias.
          </p>
        )}
        {quem.eu && quem.pode("ideias", "criar") && (
          <form
            className="linha-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (ideia.trim())
                void acao(() => {
                  novaIdeia(m, ideia);
                  setIdeia("");
                }, "Ideia enviada");
            }}
          >
            <input value={ideia} onChange={(e) => setIdeia(e.target.value)} placeholder="Ex.: boliche, piquenique no parque…" maxLength={200} aria-label="Nova ideia" />
            <Botao submit tipo="primario" icone={Lightbulb} desativado={!ideia.trim()}>
              Sugerir
            </Botao>
          </form>
        )}
        {ideias.length ? (
          <div className="lista">
            {ideias.map((i) => {
              const votei = !!quem.eu && i.votos.includes(quem.eu);
              return (
                <Cartao key={i.id}>
                  <div className="linha-item">
                    <div>
                      <span className="texto-quebra">{i.texto}</span>
                      <div className="dica">de {v.pessoas.get(i.autor)?.nome ?? "alguém"}</div>
                    </div>
                    <div className="botoes-mini">
                      {quem.eu && quem.pode("ideias", "votar") ? (
                        <Botao pequeno tipo={votei ? "primario" : "secundario"} icone={ThumbsUp} onClick={() => acao(() => votar(m, i.id, !votei))}>
                          {String(i.votos.length)}
                        </Botao>
                      ) : (
                        <Tag>{i.votos.length} votos</Tag>
                      )}
                      {quem.pode("ideias", "remover", { autor: i.autor }) && (
                        <Botao
                          pequeno
                          tipo="fantasma"
                          icone={Trash2}
                          titulo="Tirar ideia"
                          onClick={() => confirm("Tirar esta ideia da lista?") && acao(() => apagarIdeia(m, i.id))}
                        />
                      )}
                    </div>
                  </div>
                  {verAgenda && quem.pode("agenda", "criar") && (
                    <Botao
                      pequeno
                      tipo="fantasma"
                      icone={CalendarDays}
                      onClick={() => setEditando({ id: novoId(), e: { ...EVENTO_VAZIO, titulo: i.texto.slice(0, 80) }, criador: quem.eu })}
                    >
                      Marcar como evento
                    </Botao>
                  )}
                </Cartao>
              );
            })}
          </div>
        ) : (
          <Vazio>Nenhuma ideia ainda.</Vazio>
        )}
      </Secao>
      )}

      {verAgenda && passados.length > 0 && (
        <Secao titulo="Já aconteceram" acao={<Botao pequeno tipo="fantasma" onClick={() => setVerPassados(!verPassados)}>{verPassados ? "Esconder" : `Ver ${passados.length}`}</Botao>}>
          {verPassados && <div className="lista">{passados.map(cartaoEvento)}</div>}
        </Secao>
      )}

      {editando && (
        <EditarEvento
          id={editando.id}
          inicial={editando.e}
          fechar={() => setEditando(null)}
          existe={v.eventos.some((e) => e.id === editando.id)}
          podeEditar={quem.pode("agenda", v.eventos.some((e) => e.id === editando.id) ? "editar" : "criar", { autor: editando.criador })}
          podeApagar={quem.pode("agenda", "remover", { autor: editando.criador })}
        />
      )}
    </Tela>
  );
}

function EditarEvento({
  id,
  inicial,
  fechar,
  existe,
  podeEditar,
  podeApagar,
}: {
  id: string;
  inicial: Evento;
  fechar: () => void;
  existe: boolean;
  podeEditar: boolean;
  podeApagar: boolean;
}) {
  const { m } = useCelula();
  const acao = useAcao();
  const [e, setE] = useState<Evento>(inicial);
  const valido = e.titulo.trim() && dataValida(e.data);
  return (
    <Folha
      titulo={existe ? "Editar evento" : "Novo evento"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {existe && podeApagar && (
            <Botao tipo="perigo" icone={Trash2} onClick={() => confirm("Apagar este evento?") && acao(() => (salvarEvento(m, id, null), fechar()), "Evento apagado")}>
              Apagar
            </Botao>
          )}
          <Botao tipo="primario" desativado={!valido || !podeEditar} onClick={() => acao(() => (salvarEvento(m, id, { ...e, titulo: e.titulo.trim() }), fechar()), "Salvo")}>
            Salvar
          </Botao>
        </div>
      }
    >
      {!podeEditar && (
        <p className="dica">
          <Trancado texto={semAcesso("agenda", "editar")} /> Você pode apagar, mas não tem acesso para editar este evento.
        </p>
      )}
      <Campo rotulo="O que é" valor={e.titulo} mudar={(x) => setE({ ...e, titulo: x })} placeholder="Ex.: Boliche da célula" autoFocus />
      <Seletor
        rotulo="Tipo"
        valor={e.tipo}
        mudar={(x) => setE({ ...e, tipo: x })}
        opcoes={[
          { valor: "extra", nome: "Extracélula (sair juntos)" },
          { valor: "evento", nome: "Evento da igreja / outro" },
        ]}
      />
      <div className="duas-colunas">
        <Campo rotulo="Data" tipo="date" valor={e.data} mudar={(x) => setE({ ...e, data: x })} />
        <Campo rotulo="Hora" tipo="time" valor={e.hora} mudar={(x) => setE({ ...e, hora: x })} />
      </div>
      <Campo rotulo="Local" valor={e.local} mudar={(x) => setE({ ...e, local: x })} />
      <Campo rotulo="Detalhes" valor={e.descricao} mudar={(x) => setE({ ...e, descricao: x })} multilinha />
    </Folha>
  );
}
