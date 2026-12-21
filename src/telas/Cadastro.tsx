// Cadastro pelo QR Code: o formulário de quem chega, o QR Code do líder e a lista de cadastros
// (para passar para o célula.in).
import {
  Camera,
  Check,
  CircleCheckBig,
  ClipboardList,
  Download,
  IdCard,
  Maximize2,
  QrCode as IconeQr,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import * as A from "../lib/armazenamento.ts";
import { enderecoBase, reduzirFoto, salvarPerfil } from "../lib/acoes.ts";
import {
  apagarCadastro,
  CARGOS_DA_LISTA,
  cadastrarAMao,
  cadastroDe,
  cadastrosGuardados,
  dataBR,
  enviarCadastro,
  errosDoFormulario,
  idade,
  linkDeCadastro,
  marcarNoCelulaIn,
  salvarCadastroDoLider,
  textoDoCadastro,
  type CadastroDaLista,
  type CadastroGuardado,
  type FormularioCadastro,
  type PedidoCadastro,
} from "../lib/cadastro.ts";
import { linkCompartilhar, linkWhats } from "../lib/mensagem.ts";
import { BATISMOS, diaDaSemana, GRUPOS, grupoValido, hojeISO, horaCurta, lideraACelula, proximoDia, type Grupo } from "../lib/modelo.ts";
import { caminhoQR, desenharQR, matrizQR, type MatrizQR } from "../lib/qr.ts";
import { Avatar, Botao, BotaoCopiar, BotaoWhats, Campo, Cartao, Folha, FotoCelula, FotoPessoa, Opcoes, Secao, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const VAZIO: FormularioCadastro = { nome: "", apelido: "", celular: "", email: "", nascimento: "", convidou: "", grupo: "", batismo: "" };

const chaveFeito = (celulaId: string) => `c.${celulaId}.cad-feito`;

/** Este aparelho já mandou o cadastro desta pessoa? */
export function cadastroFeitoAqui(celulaId: string, pessoa: string | null): boolean {
  return !!pessoa && A.ler<string>(chaveFeito(celulaId)) === pessoa;
}

// ------------------------------------------------------------------ formulário

type Modo = "novo" | "atualiza" | "a-mao";

function FormularioDeCadastro({
  modo,
  inicial,
  pedidoInicial,
  fotoInicial,
  rotulo,
  pronto = true,
  lider = false,
  grupoFixo = "",
  aoEnviar,
}: {
  modo: Modo;
  /** quem lidera a célula: o batismo já vem marcado (todo líder é batizado) */
  lider?: boolean;
  /** lado já definido (o do líder vem de quando criou a gestão): aparece marcado e travado */
  grupoFixo?: Grupo | "";
  inicial?: Partial<FormularioCadastro>;
  /** o que a pessoa escolheu da outra vez (para corrigir) */
  pedidoInicial?: PedidoCadastro;
  fotoInicial?: string;
  rotulo: string;
  /** a célula já carregou (dá para mandar) */
  pronto?: boolean;
  aoEnviar: (f: FormularioCadastro, pedido: PedidoCadastro, foto: string | null) => Promise<unknown>;
}) {
  const { v, avisar } = useCelula();
  const acao = useAcao();
  const [situacao, setSituacao] = useState<"primeira" | "ja-sou" | null>(() =>
    !pedidoInicial || pedidoInicial.tipo === "atualiza" ? null : pedidoInicial.tipo === "novo" && pedidoInicial.primeiraVez ? "primeira" : "ja-sou",
  );
  const [escolhido, setEscolhido] = useState<string | null>(() =>
    pedidoInicial?.tipo === "reivindica" && pedidoInicial.id ? pedidoInicial.id : pedidoInicial?.tipo === "novo" && !pedidoInicial.primeiraVez ? "fora" : null,
  );
  const [f, setF] = useState<FormularioCadastro>({ ...VAZIO, ...inicial, ...(grupoFixo ? { grupo: grupoFixo } : {}) });
  const [foto, setFoto] = useState<string | null>(fotoInicial ?? null);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const hoje = hojeISO();
  const erros = new Set(errosDoFormulario(f, { lider }));

  const daLista = [...v.pessoas.entries()]
    .filter(([id, p]) => p.ativo && (CARGOS_DA_LISTA.has(p.cargo) || id === escolhido))
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const reivindica = modo === "novo" && situacao === "ja-sou" && escolhido && escolhido !== "fora" ? escolhido : null;
  const pessoaNova = modo === "a-mao" || (modo === "novo" && !reivindica);
  const mostrarCampos =
    modo === "atualiza" || situacao === "primeira" || (situacao === "ja-sou" && (modo === "a-mao" || !!escolhido || !daLista.length));
  const anos = idade(f.nascimento, hoje);
  const mudar = (k: keyof FormularioCadastro) => (x: string) => setF((a) => ({ ...a, [k]: x }));

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setTentou(true);
    if (erros.size || !pronto || enviando) return;
    const pedido: PedidoCadastro =
      modo === "atualiza" ? { tipo: "atualiza" } : reivindica ? { tipo: "reivindica", id: reivindica } : { tipo: "novo", primeiraVez: situacao === "primeira" };
    setEnviando(true);
    await acao(() => aoEnviar(f, pedido, foto));
    setEnviando(false);
  };

  return (
    <form className="cad-form" onSubmit={enviar} noValidate>
      {modo !== "atualiza" && (
        <div className="cad-situacao" role="radiogroup" aria-label="Situação">
          <button
            type="button"
            role="radio"
            aria-checked={situacao === "primeira"}
            className={`cad-opcao${situacao === "primeira" ? " cad-opcao-sel" : ""}`}
            onClick={() => (setSituacao("primeira"), setEscolhido(null))}
          >
            <Sparkles size={20} aria-hidden />
            <strong>{modo === "a-mao" ? "Primeira vez" : "É minha primeira vez"}</strong>
            <span>{modo === "a-mao" ? "Entra como visitante" : "Vim visitar ou acabei de chegar"}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={situacao === "ja-sou"}
            className={`cad-opcao${situacao === "ja-sou" ? " cad-opcao-sel" : ""}`}
            onClick={() => setSituacao("ja-sou")}
          >
            <Users size={20} aria-hidden />
            <strong>{modo === "a-mao" ? "Já é da célula" : "Já sou da célula"}</strong>
            <span>{modo === "a-mao" ? "Entra como membro" : "Já participo dos encontros"}</span>
          </button>
        </div>
      )}

      {modo === "novo" && situacao === "ja-sou" && daLista.length > 0 && (
        <div className="campo">
          <span className="campo-rotulo">Toque no seu nome</span>
          <div className="chips">
            {daLista.map(([id, p]) => (
              <button
                key={id}
                type="button"
                className={`chip${escolhido === id ? " chip-sel" : ""}`}
                aria-pressed={escolhido === id}
                onClick={() => {
                  setEscolhido(id);
                  setF((a) => ({ ...a, nome: a.nome || p.nome, celular: a.celular || p.whats, grupo: a.grupo || p.grupo || "" }));
                }}
              >
                {escolhido === id && <Check size={14} aria-hidden />}
                {p.nome}
              </button>
            ))}
            <button
              type="button"
              className={`chip chip-tracejado${escolhido === "fora" ? " chip-sel" : ""}`}
              aria-pressed={escolhido === "fora"}
              onClick={() => setEscolhido("fora")}
            >
              Meu nome não está aqui
            </button>
          </div>
        </div>
      )}

      {mostrarCampos && (
        <>
          {modo !== "a-mao" && (
            <div className="cad-foto">
              <button type="button" className="perfil-foto" onClick={() => arquivo.current?.click()} aria-label="Escolher foto">
                <Avatar nome={f.apelido || f.nome || "?"} foto={foto ?? undefined} grande />
                <span className="perfil-camera">
                  <Camera size={15} aria-hidden />
                </span>
              </button>
              <div>
                <strong>Sua foto</strong>
                <span className="dica">Opcional. Aparece para a célula.</span>
                {foto && (
                  <button type="button" className="link-botao" onClick={() => setFoto(null)}>
                    Tirar a foto
                  </button>
                )}
              </div>
              <input
                ref={arquivo}
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const arq = e.target.files?.[0];
                  e.target.value = "";
                  if (arq) await acao(async () => setFoto(await reduzirFoto(arq)));
                }}
              />
            </div>
          )}
          <Campo
            rotulo="Nome completo"
            valor={f.nome}
            mudar={mudar("nome")}
            autoComplete="name"
            max={80}
            placeholder="Nome e sobrenome"
            erro={tentou && erros.has("nome") && "Escreva o nome completo."}
          />
          {pessoaNova && (
            <Campo
              rotulo="Como te chamam? (opcional)"
              valor={f.apelido}
              mudar={mudar("apelido")}
              autoComplete="nickname"
              max={40}
              placeholder="Ex.: Ju, Pedrinho (aparece na organização)"
            />
          )}
          <Campo
            rotulo="Celular (WhatsApp)"
            valor={f.celular}
            mudar={mudar("celular")}
            tipo="tel"
            inputMode="tel"
            autoComplete="tel-national"
            max={20}
            placeholder="(31) 99999-9999"
            erro={tentou && erros.has("celular") && "Coloque o celular com DDD."}
          />
          <Campo
            rotulo="E-mail"
            valor={f.email}
            mudar={mudar("email")}
            tipo="email"
            inputMode="email"
            autoComplete="email"
            max={120}
            placeholder="voce@email.com"
            erro={tentou && erros.has("email") && "Confira o e-mail."}
          />
          <Campo
            rotulo="Data de nascimento"
            valor={f.nascimento}
            mudar={mudar("nascimento")}
            tipo="date"
            autoComplete="bday"
            maxData={hoje}
            extra={anos !== null && f.nascimento <= hoje ? <span className="cad-idade">{anos} anos</span> : null}
            erro={tentou && erros.has("nascimento") && "Escolha a data de nascimento."}
          />
          <div className={`campo${tentou && erros.has("grupo") ? " campo-com-erro" : ""}`}>
            <span className="campo-rotulo">{modo === "a-mao" ? "É" : "Você é"}</span>
            <Opcoes
              rotulo="Homem ou mulher"
              valor={f.grupo}
              mudar={(grupo) => setF((a) => ({ ...a, grupo }))}
              opcoes={GRUPOS.map((g) => ({ valor: g.id, nome: g.um }))}
              trancado={!!grupoFixo}
              aoTrancado={() => avisar("Já vem do seu lado na célula. Quem muda é o líder, em Configurações.")}
              largo
            />
            {tentou && erros.has("grupo") && <span className="campo-erro">Escolha homem ou mulher.</span>}
          </div>
          {lider ? (
            <div className="campo">
              <span className="campo-rotulo">Você é batizado(a) nas águas?</span>
              <span className="valor-travado">
                <Trancado texto="Todo líder já é batizado" /> Sim. Todo líder já é batizado, então isso já vem marcado.
              </span>
            </div>
          ) : (
            <div className={`campo${tentou && erros.has("batismo") ? " campo-com-erro" : ""}`}>
              <span className="campo-rotulo">{modo === "a-mao" ? "É batizado(a) nas águas?" : "Você é batizado(a) nas águas?"}</span>
              <Opcoes rotulo="Batismo" valor={f.batismo} mudar={(batismo) => setF((a) => ({ ...a, batismo }))} opcoes={BATISMOS.map((b) => ({ valor: b.id, nome: b.nome }))} largo />
              {f.batismo === "nao" && (
                <span className="dica pequena">Para se batizar, o caminho é a Grande Corrida e o Encontro com Deus. Os líderes te ajudam!</span>
              )}
              {tentou && erros.has("batismo") && <span className="campo-erro">Escolha uma das opções.</span>}
            </div>
          )}
          {pessoaNova && situacao === "primeira" && (
            <Campo rotulo="Quem te convidou? (opcional)" valor={f.convidou} mudar={mudar("convidou")} max={80} placeholder="Nome de quem te chamou" />
          )}
          <p className="dica cad-privacidade">
            {modo === "a-mao"
              ? "O e-mail e a data de nascimento ficam só com os líderes, para o cadastro no célula.in."
              : lider
                ? "Seus dados ficam no seu perfil e com os líderes. O celular vira o seu WhatsApp na célula."
                : "O e-mail e a data de nascimento vão só para os líderes, para o cadastro no célula.in. O celular vira o seu WhatsApp na célula."}
          </p>
          {tentou && erros.size > 0 && <p className="erro">Falta preencher: {[...erros].map((x) => ({ nome: "nome", celular: "celular", email: "e-mail", nascimento: "nascimento", grupo: "homem ou mulher", batismo: "batismo" })[x]).join(", ")}.</p>}
          <Botao submit tipo="primario" largo icone={Check} desativado={enviando || !pronto}>
            {!pronto ? "Carregando a célula…" : enviando ? "Enviando…" : rotulo}
          </Botao>
        </>
      )}
    </form>
  );
}

// ------------------------------------------------------------------ tela de quem chega pelo QR Code

interface UltimoEnvio {
  form: FormularioCadastro;
  pedido: PedidoCadastro;
  /** pessoa a quem estes dados pertencem */
  id: string;
}

export function Cadastro() {
  const { m, v, quem, ir } = useCelula();
  const [feito, setFeito] = useState<string | null>(null);
  const [corrigir, setCorrigir] = useState(false);
  const chaveUltimo = `c.${m.celula.id}.cad-dados`;
  const ultimo = A.ler<UltimoEnvio>(chaveUltimo);
  const pendente = m.meuCadastro();
  const pronto = !!m.chavesPublicasLider() && !!m.doc(m.t.org);
  const dataPadrao = proximoDia(v.padrao.dia, hojeISO());

  const cabeca = (
    <div className="cad-hero">
      <FotoCelula foto={v.foto} nome={v.nome} tamanho={84} />
      <h2>{v.nome}</h2>
      <p className="dica">
        Toda {diaDaSemana(dataPadrao).toLowerCase()}, {horaCurta(v.padrao.inicio)}
      </p>
    </div>
  );

  if (quem.lider) {
    const outros = (
      <Cartao>
        <h2 className="cartao-titulo">Cadastro de quem chega</h2>
        <p className="dica">Mostre o QR Code para a pessoa escanear com o celular dela, ou cadastre à mão.</p>
        <div className="botoes">
          <Botao tipo="primario" icone={IconeQr} onClick={() => ir("/qrcode")}>
            Mostrar o QR Code
          </Botao>
          <Botao icone={ClipboardList} onClick={() => ir("/cadastros")}>
            Ver os cadastros
          </Botao>
        </div>
      </Cartao>
    );
    if (!quem.eu || !quem.pessoa)
      return (
        <Tela titulo="Cadastro" voltar={() => ir("/inicio")}>
          {cabeca}
          <Cartao>
            <h2 className="cartao-titulo">Seu cadastro</h2>
            <p className="dica">Todo mundo faz o cadastro, inclusive os líderes. Primeiro diga quem você é neste aparelho.</p>
            <Botao tipo="primario" icone={IdCard} onClick={() => ir("/perfil")}>
              Escolher quem eu sou
            </Botao>
          </Cartao>
          {outros}
        </Tela>
      );
    const eu = quem.eu;
    const p = quem.pessoa;
    const meu = cadastroDe(m, eu);
    const pf = v.perfis.get(eu);
    const lidera = lideraACelula(p);
    if (feito)
      return (
        <Tela titulo="Meu cadastro" voltar={() => ir("/perfil")}>
          {cabeca}
          <Cartao className="cad-pronto">
            <CircleCheckBig size={44} aria-hidden className="cad-pronto-icone" />
            <h2>Pronto, {feito}!</h2>
            <p>Seus dados estão no seu perfil{lidera ? ". Batismo, etapa e cursos de líder já vêm marcados" : ""}.</p>
            <Botao tipo="primario" largo onClick={() => ir("/perfil")}>
              Ver meu perfil
            </Botao>
            <button type="button" className="link-botao" onClick={() => setFeito(null)}>
              Corrigir meus dados
            </button>
          </Cartao>
          {outros}
        </Tela>
      );
    return (
      <Tela titulo="Meu cadastro" voltar={() => ir("/perfil")}>
        {cabeca}
        <p className="cad-lead">
          Oi, {p.nome.split(" ")[0]}! Todo mundo faz o cadastro, inclusive os líderes.
          {lidera ? " O que todo líder já tem (batismo, etapa e cursos) vem marcado." : ""}
        </p>
        <FormularioDeCadastro
          key={meu?.t ?? 0}
          modo="atualiza"
          lider={lidera}
          grupoFixo={grupoValido(p.grupo) ? p.grupo : ""}
          inicial={meu ?? { nome: p.nome, celular: p.whats, grupo: p.grupo ?? "" }}
          fotoInicial={pf?.foto}
          rotulo={meu ? "Salvar meus dados" : "Salvar meu cadastro"}
          aoEnviar={async (f, _pedido, foto) => {
            salvarCadastroDoLider(m, eu, f);
            if (foto !== (pf?.foto ?? null)) salvarPerfil(m, { foto });
            setFeito((f.apelido || f.nome).split(" ")[0]);
            window.scrollTo({ top: 0 });
          }}
        />
        {outros}
      </Tela>
    );
  }

  if (feito || (pendente && !corrigir)) {
    const valido = m.conviteValido() === true;
    return (
      <Tela titulo="Cadastro">
        {cabeca}
        <Cartao className="cad-pronto">
          <CircleCheckBig size={44} aria-hidden className="cad-pronto-icone" />
          <h2>{feito ? `Pronto, ${feito}!` : "Cadastro enviado"}</h2>
          <p>
            Seus dados foram para os líderes da {v.nome}.{" "}
            {valido
              ? "Você já está na lista e pode usar tudo."
              : "Você já pode ver tudo da célula. Assim que um líder abrir o site, seu nome entra na lista e você pode editar a sua parte."}
          </p>
          <Botao tipo="primario" largo onClick={() => ir("/inicio")}>
            Ir para o início
          </Botao>
          {!feito && (
            <button type="button" className="link-botao" onClick={() => setCorrigir(true)}>
              Corrigir meus dados
            </button>
          )}
        </Cartao>
      </Tela>
    );
  }

  const atualiza = !!quem.eu && !!quem.pessoa;
  const pf = quem.eu ? v.perfis.get(quem.eu) : undefined;
  // O que esta pessoa já mandou deste aparelho (para corrigir ou mandar de novo sem digitar tudo).
  const meuUltimo = ultimo && (atualiza ? ultimo.id === quem.eu : !!pendente && ultimo.id === m.eu?.id) ? ultimo : null;
  return (
    <Tela titulo={atualiza ? "Meu cadastro" : "Cadastro"} voltar={atualiza ? () => ir("/perfil") : undefined}>
      {cabeca}
      <p className="cad-lead">
        {atualiza
          ? `Oi, ${quem.pessoa?.nome.split(" ")[0]}! Complete seus dados para os líderes colocarem no célula.in.`
          : "Preencha uma vez e pronto: você entra na célula e vê a organização, a agenda e as palavras."}
      </p>
      <FormularioDeCadastro
        modo={atualiza ? "atualiza" : "novo"}
        inicial={meuUltimo?.form ?? (atualiza ? { nome: quem.pessoa?.nome ?? "", celular: quem.pessoa?.whats ?? "", grupo: quem.pessoa?.grupo ?? "" } : undefined)}
        pedidoInicial={!atualiza ? meuUltimo?.pedido : undefined}
        fotoInicial={pf?.foto}
        rotulo={atualiza ? "Enviar meus dados" : "Entrar na célula"}
        pronto={pronto}
        aoEnviar={async (f, pedido, foto) => {
          const id = await enviarCadastro(m, f, pedido);
          if (foto !== (pf?.foto ?? null)) salvarPerfil(m, { foto });
          A.gravar(chaveFeito(m.celula.id), id);
          A.gravar(chaveUltimo, { form: f, pedido, id } satisfies UltimoEnvio);
          setCorrigir(false);
          setFeito((f.apelido || f.nome).split(" ")[0]);
          window.scrollTo({ top: 0 });
        }}
      />
    </Tela>
  );
}

// ------------------------------------------------------------------ QR Code (líderes)

function SvgQR({ matriz }: { matriz: MatrizQR }) {
  const lado = matriz.n + 8;
  const d = useMemo(() => caminhoQR(matriz), [matriz]);
  return (
    <svg className="qr-svg" viewBox={`0 0 ${lado} ${lado}`} role="img" aria-label="QR Code de cadastro" shapeRendering="crispEdges">
      <rect width={lado} height={lado} fill="#fff" />
      <path d={d} fill="#0b1f4a" />
    </svg>
  );
}

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((r) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = () => r(null);
    i.src = src;
  });
}

/** Imagem do QR Code para imprimir ou mandar (1080 x 1350). */
async function imagemDoQR(nome: string, foto: string | undefined, matriz: MatrizQR): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Não consegui montar a imagem.");
  try {
    await document.fonts?.ready;
  } catch {
    /* segue com a fonte do sistema */
  }
  const fonte = (peso: number, px: number) => `${peso} ${px}px "Outfit Variable", Outfit, system-ui, sans-serif`;
  const img = foto ? await carregarImagem(foto) : null;
  // Com foto, o nome sobe e o cartão desce, para a foto caber entre os dois.
  const [yRotulo, yNome, yCartao, yQR, ladoQR] = img ? [70, 150, 300, 410, 600] : [92, 178, 250, 330, 620];
  ctx.fillStyle = "#0b1f4a";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffb648";
  ctx.font = fonte(700, 30);
  ctx.fillText("C A D A S T R O   N A   C É L U L A", W / 2, yRotulo);
  let px = img ? 70 : 76;
  ctx.font = fonte(700, px);
  while (ctx.measureText(nome).width > 900 && px > 36) ctx.font = fonte(700, (px -= 4));
  ctx.fillStyle = "#fff";
  ctx.fillText(nome, W / 2, yNome);
  // cartão branco
  const [x, y, w, h, r] = [90, yCartao, 900, 1240 - yCartao, 44];
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  if (img) {
    ctx.beginPath();
    ctx.arc(W / 2, y, 90, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, y, 78, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, W / 2 - 78, y - 78, 156, 156);
    ctx.restore();
  }
  desenharQR(ctx, matriz, (W - ladoQR) / 2, yQR, ladoQR);
  ctx.fillStyle = "#0b1f4a";
  ctx.font = fonte(700, 46);
  ctx.fillText("Aponte a câmera do celular", W / 2, yQR + ladoQR + 90);
  ctx.fillStyle = "#535b70";
  ctx.font = fonte(400, 32);
  ctx.fillText("Preencha seus dados e entre na célula", W / 2, yQR + ladoQR + 142);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = fonte(500, 26);
  ctx.fillText("Gestão da Célula", W / 2, 1300);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error("Não consegui montar a imagem."))), "image/png"));
}

/** Pede para a tela não apagar enquanto o QR Code está aberto (quando o celular deixa). */
function useTelaLigada() {
  useEffect(() => {
    let trava: { release: () => Promise<void> } | null = null;
    const pedir = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        if (wl && document.visibilityState === "visible") trava = await wl.request("screen");
      } catch {
        trava = null;
      }
    };
    void pedir();
    const aoVoltar = () => document.visibilityState === "visible" && void pedir();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      void trava?.release().catch(() => undefined);
    };
  }, []);
}

function quandoFoi(t: number): string {
  const d = new Date(t);
  const hoje = new Date();
  const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const dias = Math.round((new Date(hoje.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (dias <= 0) return `hoje, ${hora}`;
  if (dias === 1) return `ontem, ${hora}`;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function QrCode() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const [cheia, setCheia] = useState(false);
  const link = linkDeCadastro(m, enderecoBase());
  const matriz = useMemo(() => matrizQR(link, "M"), [link]);
  useTelaLigada();
  if (!quem.lider)
    return (
      <Tela titulo="QR Code" voltar={() => ir("/inicio")}>
        <Vazio>Só os líderes mostram o QR Code de cadastro.</Vazio>
      </Tela>
    );
  const agora = Date.now();
  const recentes = cadastrosGuardados(m).filter((c) => agora - c.t < 12 * 3_600_000);
  const arquivo = `qrcode-${semAcento(v.nome) || "celula"}.png`;

  const baixar = () =>
    acao(async () => {
      const blob = await imagemDoQR(v.nome, v.foto, matriz);
      const arq = new File([blob], arquivo, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [arq] })) {
        try {
          await navigator.share({ files: [arq], title: `QR Code · ${v.nome}` });
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = arquivo;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });

  return (
    <Tela titulo="QR Code de cadastro" subtitulo="Para quem chega na célula" voltar={() => ir("/cadastros")}>
      <Cartao className="qr-cartao">
        <div className="qr-cabeca">
          <FotoCelula foto={v.foto} nome={v.nome} tamanho={48} />
          <div>
            <strong>{v.nome}</strong>
            <span className="dica">Aponte a câmera do celular</span>
          </div>
        </div>
        <button type="button" className="qr-botao" onClick={() => setCheia(true)} aria-label="Mostrar o QR Code em tela cheia">
          <SvgQR matriz={matriz} />
        </button>
        <p className="dica centro">
          A pessoa preenche nome, celular, e-mail e data de nascimento e já entra na célula. Os dados chegam para você em Cadastros.
        </p>
        <div className="botoes qr-botoes">
          <Botao tipo="primario" icone={Maximize2} onClick={() => setCheia(true)}>
            Tela cheia
          </Botao>
          <Botao icone={typeof navigator !== "undefined" && "share" in navigator ? Share2 : Download} onClick={baixar}>
            Imagem para imprimir
          </Botao>
          <BotaoCopiar texto={link} rotulo="Copiar link" />
          <BotaoWhats href={linkCompartilhar(`Cadastro da ${v.nome}: abra o link, preencha seus dados e entre na célula 👇\n${link}`)}>Mandar o link</BotaoWhats>
        </div>
      </Cartao>

      <Secao
        titulo="Chegaram agora"
        acao={
          <Botao pequeno tipo="fantasma" icone={ClipboardList} onClick={() => ir("/cadastros")}>
            Todos
          </Botao>
        }
      >
        {recentes.length ? (
          <div className="lista">
            {recentes.map((c) => (
              <Cartao key={c.id} onClick={() => ir("/cadastros")}>
                <div className="linha-icone">
                  <FotoPessoa id={c.id} nome={c.apelido || c.nome} />
                  <div className="cresce">
                    <strong>{c.nome}</strong>
                    <div className="dica">{quandoFoi(c.t)}</div>
                  </div>
                  <Tag cor="verde">Entrou</Tag>
                </div>
              </Cartao>
            ))}
          </div>
        ) : (
          <Vazio>Quando alguém se cadastrar, o nome aparece aqui na hora. Deixe o site aberto neste celular.</Vazio>
        )}
      </Secao>

      {cheia && (
        <div className="qr-cheia" role="dialog" aria-modal="true" aria-label="QR Code em tela cheia" onClick={() => setCheia(false)}>
          <div className="qr-cheia-cabeca">
            <FotoCelula foto={v.foto} nome={v.nome} tamanho={64} />
            <strong>{v.nome}</strong>
            <span>Aponte a câmera do celular</span>
          </div>
          <SvgQR matriz={matriz} />
          <span className="qr-cheia-fechar">Toque para fechar</span>
        </div>
      )}
    </Tela>
  );
}

// ------------------------------------------------------------------ lista de cadastros (líderes)

const TIPO_TEXTO = { novo: "Novo(a)", reivindica: "Já era da célula", atualiza: "Atualizou os dados" } as const;

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [ok, setOk] = useState(false);
  if (!valor) return null;
  return (
    <button
      type="button"
      className="cad-dado"
      title="Toque para copiar"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(valor);
          setOk(true);
          setTimeout(() => setOk(false), 1_500);
        } catch {
          /* sem área de transferência */
        }
      }}
    >
      <span className="cad-dado-rotulo">{rotulo}</span>
      <span className="cad-dado-valor">{valor}</span>
      <span className="cad-dado-copiar">{ok ? "copiado" : "copiar"}</span>
    </button>
  );
}

/** "Sim, na Central"; para quem lidera, "Batizado(a) · líder" quando não disse onde. */
function textoBatismo(b: CadastroGuardado["batismo"], lidera: boolean): string {
  const nome = BATISMOS.find((x) => x.id === b)?.nome ?? "";
  if (lidera && (b === "" || b === "nao")) return "Batizado(a) · todo líder";
  return nome;
}

/**
 * Perfil: os dados do meu cadastro. No aparelho de líder vêm dos líderes; nos outros, do que foi mandado deste
 * aparelho (o resto fica só com os líderes). Todo mundo faz o cadastro, inclusive os líderes.
 */
export function MeusDados() {
  const { m, quem, ir } = useCelula();
  if (!quem.eu || !quem.pessoa) return null;
  const eu = quem.eu;
  const lidera = lideraACelula(quem.pessoa);
  const ultimo = A.ler<UltimoEnvio>(`c.${m.celula.id}.cad-dados`);
  const d: FormularioCadastro | null = quem.lider ? cadastroDe(m, eu) : ultimo && ultimo.id === eu ? ultimo.form : null;
  const enviado = quem.lider ? !!d : cadastroFeitoAqui(m.celula.id, eu) || !!m.meuCadastro();
  const anos = d ? idade(d.nascimento) : null;
  return (
    <Secao titulo="Meu cadastro" dica={quem.lider ? "Fica com os líderes da célula." : "Fica só com os líderes (e neste aparelho)."}>
      {d ? (
        <Cartao>
          <div className="cad-dados">
            <Dado rotulo="Nome completo" valor={d.nome} />
            <Dado rotulo="Celular" valor={d.celular} />
            <Dado rotulo="E-mail" valor={d.email} />
            <Dado rotulo="Nascimento" valor={`${dataBR(d.nascimento)}${anos !== null ? ` · ${anos} anos` : ""}`} />
            {d.grupo && <Dado rotulo="Sexo" valor={GRUPOS.find((g) => g.id === d.grupo)?.um ?? ""} />}
            {(d.batismo || lidera) && <Dado rotulo="Batismo" valor={textoBatismo(d.batismo, lidera)} />}
            {d.convidou && <Dado rotulo="Convidou" valor={d.convidou} />}
          </div>
          <Botao pequeno icone={IdCard} onClick={() => ir("/cadastro")}>
            Editar meus dados
          </Botao>
        </Cartao>
      ) : enviado ? (
        <Cartao onClick={() => ir("/cadastro")}>
          <div className="linha-item">
            <div className="linha-icone">
              <IdCard size={20} aria-hidden />
              <div>
                <strong>Dados enviados</strong>
                <div className="dica">Foram de outro aparelho. Toque para mandar de novo daqui.</div>
              </div>
            </div>
            <Tag cor="verde">Enviado</Tag>
          </div>
        </Cartao>
      ) : (
        <Cartao className="cartao-espera">
          <div className="linha-item">
            <div className="linha-icone">
              <IdCard size={22} aria-hidden />
              <div>
                <strong>Falta o seu cadastro</strong>
                <div className="dica">
                  Todo mundo faz, inclusive os líderes: celular, e-mail e nascimento.
                  {lidera ? " Batismo, etapa e cursos de líder já vêm marcados." : ""}
                </div>
              </div>
            </div>
            <Tag cor="amarela">Falta</Tag>
          </div>
          <Botao tipo="primario" icone={IdCard} onClick={() => ir("/cadastro")}>
            Fazer meu cadastro
          </Botao>
        </Cartao>
      )}
    </Secao>
  );
}

/** Os dados de um cadastro, prontos para passar para o célula.in. */
export function DadosDoCadastro({ id, c, comNome = true }: { id: string; c: CadastroGuardado; comNome?: boolean }) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const anos = idade(c.nascimento);
  const lidera = lideraACelula(v.pessoas.get(id));
  return (
    <div className="cad-dados">
      {comNome && <Dado rotulo="Nome" valor={c.nome} />}
      <Dado rotulo="Celular" valor={c.celular} />
      <Dado rotulo="E-mail" valor={c.email} />
      <Dado rotulo="Nascimento" valor={`${dataBR(c.nascimento)}${anos !== null ? ` · ${anos} anos` : ""}`} />
      {(c.batismo || lidera) && <Dado rotulo="Batismo" valor={textoBatismo(c.batismo, lidera)} />}
      {c.grupo && <Dado rotulo="Sexo" valor={GRUPOS.find((g) => g.id === c.grupo)?.um ?? ""} />}
      {c.convidou && <Dado rotulo="Convidou" valor={c.convidou} />}
      <div className="botoes-mini cad-acoes">
        <BotaoCopiar pequeno texto={textoDoCadastro(c)} rotulo="Copiar tudo" />
        <BotaoWhats pequeno href={linkWhats(c.celular, "")}>
          WhatsApp
        </BotaoWhats>
      </div>
      <label className="cad-marcar">
        <input type="checkbox" checked={c.celulaIn} onChange={(e) => void acao(() => marcarNoCelulaIn(m, id, e.target.checked))} />
        <span>Já coloquei no célula.in</span>
      </label>
    </div>
  );
}

function CartaoCadastro({ c }: { c: CadastroDaLista }) {
  const { m, v, ir } = useCelula();
  const acao = useAcao();
  const anos = idade(c.nascimento);
  const naLista = v.pessoas.has(c.id);
  return (
    <Cartao className="cad-item">
      <div className="linha-icone">
        <FotoPessoa id={c.id} nome={c.apelido || c.nome} />
        <div className="cresce">
          <strong>{c.nome}</strong>
          <div className="dica">
            {[anos !== null ? `${anos} anos` : "", TIPO_TEXTO[c.tipo] ?? "", quandoFoi(c.t)].filter(Boolean).join(" · ")}
          </div>
        </div>
        {c.celulaIn ? <Tag cor="verde">No célula.in</Tag> : <Tag cor="amarela">Falta</Tag>}
      </div>
      <DadosDoCadastro id={c.id} c={c} comNome={false} />
      <div className="botoes-mini">
        {naLista && (
          <Botao pequeno tipo="fantasma" icone={Users} onClick={() => ir(`/pessoa/${c.id}`)}>
            Ver na lista
          </Botao>
        )}
        <Botao
          pequeno
          tipo="fantasma"
          icone={Trash2}
          onClick={() =>
            confirm(`Apagar o cadastro de ${c.nome}? A pessoa continua na célula; só some daqui.`) && void acao(() => apagarCadastro(m, c.id), "Cadastro apagado")
          }
        >
          Apagar cadastro
        </Botao>
      </div>
    </Cartao>
  );
}

export function Cadastros() {
  const { m, v, quem, ir } = useCelula();
  const [filtro, setFiltro] = useState<"falta" | "todos">("falta");
  const [aMao, setAMao] = useState(false);
  if (!quem.lider)
    return (
      <Tela titulo="Cadastros" voltar={() => ir("/mais")}>
        <Vazio>Só os líderes veem os cadastros.</Vazio>
      </Tela>
    );
  const todos = cadastrosGuardados(m);
  const falta = todos.filter((c) => !c.celulaIn);
  const lista = filtro === "falta" ? falta : todos;
  return (
    <Tela titulo="Cadastros" subtitulo="Quem entrou pelo QR Code, para passar para o célula.in" voltar={() => ir("/mais")}>
      <Cartao className="cad-chamada">
        <div className="linha-icone">
          <FotoCelula foto={v.foto} nome={v.nome} tamanho={44} />
          <div className="cresce">
            <strong>QR Code da {v.nome}</strong>
            <div className="dica">Quem escanear preenche os dados e já entra.</div>
          </div>
        </div>
        <div className="botoes">
          <Botao tipo="primario" icone={IconeQr} onClick={() => ir("/qrcode")}>
            Mostrar o QR Code
          </Botao>
          <Botao icone={UserPlus} onClick={() => setAMao(true)}>
            Cadastrar à mão
          </Botao>
        </div>
      </Cartao>

      <div className="filtros" role="tablist">
        <button type="button" role="tab" aria-selected={filtro === "falta"} className={`filtro${filtro === "falta" ? " filtro-sel" : ""}`} onClick={() => setFiltro("falta")}>
          Falta no célula.in ({falta.length})
        </button>
        <button type="button" role="tab" aria-selected={filtro === "todos"} className={`filtro${filtro === "todos" ? " filtro-sel" : ""}`} onClick={() => setFiltro("todos")}>
          Todos ({todos.length})
        </button>
      </div>

      {filtro === "falta" && falta.length > 1 && (
        <div className="botoes">
          <BotaoCopiar texto={falta.map((c) => textoDoCadastro(c)).join("\n\n")} rotulo={`Copiar os ${falta.length}`} />
        </div>
      )}

      {lista.length ? (
        <div className="lista">
          {lista.map((c) => (
            <CartaoCadastro key={c.id} c={c} />
          ))}
        </div>
      ) : (
        <Vazio>
          {todos.length ? "Tudo já está no célula.in. 🙌" : "Ninguém se cadastrou ainda. Mostre o QR Code na próxima célula."}
        </Vazio>
      )}

      {aMao && (
        <Folha titulo="Cadastrar à mão" fechar={() => setAMao(false)}>
          <p className="dica">Para quem está sem celular na hora. A pessoa entra na lista e os dados ficam aqui.</p>
          <FormularioDeCadastro
            modo="a-mao"
            rotulo="Cadastrar"
            aoEnviar={async (f, pedido) => {
              await cadastrarAMao(m, f, pedido.tipo === "novo" && !!pedido.primeiraVez);
              setAMao(false);
              setFiltro("falta");
            }}
          />
        </Folha>
      )}
      {!aMao && todos.length > 0 && <p className="dica centro rodape-tela">Toque num dado para copiar e colar no célula.in.</p>}
    </Tela>
  );
}

/** Para a ficha da pessoa (líderes): o cadastro dela, se tiver. */
export function CadastroNaFicha({ id }: { id: string }) {
  const { m, quem, ir } = useCelula();
  if (!quem.lider) return null;
  const c = cadastroDe(m, id);
  if (!c)
    return (
      <Secao titulo="Cadastro">
        <Cartao className="cartao-espera">
          <div className="linha-icone">
            <IdCard size={22} aria-hidden />
            <div>
              <strong>Ainda não fez o cadastro</strong>
              <div className="dica">
                {id === quem.eu
                  ? "Todo mundo faz, inclusive os líderes. Leva um minuto."
                  : "Todo mundo faz o cadastro. A pessoa completa pelo site dela, em Perfil → Meu cadastro (ou pelo QR Code)."}
              </div>
            </div>
          </div>
          {id === quem.eu && (
            <Botao tipo="primario" icone={IdCard} onClick={() => ir("/cadastro")}>
              Fazer meu cadastro
            </Botao>
          )}
        </Cartao>
      </Secao>
    );
  return (
    <Secao titulo="Cadastro" dica={`Mandado ${quandoFoi(c.t)}. Toque num dado para copiar.`}>
      <Cartao>
        <DadosDoCadastro id={id} c={c} />
      </Cartao>
    </Secao>
  );
}

