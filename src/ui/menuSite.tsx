// Menu de três linhas do cabeçalho: Sou líder, Área interativa (uma "pasta" com todos os sites, para
// navegar entre eles), como funciona para o membro, dúvidas e "sobre". O mesmo menu em todos os sites,
// cada um com os seus textos.
import {
  ArrowUpRight,
  Award,
  ChevronDown,
  ClipboardList,
  Eye,
  Folder,
  FolderOpen,
  HelpCircle,
  Info,
  KeyRound,
  Menu,
  MessagesSquare,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SITES, type IdSite } from "../lib/sites.ts";

export interface DuvidaMenu {
  p: string;
  r: ReactNode;
}

const ICONES: Record<IdSite, LucideIcon> = {
  gestao: ClipboardList,
  discipulado: MessagesSquare,
  visao: Eye,
  oscar: Award,
};

type Secao = "area" | "como" | "duvidas" | null;

export function MenuSite({
  atual,
  nome,
  aoSouLider,
  aoSobre,
  comoFunciona,
  duvidas,
}: {
  /** qual é este site (ele aparece marcado na Área interativa) */
  atual: IdSite;
  nome: string;
  aoSouLider: () => void;
  aoSobre?: () => void;
  /** passos curtos para o membro */
  comoFunciona: ReactNode[];
  duvidas: DuvidaMenu[];
}) {
  const [aberto, setAberto] = useState(false);
  const [secao, setSecao] = useState<Secao>(null);

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = antes;
    };
  }, [aberto]);

  const alternar = (s: Exclude<Secao, null>) => setSecao((x) => (x === s ? null : s));
  const fechar = () => setAberto(false);

  return (
    <>
      <button
        type="button"
        className="menu-botao"
        aria-label="Abrir o menu"
        aria-expanded={aberto}
        onClick={() => setAberto(true)}
      >
        <Menu size={24} aria-hidden />
      </button>
      {aberto &&
        createPortal(
          <div className="menu-fundo" onClick={fechar}>
            <nav className="menu-gaveta" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
              <div className="menu-cabeca">
                <strong>{nome}</strong>
                <button type="button" className="menu-fechar" aria-label="Fechar o menu" onClick={fechar}>
                  <X size={22} aria-hidden />
                </button>
              </div>
              <ul className="menu-lista">
                <li>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      fechar();
                      aoSouLider();
                    }}
                  >
                    <KeyRound size={20} aria-hidden />
                    <span>Sou líder</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="menu-item"
                    aria-expanded={secao === "area"}
                    onClick={() => alternar("area")}
                  >
                    {secao === "area" ? <FolderOpen size={20} aria-hidden /> : <Folder size={20} aria-hidden />}
                    <span>Área interativa</span>
                    <ChevronDown size={18} className="menu-seta" aria-hidden />
                  </button>
                  {secao === "area" && (
                    <ul className="menu-pasta" aria-label="Sites da Área interativa">
                      {SITES.map((s) => {
                        const I = ICONES[s.id];
                        const dentro = (
                          <>
                            <span className="menu-site-icone">
                              <I size={18} aria-hidden />
                            </span>
                            <span className="menu-site-textos">
                              <strong>{s.nome}</strong>
                              <small>{s.resumo}</small>
                            </span>
                          </>
                        );
                        return (
                          <li key={s.id}>
                            {s.id === atual ? (
                              <div className="menu-site atual" aria-current="page">
                                {dentro}
                                <small className="menu-aqui">Você está aqui</small>
                              </div>
                            ) : (
                              <a className="menu-site" href={s.url}>
                                {dentro}
                                <ArrowUpRight size={18} className="menu-ir" aria-hidden />
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
                <li>
                  <button
                    type="button"
                    className="menu-item"
                    aria-expanded={secao === "como"}
                    onClick={() => alternar("como")}
                  >
                    <Info size={20} aria-hidden />
                    <span>Como funciona para o membro</span>
                    <ChevronDown size={18} className="menu-seta" aria-hidden />
                  </button>
                  {secao === "como" && (
                    <ol className="menu-passos">
                      {comoFunciona.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ol>
                  )}
                </li>
                <li>
                  <button
                    type="button"
                    className="menu-item"
                    aria-expanded={secao === "duvidas"}
                    onClick={() => alternar("duvidas")}
                  >
                    <HelpCircle size={20} aria-hidden />
                    <span>Dúvidas</span>
                    <ChevronDown size={18} className="menu-seta" aria-hidden />
                  </button>
                  {secao === "duvidas" && (
                    <ul className="menu-duvidas">
                      {duvidas.map((d) => (
                        <li key={d.p}>
                          <ItemDuvida d={d} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                {aoSobre && (
                  <li>
                    <button
                      type="button"
                      className="menu-item"
                      onClick={() => {
                        fechar();
                        aoSobre();
                      }}
                    >
                      <ShieldCheck size={20} aria-hidden />
                      <span>Sobre e privacidade</span>
                    </button>
                  </li>
                )}
              </ul>
              <p className="menu-rodape">Sites gratuitos para células: sem cadastro com e-mail, sem anúncios e sem servidor.</p>
            </nav>
          </div>,
          document.body,
        )}
    </>
  );
}

function ItemDuvida({ d }: { d: DuvidaMenu }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div className={`menu-duvida${aberta ? " aberta" : ""}`}>
      <button type="button" aria-expanded={aberta} onClick={() => setAberta((x) => !x)}>
        <span>{d.p}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {aberta && <div className="menu-resposta">{d.r}</div>}
    </div>
  );
}
