// Entrada do site: abre a célula pelo link (#c=...), liga a pessoa do convite (&eu=...) e mostra as telas.
import { BookOpen, CalendarDays, House, ListChecks, Menu } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as A from "./lib/armazenamento.ts";
import { consolidarAntigas, enderecoBase, limparAntigos } from "./lib/acoes.ts";
import { abrirToken, chavePessoalDoEndereco, tokenDoEndereco } from "./lib/celula.ts";
import { Motor } from "./lib/motor.ts";
import { RELAYS_PADRAO } from "./lib/relay.ts";
import { Agenda } from "./telas/Agenda.tsx";
import { Biblioteca } from "./telas/Biblioteca.tsx";
import { Boasvindas } from "./telas/Boasvindas.tsx";
import { Configuracoes } from "./telas/Configuracoes.tsx";
import { Convites } from "./telas/Convites.tsx";
import { Discipulado } from "./telas/Discipulado.tsx";
import { Funcoes } from "./telas/Funcoes.tsx";
import { Inicio } from "./telas/Inicio.tsx";
import { Lideranca } from "./telas/Lideranca.tsx";
import { Mais } from "./telas/Mais.tsx";
import { PessoaDetalhe, Pessoas } from "./telas/Pessoas.tsx";
import { Presenca } from "./telas/Presenca.tsx";
import { Semana } from "./telas/Semana.tsx";
import { SouLider } from "./telas/SouLider.tsx";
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
  const m = /[#&]ir=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m) return "/inicio";
  if (m[1].startsWith("sem-")) return `/semana/${m[1].slice(4)}`;
  if (["agenda", "palavras", "semana", "discipulado"].includes(m[1])) return `/${m[1]}`;
  return "/inicio";
}

type Estado = { fase: "carregando" } | { fase: "sem-celula"; erro?: string } | { fase: "pronto"; m: Motor };

export function App() {
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });
  const [rota, setRota] = useState(lerRota);

  useEffect(() => {
    let vivo = true;
    let motor: Motor | null = null;
    (async () => {
      const hash = location.hash;
      const doLink = tokenDoEndereco(hash);
      const token = doLink ?? A.ler<string>("celula", true);
      if (!token) {
        setEstado({ fase: "sem-celula" });
        return;
      }
      try {
        const celula = await abrirToken(token);
        const m = await Motor.abrir(celula, relays());
        motor = m;
        const eu = chavePessoalDoEndereco(hash);
        if (eu && (m.eu?.id !== eu.id || m.eu.priv.d !== eu.priv.d)) await m.definirPessoa(eu);
        A.gravar("celula", celula.token, true);
        if (doLink) {
          // Tira a chave do endereço (fica guardada neste aparelho) para não aparecer em print ou histórico.
          const r = rotaDoConvite(hash);
          history.replaceState(null, "", `${location.pathname}${location.search}#${r}`);
          setRota(r);
        }
        m.conectar();
        void m.buscarGenese(enderecoBase());
        if (vivo) setEstado({ fase: "pronto", m });
        // Arrumação: líder fecha semanas antigas; cada pessoa apaga a cópia que já não precisa.
        setTimeout(() => {
          try {
            consolidarAntigas(m);
            limparAntigos(m);
          } catch {
            /* tenta de novo na próxima vez */
          }
        }, 25_000);
      } catch {
        if (vivo) setEstado({ fase: "sem-celula", erro: "Esse link não abriu. Peça o link de novo para o líder." });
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
      motor?.fechar();
    };
  }, []);

  const ir = useCallback((r: string) => {
    if (r === rota) return;
    location.hash = r;
  }, [rota]);

  if (estado.fase === "carregando")
    return (
      <div className="carregando">
        <div className="marca-grande">CRM da Célula</div>
        <p className="dica">Abrindo…</p>
      </div>
    );
  if (estado.fase === "sem-celula") return <Boasvindas erro={estado.erro} />;
  return (
    <ProvedorCelula m={estado.m} ir={ir}>
      <Casca rota={rota} />
    </ProvedorCelula>
  );
}

const ABAS = [
  { rota: "/inicio", nome: "Início", icone: House },
  { rota: "/semana", nome: "Semana", icone: ListChecks },
  { rota: "/agenda", nome: "Agenda", icone: CalendarDays },
  { rota: "/palavras", nome: "Palavras", icone: BookOpen },
  { rota: "/mais", nome: "Mais", icone: Menu },
];

function Casca({ rota }: { rota: string }) {
  const { m, v, quem, ir } = useCelula();
  const partes = rota.split("/").filter(Boolean);
  const [aba, param] = [partes[0] ?? "inicio", partes[1]];
  const abaAtiva =
    { inicio: "/inicio", semana: "/semana", presenca: "/semana", agenda: "/agenda", palavras: "/palavras" }[aba] ?? "/mais";
  const online = m.conexao.conectados > 0;
  const convite = m.conviteValido();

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
    case "mais":
      tela = <Mais />;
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
    case "config":
      tela = <Configuracoes />;
      break;
    case "lider":
      tela = <SouLider />;
      break;
    default:
      tela = <Inicio />;
  }

  return (
    <div className="casca">
      <header className="topo">
        <button type="button" className="topo-marca" onClick={() => ir("/inicio")}>
          {v.nome}
        </button>
        <div className="topo-direita">
          {quem.lider ? (
            <span className="selo selo-lider">Líder</span>
          ) : quem.pessoa ? (
            <span className="selo">{quem.pessoa.nome.split(" ")[0]}</span>
          ) : null}
          <span className={`conexao${online ? " conexao-on" : ""}`} title={online ? "Conectado" : "Sem conexão: o que você fizer é enviado quando voltar"} />
        </div>
      </header>
      {convite === false && !quem.lider && (
        <div className="faixa faixa-erro">Seu link não vale mais. Peça um link novo para o líder.</div>
      )}
      {!m.temConfiguracao() && (
        <div className="faixa">Buscando os dados da célula… Se demorar, confira a internet.</div>
      )}
      {tela}
      <nav className="abas" aria-label="Seções">
        {ABAS.map((a) => (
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
