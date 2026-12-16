import {
  BookOpen,
  Cake,
  CalendarDays,
  ChevronRight,
  Circle,
  ClipboardCheck,
  CircleAlert,
  CircleCheck,
  Clock,
  HeartHandshake,
  KeyRound,
  ListChecks,
  MapPin,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import * as A from "../lib/armazenamento.ts";
import { abrirSemana } from "../lib/acoes.ts";
import { registroDe } from "../lib/gestao.ts";
import { linkWhats, mensagemDeAniversario, pendencias } from "../lib/mensagem.ts";
import {
  aniversariantes,
  dataCurta,
  dataLonga,
  diaDaSemana,
  funcaoPreenchida,
  hojeISO,
  horaCurta,
  nomesDe,
  proximoDia,
  quemNaSemana,
} from "../lib/modelo.ts";
import { Botao, BotaoWhats, Cartao, Secao, Tag, Tela } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

export function Inicio() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const proxima = [...v.semanas].filter((s) => s.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))[0];
  const sem = proxima ? v.semana(proxima.id) : null;
  const dataPadrao = proximoDia(v.padrao.dia, hoje);
  const podeAbrir = quem.organiza && !v.semanas.some((s) => s.data === dataPadrao);
  const aniv = aniversariantes(v, hoje, 8);
  const eventos = v.eventos.filter((e) => e.data >= hoje).slice(0, 3);
  const minhas = quem.funcoes.map((fid) => v.funcoes.find((f) => f.id === fid)).filter((f) => !!f);
  const faltam = sem ? [...new Set(pendencias(v, sem).map((f) => f.nome))] : [];
  const resumoFalta = faltam.length > 3 ? `${faltam.slice(0, 3).join(", ")} e mais ${faltam.length - 3}` : faltam.join(", ");
  const parabens = quem.lider || quem.veCadastro || v.funcoes.some((f) => f.tipo === "aniversarios" && quem.eu && f.resp.includes(quem.eu));
  const ativos = [...v.pessoas.values()].filter((p) => p.ativo && p.cargo !== "visitante").length;
  const abrir = () =>
    acao(() => {
      const id = abrirSemana(m, dataPadrao);
      ir(`/semana/${id}`);
    }, "Semana aberta");

  return (
    <Tela
      titulo={quem.pessoa ? `Oi, ${quem.pessoa.nome.split(" ")[0]}!` : v.nome}
      subtitulo={`Célula toda ${diaDaSemana(dataPadrao).toLowerCase()}, ${horaCurta(v.padrao.inicio)} · ${ativos} ${ativos === 1 ? "pessoa" : "pessoas"}`}
    >
      {!quem.eu && !quem.lider && <SoOlhando />}
      {quem.lider && <PrimeirosPassos />}

      <Secao titulo="Próxima célula">
        {sem ? (
          <Cartao destaque onClick={() => ir(`/semana/${sem.id}`)}>
            <div className="proxima">
              <div className="proxima-data">
                <span className="proxima-dia">{diaDaSemana(sem.cab.data)}</span>
                <span className="proxima-num">{dataCurta(sem.cab.data)}</span>
              </div>
              <div className="proxima-info">
                <span>
                  <Clock size={15} aria-hidden /> {horaCurta(sem.cab.inicio)} às {horaCurta(sem.cab.fim)}
                </span>
                {sem.cab.local && (
                  <span>
                    <MapPin size={15} aria-hidden /> {sem.cab.local}
                  </span>
                )}
                {faltam.length ? (
                  <span className="texto-alerta">
                    <CircleAlert size={15} aria-hidden /> Falta: {resumoFalta}
                  </span>
                ) : (
                  <span className="texto-ok">
                    <CircleCheck size={15} aria-hidden /> Tudo preenchido
                  </span>
                )}
              </div>
            </div>
          </Cartao>
        ) : (
          <Cartao>
            <div className="proxima">
              <div className="proxima-data proxima-data-clara">
                <span className="proxima-dia">{diaDaSemana(dataPadrao)}</span>
                <span className="proxima-num">{dataCurta(dataPadrao)}</span>
              </div>
              <div className="proxima-info">
                <span>
                  <Clock size={15} aria-hidden /> {horaCurta(v.padrao.inicio)} às {horaCurta(v.padrao.fim)}
                </span>
                <span className="dica">
                  {quem.organiza
                    ? "A organização desta semana ainda não foi aberta. Abra para as pessoas preencherem as funções."
                    : "A organização desta semana ainda não foi aberta. Quando abrir, aparece aqui."}
                </span>
              </div>
            </div>
            {podeAbrir && (
              <Botao icone={Plus} tipo="primario" largo onClick={abrir}>
                Abrir a semana de {dataLonga(dataPadrao).toLowerCase()}
              </Botao>
            )}
          </Cartao>
        )}
        {sem && podeAbrir && (
          <Botao icone={Plus} largo onClick={abrir}>
            Abrir a semana de {dataLonga(dataPadrao).toLowerCase()}
          </Botao>
        )}
      </Secao>

      {minhas.length > 0 && (
        <Secao titulo={sem ? "Sua parte nesta semana" : "Suas funções"}>
          <div className="lista">
            {minhas.map((f) => {
              const ok = sem ? funcaoPreenchida(sem, f.id) : false;
              return (
                <Cartao key={f.id} onClick={sem ? () => ir(`/semana/${sem.id}`) : undefined}>
                  <div className="linha-item">
                    <div>
                      <strong>{f.nome}</strong>
                      <div className="dica">
                        {!sem
                          ? "Quando a semana abrir, é aqui que você preenche quem vai ficar com ela."
                          : ok
                            ? quemNaSemana(v, sem, f.id)
                            : "Toque para preencher quem vai ficar"}
                      </div>
                    </div>
                    {sem && (ok ? <Tag cor="verde">Preenchida</Tag> : <Tag cor="amarela">Falta</Tag>)}
                  </div>
                </Cartao>
              );
            })}
          </div>
        </Secao>
      )}

      <Secao titulo="Atalhos">
        <div className="atalhos">
          <Atalho icone={ListChecks} titulo="Semana" texto="Organização da noite e funções" onClick={() => ir("/semana")} />
          <Atalho icone={CalendarDays} titulo="Agenda" texto="Eventos e extracélulas" onClick={() => ir("/agenda")} />
          <Atalho icone={BookOpen} titulo="Palavras" texto="Palavras e cursos gravados" onClick={() => ir("/palavras")} />
          <Atalho icone={ClipboardCheck} titulo="Funções" texto="Quem cuida do quê" onClick={() => ir("/funcoes")} />
          <Atalho icone={HeartHandshake} titulo="Discipulado" texto="Encontros e acompanhamento" onClick={() => ir("/discipulado")} />
          <Atalho icone={Users} titulo="Pessoas" texto="Quem está na célula" onClick={() => ir("/pessoas")} />
        </div>
      </Secao>

      {!minhas.length && v.funcoes.length > 0 && (
        <Secao titulo="Quem cuida do quê">
          <Cartao onClick={() => ir("/funcoes")}>
            <ul className="resumo-funcoes">
              {v.funcoes.map((f) => (
                <li key={f.id}>
                  <span className="dica">{f.nome}</span>
                  <span>{f.resp.length ? nomesDe(v, f.resp) : "—"}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        </Secao>
      )}

      {aniv.length > 0 && (
        <Secao titulo="Aniversários">
          <div className="lista">
            {aniv.map((a) => (
              <Cartao key={a.id}>
                <div className="linha-item">
                  <div className="linha-icone">
                    <Cake size={18} aria-hidden />
                    <div>
                      <strong>{a.pessoa.nome}</strong>
                      <div className="dica">{a.data === hoje ? "Hoje!" : dataLonga(a.data)}</div>
                    </div>
                  </div>
                  {parabens && a.pessoa.whats && (
                    <BotaoWhats pequeno href={linkWhats(a.pessoa.whats, mensagemDeAniversario(a.pessoa.nome))}>
                      Parabéns
                    </BotaoWhats>
                  )}
                </div>
              </Cartao>
            ))}
          </div>
        </Secao>
      )}

      {eventos.length > 0 && (
        <Secao
          titulo="Próximos eventos"
          acao={
            <Botao pequeno tipo="fantasma" icone={CalendarDays} onClick={() => ir("/agenda")}>
              Ver tudo
            </Botao>
          }
        >
          <div className="lista">
            {eventos.map((e) => (
              <Cartao key={e.id} onClick={() => ir("/agenda")}>
                <div className="linha-item">
                  <div>
                    <strong>{e.titulo}</strong>
                    <div className="dica">
                      {dataLonga(e.data)}
                      {e.hora ? ` · ${horaCurta(e.hora)}` : ""}
                      {e.local ? ` · ${e.local}` : ""}
                    </div>
                  </div>
                  {e.tipo === "extra" && <Tag cor="roxa">Extracélula</Tag>}
                </div>
              </Cartao>
            ))}
          </div>
        </Secao>
      )}
    </Tela>
  );
}

function Atalho({ icone: I, titulo, texto, onClick }: { icone: typeof Users; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button type="button" className="atalho" onClick={onClick}>
      <I size={22} aria-hidden />
      <strong>{titulo}</strong>
      <span>{texto}</span>
    </button>
  );
}

/** Quem abriu a célula sem entrar como ninguém. */
function SoOlhando() {
  const { ir } = useCelula();
  return (
    <Cartao>
      <h2 className="cartao-titulo">Você está só olhando</h2>
      <p className="dica">
        Para editar a sua parte, volte na página inicial (no <strong>‹</strong> lá em cima) e entre com o nome da célula, o seu nome e a senha
        da sala. Também dá para abrir pelo link pessoal que o líder mandar.
      </p>
      <Botao icone={KeyRound} onClick={() => ir("/lider")}>
        Sou líder
      </Botao>
    </Cartao>
  );
}

/** Lista de primeiros passos para o líder deixar a célula pronta. Some quando tudo estiver feito. */
function PrimeirosPassos() {
  const { m, v, ir } = useCelula();
  const chaveOculto = `c.${m.celula.id}.passos-ocultos`;
  const [oculto, setOculto] = useState(() => A.ler<boolean>(chaveOculto, true) === true);
  const pessoas = [...v.pessoas.values()].filter((p) => p.ativo && p.cargo !== "visitante");
  const semWhats = pessoas.filter((p) => !p.whats.trim()).length;
  const funcoesSemResp = v.funcoes.filter((f) => !f.resp.length).length;
  const temSala = !!registroDe(m, "sala");
  const lideres = [...v.pessoas.entries()].filter(([, p]) => p.ativo && (p.cargo === "lider" || p.cargo === "lt"));
  const lideresSemSenha = lideres.filter(([id]) => !registroDe(m, id)).length;
  const passos = [
    {
      feito: lideres.length > 0 && lideresSemSenha === 0,
      titulo: "Crie a senha de cada líder e LT",
      texto: lideresSemSenha
        ? `${lideresSemSenha} sem senha. Com ela cada um entra pela página inicial com o próprio nome.`
        : "Todos os líderes e LTs têm senha.",
      rota: "/config",
    },
    {
      feito: temSala,
      titulo: "Crie a senha da sala para os membros",
      texto: temSala ? "Senha da sala criada. Mande no grupo em Configurações." : "Os membros entram com o nome da célula, o próprio nome e essa senha.",
      rota: "/config",
    },
    {
      feito: pessoas.length >= 2 && semWhats === 0,
      titulo: "Confira as pessoas e coloque o WhatsApp",
      texto: semWhats ? `${pessoas.length} pessoas cadastradas; falta o WhatsApp de ${semWhats}.` : `${pessoas.length} pessoas com WhatsApp.`,
      rota: "/pessoas",
    },
    {
      feito: v.funcoes.length > 0 && funcoesSemResp === 0,
      titulo: "Defina os responsáveis de cada função",
      texto: funcoesSemResp ? `${funcoesSemResp} ${funcoesSemResp === 1 ? "função está" : "funções estão"} sem responsável.` : "Todas as funções têm responsável.",
      rota: "/funcoes",
    },
    {
      feito: v.semanas.length > 0,
      titulo: "Abra a primeira semana",
      texto: v.semanas.length ? "Semana aberta." : "Depois é só cobrar as funções e mandar no grupo.",
      rota: "/semana",
    },
  ];
  const feitos = passos.filter((p) => p.feito).length;
  if (oculto || feitos === passos.length) return null;
  return (
    <Secao
      titulo={`Primeiros passos · ${feitos} de ${passos.length}`}
      acao={
        <Botao
          pequeno
          tipo="fantasma"
          icone={X}
          titulo="Esconder"
          onClick={() => {
            A.gravar(chaveOculto, true, true);
            setOculto(true);
          }}
        />
      }
    >
      <div className="passos">
        {passos.map((p) => (
          <button key={p.titulo} type="button" className={`passo${p.feito ? " passo-feito" : ""}`} onClick={() => ir(p.rota)}>
            {p.feito ? <CircleCheck size={22} aria-hidden className="passo-icone" /> : <Circle size={22} aria-hidden className="passo-icone" />}
            <span className="passo-texto">
              <strong>{p.titulo}</strong>
              <span>{p.texto}</span>
            </span>
            <ChevronRight size={18} aria-hidden className="menu-seta" />
          </button>
        ))}
      </div>
    </Secao>
  );
}
