// Página inicial (sem célula aberta): explica o site, entra pelo nome e senha, cria a gestão de uma
// célula nova e lista as células salvas neste aparelho.
// Só líderes com senha criam a gestão (src/lib/porteiro.ts): a senha pessoal de líder cria para valer; a
// senha geral (líder central) cria uma gestão temporária, de 3 dias. A senha que liberou não abre
// gestão nenhuma: cada gestão tem as senhas dela.
import {
  ArrowRight,
  BookOpen,
  Check,
  HeartHandshake,
  Hourglass,
  KeyRound,
  Link,
  ListChecks,
  LoaderCircle,
  Lock,
  LockKeyhole,
  LogIn,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as A from "../lib/armazenamento.ts";
import {
  buscarAcesso,
  celulasSalvas,
  chaveDeAcesso,
  entrar,
  esquecerCelula,
  lembrarCelula,
  MIN_SENHA,
  normalizarCelula,
  normalizarNome,
  senhaValida,
  type CelulaSalva,
} from "../lib/acesso.ts";
import { enderecoBase } from "../lib/acoes.ts";
import { abrirToken, normalizarSenha, tokenDoEndereco } from "../lib/celula.ts";
import { criarGestao } from "../lib/gestao.ts";
import { Motor } from "../lib/motor.ts";
import {
  carregarLideres,
  conferirSenhaLider,
  DURACAO_TEMPORARIA,
  type ArquivoLideres,
  type TipoSenhaLider,
} from "../lib/porteiro.ts";
import { Botao, Campo, Folha, FotoCelula } from "../ui/comum.tsx";
import { MenuSite, type DuvidaMenu } from "../ui/menuSite.tsx";

/**
 * Arquivo das senhas de líder. Nos testes de tela (só no modo de desenvolvimento) dá para trocar por um
 * arquivo com uma senha de teste: VITE_ARQUIVO_LIDERES=lideres-e2e.json (ver e2e/rodar.sh). O site
 * publicado sempre usa lideres.json.
 */
const ARQUIVO_LIDERES = (import.meta.env.DEV && import.meta.env.VITE_ARQUIVO_LIDERES) || "lideres.json";

type Tela = "menu" | "entrar" | "criar" | "link";

/** Menu: como funciona para o membro. */
const COMO_FUNCIONA = [
  "Entre com o nome da célula, o seu nome e a senha que o líder passou (ou pelo link que chegou no WhatsApp).",
  "Veja as suas funções da semana, a agenda e o que é seu.",
  "Chegou agora na célula? Faça o cadastro pelo QR Code que o líder mostrar.",
  "Cada um vê e muda só o que a sua função permite.",
];

/** Menu: dúvidas. */
const DUVIDAS: DuvidaMenu[] = [
  { p: "Preciso de e-mail?", r: "Não. Você entra com o nome da célula, o seu nome e a senha." },
  { p: "Esqueci a minha senha", r: "Fale com um líder da sua célula: são os líderes que cuidam das senhas." },
  {
    p: "Como faço o meu cadastro?",
    r: "Pelo QR Code da célula, que o líder mostra: você preenche os seus dados e eles chegam só para os líderes.",
  },
  {
    p: "Quem vê os meus dados?",
    r: "Os dados do cadastro chegam criptografados só para os líderes. As anotações de discipulado, só quem escreveu lê.",
  },
  {
    p: "Recebi um link no WhatsApp",
    r: "É só abrir o link. Se ele não abrir direto, use “Recebi um link” e cole o link.",
  },
  {
    p: "Sou líder: como crio a gestão da minha célula?",
    r: "Em “Criar a gestão da minha célula”, com a senha de líder que você recebeu. Depois é só o nome da célula, os nomes dos líderes e a senha de vocês. Leva um minuto.",
  },
];

export function Entrada({ relays, aoAbrir, erro }: { relays: string[]; aoAbrir: (m: Motor) => void; erro?: string }) {
  const [tela, setTela] = useState<Tela>("menu");
  const [salvas, setSalvas] = useState<CelulaSalva[]>(() => celulasSalvas());
  const [lider, setLider] = useState(false);
  return (
    <div className="entrada">
      <header className="entrada-topo cabecalho-site">
        <div className="cabecalho-esquerda">
          <MenuSite
            atual="gestao"
            nome="Gestão da Célula"
            aoSouLider={() => setLider(true)}
            comoFunciona={COMO_FUNCIONA}
            duvidas={DUVIDAS}
          />
          <Marca />
        </div>
        <button type="button" className="botao-sou-lider" onClick={() => setLider(true)}>
          <KeyRound size={16} aria-hidden /> Sou líder
        </button>
      </header>
      <main className="entrada-conteudo">
        {tela === "menu" && (
          <>
            <section className="entrada-heroi">
              <h1>Sua célula organizada num lugar só</h1>
              <p>
                As funções da semana, os momentos da noite, a agenda, o discipulado, as palavras e os cursos. Cada um
                entra com o próprio nome e vê o que é dele.
              </p>
            </section>
            {erro && <p className="erro centro">{erro}</p>}
            {salvas.length > 0 && (
              <section className="opcoes" aria-label="Suas células neste aparelho">
                <h2 className="mini-titulo">Suas células neste aparelho</h2>
                <ul>
                  {salvas.map((s) => (
                    <li key={s.id} className="opcao-linha">
                      <button
                        type="button"
                        className="opcao destaque"
                        onClick={() => {
                          A.gravar("celula", s.token, true);
                          history.replaceState(null, "", `${location.pathname}${location.search}#/inicio`);
                          location.reload();
                        }}
                      >
                        {s.foto ? (
                          <FotoCelula foto={s.foto} nome={s.nome} tamanho={44} />
                        ) : (
                          <span className="opcao-icone">
                            <Users size={20} aria-hidden />
                          </span>
                        )}
                        <span className="opcao-textos">
                          <strong>{s.nome}</strong>
                          <small>{s.quem ? `Como ${s.quem}` : "Toque para abrir"}</small>
                        </span>
                        <ArrowRight size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="opcao-esquecer"
                        aria-label={`Esquecer ${s.nome} neste aparelho`}
                        onClick={() => {
                          if (!confirm(`Esquecer ${s.nome} neste aparelho? Para voltar, entre de novo com o nome e a senha.`)) return;
                          esquecerCelula(s.id);
                          setSalvas(celulasSalvas());
                        }}
                      >
                        <X size={16} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="opcoes" aria-label="Como você quer entrar">
              <ul>
                <li>
                  <Opcao icone={Lock} titulo="Entrar na minha célula" texto="Com o nome da célula, o seu nome e a senha" onClick={() => setTela("entrar")} destaque={!salvas.length} />
                </li>
                <li>
                  <Opcao icone={Plus} titulo="Criar a gestão da minha célula" texto="Só líderes com senha" onClick={() => setTela("criar")} />
                </li>
                <li>
                  <Opcao icone={Link} titulo="Recebi um link" texto="Cole o link que chegou no WhatsApp" onClick={() => setTela("link")} />
                </li>
              </ul>
            </section>
            <section className="recursos" aria-label="O que tem no site">
              <Recurso icone={ListChecks} titulo="Organização da semana">
                Quem fica com cada função, os momentos da noite e a mensagem pronta para o grupo do WhatsApp.
              </Recurso>
              <Recurso icone={Users} titulo="Pessoas e funções">
                Líder, LT, núcleo, braço direito e membros. Cada um edita só o que a função dele permite.
              </Recurso>
              <Recurso icone={HeartHandshake} titulo="Discipulado e liderança">
                Quem discipula quem, anotações que só quem escreveu lê e a formação dos próximos líderes.
              </Recurso>
              <Recurso icone={BookOpen} titulo="Palavras e cursos">
                As palavras da célula gravadas, cursos com aulas e o que cada um já assistiu.
              </Recurso>
            </section>
          </>
        )}
        {tela === "entrar" && <Entrar relays={relays} voltar={() => setTela("menu")} irCriar={() => setTela("criar")} />}
        {tela === "criar" && <CriarGestao relays={relays} voltar={() => setTela("menu")} aoAbrir={aoAbrir} />}
        {tela === "link" && <ColarLink voltar={() => setTela("menu")} />}
      </main>
      <footer className="entrada-rodape">
        <ShieldCheck size={14} aria-hidden /> Sem custo e sem servidor: os dados viajam criptografados entre os celulares da célula.
      </footer>
      {lider && (
        <Folha titulo="Sou líder" fechar={() => setLider(false)}>
          <p className="dica">
            Líderes e LTs entram na célula com o próprio nome e a senha deles. Ainda não tem a gestão da sua célula? Crie
            com a senha de líder que você recebeu.
          </p>
          <section className="opcoes" aria-label="Opções do líder">
            <ul>
              <li>
                <Opcao
                  icone={LogIn}
                  titulo="Entrar na minha célula"
                  texto="Com o nome da célula, o seu nome e a sua senha"
                  onClick={() => {
                    setLider(false);
                    setTela("entrar");
                  }}
                  destaque
                />
              </li>
              <li>
                <Opcao
                  icone={Plus}
                  titulo="Criar a gestão da minha célula"
                  texto="Só líderes com senha"
                  onClick={() => {
                    setLider(false);
                    setTela("criar");
                  }}
                />
              </li>
            </ul>
          </section>
        </Folha>
      )}
    </div>
  );
}

export function Marca({ pequena }: { pequena?: boolean }) {
  return (
    <span className={`marca${pequena ? " marca-pequena" : ""}`}>
      <svg viewBox="0 0 64 64" aria-hidden className="marca-icone">
        <rect width="64" height="64" rx="16" fill="#0b1f4a" />
        <circle cx="32" cy="20" r="7" fill="#fff" />
        <circle cx="17" cy="38" r="6.5" fill="#ffb648" />
        <circle cx="47" cy="38" r="6.5" fill="#ffb648" />
        <circle cx="32" cy="49" r="6" fill="#fff" />
      </svg>
      <span>Gestão da Célula</span>
    </span>
  );
}

function Opcao({ icone: I, titulo, texto, onClick, destaque }: { icone: typeof Lock; titulo: string; texto: string; onClick: () => void; destaque?: boolean }) {
  return (
    <button type="button" className={`opcao${destaque ? " destaque" : ""}`} onClick={onClick}>
      <span className="opcao-icone">
        <I size={20} aria-hidden />
      </span>
      <span className="opcao-textos">
        <strong>{titulo}</strong>
        <small>{texto}</small>
      </span>
      <ArrowRight size={18} aria-hidden />
    </button>
  );
}

function Recurso({ icone: I, titulo, children }: { icone: typeof Lock; titulo: string; children: ReactNode }) {
  return (
    <div className="recurso">
      <I size={20} aria-hidden />
      <div>
        <strong>{titulo}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** Abre a célula neste aparelho com o que o acesso trouxe (recarrega o site já dentro dela). */
async function abrirComAcesso(token: string, nomeCelula: string, quem: string, dados: { eu?: { id: string; priv: JsonWebKey } | null; lider?: Parameters<typeof Motor.guardarEntrada>[1]["lider"] }) {
  const cel = await abrirToken(token);
  Motor.guardarEntrada(cel.id, dados);
  A.gravar("celula", cel.token, true);
  lembrarCelula({ id: cel.id, token: cel.token, nome: nomeCelula, quem });
  history.replaceState(null, "", `${location.pathname}${location.search}#/inicio`);
  location.reload();
}

function Entrar({ relays, voltar, irCriar }: { relays: string[]; voltar: () => void; irCriar: () => void }) {
  const [celula, setCelula] = useState("");
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [estado, setEstado] = useState<"" | "buscando" | "nao-achou" | "sem-conexao" | "sala-sem-nome" | "sala-varios" | "expirou">("");
  const [soVer, setSoVer] = useState<{ token: string; nome: string } | null>(null);
  const pronto = normalizarCelula(celula).length >= 2 && normalizarNome(nome).length >= 2 && senhaValida(senha);
  return (
    <form
      className="cartao entrada-cartao"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pronto || estado === "buscando") return;
        setEstado("buscando");
        setSoVer(null);
        void (async () => {
          const r = await entrar(celula.trim(), nome.trim(), senha, relays);
          if (r.status === "pessoa") {
            await abrirComAcesso(r.dados.token, r.dados.celula || celula.trim(), r.dados.nome, {
              eu: r.dados.priv ? { id: r.dados.pessoa, priv: r.dados.priv } : null,
              lider: r.dados.lider ?? null,
            });
            return;
          }
          if (r.status === "membro") {
            await abrirComAcesso(r.dados.token, r.dados.celula || celula.trim(), r.dados.membros[r.pessoa]?.nome ?? nome.trim(), {
              eu: { id: r.pessoa, priv: r.priv },
            });
            return;
          }
          if (r.status === "sala-sem-nome" || r.status === "sala-varios") setSoVer({ token: r.dados.token, nome: r.dados.celula || celula.trim() });
          setEstado(r.status);
        })();
      }}
    >
      <h2>
        <Lock size={20} aria-hidden /> Entrar na minha célula
      </h2>
      <p className="dica">
        <strong>Membro:</strong> use a senha da sala que o líder passou. <strong>Líder, LT, núcleo e braço direito:</strong> use a sua
        senha.
      </p>
      <Campo rotulo="Nome da célula" valor={celula} mudar={setCelula} placeholder="Ex.: Ágape" autoFocus max={50} />
      <Campo rotulo="Seu nome" valor={nome} mudar={setNome} placeholder="Como o líder te cadastrou" max={60} autoComplete="name" />
      <Campo rotulo="Senha" tipo="password" valor={senha} mudar={setSenha} autoComplete="current-password" max={100} />
      {estado === "nao-achou" && (
        <p className="erro" role="alert">
          Não encontrei. Confira o nome da célula, o seu nome e a senha (maiúsculas, acentos e espaços não fazem diferença).
        </p>
      )}
      {estado === "sem-conexao" && (
        <p className="erro" role="alert">
          Não consegui me conectar agora. Confira a internet e tente de novo.
        </p>
      )}
      {estado === "sala-sem-nome" && (
        <p className="erro" role="alert">
          A senha da sala está certa, mas não achei o seu nome nos membros. Escreva como o líder te cadastrou, ou peça para ele te colocar na
          célula. Se você é líder, LT, núcleo ou braço direito, use a sua senha.
        </p>
      )}
      {estado === "sala-varios" && (
        <p className="erro" role="alert">
          Tem mais de uma pessoa com esse nome. Escreva o seu nome completo.
        </p>
      )}
      {estado === "expirou" && (
        <p className="erro" role="alert">
          Essa gestão era temporária (criada com a senha geral) e já venceu. Peça ao líder para criar a gestão de novo.
        </p>
      )}
      <Botao tipo="primario" submit largo desativado={!pronto || estado === "buscando"}>
        {estado === "buscando" ? (
          <>
            <LoaderCircle className="girar" size={18} aria-hidden /> Procurando…
          </>
        ) : (
          "Entrar"
        )}
      </Botao>
      {soVer && (
        <Botao tipo="fantasma" largo onClick={() => void abrirComAcesso(soVer.token, soVer.nome, "", {})}>
          Entrar só para ver
        </Botao>
      )}
      <div className="entrada-links">
        <button type="button" className="link" onClick={voltar}>
          Voltar
        </button>
        <button type="button" className="link" onClick={irCriar}>
          Sou líder e quero criar a gestão
        </button>
      </div>
    </form>
  );
}

/** Criar a gestão: primeiro a senha de líder (só líderes criam), depois os dados da célula. */
function CriarGestao({ relays, voltar, aoAbrir }: { relays: string[]; voltar: () => void; aoAbrir: (m: Motor) => void }) {
  const [liberado, setLiberado] = useState<{ senha: string; tipo: TipoSenhaLider } | null>(null);
  if (!liberado) return <PortaoLider aoLiberar={(senha, tipo) => setLiberado({ senha, tipo })} voltar={voltar} />;
  return <Criar relays={relays} voltar={voltar} aoAbrir={aoAbrir} tipo={liberado.tipo} senhaLiberou={liberado.senha} />;
}

const MAX_TENTATIVAS = 5;
const JANELA_TENTATIVAS = 60_000;
const tentativasRecentes = (): number[] =>
  (A.ler<number[]>("tentativas-lider", true) ?? []).filter((t) => typeof t === "number" && t > Date.now() - JANELA_TENTATIVAS);

function PortaoLider({ aoLiberar, voltar }: { aoLiberar: (senha: string, tipo: TipoSenhaLider) => void; voltar: () => void }) {
  const [senha, setSenha] = useState("");
  const [estado, setEstado] = useState<"" | "conferindo" | "senha" | "espera" | "sem-arquivo">("");
  const arquivo = useRef<Promise<ArquivoLideres | null> | null>(null);
  useEffect(() => {
    arquivo.current ??= carregarLideres(enderecoBase(), ARQUIVO_LIDERES);
  }, []);
  return (
    <form
      className="cartao entrada-cartao"
      onSubmit={(e) => {
        e.preventDefault();
        if (!senha.trim() || estado === "conferindo") return;
        const lista = tentativasRecentes();
        if (lista.length >= MAX_TENTATIVAS) return setEstado("espera");
        setEstado("conferindo");
        void (async () => {
          const arq = await (arquivo.current ??= carregarLideres(enderecoBase(), ARQUIVO_LIDERES));
          if (!arq) {
            arquivo.current = null;
            return setEstado("sem-arquivo");
          }
          const tipo = await conferirSenhaLider(arq, senha);
          if (tipo) {
            A.apagar("tentativas-lider", true);
            aoLiberar(senha, tipo);
            return;
          }
          A.gravar("tentativas-lider", [...lista, Date.now()], true);
          setSenha("");
          setEstado("senha");
        })();
      }}
    >
      <h2>
        <LockKeyhole size={20} aria-hidden /> Criar a gestão: só para líderes
      </h2>
      <p className="dica">
        Só líderes com senha criam a gestão de uma célula. Digite a senha de líder que você recebeu (com a senha geral, a
        gestão é de teste e dura 3 dias).
      </p>
      <Campo rotulo="Senha de líder" tipo="password" valor={senha} mudar={setSenha} autoFocus autoComplete="off" max={100} />
      {estado === "senha" && (
        <p className="erro" role="alert">
          Essa não é uma senha de líder. Confira e tente de novo (maiúsculas, acentos e espaços não fazem diferença).
        </p>
      )}
      {estado === "espera" && (
        <p className="erro" role="alert">
          Muitas tentativas. Espere um minutinho e tente de novo.
        </p>
      )}
      {estado === "sem-arquivo" && (
        <p className="erro" role="alert">
          Não consegui conferir a senha agora. Confira a internet e tente de novo.
        </p>
      )}
      <Botao tipo="primario" submit largo desativado={!senha.trim() || estado === "conferindo"}>
        {estado === "conferindo" ? (
          <>
            <LoaderCircle className="girar" size={18} aria-hidden /> Conferindo…
          </>
        ) : (
          <>
            Continuar <ArrowRight size={18} aria-hidden />
          </>
        )}
      </Botao>
      <p className="dica pequena">
        <ShieldCheck size={14} aria-hidden /> A senha não fica guardada no site. Ela só libera a criação: cada gestão tem as
        senhas dela.
      </p>
      <div className="entrada-links">
        <button type="button" className="link" onClick={voltar}>
          Voltar
        </button>
      </div>
    </form>
  );
}

function Criar({
  relays,
  voltar,
  aoAbrir,
  tipo,
  senhaLiberou,
}: {
  relays: string[];
  voltar: () => void;
  aoAbrir: (m: Motor) => void;
  tipo: TipoSenhaLider;
  /** a senha de líder que liberou a criação (a senha da célula precisa ser outra) */
  senhaLiberou: string;
}) {
  const [celula, setCelula] = useState("");
  const [lider, setLider] = useState("");
  const [lider2, setLider2] = useState("");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [quem, setQuem] = useState(0);
  const [estado, setEstado] = useState<"" | "criando" | "existe" | "sem-conexao" | "erro">("");
  // O líder cuida dos meninos e a líder, das meninas (dá para mudar depois, em Configurações).
  const lideres = [
    { nome: lider.trim(), grupo: "meninos" as const },
    { nome: lider2.trim(), grupo: "meninas" as const },
  ].filter((x) => x.nome);
  const nomes = lideres.map((x) => x.nome);
  const iguais = nomes.length === 2 && normalizarNome(nomes[0]) === normalizarNome(nomes[1]);
  const temporaria = tipo === "geral";
  const igualAutorizacao = !!senha && normalizarSenha(senha) === normalizarSenha(senhaLiberou);
  const pronto =
    normalizarCelula(celula).length >= 2 &&
    nomes.length >= 1 &&
    nomes.every((n) => normalizarNome(n).length >= 2) &&
    !iguais &&
    senhaValida(senha) &&
    !igualAutorizacao &&
    senha === senha2 &&
    estado !== "criando";
  return (
    <form
      className="cartao entrada-cartao"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pronto) return;
        setEstado("criando");
        void (async () => {
          try {
            // Já existe uma célula com esse nome, esse líder e essa senha? (o acesso seria o mesmo)
            const { topico, chave } = await chaveDeAcesso(celula.trim(), nomes[0], senha);
            const r = await buscarAcesso(topico, chave, relays);
            if (r.status === "achou") return setEstado("existe");
            if (r.status === "sem-conexao") return setEstado("sem-conexao");
            const expiraEm = temporaria ? Date.now() + DURACAO_TEMPORARIA : undefined;
            const { motor } = await criarGestao(
              { celula, lideres: nomes, grupos: lideres.map((x) => x.grupo), senha, quem: Math.min(quem, nomes.length - 1), expiraEm },
              relays,
            );
            motor.conectar();
            for (let i = 0; i < 40 && motor.conexao.conectados === 0; i++) await new Promise((ok) => setTimeout(ok, 250));
            await motor.publicarPendentes();
            motor.salvarAgora();
            A.gravar("celula", motor.celula.token, true);
            lembrarCelula({ id: motor.celula.id, token: motor.celula.token, nome: celula.trim(), quem: nomes[Math.min(quem, nomes.length - 1)] });
            history.replaceState(null, "", `${location.pathname}${location.search}#/inicio`);
            aoAbrir(motor);
          } catch {
            setEstado("erro");
          }
        })();
      }}
    >
      <h2>
        <Plus size={20} aria-hidden /> Criar a gestão da célula
      </h2>
      <p className="faixa-local faixa-ok">
        <Check size={16} aria-hidden /> {temporaria ? "Senha geral conferida" : "Senha de líder conferida"}
      </p>
      {temporaria && (
        <p className="faixa-local faixa-alerta">
          <Hourglass size={16} aria-hidden />
          <span>
            Com a senha geral, a gestão é <strong>temporária</strong>: serve para testar, fica disponível por 3 dias e
            depois some sozinha.
          </span>
        </p>
      )}
      <p className="dica">
        Vocês dois entram com o próprio nome e esta senha. Lá dentro dá para trocar a senha de cada um, criar a senha da sala para os membros e
        as senhas dos LTs.
      </p>
      <Campo rotulo="Nome da célula" valor={celula} mudar={setCelula} placeholder="Ex.: Ágape" autoFocus max={50} />
      <div className="duas-colunas">
        <Campo rotulo="Nome do líder (meninos)" valor={lider} mudar={setLider} max={60} />
        <Campo rotulo="Nome da líder (meninas)" valor={lider2} mudar={setLider2} max={60} placeholder="Se tiver" />
      </div>
      {nomes.length === 2 && !iguais && (
        <div className="campo">
          <span className="campo-rotulo">Quem está criando agora?</span>
          <div className="chips">
            {nomes.map((n, i) => (
              <button key={i} type="button" className={`chip${quem === i ? " chip-sel" : ""}`} aria-pressed={quem === i} onClick={() => setQuem(i)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {iguais && <p className="erro">Os dois líderes estão com o mesmo nome.</p>}
      <Campo rotulo={`Senha da célula (mínimo ${MIN_SENHA} caracteres)`} tipo="password" valor={senha} mudar={setSenha} autoComplete="new-password" max={100} />
      <Campo rotulo="Repita a senha" tipo="password" valor={senha2} mudar={setSenha2} autoComplete="new-password" max={100} />
      {senha2 && senha !== senha2 && <p className="erro">As senhas não são iguais.</p>}
      {igualAutorizacao && (
        <p className="erro">
          {temporaria
            ? "Use uma senha diferente da senha geral: muita gente sabe a geral."
            : "Use uma senha diferente da senha de líder que liberou o “Criar”: esta é a senha de vocês nesta célula."}
        </p>
      )}
      {estado === "existe" && (
        <p className="erro" role="alert">
          Já existe uma célula com esse nome, esse líder e essa senha. Entre por “Entrar na minha célula”, ou use outra senha.
        </p>
      )}
      {estado === "sem-conexao" && (
        <p className="erro" role="alert">
          Não consegui me conectar agora. Confira a internet e tente de novo.
        </p>
      )}
      {estado === "erro" && (
        <p className="erro" role="alert">
          Não deu para criar agora. Tente de novo.
        </p>
      )}
      <Botao tipo="primario" submit largo desativado={!pronto}>
        {estado === "criando" ? (
          <>
            <LoaderCircle className="girar" size={18} aria-hidden /> Criando…
          </>
        ) : (
          "Criar"
        )}
      </Botao>
      <div className="entrada-links">
        <button type="button" className="link" onClick={voltar}>
          Voltar
        </button>
      </div>
    </form>
  );
}

function ColarLink({ voltar }: { voltar: () => void }) {
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <form
      className="cartao entrada-cartao"
      onSubmit={(e) => {
        e.preventDefault();
        const i = link.indexOf("#");
        const hash = i >= 0 ? link.slice(i) : "";
        if (!tokenDoEndereco(hash)) {
          setMsg("Esse não parece o link da célula. Copie o link inteiro que chegou no WhatsApp.");
          return;
        }
        location.hash = hash.slice(1);
        location.reload();
      }}
    >
      <h2>
        <Link size={20} aria-hidden /> Recebi um link
      </h2>
      <p className="dica">Normalmente é só tocar no link do WhatsApp. Se ele não abriu direto, cole aqui:</p>
      <Campo rotulo="Link" valor={link} mudar={setLink} placeholder="https://…#c=…" inputMode="url" max={600} />
      {msg && <p className="erro">{msg}</p>}
      <Botao tipo="primario" submit largo>
        Abrir
      </Botao>
      <div className="entrada-links">
        <button type="button" className="link" onClick={voltar}>
          Voltar
        </button>
      </div>
    </form>
  );
}
