import {
  Cake,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleAlert,
  CircleCheck,
  Clock,
  DatabaseBackup,
  Download,
  KeyRound,
  MapPin,
  Plus,
  QrCode,
  ClipboardList,
  IdCard,
  Hourglass,
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import * as A from "../lib/armazenamento.ts";
import { abrirSemana, baixarBackup, diasSemBackup } from "../lib/acoes.ts";
import { cadastroDe, cadastrosGuardados } from "../lib/cadastro.ts";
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
  lideraACelula,
  nomesDe,
  proximaCelula,
  proximaDataLivre,
  quemNaSemana,
  semCelulaAte,
} from "../lib/modelo.ts";
import { Botao, BotaoWhats, Cartao, Secao, Tag, Tela } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { cadastroFeitoAqui } from "./Cadastro.tsx";
import { filtroInicial, grupoDaPessoa, pendenciasDaMultiplicacao, submetas } from "../lib/multiplicacao.ts";
import { partesAbertas } from "../lib/partes.ts";
import { FotoDaCelula } from "./FotoDaCelula.tsx";
import { AvisoSemCelula } from "./SemCelula.tsx";

export function Inicio() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  // a próxima célula de verdade: as semanas marcadas sem célula (Natal, Ano Novo…) ficam num aviso antes dela
  const proxima = proximaCelula(v, hoje);
  const sem = proxima ? v.semana(proxima.id) : null;
  const dataPadrao = proximaDataLivre(v, hoje);
  const semCelula = semCelulaAte(v, proxima && proxima.data < dataPadrao ? proxima.data : dataPadrao, hoje);
  const verSemana = quem.pode("semana", "ler");
  const podeAbrir = verSemana && quem.pode("semana", "criar") && !v.semanas.some((s) => s.data === dataPadrao);
  const aniv = aniversariantes(v, hoje, 8);
  const eventos = v.eventos.filter((e) => e.data >= hoje).slice(0, 3);
  const minhas = quem.funcoes.map((fid) => v.funcoes.find((f) => f.id === fid)).filter((f) => !!f);
  const faltam = sem ? [...new Set(pendencias(v, sem).map((f) => f.nome))] : [];
  const resumoFalta = faltam.length > 3 ? `${faltam.slice(0, 3).join(", ")} e mais ${faltam.length - 3}` : faltam.join(", ");
  const parabens = quem.pode("aniversarios", "enviar");
  const ativos = [...v.pessoas.values()].filter((p) => p.ativo && p.cargo !== "visitante").length;
  const abrir = () =>
    acao(() => {
      const id = abrirSemana(m, dataPadrao);
      ir(`/semana/${id}`);
    }, "Semana aberta");

  return (
    <Tela
      titulo={quem.pessoa ? `Oi, ${quem.pessoa.nome.split(" ")[0]}!` : v.nome}
      subtitulo={`${quem.pessoa ? `${v.nome} · ` : ""}${diaDaSemana(dataPadrao)}, ${horaCurta(v.padrao.inicio)} · ${ativos} ${ativos === 1 ? "pessoa" : "pessoas"}`}
      antes={<FotoDaCelula tamanho={54} />}
    >
      {!quem.eu && !quem.lider && (m.meuCadastro() ? <CadastroEsperando /> : <SoOlhando />)}

      {verSemana && (
      <Secao titulo="Próxima célula">
        <AvisoSemCelula semanas={semCelula} />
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
                  {quem.pode("semana", "criar")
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
      )}

      {quem.lider && <PrimeirosPassos />}
      {quem.lider && <LembreteBackup />}
      {quem.eu && quem.pessoa && <CompletarCadastro />}
      {quem.lider && <CadastroPeloQr />}
      {quem.pode("multiplicacao", "ler") && partesAbertas(m).has("multiplicacao") && <ResumoMultiplicacao />}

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

      {!minhas.length && v.funcoes.length > 0 && quem.pode("responsaveis", "ler") && (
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

      {aniv.length > 0 && quem.pode("aniversarios", "ler") && (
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

      {eventos.length > 0 && quem.pode("agenda", "ler") && (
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

/** Líderes e quem eles liberarem: as 5 submetas da multiplicação (verde quando está pronta) e o que fazer agora. */
function ResumoMultiplicacao() {
  const { v, quem, ir } = useCelula();
  const meu = grupoDaPessoa(quem.pessoa);
  const f = filtroInicial(v, meu);
  const sm = submetas(v, f, undefined, !quem.pode("caminhada", "ler"));
  const prontas = sm.filter((s) => s.status === "pronta").length;
  const pend = pendenciasDaMultiplicacao(v, meu, f).filter((p) => quem.lider && (p.id === "presenca" || p.id === "deus"));
  return (
    <Secao titulo={`Multiplicação · ${prontas} de ${sm.length} submetas${f === "meninos" || f === "meninas" ? ` (${f})` : ""}`}>
      <Cartao onClick={() => ir("/multiplicacao")}>
        <ul className="submetas-lista">
          {sm.map((s) => {
            const ok = s.status === "pronta";
            return (
              <li key={s.id} className={ok ? "submeta-li-ok" : "submeta-li-falta"}>
                {ok ? <CircleCheck size={18} aria-hidden /> : <Circle size={18} aria-hidden />}
                <span>
                  <strong>{s.nome}</strong>
                  <span className="dica">{ok ? s.texto : `Falta: ${s.falta}`}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {pend[0] && (
          <span className="texto-alerta">
            <CircleAlert size={15} aria-hidden /> {pend[0].texto}
          </span>
        )}
        <span className="link-botao">
          Ver a multiplicação <ChevronRight size={15} aria-hidden />
        </span>
      </Cartao>
    </Secao>
  );
}

/** Líder: lembrete de baixar a cópia de segurança uma vez por mês (dá para adiar uma semana). */
function LembreteBackup() {
  const { m, v } = useCelula();
  const acao = useAcao();
  const chaveAdiado = `c.${m.celula.id}.backup-adiado`;
  const [adiado, setAdiado] = useState(() => A.ler<number>(chaveAdiado, true) ?? 0);
  const agora = Date.now();
  const dias = diasSemBackup(m, agora);
  // nunca fez: lembra quando a célula já tem alguma semana (gestão recém-criada não tem o que guardar)
  const precisa = dias === null ? v.semanas.length > 0 : dias >= 30;
  if (!precisa || adiado > agora) return null;
  return (
    <Cartao className="lembrete-backup">
      <div className="linha-icone">
        <DatabaseBackup size={22} aria-hidden />
        <div>
          <strong>Backup do mês</strong>
          <div className="dica">
            {dias === null ? "A célula ainda não tem cópia de segurança." : `A última cópia foi há ${dias} dias.`} Baixe e guarde no Drive: se os relays
            perderem os dados, é com ela que você recupera tudo.
          </div>
        </div>
      </div>
      <div className="botoes">
        <Botao tipo="primario" pequeno icone={Download} onClick={() => acao(() => baixarBackup(m), "Cópia baixada. Guarde no Drive.")}>
          Baixar cópia
        </Botao>
        <Botao
          pequeno
          tipo="fantasma"
          onClick={() => {
            const ate = agora + 7 * 86_400_000;
            A.gravar(chaveAdiado, ate, true);
            setAdiado(ate);
          }}
        >
          Lembrar daqui a 1 semana
        </Botao>
      </div>
    </Cartao>
  );
}

/** Quem abriu a célula sem entrar como ninguém. */
function SoOlhando() {
  const { ir } = useCelula();
  return (
    <Cartao>
      <h2 className="cartao-titulo">Você está só olhando</h2>
      <p className="dica">
        Faça seu cadastro para entrar na célula e editar a sua parte. Se você já tem senha, volte na página inicial (no <strong>‹</strong> lá
        em cima) e entre com o nome da célula, o seu nome e a senha da sala.
      </p>
      <div className="botoes">
        <Botao tipo="primario" icone={IdCard} onClick={() => ir("/cadastro")}>
          Fazer meu cadastro
        </Botao>
        <Botao icone={KeyRound} onClick={() => ir("/lider")}>
          Sou líder
        </Botao>
      </div>
    </Cartao>
  );
}

/** Quem se cadastrou pelo QR Code e ainda espera um líder abrir o site. */
function CadastroEsperando() {
  const { m } = useCelula();
  const c = m.meuCadastro();
  return (
    <Cartao className="cartao-espera">
      <div className="linha-icone">
        <Hourglass size={22} aria-hidden />
        <div>
          <strong>Cadastro enviado{c?.nome ? `, ${c.nome.split(" ")[0]}` : ""}!</strong>
          <div className="dica">
            Você já vê tudo da célula. Assim que um líder abrir o site, seu nome entra na lista e você pode editar a sua parte.
          </div>
        </div>
      </div>
    </Cartao>
  );
}

/** Líder: QR Code para quem chega e o que falta passar para o célula.in. */
function CadastroPeloQr() {
  const { m, ir } = useCelula();
  const todos = cadastrosGuardados(m);
  const falta = todos.filter((c) => !c.celulaIn).length;
  const hoje = todos.filter((c) => new Date(c.t).toDateString() === new Date().toDateString()).length;
  return (
    <Secao titulo="Cadastro pelo QR Code">
      <Cartao className="cartao-qr">
        <div className="linha-icone">
          <QrCode size={26} aria-hidden />
          <div>
            <strong>Quem chegar escaneia e já entra</strong>
            <div className="dica">
              {falta
                ? `${falta} ${falta === 1 ? "cadastro" : "cadastros"} para passar para o célula.in${hoje ? ` · ${hoje} hoje` : ""}`
                : todos.length
                  ? "Tudo passado para o célula.in."
                  : "Nome, celular, e-mail e nascimento chegam direto aqui."}
            </div>
          </div>
        </div>
        <div className="botoes">
          <Botao tipo="primario" icone={QrCode} onClick={() => ir("/qrcode")}>
            Mostrar QR Code
          </Botao>
          <Botao icone={ClipboardList} onClick={() => ir("/cadastros")}>
            Cadastros{falta ? ` (${falta})` : ""}
          </Botao>
        </div>
      </Cartao>
    </Secao>
  );
}

/** Membro: lembrete para mandar e-mail, celular e nascimento (some quando manda ou fecha). */
/** Todo mundo faz o cadastro, inclusive os líderes: o lembrete fica até a pessoa fazer. */
function CompletarCadastro() {
  const { m, quem, ir } = useCelula();
  const feito = quem.lider ? !!quem.eu && !!cadastroDe(m, quem.eu) : cadastroFeitoAqui(m.celula.id, quem.eu) || !!m.meuCadastro();
  if (feito) return null;
  const lidera = lideraACelula(quem.pessoa);
  return (
    <Cartao className="cartao-espera">
      <div className="linha-icone">
        <IdCard size={22} aria-hidden />
        <div>
          <strong>Complete seu cadastro</strong>
          <div className="dica">
            {lidera
              ? "Todo mundo faz, inclusive os líderes: celular, e-mail e nascimento. Batismo, etapa e cursos de líder já vêm marcados."
              : "Os líderes precisam do seu e-mail e da data de nascimento para o célula.in."}
          </div>
        </div>
      </div>
      <Botao tipo="primario" icone={IdCard} onClick={() => ir("/cadastro")}>
        Completar agora
      </Botao>
    </Cartao>
  );
}

/** Lista de primeiros passos para o líder deixar a célula pronta. Some quando tudo estiver feito. */
function PrimeirosPassos() {
  const { m, v, ir } = useCelula();
  const chaveOculto = `c.${m.celula.id}.passos-ocultos`;
  const [oculto, setOculto] = useState(() => A.ler<boolean>(chaveOculto, true) === true);
  const [aberto, setAberto] = useState(false);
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
  const proximo = passos.find((p) => !p.feito);
  if (oculto || !proximo) return null;
  return (
    <div className={`passos-compacto${aberto ? " passos-compacto-aberto" : ""}`}>
      <div className="passos-linha">
        <button type="button" className="passos-ir" onClick={() => ir(proximo.rota)}>
          <span className="passos-anel" style={{ "--p": feitos / passos.length } as CSSProperties} aria-hidden>
            <span>
              {feitos}/{passos.length}
            </span>
          </span>
          <span className="passos-linha-texto">
            <strong>
              Primeiros passos · {feitos} de {passos.length}
            </strong>
            <span>
              <b>Continuar:</b> {proximo.titulo}
            </span>
          </span>
        </button>
        <button
          type="button"
          className="passos-abrir"
          aria-expanded={aberto}
          aria-label={aberto ? "Esconder a lista de passos" : `Ver os ${passos.length} passos`}
          onClick={() => setAberto(!aberto)}
        >
          <ChevronDown size={20} aria-hidden />
        </button>
      </div>
      {aberto && (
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
          <button
            type="button"
            className="passos-esconder"
            onClick={() => {
              A.gravar(chaveOculto, true, true);
              setOculto(true);
            }}
          >
            Não mostrar mais os primeiros passos
          </button>
        </div>
      )}
    </div>
  );
}
