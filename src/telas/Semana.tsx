import {
  CalendarX,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  Clock,
  MapPin,
  Megaphone,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  abrirSemana,
  apagarSemana,
  linkConvite,
  linkDaCelula,
  novoId,
  salvarCabecalho,
  salvarFuncaoSemana,
  salvarMomento,
} from "../lib/acoes.ts";
import { aCobrar, linkCompartilhar, linkWhats, mensagemDeCobranca, mensagemDoGrupo, pendencias } from "../lib/mensagem.ts";
import {
  dataLonga,
  dataValida,
  funcaoPreenchida,
  hojeISO,
  horaCurta,
  horaValida,
  primeiroNome,
  proximoDia,
  quemNaSemana,
  somarDias,
  type CabSemana,
  type Momento,
  type SemanaVista,
} from "../lib/modelo.ts";
import {
  Botao,
  BotaoCopiar,
  BotaoWhats,
  Campo,
  Cartao,
  Folha,
  Responsaveis,
  Secao,
  SemAcesso,
  semAcesso,
  Seletor,
  Tag,
  Tela,
  Trancado,
  Vazio,
} from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { PerguntaDeus } from "./Presenca.tsx";
import { BotaoSemCelula, FolhaSemCelula, SemanaSemCelula, jaPassou, textoSemCelula } from "./SemCelula.tsx";

export function Semana({ sid }: { sid?: string }) {
  const { v, quem, ir, m } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const ordenadas = [...v.semanas].sort((a, b) => a.data.localeCompare(b.data));
  const escolhida =
    (sid && ordenadas.find((s) => s.id === sid)) ||
    ordenadas.find((s) => s.data >= hoje) ||
    ordenadas[ordenadas.length - 1];
  const [novaData, setNovaData] = useState(proximoDia(v.padrao.dia, hoje));

  if (!quem.pode("semana", "ler"))
    return (
      <Tela titulo="Semana">
        <SemAcesso tabela="semana" />
      </Tela>
    );

  if (!escolhida)
    return (
      <Tela titulo="Semana">
        <Vazio>Nenhuma semana aberta ainda.</Vazio>
        {quem.pode("semana", "criar") && (
          <Cartao>
            <Campo rotulo="Data da célula" tipo="date" valor={novaData} mudar={setNovaData} />
            <Botao
              tipo="primario"
              icone={Plus}
              largo
              desativado={!dataValida(novaData)}
              onClick={() => acao(() => ir(`/semana/${abrirSemana(m, novaData)}`), "Semana aberta")}
            >
              Abrir semana
            </Botao>
          </Cartao>
        )}
      </Tela>
    );

  const i = ordenadas.findIndex((s) => s.id === escolhida.id);
  const anterior = ordenadas[i - 1];
  const proxima = ordenadas[i + 1];
  const s = v.semana(escolhida.id);

  return (
    <Tela
      titulo={dataLonga(s.cab.data)}
      subtitulo={
        s.semCelula
          ? textoSemCelula(jaPassou(s.cab, hoje))
          : s.cab.data < hoje
            ? "Já passou"
            : s.cab.data === hoje
              ? "É hoje!"
              : "Organização da semana"
      }
      acoes={
        <div className="navegar">
          <Botao pequeno tipo="fantasma" icone={ChevronLeft} titulo="Semana anterior" desativado={!anterior} onClick={() => anterior && ir(`/semana/${anterior.id}`)} />
          <Botao pequeno tipo="fantasma" icone={ChevronRight} titulo="Próxima semana" desativado={!proxima} onClick={() => proxima && ir(`/semana/${proxima.id}`)} />
        </div>
      }
    >
      {s.semCelula ? (
        <SemanaSemCelula s={s} />
      ) : (
        <>
          <Cabecalho s={s} />
          <Pendencias s={s} />
          <Momentos s={s} />
          <FuncoesDaSemana s={s} />
          {quem.pode("mensagens", "ler") ? (
            <WhatsApp s={s} />
          ) : (
            <Secao titulo="WhatsApp">
              <SemAcesso tabela="mensagens" compacto />
            </Secao>
          )}
        </>
      )}
      {!quem.lider && !s.semCelula && <PerguntaDeus sid={s.id} />}
      {quem.lider && !s.semCelula && (
        <Secao titulo="Depois da célula">
          <PerguntaDeus sid={s.id} />
          <div className="botoes">
            <Botao icone={ClipboardCheck} onClick={() => ir(`/presenca/${s.id}`)}>
              Presença e faltas
            </Botao>
          </div>
        </Secao>
      )}
      {quem.pode("semana", "remover") && (
        <ApagarSemana
          aoApagar={() =>
            acao(() => {
              apagarSemana(m, s.id);
              ir("/semana");
            }, "Semana apagada")
          }
        />
      )}
      {quem.pode("semana", "criar") && !proxima && <AbrirOutra />}
    </Tela>
  );
}

function Cabecalho({ s }: { s: SemanaVista }) {
  const { m, quem } = useCelula();
  const acao = useAcao();
  const [editando, setEditando] = useState(false);
  const [cab, setCab] = useState<CabSemana>(s.cab);
  const valido = horaValida(cab.inicio) && horaValida(cab.fim);
  return (
    <Cartao destaque>
      <div className="linha-item">
        <div className="cab-info">
          <span>
            <Clock size={16} aria-hidden /> Início {horaCurta(s.cab.inicio)} · término previsto {horaCurta(s.cab.fim)}
          </span>
          <span>
            <MapPin size={16} aria-hidden /> {s.cab.local || "Local a definir"}
          </span>
          {s.cab.obs && <span className="dica">{s.cab.obs}</span>}
          <span className="cab-sem-celula">
            <BotaoSemCelula s={s} claro />
          </span>
        </div>
        {quem.pode("semana", "editar") ? (
          <Botao
            pequeno
            tipo="fantasma"
            icone={Pencil}
            titulo="Editar horário e local"
            onClick={() => {
              setCab(s.cab);
              setEditando(true);
            }}
          />
        ) : (
          <Trancado texto={semAcesso("semana", "editar")} />
        )}
      </div>
      {editando && (
        <Folha
          titulo="Horário e local"
          fechar={() => setEditando(false)}
          rodape={
            <Botao
              tipo="primario"
              largo
              desativado={!valido}
              onClick={() =>
                acao(() => {
                  salvarCabecalho(m, s.id, cab);
                  setEditando(false);
                }, "Salvo")
              }
            >
              Salvar
            </Botao>
          }
        >
          <div className="duas-colunas">
            <Campo rotulo="Início" tipo="time" valor={cab.inicio} mudar={(x) => setCab({ ...cab, inicio: x })} />
            <Campo rotulo="Término previsto" tipo="time" valor={cab.fim} mudar={(x) => setCab({ ...cab, fim: x })} />
          </div>
          <Campo rotulo="Local" valor={cab.local} mudar={(x) => setCab({ ...cab, local: x })} placeholder="Casa de quem?" />
          <Campo rotulo="Recado (vai no fim da mensagem)" valor={cab.obs} mudar={(x) => setCab({ ...cab, obs: x })} multilinha linhas={2} />
        </Folha>
      )}
    </Cartao>
  );
}

function Pendencias({ s }: { s: SemanaVista }) {
  const { v } = useCelula();
  const falta = pendencias(v, s);
  if (!falta.length)
    return (
      <p className="faixa-local faixa-ok">
        <CircleCheck size={16} aria-hidden /> Tudo preenchido
      </p>
    );
  return (
    <p className="faixa-local faixa-alerta">
      <CircleAlert size={16} aria-hidden /> Falta preencher: {[...new Set(falta.map((f) => f.nome))].join(", ")}
    </p>
  );
}

function Momentos({ s }: { s: SemanaVista }) {
  const { v, quem } = useCelula();
  const [editando, setEditando] = useState<(Momento & { id: string }) | null>(null);
  const [novo, setNovo] = useState(false);
  const podeEditar = (mo: Momento) => quem.pode("momentos", "editar", { funcao: mo.funcao });
  if (!quem.pode("momentos", "ler"))
    return (
      <Secao titulo="Momentos da noite">
        <SemAcesso tabela="momentos" compacto />
      </Secao>
    );
  return (
    <Secao
      titulo="Momentos da noite"
      acao={
        quem.pode("momentos", "criar") && (
          <Botao
            pequeno
            tipo="fantasma"
            icone={Plus}
            onClick={() => {
              const ultimo = s.momentos[s.momentos.length - 1];
              setEditando({
                id: novoId(),
                nome: "",
                ini: ultimo?.fim ?? s.cab.inicio,
                fim: ultimo?.fim ?? s.cab.fim,
                ordem: s.momentos.length,
                funcao: null,
                linhas: [{ rotulo: "Conduzindo", valor: "" }],
              });
              setNovo(true);
            }}
          >
            Momento
          </Botao>
        )
      }
    >
      {s.momentos.length ? (
        <div className="lista">
          {s.momentos.map((mo) => {
            const meu = !!mo.funcao && quem.funcoes.includes(mo.funcao);
            return (
              <Cartao key={mo.id}>
                <div className="momento">
                  <div className="momento-hora">
                    {mo.ini} – {mo.fim}
                  </div>
                  <div className="momento-corpo">
                    <div className="linha-item">
                      <strong>{mo.nome}</strong>
                      <div className="botoes-mini">
                        {meu && <Tag cor="azul">Sua</Tag>}
                        {podeEditar(mo) ? (
                          <Botao
                            pequeno
                            tipo="fantasma"
                            icone={Pencil}
                            titulo={`Editar ${mo.nome}`}
                            onClick={() => {
                              setEditando(mo);
                              setNovo(false);
                            }}
                          />
                        ) : (
                          <Trancado texto={semAcesso("momentos", "editar")} />
                        )}
                      </div>
                    </div>
                    {mo.linhas.map((l, i) => (
                      <div key={i} className="momento-linha">
                        <span className="momento-rotulo">{l.rotulo}:</span>{" "}
                        {l.valor.trim() ? <span>{l.valor}</span> : <span className="a-definir">a definir</span>}
                      </div>
                    ))}
                    {mo.funcao && (
                      <div className="dica pequena momento-resp">
                        <span>Função: {v.funcoes.find((f) => f.id === mo.funcao)?.nome ?? "—"}</span>
                        {quem.pode("responsaveis", "ler") && <Responsaveis ids={v.funcoes.find((f) => f.id === mo.funcao)?.resp ?? []} eu={quem.eu} />}
                      </div>
                    )}
                  </div>
                </div>
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>Nenhum momento ainda.</Vazio>
      )}
      {editando && (
        <EditarMomento
          s={s}
          momento={editando}
          novo={novo}
          completo={quem.acesso.nivelPara("momentos", "editar", { funcao: editando.funcao }) === "sim" || (novo && quem.pode("momentos", "criar"))}
          podeTirar={quem.pode("momentos", "remover")}
          fechar={() => setEditando(null)}
        />
      )}
    </Secao>
  );
}

function EditarMomento({
  s,
  momento,
  novo,
  completo,
  podeTirar,
  fechar,
}: {
  s: SemanaVista;
  momento: Momento & { id: string };
  novo: boolean;
  /** muda tudo (nome, horário, linhas, função); senão, só preenche os detalhes */
  completo: boolean;
  podeTirar: boolean;
  fechar: () => void;
}) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [mo, setMo] = useState<Momento>(() => {
    const { id: _id, ...resto } = momento;
    void _id;
    return { ...resto, linhas: resto.linhas.map((l) => ({ ...l })) };
  });
  const valido = mo.nome.trim() && horaValida(mo.ini) && horaValida(mo.fim);
  const mudarLinha = (i: number, campo: "rotulo" | "valor", x: string) =>
    setMo({ ...mo, linhas: mo.linhas.map((l, j) => (j === i ? { ...l, [campo]: x } : l)) });
  return (
    <Folha
      titulo={novo ? "Novo momento" : mo.nome || "Momento"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {!novo && podeTirar && (
            <Botao
              tipo="perigo"
              icone={Trash2}
              onClick={() =>
                confirm(`Tirar "${mo.nome}" desta semana?`) &&
                acao(() => {
                  salvarMomento(m, s.id, momento.id, null);
                  fechar();
                }, "Momento tirado")
              }
            >
              Tirar
            </Botao>
          )}
          <Botao
            tipo="primario"
            desativado={!valido}
            onClick={() =>
              acao(() => {
                salvarMomento(m, s.id, momento.id, { ...mo, nome: mo.nome.trim(), linhas: mo.linhas.filter((l) => l.rotulo.trim()) });
                fechar();
              }, "Salvo")
            }
          >
            Salvar
          </Botao>
        </div>
      }
    >
      {completo && (
        <>
          <Campo rotulo="Nome" valor={mo.nome} mudar={(x) => setMo({ ...mo, nome: x })} placeholder="Ex.: Palavra" />
          <div className="duas-colunas">
            <Campo rotulo="Começa" tipo="time" valor={mo.ini} mudar={(x) => setMo({ ...mo, ini: x })} />
            <Campo rotulo="Termina" tipo="time" valor={mo.fim} mudar={(x) => setMo({ ...mo, fim: x })} />
          </div>
          <Seletor
            rotulo="Função ligada (quem tem a função também edita)"
            valor={mo.funcao ?? ""}
            mudar={(x) => setMo({ ...mo, funcao: x || null })}
            opcoes={[{ valor: "", nome: "Nenhuma" }, ...v.funcoes.map((f) => ({ valor: f.id, nome: f.nome }))]}
          />
        </>
      )}
      <div className="campo-rotulo">Detalhes</div>
      {mo.linhas.map((l, i) =>
        completo ? (
          <div key={i} className="linha-edicao">
            <input aria-label="Rótulo" className="rotulo-curto" value={l.rotulo} onChange={(e) => mudarLinha(i, "rotulo", e.target.value)} placeholder="Rótulo" maxLength={60} />
            <input aria-label={l.rotulo || "Valor"} value={l.valor} onChange={(e) => mudarLinha(i, "valor", e.target.value)} placeholder="Quem / o quê" maxLength={300} />
            <Botao pequeno tipo="fantasma" icone={X} titulo="Tirar linha" onClick={() => setMo({ ...mo, linhas: mo.linhas.filter((_, j) => j !== i) })} />
          </div>
        ) : (
          <Campo key={i} rotulo={l.rotulo} valor={l.valor} mudar={(x) => mudarLinha(i, "valor", x)} />
        ),
      )}
      {completo && (
        <Botao pequeno icone={Plus} onClick={() => setMo({ ...mo, linhas: [...mo.linhas, { rotulo: "", valor: "" }] })}>
          Linha
        </Botao>
      )}
      {!completo && (
        <p className="dica">
          <Trancado texto={semAcesso("momentos", "editar")} /> Nome, horário e linhas ficam com quem organiza; você preenche os
          detalhes do seu momento.
        </p>
      )}
    </Folha>
  );
}

function FuncoesDaSemana({ s }: { s: SemanaVista }) {
  const { v, quem, m } = useCelula();
  const acao = useAcao();
  const [editando, setEditando] = useState<string | null>(null);
  const [quemTxt, setQuemTxt] = useState("");
  const [detalhes, setDetalhes] = useState("");
  const fn = v.funcoes.find((f) => f.id === editando);
  if (!quem.pode("funcoesSemana", "ler"))
    return (
      <Secao titulo="Funções">
        <SemAcesso tabela="funcoesSemana" compacto />
      </Secao>
    );
  const verResp = quem.pode("responsaveis", "ler");
  return (
    <Secao titulo="Funções" dica="Cada responsável preenche quem vai ficar com a função nesta semana.">
      <div className="lista">
        {v.funcoes.map((f) => {
          const minha = quem.funcoes.includes(f.id);
          const pode = quem.pode("funcoesSemana", "editar", { funcao: f.id });
          const ok = funcaoPreenchida(s, f.id);
          const det = s.funcoes.get(f.id)?.detalhes;
          return (
            <Cartao
              key={f.id}
              onClick={
                pode
                  ? () => {
                      setEditando(f.id);
                      setQuemTxt(s.funcoes.get(f.id)?.quem ?? "");
                      setDetalhes(s.funcoes.get(f.id)?.detalhes ?? "");
                    }
                  : undefined
              }
            >
              <div className="linha-item">
                <div>
                  <strong>{f.nome}</strong>
                  {ok && (
                    <div>
                      {quemNaSemana(v, s, f.id)}
                      {det ? ` · ${det}` : ""}
                    </div>
                  )}
                  {verResp && (
                    <div className="dica pequena">
                      <Responsaveis ids={f.resp} eu={quem.eu} />
                    </div>
                  )}
                </div>
                <div className="botoes-mini">
                  {minha && <Tag cor="azul">Sua</Tag>}
                  {ok ? <Tag cor="verde">Ok</Tag> : <Tag cor="amarela">Falta</Tag>}
                  {!pode && <Trancado texto={semAcesso("funcoesSemana", "editar")} />}
                </div>
              </div>
            </Cartao>
          );
        })}
      </div>
      {editando && fn && (
        <Folha
          titulo={fn.nome}
          fechar={() => setEditando(null)}
          rodape={
            <Botao
              tipo="primario"
              largo
              onClick={() =>
                acao(() => {
                  salvarFuncaoSemana(m, s.id, fn.id, { quem: quemTxt.trim(), detalhes: detalhes.trim() });
                  setEditando(null);
                }, "Salvo")
              }
            >
              Salvar
            </Botao>
          }
        >
          <Campo
            rotulo="Quem vai ficar nesta semana"
            valor={quemTxt}
            mudar={setQuemTxt}
            placeholder={quemNaSemana(v, { ...s, funcoes: new Map() }, fn.id) || "Nome de quem vai fazer"}
            autoFocus
          />
          <div className="chips">
            {[...v.pessoas.entries()]
              .filter(([, p]) => p.ativo && p.cargo !== "visitante")
              .sort((a, b) => a[1].nome.localeCompare(b[1].nome))
              .map(([id, p]) => (
                <button
                  key={id}
                  type="button"
                  className="chip"
                  onClick={() => {
                    const nomes = quemTxt.split(/,\s*|\s+e\s+/).map((x) => x.trim()).filter(Boolean);
                    if (!nomes.includes(primeiroNome(p.nome))) setQuemTxt(juntar([...nomes, primeiroNome(p.nome)]));
                  }}
                >
                  + {primeiroNome(p.nome)}
                </button>
              ))}
          </div>
          <Campo rotulo="Detalhes (opcional)" valor={detalhes} mudar={setDetalhes} placeholder="Ex.: tema da dinâmica" />
        </Folha>
      )}
    </Secao>
  );
}

function juntar(nomes: string[]): string {
  return nomes.length <= 1 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

function WhatsApp({ s }: { s: SemanaVista }) {
  const { v, m, quem } = useCelula();
  const [ver, setVer] = useState(false);
  const podeCobrar = quem.pode("mensagens", "cobrar");
  const podeEnviar = quem.pode("mensagens", "enviar");
  const cobrar = aCobrar(v, s);
  const msg = mensagemDoGrupo(v, s);
  return (
    <Secao titulo="WhatsApp" dica="O site monta a mensagem e abre o WhatsApp. É você quem envia.">
      <Cartao>
        <h3 className="cartao-titulo">
          <Send size={17} aria-hidden /> Cobrar funções {!podeCobrar && <Trancado texto={semAcesso("mensagens", "cobrar")} />}
        </h3>
        {!podeCobrar ? (
          <p className="dica">Você não tem acesso para cobrar as funções. Quem libera é o líder, no Painel de acesso.</p>
        ) : cobrar.length ? (
          <div className="lista-compacta">
            {cobrar.map((c) => {
              const p = v.pessoas.get(c.pessoa);
              if (!p) return null;
              const link = linkConvite(m, c.pessoa, `&ir=sem-${s.id}`) ?? linkDaCelula(m, `&ir=sem-${s.id}`);
              const texto = mensagemDeCobranca(v, s, c.pessoa, c.funcoes, link);
              return (
                <div key={c.pessoa} className="linha-item">
                  <div>
                    <strong>{p.nome}</strong>
                    <div className="dica">{c.funcoes.map((fid) => v.funcoes.find((f) => f.id === fid)?.nome).join(", ")}</div>
                  </div>
                  <BotaoWhats pequeno href={p.whats ? linkWhats(p.whats, texto) : null}>
                    {p.whats ? "Cobrar" : "Sem número"}
                  </BotaoWhats>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="dica">Ninguém para cobrar: as funções com responsável já foram preenchidas.</p>
        )}
      </Cartao>
      <Cartao>
        <h3 className="cartao-titulo">
          <Megaphone size={17} aria-hidden /> Atualizar o grupo
        </h3>
        <p className="dica">
          {podeEnviar
            ? "Abre o WhatsApp com a “Organização da Célula” pronta. Escolha o grupo e envie."
            : "Você pode ver a mensagem, mas não tem acesso para mandar no grupo. Quem libera é o líder, no Painel de acesso."}
        </p>
        {ver && <pre className="previa">{msg}</pre>}
        <div className="botoes">
          {podeEnviar ? (
            <>
              <BotaoWhats href={linkCompartilhar(msg)}>Mandar no grupo</BotaoWhats>
              <BotaoCopiar texto={msg} />
            </>
          ) : (
            <span className="trancado-rotulo">
              <Trancado texto={semAcesso("mensagens", "enviar")} /> Mandar no grupo
            </span>
          )}
          <Botao tipo="fantasma" onClick={() => setVer(!ver)}>
            {ver ? "Esconder" : "Ver mensagem"}
          </Botao>
        </div>
      </Cartao>
    </Secao>
  );
}

function ApagarSemana({ aoApagar }: { aoApagar: () => void }) {
  return (
    <div className="rodape-tela">
      <Botao tipo="fantasma" icone={Trash2} onClick={() => confirm("Apagar esta semana da lista?") && aoApagar()}>
        Apagar esta semana
      </Botao>
    </div>
  );
}

function AbrirOutra() {
  const { m, v, ir, quem } = useCelula();
  const acao = useAcao();
  const ultima = [...v.semanas].sort((a, b) => b.data.localeCompare(a.data))[0];
  const sugestao = ultima ? proximoDia(v.padrao.dia, somarDias(ultima.data, 1)) : proximoDia(v.padrao.dia);
  const [data, setData] = useState(sugestao);
  const [semCelula, setSemCelula] = useState(false);
  const livre = dataValida(data) && !v.semanas.some((x) => x.id === data);
  return (
    <Secao titulo="Próxima semana">
      <Cartao>
        <Campo rotulo="Data" tipo="date" valor={data} mudar={setData} />
        <Botao icone={Plus} largo desativado={!livre} onClick={() => acao(() => ir(`/semana/${abrirSemana(m, data)}`), "Semana aberta")}>
          Abrir semana de {dataValida(data) ? dataLonga(data).toLowerCase() : "…"}
        </Botao>
        {quem.pode("semana", "cancelar") && (
          <Botao icone={CalendarX} tipo="fantasma" largo desativado={!livre} onClick={() => setSemCelula(true)}>
            {textoSemCelula(jaPassou({ data, inicio: v.padrao.inicio }))} nesse dia
          </Botao>
        )}
      </Cartao>
      {semCelula && livre && (
        <FolhaSemCelula sid={data} data={data} inicio={v.padrao.inicio} fechar={() => setSemCelula(false)} depois={() => ir(`/semana/${data}`)} />
      )}
    </Secao>
  );
}
