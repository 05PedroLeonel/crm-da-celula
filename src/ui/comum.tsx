// Peças de tela usadas em todo o site.
import { Check, ChevronLeft, Copy, Lock, MessageCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import { nomeAcao, tabelaDef, type Acao, type TabelaId } from "../lib/acessos.ts";
import { primeiroNome, type Visao } from "../lib/modelo.ts";
import { useCelula } from "./contexto.tsx";

type Icone = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

export function Botao({
  children,
  onClick,
  icone: I,
  tipo = "secundario",
  pequeno,
  desativado,
  submit,
  titulo,
  largo,
}: {
  children?: ReactNode;
  onClick?: () => void;
  icone?: Icone;
  tipo?: "primario" | "secundario" | "fantasma" | "perigo" | "whats";
  pequeno?: boolean;
  desativado?: boolean;
  submit?: boolean;
  titulo?: string;
  largo?: boolean;
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      className={`botao botao-${tipo}${pequeno ? " botao-pequeno" : ""}${largo ? " botao-largo" : ""}${children ? "" : " botao-icone"}`}
      onClick={onClick}
      disabled={desativado}
      title={titulo}
      aria-label={!children ? titulo : undefined}
    >
      {I && <I size={pequeno ? 16 : 18} strokeWidth={2} aria-hidden />}
      {children && <span>{children}</span>}
    </button>
  );
}

/** Link que abre o WhatsApp (wa.me) numa aba nova. */
export function BotaoWhats({ href, children, pequeno, largo }: { href: string | null; children: ReactNode; pequeno?: boolean; largo?: boolean }) {
  if (!href)
    return (
      <span className={`botao botao-whats botao-desativado${pequeno ? " botao-pequeno" : ""}`} title="Sem número de WhatsApp">
        <MessageCircle size={pequeno ? 16 : 18} aria-hidden />
        <span>{children}</span>
      </span>
    );
  return (
    <a
      className={`botao botao-whats${pequeno ? " botao-pequeno" : ""}${largo ? " botao-largo" : ""}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <MessageCircle size={pequeno ? 16 : 18} aria-hidden />
      <span>{children}</span>
    </a>
  );
}

export function BotaoCopiar({ texto, rotulo = "Copiar", pequeno }: { texto: string; rotulo?: string; pequeno?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <Botao
      pequeno={pequeno}
      icone={ok ? Check : Copy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
        } catch {
          const t = document.createElement("textarea");
          t.value = texto;
          document.body.appendChild(t);
          t.select();
          document.execCommand("copy");
          t.remove();
        }
        setOk(true);
        setTimeout(() => setOk(false), 1_800);
      }}
    >
      {ok ? "Copiado" : rotulo}
    </Botao>
  );
}

export function Tela({
  titulo,
  voltar,
  acoes,
  children,
  subtitulo,
  antes,
}: {
  titulo: string;
  voltar?: () => void;
  acoes?: ReactNode;
  children: ReactNode;
  subtitulo?: ReactNode;
  /** algo antes do título (ex.: a foto da célula) */
  antes?: ReactNode;
}) {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [titulo]);
  return (
    <main className="tela">
      <header className="tela-topo">
        {voltar && (
          <button type="button" className="voltar" onClick={voltar} aria-label="Voltar">
            <ChevronLeft size={22} aria-hidden />
          </button>
        )}
        {antes && <div className="tela-antes">{antes}</div>}
        <div className="tela-titulos">
          <h1>{titulo}</h1>
          {subtitulo && <p className="subtitulo">{subtitulo}</p>}
        </div>
        {acoes && <div className="tela-acoes">{acoes}</div>}
      </header>
      {children}
    </main>
  );
}

export function Secao({ titulo, acao, children, dica }: { titulo: string; acao?: ReactNode; children: ReactNode; dica?: ReactNode }) {
  return (
    <section className="secao">
      <div className="secao-topo">
        <h2>{titulo}</h2>
        {acao}
      </div>
      {dica && <p className="dica">{dica}</p>}
      {children}
    </section>
  );
}

export function Cartao({ children, destaque, onClick, className = "" }: { children: ReactNode; destaque?: boolean; onClick?: () => void; className?: string }) {
  if (onClick)
    return (
      <button type="button" className={`cartao cartao-clicavel${destaque ? " cartao-destaque" : ""} ${className}`} onClick={onClick}>
        {children}
      </button>
    );
  return <div className={`cartao${destaque ? " cartao-destaque" : ""} ${className}`}>{children}</div>;
}

export function Tag({ children, cor = "neutra" }: { children: ReactNode; cor?: "neutra" | "azul" | "verde" | "amarela" | "vermelha" | "roxa" }) {
  return <span className={`tag tag-${cor}`}>{children}</span>;
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="vazio">{children}</p>;
}

export function Campo({
  rotulo,
  valor,
  mudar,
  tipo = "text",
  dica,
  placeholder,
  autoFocus,
  multilinha,
  linhas = 3,
  inputMode,
  autoComplete,
  max,
  erro,
  maxData,
  extra,
}: {
  rotulo: string;
  valor: string;
  mudar: (v: string) => void;
  tipo?: string;
  dica?: string;
  placeholder?: string;
  autoFocus?: boolean;
  multilinha?: boolean;
  linhas?: number;
  inputMode?: "text" | "tel" | "numeric" | "url" | "email";
  autoComplete?: string;
  max?: number;
  /** mensagem de erro embaixo do campo */
  erro?: string | false;
  /** campo de data: maior data aceita (AAAA-MM-DD) */
  maxData?: string;
  /** algo do lado do rótulo (ex.: idade calculada) */
  extra?: ReactNode;
}) {
  const id = useId();
  return (
    <label className={`campo${erro ? " campo-com-erro" : ""}`} htmlFor={id}>
      <span className="campo-rotulo">
        {rotulo}
        {extra}
      </span>
      {multilinha ? (
        <textarea
          id={id}
          value={valor}
          rows={linhas}
          placeholder={placeholder}
          autoFocus={autoFocus}
          maxLength={max ?? 4000}
          onChange={(e) => mudar(e.target.value)}
        />
      ) : (
        <input
          id={id}
          type={tipo}
          value={valor}
          placeholder={placeholder}
          autoFocus={autoFocus}
          inputMode={inputMode}
          autoComplete={autoComplete ?? "off"}
          maxLength={max ?? 300}
          max={maxData}
          aria-invalid={erro ? true : undefined}
          onChange={(e) => mudar(e.target.value)}
        />
      )}
      {erro && <span className="campo-erro">{erro}</span>}
      {dica && <span className="campo-dica">{dica}</span>}
    </label>
  );
}

export function Seletor<T extends string>({
  rotulo,
  valor,
  mudar,
  opcoes,
}: {
  rotulo: string;
  valor: T;
  mudar: (v: T) => void;
  opcoes: Array<{ valor: T; nome: string }>;
}) {
  const id = useId();
  return (
    <label className="campo" htmlFor={id}>
      <span className="campo-rotulo">{rotulo}</span>
      <select id={id} value={valor} onChange={(e) => mudar(e.target.value as T)}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Folha que sobe de baixo (formulários de edição). */
export function Folha({ titulo, fechar, children, rodape }: { titulo: string; fechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    document.body.classList.add("sem-rolagem");
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.classList.remove("sem-rolagem");
    };
  }, [fechar]);
  return (
    <div className="folha-fundo" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="folha" role="dialog" aria-modal="true" aria-label={titulo} ref={ref}>
        <div className="folha-topo">
          <h2>{titulo}</h2>
          <button type="button" className="voltar" onClick={fechar} aria-label="Fechar">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="folha-corpo">{children}</div>
        {rodape && <div className="folha-rodape">{rodape}</div>}
      </div>
    </div>
  );
}

/** Escolha de várias pessoas (chips). */
export function EscolherPessoas({
  v,
  selecionadas,
  mudar,
  apenasAtivas = true,
}: {
  v: Visao;
  selecionadas: string[];
  mudar: (ids: string[]) => void;
  apenasAtivas?: boolean;
}) {
  const lista = [...v.pessoas.entries()]
    .filter(([, p]) => !apenasAtivas || p.ativo)
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  if (!lista.length) return <Vazio>Cadastre as pessoas primeiro.</Vazio>;
  return (
    <div className="chips">
      {lista.map(([id, p]) => {
        const sel = selecionadas.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={`chip${sel ? " chip-sel" : ""}`}
            aria-pressed={sel}
            onClick={() => mudar(sel ? selecionadas.filter((x) => x !== id) : [...selecionadas, id])}
          >
            {sel && <Check size={14} aria-hidden />}
            {p.nome}
          </button>
        );
      })}
    </div>
  );
}

export function Iniciais({ nome, grande }: { nome: string; grande?: boolean }) {
  const partes = nome.trim().split(/\s+/);
  const ini = ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1][0] ?? "") : "")).toUpperCase();
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={`iniciais${grande ? " iniciais-grande" : ""}`} style={{ background: `hsl(${h} 55% 88%)`, color: `hsl(${h} 45% 28%)` }} aria-hidden>
      {ini || "?"}
    </span>
  );
}

/** Foto da pessoa, ou as iniciais quando ela não colocou foto. */
export function Avatar({ nome, foto, grande }: { nome: string; foto?: string; grande?: boolean }) {
  if (foto) return <img className={`avatar${grande ? " avatar-grande" : ""}`} src={foto} alt="" />;
  return <Iniciais nome={nome} grande={grande} />;
}

/** Foto (ou iniciais) de uma pessoa da célula. */
export function FotoPessoa({ id, nome, grande }: { id: string; nome: string; grande?: boolean }) {
  const { v } = useCelula();
  return <Avatar nome={nome} foto={v.perfis.get(id)?.foto} grande={grande} />;
}

/** Foto da célula (ou o desenho padrão). */
export function FotoCelula({ foto, nome, tamanho = 40, className = "" }: { foto?: string; nome: string; tamanho?: number; className?: string }) {
  const estilo = { width: tamanho, height: tamanho };
  if (foto) return <img className={`foto-celula ${className}`} src={foto} alt={`Foto da ${nome}`} style={estilo} />;
  return (
    <span className={`foto-celula foto-celula-vazia ${className}`} style={estilo} aria-hidden>
      <svg viewBox="0 0 40 40" width={tamanho * 0.62} height={tamanho * 0.62}>
        <circle cx="14" cy="15" r="5.5" fill="currentColor" opacity=".85" />
        <circle cx="26" cy="15" r="5.5" fill="currentColor" opacity=".55" />
        <path d="M4 33c1.6-6 5.6-9 10-9s8.4 3 10 9z" fill="currentColor" opacity=".85" />
        <path d="M17 33c1.6-6 5.6-9 9-9s7.4 3 9 9z" fill="currentColor" opacity=".55" />
      </svg>
    </span>
  );
}

/**
 * Uma escolha entre poucas opções (botões lado a lado). Trancada: mostra o que está marcado, mas não muda;
 * o toque explica o porquê (aoTrancado), para não parecer defeito.
 */
export function Opcoes<T extends string>({
  rotulo,
  valor,
  mudar,
  opcoes,
  trancado,
  aoTrancado,
  largo,
}: {
  rotulo: string;
  valor: T;
  mudar: (v: T) => void;
  opcoes: ReadonlyArray<{ valor: T; nome: string; cor?: "verde" | "amarela" | "vermelha" | "azul" | "roxa" | "neutra" }>;
  trancado?: boolean;
  aoTrancado?: () => void;
  largo?: boolean;
}) {
  return (
    <div className={`opcoes${largo ? " opcoes-largas" : ""}${trancado ? " opcoes-trancadas" : ""}`} role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          aria-disabled={trancado || undefined}
          className={`opcao${valor === o.valor ? ` opcao-on opcao-${o.cor ?? "azul"}` : ""}`}
          onClick={() => (trancado ? aoTrancado?.() : mudar(o.valor))}
        >
          {o.nome}
        </button>
      ))}
    </div>
  );
}

/** Cadeado: a pessoa vê, mas não tem acesso para alterar (para não parecer defeito). */
export function Trancado({ texto = "Você não tem acesso para alterar" }: { texto?: string }) {
  return (
    <span className="trancado" title={texto} aria-label={texto} role="img">
      <Lock size={15} aria-hidden />
    </span>
  );
}

/** Responsáveis de uma função, com foto pequena. Destaca quando é você. */
export function Responsaveis({ ids, eu, rotulo = "Responsável" }: { ids: string[]; eu?: string | null; rotulo?: string }) {
  const { v } = useCelula();
  const lista = ids.filter((id) => v.pessoas.has(id));
  if (!lista.length) return <span className="resp-mini resp-vazio">Sem responsável</span>;
  return (
    <span className="resp-mini">
      <span className="resp-rotulo">{lista.length > 1 ? `${rotulo}s` : rotulo}:</span>
      {lista.map((id) => {
        const nome = v.pessoas.get(id)?.nome ?? "";
        return (
          <span key={id} className={`resp-pessoa${id === eu ? " resp-eu" : ""}`}>
            <FotoPessoa id={id} nome={nome} />
            {id === eu ? "Você" : primeiroNome(nome)}
          </span>
        );
      })}
    </span>
  );
}

/** Texto do cadeado: qual ação de qual tabela falta (com os nomes do Painel de acesso). */
export function semAcesso(t: TabelaId, a: Acao): string {
  return `Sem acesso a “${nomeAcao(t, a)}” em ${tabelaDef(t).nome}. Quem libera é o líder, no Painel de acesso.`;
}

/** A pessoa tem o acesso, mas a chave ainda não chegou (um líder precisa abrir o site). */
export function EsperandoAcesso() {
  return (
    <div className="sem-acesso" role="note">
      <span className="sem-acesso-icone">
        <Lock size={22} aria-hidden />
      </span>
      <div>
        <strong>Seu acesso está chegando</strong>
        <div className="dica">Os líderes já liberaram. Aparece aqui assim que um deles abrir o site com internet.</div>
      </div>
    </div>
  );
}

/** No lugar de uma tabela que a pessoa não pode ver: cadeado e o porquê (não é defeito). */
export function SemAcesso({ tabela, compacto }: { tabela: TabelaId; compacto?: boolean }) {
  const t = tabelaDef(tabela);
  return (
    <div className={`sem-acesso${compacto ? " sem-acesso-compacto" : ""}`} role="note">
      <span className="sem-acesso-icone">
        <Lock size={compacto ? 16 : 22} aria-hidden />
      </span>
      <div>
        <strong>{t.nome}</strong>
        <div className="dica">Você não tem acesso a esta parte. Quem libera é o líder, no Painel de acesso.</div>
      </div>
    </div>
  );
}
