import { Download, Eye, EyeOff, KeyRound, Plus, Trash2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { baixarBackup, definirGrupo, definirSeparacao, enderecoBase, gerarConvite, linkDaCelula, naoMexeNoLider, novoId, salvarConfig, serEstaPessoa, ultimoBackup } from "../lib/acoes.ts";
import { CARGOS_COM_SENHA, definirSenhaDaPessoa, definirSenhaDaSala, nomeDeEntrada, registroDe, tirarSenhaDaPessoa, tirarSenhaDaSala } from "../lib/gestao.ts";
import { linkCompartilhar, linkWhats } from "../lib/mensagem.ts";
import { DIAS, dosLado, GRUPOS, horaValida, nomeCargo, primeiroNome, type Grupo, type Padrao } from "../lib/modelo.ts";
import { Avatar, Botao, BotaoCopiar, BotaoWhats, Campo, Cartao, Folha, Opcoes, Secao, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { FotoDaCelula } from "./FotoDaCelula.tsx";
import { FolhaSeparar } from "./Multiplicacao.tsx";

export function Configuracoes() {
  const { v, quem, ir } = useCelula();
  if (!quem.lider)
    return (
      <Tela titulo="Configurações" voltar={() => ir("/mais")}>
        <Vazio>Só os líderes mexem nas configurações.</Vazio>
      </Tela>
    );
  return (
    <Tela titulo="Configurações" subtitulo={v.nome} voltar={() => ir("/mais")}>
      <SenhaDaSala />
      <SenhasPorPessoa />
      <EuSou />
      <MeninosEMeninas />
      <NomeEPadrao />
      <LinkDaCelula />
      <Senhas />
      <Backup />
    </Tela>
  );
}

function EuSou() {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  // no aparelho do LT, o Líder não aparece: o acesso do Líder só o Líder usa
  const pessoas = [...v.pessoas.entries()]
    .filter(([, p]) => p.ativo && !(quem.lt && p.cargo === "lider"))
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  return (
    <Secao titulo="Eu sou" dica="Liga este aparelho à sua pessoa: assim você também confirma presença, sugere ideias e registra o seu discipulado.">
      <Cartao>
        <Seletor
          rotulo="Neste aparelho, eu sou"
          valor={quem.eu ?? ""}
          mudar={(id) =>
            acao(async () => {
              if (!id) return m.definirPessoa(null);
              if (!(await serEstaPessoa(m, id))) {
                await gerarConvite(m, id);
                await serEstaPessoa(m, id);
              }
            }, "Pronto")
          }
          opcoes={[{ valor: "", nome: "Ninguém (só líder)" }, ...pessoas.map(([id, p]) => ({ valor: id, nome: p.nome }))]}
        />
        {quem.eu && v.separarGrupos && (
          <div className="campo">
            <span className="campo-rotulo">Eu cuido dos</span>
            <Opcoes
              rotulo="Eu cuido dos"
              valor={(quem.pessoa?.grupo ?? "") as Grupo | ""}
              mudar={(g) => acao(() => definirGrupo(m, quem.eu as string, g), `Você cuida ${dosLado(g || "todos")}`)}
              opcoes={GRUPOS.map((g) => ({ valor: g.id as Grupo | "", nome: g.nome }))}
              largo
            />
            <span className="dica pequena">Seu lado: você marca a presença e planeja dele. O outro lado você vê, mas não altera.</span>
          </div>
        )}
      </Cartao>
    </Secao>
  );
}

/** Separar (ou não) a presença e o planejamento entre meninos e meninas, e dizer o lado de cada um. */
function MeninosEMeninas() {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [separando, setSeparando] = useState(false);
  const ativos = [...v.pessoas.values()].filter((p) => p.ativo);
  const conta = (g: Grupo) => ativos.filter((p) => p.grupo === g).length;
  const semLado = ativos.filter((p) => !p.grupo).length;
  return (
    <Secao titulo="Meninos e meninas" dica="Separando, o líder cuida da presença e do planejamento dos meninos e a líder, das meninas. Um vê o lado do outro, mas não altera.">
      <Cartao>
        <div className="campo">
          <span className="campo-rotulo">Separar presença e planejamento</span>
          <Opcoes
            rotulo="Separar presença e planejamento"
            valor={v.separarGrupos ? "sim" : "nao"}
            mudar={(x) => acao(() => definirSeparacao(m, x === "sim"), x === "sim" ? "Meninos e meninas separados" : "Tudo junto, sem separar")}
            opcoes={[
              { valor: "sim", nome: "Separar", cor: "verde" },
              { valor: "nao", nome: "Tudo junto" },
            ]}
            largo
          />
        </div>
        {v.separarGrupos && (
          <>
            <p className="dica">
              {conta("meninos")} meninos · {conta("meninas")} meninas{semLado ? ` · ${semLado} sem lado` : ""}
            </p>
            <Botao onClick={() => setSeparando(true)}>{semLado ? "Dizer quem é homem ou mulher" : "Trocar o lado de alguém"}</Botao>
          </>
        )}
      </Cartao>
      {separando && <FolhaSeparar fechar={() => setSeparando(false)} />}
    </Secao>
  );
}

function NomeEPadrao() {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [nome, setNome] = useState(v.nome);
  const [p, setP] = useState<Padrao>(() => structuredClone(v.padrao));
  const valido = nome.trim() && horaValida(p.inicio) && horaValida(p.fim) && p.momentos.every((x) => x.nome.trim() && horaValida(x.ini) && horaValida(x.fim));
  const mudarMomento = (i: number, dados: Partial<Padrao["momentos"][number]>) =>
    setP({ ...p, momentos: p.momentos.map((x, j) => (j === i ? { ...x, ...dados } : x)) });
  return (
    <Secao titulo="A célula" dica="O padrão é usado quando alguém abre uma semana nova. Mudar aqui não muda as semanas já abertas.">
      <Cartao>
        <div className="foto-celula-config">
          <FotoDaCelula tamanho={84} />
          <div>
            <strong>Foto da célula</strong>
            <span className="dica">Aparece no topo do site, na página inicial, no QR Code e no cadastro de quem chega.</span>
            {v.foto && (
              <button type="button" className="link-botao" onClick={() => void acao(() => salvarConfig(m, { foto: null }), "Foto tirada")}>
                Tirar a foto
              </button>
            )}
          </div>
        </div>
        <Campo rotulo="Nome da célula" valor={nome} mudar={setNome} />
        <Seletor rotulo="Dia da célula" valor={String(p.dia)} mudar={(x) => setP({ ...p, dia: Number(x) })} opcoes={DIAS.map((d, i) => ({ valor: String(i), nome: d }))} />
        <div className="duas-colunas">
          <Campo rotulo="Início" tipo="time" valor={p.inicio} mudar={(x) => setP({ ...p, inicio: x })} />
          <Campo rotulo="Término previsto" tipo="time" valor={p.fim} mudar={(x) => setP({ ...p, fim: x })} />
        </div>
        <Campo rotulo="Local de sempre" valor={p.local} mudar={(x) => setP({ ...p, local: x })} placeholder="Opcional" />
        <div className="campo-rotulo">Momentos da noite</div>
        {p.momentos.map((mo, i) => (
          <div key={mo.id} className="bloco-momento">
            <div className="linha-edicao">
              <input aria-label="Nome do momento" value={mo.nome} onChange={(e) => mudarMomento(i, { nome: e.target.value })} placeholder="Nome do momento" maxLength={60} />
              <Botao pequeno tipo="fantasma" icone={X} titulo="Tirar momento" onClick={() => setP({ ...p, momentos: p.momentos.filter((_, j) => j !== i) })} />
            </div>
            <div className="duas-colunas">
              <Campo rotulo="Começa" tipo="time" valor={mo.ini} mudar={(x) => mudarMomento(i, { ini: x })} />
              <Campo rotulo="Termina" tipo="time" valor={mo.fim} mudar={(x) => mudarMomento(i, { fim: x })} />
            </div>
            <Seletor
              rotulo="Função ligada (quem tem a função preenche este momento)"
              valor={mo.funcao ?? ""}
              mudar={(x) => mudarMomento(i, { funcao: x || null })}
              opcoes={[{ valor: "", nome: "Nenhuma" }, ...v.funcoes.map((f) => ({ valor: f.id, nome: f.nome }))]}
            />
            <Campo
              rotulo="Linhas do momento (separe por vírgula)"
              valor={mo.linhas.map((l) => l.rotulo).join(", ")}
              mudar={(x) => mudarMomento(i, { linhas: x.split(",").map((r) => ({ rotulo: r.replace(/^\s+/, ""), valor: "" })) })}
              placeholder="Ex.: Conduzindo, Ministrações"
            />
          </div>
        ))}
        <Botao
          pequeno
          icone={Plus}
          onClick={() =>
            setP({
              ...p,
              momentos: [
                ...p.momentos,
                {
                  id: novoId(),
                  nome: "",
                  ini: p.momentos[p.momentos.length - 1]?.fim ?? p.inicio,
                  fim: p.fim,
                  ordem: p.momentos.length,
                  funcao: null,
                  linhas: [{ rotulo: "Conduzindo", valor: "" }],
                },
              ],
            })
          }
        >
          Momento
        </Botao>
        <Botao
          tipo="primario"
          largo
          desativado={!valido}
          onClick={() =>
            acao(
              () =>
                salvarConfig(m, {
                  nome: nome.trim(),
                  padrao: {
                    ...p,
                    momentos: p.momentos.map((x, ordem) => ({
                      ...x,
                      nome: x.nome.trim(),
                      ordem,
                      linhas: x.linhas.map((l) => ({ rotulo: l.rotulo.trim(), valor: "" })).filter((l) => l.rotulo),
                    })),
                  },
                }),
              "Salvo",
            )
          }
        >
          Salvar
        </Botao>
      </Cartao>
    </Secao>
  );
}

function LinkDaCelula() {
  const { m, v } = useCelula();
  const link = linkDaCelula(m);
  const texto = `Link do site da ${v.nome} (para líderes). Abra, vá em Mais → Sou líder e use a sua senha de líder:\n${link}`;
  return (
    <Secao titulo="Link para outro líder" dica="Este link abre a célula sem entrar como ninguém. O outro líder entra com a senha de líder dele. Não mande no grupo.">
      <Cartao>
        <div className="botoes">
          <BotaoWhats href={linkCompartilhar(texto)}>Mandar no privado</BotaoWhats>
          <BotaoCopiar texto={link} rotulo="Copiar link" />
        </div>
      </Cartao>
    </Secao>
  );
}

function textoDeEntrada(celula: string, nome: string, senha: string): string {
  return [
    "Agora a nossa célula está organizada no site:",
    enderecoBase(),
    "",
    "Toque em “Entrar na minha célula” e use:",
    `• Nome da célula: ${celula}`,
    `• Seu nome: ${nome}`,
    `• Senha: ${senha}`,
  ].join("\n");
}

function SenhaDaSala() {
  const { m } = useCelula();
  const acao = useAcao();
  const r = registroDe(m, "sala");
  const [ver, setVer] = useState(false);
  const [nova, setNova] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const celula = nomeDeEntrada(m);
  const salvar = async () => {
    if (nova === null) return;
    setSalvando(true);
    await acao(async () => {
      await definirSenhaDaSala(m, nova);
      setNova(null);
    }, "Senha da sala salva");
    setSalvando(false);
  };
  return (
    <Secao
      titulo="Senha da sala (membros)"
      dica={`Os membros entram com o nome da célula (“${celula}”), o próprio nome e esta senha. Líder, LT, núcleo e braço direito usam a senha deles.`}
    >
      <Cartao>
        {r && nova === null ? (
          <>
            <div className="linha-item">
              <div>
                <div className="dica">Senha da sala</div>
                <strong className="senha-texto">{ver ? r.senha : "••••••••"}</strong>
              </div>
              <Botao pequeno tipo="fantasma" icone={ver ? EyeOff : Eye} titulo={ver ? "Esconder" : "Ver a senha"} onClick={() => setVer(!ver)} />
            </div>
            <div className="botoes">
              <BotaoWhats pequeno href={linkCompartilhar(textoDeEntrada(celula, "o seu nome", r.senha))}>
                Mandar no grupo
              </BotaoWhats>
              <Botao pequeno icone={KeyRound} onClick={() => setNova("")}>
                Trocar
              </Botao>
              <Botao
                pequeno
                tipo="fantasma"
                icone={Trash2}
                onClick={() => confirm("Tirar a senha da sala? Os membros não vão mais conseguir entrar por ela.") && acao(() => tirarSenhaDaSala(m), "Senha da sala tirada")}
              >
                Tirar
              </Botao>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void salvar();
            }}
          >
            <Campo rotulo={r ? "Nova senha da sala" : "Criar a senha da sala (mínimo 6 caracteres)"} valor={nova ?? ""} mudar={setNova} placeholder="Ex.: soma2027" autoComplete="off" />
            <div className="botoes">
              <Botao tipo="primario" submit desativado={(nova ?? "").replace(/\s+/g, "").length < 6 || salvando}>
                {salvando ? "Salvando…" : "Salvar"}
              </Botao>
              {r && (
                <Botao tipo="fantasma" onClick={() => setNova(null)}>
                  Cancelar
                </Botao>
              )}
            </div>
          </form>
        )}
      </Cartao>
    </Secao>
  );
}

function SenhasPorPessoa() {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const [editando, setEditando] = useState<string | null>(null);
  const [senha, setSenha] = useState("");
  const [vendo, setVendo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const celula = nomeDeEntrada(m);
  const pessoas = [...v.pessoas.entries()]
    .filter(([, p]) => p.ativo && CARGOS_COM_SENHA.has(p.cargo))
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const alvo = editando ? v.pessoas.get(editando) : null;
  return (
    <Secao
      titulo="Senhas por pessoa"
      dica={
        quem.lt
          ? "Quem não é membro (líder, LT, núcleo, braço direito) entra com a própria senha. Você vê, troca e tira a senha de cada um, menos a do Líder: essa só ele mexe."
          : "Quem não é membro (líder, LT, núcleo, braço direito) entra com a própria senha. Líder e LT entram com acesso total. Você vê, troca e tira a senha de cada um."
      }
    >
      {pessoas.length ? (
        <div className="lista">
          {pessoas.map(([id, p]) => {
            const r = registroDe(m, id);
            // o LT mexe na senha de todos, menos na do Líder
            const doLider = naoMexeNoLider(quem, v, id);
            return (
              <Cartao key={id}>
                <div className="linha-icone">
                  <Avatar nome={p.nome} foto={v.perfis.get(id)?.foto} />
                  <div className="cresce">
                    <div className="linha-item">
                      <strong>{p.nome}</strong>
                      {doLider ? <Trancado texto="Só o Líder mexe no acesso do Líder" /> : r ? <Tag cor="verde">tem senha</Tag> : <Tag cor="amarela">sem senha</Tag>}
                    </div>
                    <div className="dica">
                      {nomeCargo(p.cargo)}
                      {doLider ? " · só o Líder vê e troca a senha dele" : r ? ` · entra como “${r.nome}”` : ""}
                      {r && !doLider && vendo === id ? ` · senha: ${r.senha}` : ""}
                    </div>
                  </div>
                </div>
                {!doLider && (
                <div className="botoes">
                  <Botao
                    pequeno
                    icone={KeyRound}
                    onClick={() => {
                      setEditando(id);
                      setSenha("");
                    }}
                  >
                    {r ? "Trocar" : "Criar senha"}
                  </Botao>
                  {r && (
                    <>
                      <Botao pequeno tipo="fantasma" icone={vendo === id ? EyeOff : Eye} titulo={vendo === id ? "Esconder" : "Ver a senha"} onClick={() => setVendo(vendo === id ? null : id)} />
                      {p.whats ? (
                        <BotaoWhats pequeno href={linkWhats(p.whats, textoDeEntrada(celula, r.nome, r.senha))}>
                          Mandar
                        </BotaoWhats>
                      ) : (
                        <BotaoCopiar pequeno texto={textoDeEntrada(celula, r.nome, r.senha)} rotulo="Copiar" />
                      )}
                      <Botao
                        pequeno
                        tipo="fantasma"
                        icone={Trash2}
                        titulo="Tirar a senha"
                        onClick={() =>
                          confirm(`Tirar a senha de ${primeiroNome(p.nome)}? Ela não vai mais conseguir entrar por nome e senha.`) &&
                          acao(() => tirarSenhaDaPessoa(m, id), "Senha tirada")
                        }
                      />
                    </>
                  )}
                </div>
                )}
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>Ninguém com cargo de líder, LT, núcleo ou braço direito ainda.</Vazio>
      )}
      {editando && alvo && (
        <Folha
          titulo={`Senha de ${primeiroNome(alvo.nome)}`}
          fechar={() => setEditando(null)}
          rodape={
            <Botao
              tipo="primario"
              largo
              desativado={senha.replace(/\s+/g, "").length < 6 || salvando}
              onClick={async () => {
                setSalvando(true);
                await acao(async () => {
                  await definirSenhaDaPessoa(m, editando, senha);
                  setEditando(null);
                }, "Senha salva");
                setSalvando(false);
              }}
            >
              {salvando ? "Salvando…" : "Salvar senha"}
            </Botao>
          }
        >
          <p className="dica">
            {primeiroNome(alvo.nome)} vai entrar com: célula “{celula}”, nome “{registroDe(m, editando)?.nome ?? alvo.nome}” e esta senha.
            {alvo.cargo === "lider" || alvo.cargo === "lt" ? " Como é líder/LT, entra com acesso total." : ""}
          </p>
          <Campo rotulo="Senha (mínimo 6 caracteres)" valor={senha} mudar={setSenha} autoComplete="off" autoFocus />
        </Folha>
      )}
    </Secao>
  );
}

function Senhas() {
  const { m } = useCelula();
  const acao = useAcao();
  const [nova, setNova] = useState("");
  const [outra, setOutra] = useState("");
  const curta = (s: string) => s.replace(/\s+/g, "").length < 8;
  return (
    <Secao titulo="Senha do botão “Sou líder”" dica={`Senha antiga, usada no Mais → Sou líder (a célula tem ${m.quantidadeSenhas()}). Para entrar pela página inicial, use as senhas por pessoa, acima.`}>
      <Cartao>
        <Campo rotulo="Trocar a minha senha" tipo="password" valor={nova} mudar={setNova} autoComplete="new-password" />
        <Botao
          icone={KeyRound}
          desativado={curta(nova)}
          onClick={() =>
            confirm("Trocar a senha com que você entrou neste aparelho?") &&
            acao(async () => {
              await m.trocarSenha(nova);
              setNova("");
            }, "Senha trocada")
          }
        >
          Trocar
        </Botao>
      </Cartao>
      <Cartao>
        <Campo rotulo="Nova senha para outro líder ou LT" tipo="password" valor={outra} mudar={setOutra} autoComplete="new-password" />
        <Botao
          icone={Plus}
          desativado={curta(outra)}
          onClick={() =>
            acao(async () => {
              await m.adicionarSenha(outra);
              setOutra("");
            }, "Senha adicionada")
          }
        >
          Adicionar senha
        </Botao>
      </Cartao>
    </Secao>
  );
}

function Backup() {
  const { m, v } = useCelula();
  const acao = useAcao();
  const arquivo = useRef<HTMLInputElement>(null);
  const ultimo = ultimoBackup(m);
  const por = ultimo?.por ? v.pessoas.get(ultimo.por)?.nome.split(" ")[0] : null;
  return (
    <Secao
      titulo="Cópia de segurança"
      dica="Os dados ficam nos celulares e nos relays. Baixe uma cópia uma vez por mês e guarde no Drive (o Início lembra). Ela é criptografada."
    >
      <Cartao>
        <p className="dica" id="backup">
          {ultimo
            ? `Última cópia: ${new Date(ultimo.t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}${por ? `, por ${por}` : ""}.`
            : "Ainda não tem cópia desta célula."}
        </p>
        <div className="botoes">
          <Botao icone={Download} onClick={() => acao(() => baixarBackup(m), "Cópia baixada")}>
            Baixar cópia
          </Botao>
          <Botao icone={Upload} onClick={() => arquivo.current?.click()}>
            Restaurar cópia
          </Botao>
        </div>
        <input
          ref={arquivo}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            await acao(async () => {
              const n = await m.importarBackup(JSON.parse(await f.text()));
              if (!n) throw new Error("Esse arquivo não é uma cópia desta célula.");
            }, "Cópia restaurada");
          }}
        />
      </Cartao>
    </Secao>
  );
}
