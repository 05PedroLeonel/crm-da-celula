// Entrada do site: página inicial (entrar por nome e senha, criar a gestão de uma célula) ou a célula
// aberta (pelo link #c=..., pelo convite &eu=... ou pela célula salva neste aparelho).
import { BookOpen, CalendarDays, ChevronLeft, Crown, Hourglass, House, ListChecks, Menu, Sparkles, Sprout, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as A from "./lib/armazenamento.ts";
import { celulasSalvas, esquecerCelula, lembrarCelula } from "./lib/acesso.ts";
import { consolidarAntigas, enderecoBase, limparAntigos, manterLiberados } from "./lib/acoes.ts";
import { aceitarCadastros, avisoDeCadastros } from "./lib/cadastro.ts";
import { abrirToken, chavePessoalDoEndereco, tokenDoEndereco } from "./lib/celula.ts";
import { manterAcessos } from "./lib/gestao.ts";
import { Motor } from "./lib/motor.ts";
import { RELAYS_PADRAO } from "./lib/relay.ts";
import { Agenda } from "./telas/Agenda.tsx";
import { Biblioteca } from "./telas/Biblioteca.tsx";
import { Cadastro, Cadastros, QrCode } from "./telas/Cadastro.tsx";
import { Acessos } from "./telas/Acessos.tsx";
import { Configuracoes } from "./telas/Configuracoes.tsx";
import { Convites } from "./telas/Convites.tsx";
import { Discipulado } from "./telas/Discipulado.tsx";
import { Entrada, Marca } from "./telas/Entrada.tsx";
import { Funcoes } from "./telas/Funcoes.tsx";
import { Inicio } from "./telas/Inicio.tsx";
import { Interativo } from "./telas/Interativo.tsx";
import { Lideranca } from "./telas/Lideranca.tsx";
import { Mais } from "./telas/Mais.tsx";
import { Multiplicacao } from "./telas/Multiplicacao.tsx";
import { Perfil } from "./telas/Perfil.tsx";
import { PessoaDetalhe, Pessoas } from "./telas/Pessoas.tsx";
import { Presenca } from "./telas/Presenca.tsx";
import { Semana } from "./telas/Semana.tsx";
import { SouLider } from "./telas/SouLider.tsx";
import { Avatar, Botao, FotoCelula } from "./ui/comum.tsx";
import { ProvedorCelula, useCelula } from "./ui/contexto.tsx";

/** Em localhost dá para usar relays locais: ?relay=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt */
function relays(): string[] {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const r = new URLSearchParams(location.search).get("relay");
  if (local && r) return r.split(",").filter((u) => /^wss?:\/\//.test(u));
  return RELAYS_PADRAO;
}

function lerRota(): string {
  const h = location.hash;
  return h.startsWith("#/") ? h.slice(1) : "/inicio";
}

/** "&ir=sem-2026-12-18" -> "/semana/2026-12-18" */
function rotaDoConvite(hash: string): string {
  if (/[#&]cad=1/.test(hash)) return "/cadastro";
  const m = /[#&]ir=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m) return "/inicio";
  if (m[1].startsWith("sem-")) return `/semana/${m[1].slice(4)}`;
  if (["agenda", "palavras", "semana", "discipulado"].includes(m[1])) return `/${m[1]}`;
  return "/inicio";
}

type Estado = { fase: "carregando" } | { fase: "entrada"; erro?: string } | { fase: "pronto"; m: Motor };

export function App() {
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });
  const [rota, setRota] = useState(lerRota);
  const motorRef = useRef<Motor | null>(null);

  const abrirMotor = useCallback((m: Motor) => {
    motorRef.current = m;
    m.conectar();
    void m.buscarGenese(enderecoBase());
    setRota(lerRota());
    setEstado({ fase: "pronto", m });
    // Arrumação: líder fecha semanas antigas; cada pessoa apaga a cópia que já não precisa.
    setTimeout(() => {
      try {
        consolidarAntigas(m);
        limparAntigos(m);
      } catch {
        /* tenta de novo na próxima vez */
      }
    }, 25_000);
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const hash = location.hash;
      const doLink = tokenDoEndereco(hash);
      const token = doLink ?? A.ler<string>("celula", true);
      if (!token) {
        setEstado({ fase: "entrada" });
        return;
      }
      try {
        const celula = await abrirToken(token);
        const m = await Motor.abrir(celula, relays());
        const eu = chavePessoalDoEndereco(hash);
        if (eu && (m.eu?.id !== eu.id || m.eu.priv.d !== eu.priv.d)) await m.definirPessoa(eu);
        A.gravar("celula", celula.token, true);
        if (doLink) {
          // Tira a chave do endereço (fica guardada neste aparelho) para não aparecer em print ou histórico.
          const r = rotaDoConvite(hash);
          history.replaceState(null, "", `${location.pathname}${location.search}#${r}`);
          if (!celulasSalvas().some((s) => s.id === celula.id)) lembrarCelula({ id: celula.id, token: celula.token, nome: "Célula", quem: "" });
        }
        if (vivo) abrirMotor(m);
        else m.fechar();
      } catch {
        if (vivo) setEstado({ fase: "entrada", erro: "Esse link não abriu. Peça o link de novo para o líder." });
      }
    })();
    const aoMudarHash = () => {
      if (location.hash.includes("c=")) location.reload();
      else setRota(lerRota());
    };
    window.addEventListener("hashchange", aoMudarHash);
    return () => {
      vivo = false;
      window.removeEventListener("hashchange", aoMudarHash);
      motorRef.current?.fechar();
    };
  }, [abrirMotor]);

  const ir = useCallback((r: string) => {
    if (`#${r}` === location.hash) return;
    location.hash = r;
  }, []);

  /** "<" do topo: volta para a página inicial (a célula continua salva neste aparelho). */
  const sair = useCallback(() => {
    motorRef.current?.fechar();
    motorRef.current = null;
    A.apagar("celula", true);
    history.replaceState(null, "", `${location.pathname}${location.search}`);
    setEstado({ fase: "entrada" });
  }, []);

  if (estado.fase === "carregando")
    return (
      <div className="carregando">
        <Marca />
        <p className="dica">Abrindo…</p>
      </div>
    );
  if (estado.fase === "entrada") return <Entrada relays={relays()} aoAbrir={abrirMotor} erro={estado.erro} />;
  return (
    <ProvedorCelula m={estado.m} ir={ir}>
      <Casca rota={rota} sair={sair} />
    </ProvedorCelula>
  );
}

const ABAS = [
  { rota: "/inicio", nome: "Início", icone: House },
  { rota: "/semana", nome: "Semana", icone: ListChecks },
  { rota: "/agenda", nome: "Agenda", icone: CalendarDays },
  { rota: "/palavras", nome: "Palavras", icone: BookOpen },
  { rota: "/interativo", nome: "Interativo", icone: Sparkles },
  { rota: "/mais", nome: "Mais", icone: Menu },
];
/** Quem vê a Multiplicação (líderes e quem eles liberarem) tem ela na barra no lugar de Palavras, que vai para o Mais. */
const ABAS_MULT = ABAS.map((a) => (a.rota === "/palavras" ? { rota: "/multiplicacao", nome: "Multiplicação", icone: Sprout } : a));

function Casca({ rota, sair }: { rota: string; sair: () => void }) {
  const { m, v, quem, ir, avisar } = useCelula();
  const partes = rota.split("/").filter(Boolean);
  const [aba, param] = [partes[0] ?? "inicio", partes[1]];
  const abaAtiva =
    { inicio: "/inicio", semana: "/semana", presenca: "/semana", agenda: "/agenda", palavras: "/palavras", interativo: "/interativo", multiplicacao: "/multiplicacao" }[aba] ?? "/mais";
  const abas = quem.pode("multiplicacao", "ler") ? ABAS_MULT : ABAS;
  const online = m.conexao.conectados > 0;
  const convite = m.conviteValido();
  const esperando = !!m.meuCadastro();
  // Gestão temporária (criada com a senha geral de líder): mostra até quando vale; vencida, some.
  const expiraEm = m.expiraEm();
  const vencida = m.expirada();

  // Mantém o nome certo na lista de células salvas deste aparelho.
  const configurada = m.temConfiguracao();
  const nomeQuem = quem.pessoa?.nome ?? (quem.lider ? "Líder" : "");
  useEffect(() => {
    if (configurada && !vencida) lembrarCelula({ id: m.celula.id, token: m.celula.token, nome: v.nome, quem: nomeQuem, foto: v.foto });
  }, [m, configurada, vencida, v.nome, nomeQuem, v.foto]);

  // Aparelho de líder: aceita na hora quem se cadastrou pelo QR Code.
  const chegando = m.lider ? m.cadastrosRecebidos().length : 0;
  const versao = m.versao;
  useEffect(() => {
    if (!chegando || !m.lider || vencida) return;
    const t = setTimeout(() => {
      void aceitarCadastros(m)
        .then((aceitos) => {
          const texto = avisoDeCadastros(aceitos);
          if (texto) avisar(texto);
        })
        .catch(() => undefined);
    }, 250);
    return () => clearTimeout(t);
  }, [m, chegando, versao, avisar, vencida]);

  // Aparelho de líder: refaz a senha da sala e as senhas por pessoa quando pessoas, cargos ou chaves mudam.
  const docOrg = m.doc(m.t.org);
  useEffect(() => {
    if (!m.lider || vencida) return;
    const t = setTimeout(() => void manterAcessos(m).catch(() => undefined), 4_000);
    return () => clearTimeout(t);
  }, [m, docOrg, vencida]);

  // Acessos liberados no Painel: o líder distribui e guarda o que as pessoas fizeram; quem foi liberado abre.
  useEffect(() => {
    if (!configurada || vencida) return;
    const t = setTimeout(() => void manterLiberados(m).catch((e) => console.warn(e)), m.lider ? 900 : 150);
    return () => clearTimeout(t);
  }, [m, versao, configurada, vencida]);

  if (vencida) return <GestaoVencida sair={sair} />;

  let tela;
  switch (aba) {
    case "semana":
      tela = <Semana sid={param} />;
      break;
    case "presenca":
      tela = <Presenca sid={param} />;
      break;
    case "agenda":
      tela = <Agenda />;
      break;
    case "palavras":
      tela = <Biblioteca />;
      break;
    case "interativo":
      tela = <Interativo />;
      break;
    case "mais":
      tela = <Mais sair={sair} />;
      break;
    case "pessoas":
      tela = <Pessoas />;
      break;
    case "pessoa":
      tela = <PessoaDetalhe id={param ?? ""} />;
      break;
    case "funcoes":
      tela = <Funcoes />;
      break;
    case "convites":
      tela = <Convites />;
      break;
    case "discipulado":
      tela = <Discipulado />;
      break;
    case "lideranca":
      tela = <Lideranca />;
      break;
    case "multiplicacao":
      tela = <Multiplicacao />;
      break;
    case "config":
      tela = <Configuracoes />;
      break;
    case "acessos":
      tela = <Acessos param={param} />;
      break;
    case "lider":
      tela = <SouLider />;
      break;
    case "perfil":
      tela = <Perfil sair={sair} />;
      break;
    case "cadastro":
      tela = <Cadastro />;
      break;
    case "cadastros":
      tela = <Cadastros />;
      break;
    case "qrcode":
      tela = <QrCode />;
      break;
    default:
      tela = <Inicio />;
  }

  return (
    <div className={aba === "interativo" ? "casca casca-escura" : "casca"}>
      <header className="topo">
        <button type="button" className="topo-voltar" onClick={sair} aria-label="Voltar para a página inicial" title="Página inicial">
          <ChevronLeft size={24} strokeWidth={2.4} aria-hidden />
        </button>
        <button type="button" className="topo-marca" onClick={() => ir("/inicio")}>
          <FotoCelula foto={v.foto} nome={v.nome} tamanho={30} className="topo-foto" />
          <span>{v.nome}</span>
        </button>
        <div className="topo-direita">
          <span className={`conexao${online ? " conexao-on" : ""}`} title={online ? "Conectado" : "Sem conexão: o que você fizer é enviado quando voltar"} />
          <button type="button" className="topo-perfil" onClick={() => ir("/perfil")} aria-label="Meu perfil" title="Meu perfil">
            {quem.lider && <span className="topo-selo">Líder</span>}
            {quem.pessoa && quem.eu ? (
              <Avatar nome={quem.pessoa.nome} foto={v.perfis.get(quem.eu)?.foto} />
            ) : (
              <span className="avatar avatar-icone">{quem.lider ? <Crown size={17} aria-hidden /> : <UserRound size={17} aria-hidden />}</span>
            )}
          </button>
        </div>
      </header>
      {convite === false && !quem.lider && (esperando ? (
        aba !== "cadastro" && <div className="faixa">Cadastro enviado. Assim que um líder abrir o site, seu nome entra na lista.</div>
      ) : (
        <div className="faixa faixa-erro">Seu acesso mudou. Entre de novo com o seu nome e a senha, ou peça um link novo para o líder.</div>
      ))}
      {!configurada && <div className="faixa">Buscando os dados da célula… Se demorar, confira a internet.</div>}
      {expiraEm && (
        <div className="faixa">
          Gestão de teste (criada com a senha geral): some sozinha em{" "}
          {new Date(expiraEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.
        </div>
      )}
      {tela}
      <nav className="abas" aria-label="Seções">
        {abas.map((a) => (
          <button
            key={a.rota}
            type="button"
            className={`aba${abaAtiva === a.rota ? " aba-ativa" : ""}`}
            aria-current={abaAtiva === a.rota ? "page" : undefined}
            onClick={() => ir(a.rota)}
          >
            <a.icone size={21} strokeWidth={abaAtiva === a.rota ? 2.4 : 1.8} aria-hidden />
            <span>{a.nome}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Gestão temporária que já venceu: some deste aparelho e dos relays. */
function GestaoVencida({ sair }: { sair: () => void }) {
  const { m } = useCelula();
  useEffect(() => {
    esquecerCelula(m.celula.id);
    A.apagar("celula", true);
    const t = setTimeout(() => m.apagarDosRelays(), 2_500);
    return () => clearTimeout(t);
  }, [m]);
  return (
    <div className="entrada">
      <main className="entrada-conteudo">
        <section className="cartao entrada-cartao centro">
          <Hourglass size={36} aria-hidden />
          <h2>Esta gestão era temporária e já venceu</h2>
          <p className="dica">
            Gestões criadas com a senha geral de líder duram 3 dias. Para continuar, um líder cria a gestão da célula com
            a senha de líder dele.
          </p>
          <Botao tipo="primario" largo onClick={sair}>
            Ir para a página inicial
          </Botao>
        </section>
      </main>
    </div>
  );
}
