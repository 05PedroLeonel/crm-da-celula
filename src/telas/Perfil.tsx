import { BookOpen, Camera, CalendarCheck, GraduationCap, HeartHandshake, Hourglass, IdCard, KeyRound, Lightbulb, LogOut, Pencil, Star } from "lucide-react";
import { useRef, useState } from "react";
import { esquecerCelula } from "../lib/acesso.ts";
import { aulasAssistidas, favoritas, gerarConvite, reduzirFoto, salvarPerfil, semanasServindo, serEstaPessoa } from "../lib/acoes.ts";
import { CARGOS_COM_SENHA, definirSenhaDaPessoa, nomeDeEntrada, registroDe } from "../lib/gestao.ts";
import { dataLonga, funcaoPreenchida, hojeISO, nomeCargo, nomesDe } from "../lib/modelo.ts";
import { Avatar, Botao, Campo, Cartao, Folha, FotoCelula, Secao, Seletor, Tag, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { cadastroFeitoAqui } from "./Cadastro.tsx";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const anivParaTela = (a: string) => (/^\d{2}-\d{2}$/.test(a) ? `${a.slice(3)}/${a.slice(0, 2)}` : "");
function anivDaTela(t: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(t.trim());
  if (!m) return "";
  const d = Number(m[1]);
  const mes = Number(m[2]);
  if (d < 1 || d > 31 || mes < 1 || mes > 12) return "";
  return `${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function Perfil({ sair }: { sair: () => void }) {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const foto = useRef<HTMLInputElement>(null);
  const [editando, setEditando] = useState(false);
  const [senha, setSenha] = useState<string | null>(null);

  const rodape = (
    <div className="rodape-tela botoes perfil-saida">
      <Botao tipo="fantasma" onClick={sair}>
        Voltar para a página inicial
      </Botao>
      <Botao
        tipo="fantasma"
        icone={LogOut}
        onClick={() => {
          if (!confirm("Sair desta célula neste aparelho? Para voltar, entre de novo com o nome e a senha.")) return;
          esquecerCelula(m.celula.id);
          sair();
        }}
      >
        Sair desta célula neste aparelho
      </Botao>
    </div>
  );

  if (!quem.eu || !quem.pessoa) {
    const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo).sort((a, b) => a[1].nome.localeCompare(b[1].nome));
    return (
      <Tela titulo="Perfil">
        {quem.lider ? (
          <Cartao>
            <p className="dica">Este aparelho está como líder, mas ainda não está ligado a uma pessoa. Escolha quem você é:</p>
            <Seletor
              rotulo="Eu sou"
              valor=""
              mudar={(id) =>
                id &&
                acao(async () => {
                  if (!(await serEstaPessoa(m, id))) {
                    await gerarConvite(m, id);
                    await serEstaPessoa(m, id);
                  }
                }, "Pronto")
              }
              opcoes={[{ valor: "", nome: "Escolha…" }, ...pessoas.map(([id, p]) => ({ valor: id, nome: p.nome }))]}
            />
          </Cartao>
        ) : m.meuCadastro() ? (
          <Cartao className="cartao-espera">
            <div className="linha-icone">
              <Hourglass size={22} aria-hidden />
              <div>
                <strong>Cadastro enviado</strong>
                <div className="dica">Assim que um líder abrir o site, seu nome entra na lista e o seu perfil aparece aqui.</div>
              </div>
            </div>
          </Cartao>
        ) : (
          <Cartao>
            <p className="dica">
              Você está só olhando esta célula. Faça seu cadastro para entrar, ou volte para a página inicial e entre com o nome da célula, o seu
              nome e a senha da sala.
            </p>
            <Botao tipo="primario" icone={IdCard} onClick={() => ir("/cadastro")}>
              Fazer meu cadastro
            </Botao>
          </Cartao>
        )}
        {rodape}
      </Tela>
    );
  }

  const eu = quem.eu;
  const p = quem.pessoa;
  const pf = v.perfis.get(eu) ?? {};
  const desde = p.criadoEm ? new Date(p.criadoEm) : null;
  const hoje = hojeISO();
  const proxima = [...v.semanas].filter((s) => s.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))[0];
  const sem = proxima ? v.semana(proxima.id) : null;
  const minhas = v.funcoes.filter((f) => f.resp.includes(eu));
  const vistas = aulasAssistidas(m);
  const favs = favoritas(m);
  const palavrasFav = v.palavras.filter((w) => favs.has(w.id));
  const meusDiscipulos = [...v.pessoas.entries()].filter(([, x]) => x.discipulador === eu && x.ativo);
  const discipulador = p.discipulador ? v.pessoas.get(p.discipulador)?.nome : null;
  const confirmados = v.eventos.filter((e) => e.data >= hoje && (v.confirmados.get(e.id) ?? []).includes(eu));
  const ideias = v.ideias.filter((i) => i.autor === eu);
  const servindo = semanasServindo(v, eu);
  const comSenha = CARGOS_COM_SENHA.has(p.cargo);
  const minhaSenha = quem.lider ? registroDe(m, eu) : null;

  return (
    <Tela titulo="Meu perfil">
      <Cartao className="perfil-topo">
        <button type="button" className="perfil-foto" onClick={() => foto.current?.click()} aria-label="Trocar a foto">
          <Avatar nome={p.nome} foto={pf.foto} grande />
          <span className="perfil-camera">
            <Camera size={15} aria-hidden />
          </span>
        </button>
        <input
          ref={foto}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) await acao(async () => salvarPerfil(m, { foto: await reduzirFoto(f) }), "Foto trocada");
          }}
        />
        <div className="perfil-nome">
          <h2>{p.nome}</h2>
          <div className="botoes-mini">
            <Tag cor="azul">{nomeCargo(p.cargo)}</Tag>
            {quem.lider && p.cargo !== "lider" && p.cargo !== "lt" && <Tag cor="roxa">Acesso de líder</Tag>}
          </div>
          <p className="dica perfil-celula">
            <FotoCelula foto={v.foto} nome={v.nome} tamanho={20} />
            {v.nome}
            {desde ? ` · desde ${MESES[desde.getMonth()]}/${desde.getFullYear()}` : ""}
            {p.aniv ? ` · 🎂 ${anivParaTela(p.aniv)}` : ""}
          </p>
        </div>
        {pf.frase && <blockquote className="perfil-frase">“{pf.frase}”</blockquote>}
        {pf.sobre && <p className="texto-quebra">{pf.sobre}</p>}
        <Botao pequeno tipo="fantasma" icone={Pencil} onClick={() => setEditando(true)}>
          Editar perfil
        </Botao>
      </Cartao>

      <div className="numeros">
        <div className="numero">
          <strong>{minhas.length}</strong>
          <span>{minhas.length === 1 ? "função" : "funções"}</span>
        </div>
        <div className="numero">
          <strong>{servindo}</strong>
          <span>{servindo === 1 ? "semana servindo" : "semanas servindo"}</span>
        </div>
        <div className="numero">
          <strong>{vistas.size}</strong>
          <span>{vistas.size === 1 ? "aula vista" : "aulas vistas"}</span>
        </div>
        <div className="numero">
          <strong>{palavrasFav.length}</strong>
          <span>{palavrasFav.length === 1 ? "favorita" : "favoritas"}</span>
        </div>
      </div>

      <Secao titulo="Minhas funções">
        {minhas.length ? (
          <div className="lista">
            {minhas.map((f) => {
              const ok = sem ? funcaoPreenchida(sem, f.id) : false;
              return (
                <Cartao key={f.id} onClick={sem ? () => ir(`/semana/${sem.id}`) : () => ir("/funcoes")}>
                  <div className="linha-item">
                    <div>
                      <strong>{f.nome}</strong>
                      <div className="dica">{f.resp.length > 1 ? `Com ${nomesDe(v, f.resp.filter((r) => r !== eu))}` : "Só você"}</div>
                    </div>
                    {sem && (ok ? <Tag cor="verde">Semana ok</Tag> : <Tag cor="amarela">Falta preencher</Tag>)}
                  </div>
                </Cartao>
              );
            })}
          </div>
        ) : (
          <Vazio>Você ainda não tem uma função fixa.</Vazio>
        )}
      </Secao>

      <Secao titulo="Discipulado">
        <Cartao onClick={() => ir("/discipulado")}>
          <div className="linha-icone">
            <HeartHandshake size={20} aria-hidden />
            <div>
              <div>
                Meu discipulador: <strong>{discipulador ?? "ainda não definido"}</strong>
              </div>
              {meusDiscipulos.length > 0 && <div className="dica">Você discipula: {meusDiscipulos.map(([, x]) => x.nome).join(", ")}</div>}
            </div>
          </div>
        </Cartao>
      </Secao>

      {v.cursos.length > 0 && (
        <Secao titulo="Meus cursos">
          <div className="lista">
            {v.cursos.map((c) => {
              const aulas = v.aulas.filter((a) => a.curso === c.id);
              const feitas = aulas.filter((a) => vistas.has(a.id)).length;
              const pct = aulas.length ? Math.round((feitas / aulas.length) * 100) : 0;
              return (
                <Cartao key={c.id} onClick={() => ir("/palavras")}>
                  <div className="linha-item">
                    <div className="linha-icone">
                      <GraduationCap size={20} aria-hidden />
                      <strong>{c.titulo}</strong>
                    </div>
                    <span className="dica">
                      {feitas}/{aulas.length}
                    </span>
                  </div>
                  <div className="barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </Cartao>
              );
            })}
          </div>
        </Secao>
      )}

      <Secao titulo="Palavras favoritas">
        {palavrasFav.length ? (
          <div className="lista">
            {palavrasFav.map((w) => (
              <Cartao key={w.id} onClick={() => ir("/palavras")}>
                <div className="linha-icone">
                  <Star size={18} aria-hidden className="estrela-cheia" />
                  <div>
                    <strong>{w.titulo}</strong>
                    <div className="dica">
                      {dataLonga(w.data)}
                      {w.quem ? ` · ${w.quem}` : ""}
                    </div>
                  </div>
                </div>
              </Cartao>
            ))}
          </div>
        ) : (
          <Cartao onClick={() => ir("/palavras")}>
            <div className="linha-icone">
              <BookOpen size={18} aria-hidden />
              <span className="dica">Toque na estrela de uma palavra para guardar ela aqui.</span>
            </div>
          </Cartao>
        )}
      </Secao>

      {(confirmados.length > 0 || ideias.length > 0) && (
        <Secao titulo="Agenda e ideias">
          <div className="lista">
            {confirmados.map((e) => (
              <Cartao key={e.id} onClick={() => ir("/agenda")}>
                <div className="linha-icone">
                  <CalendarCheck size={18} aria-hidden />
                  <div>
                    <strong>{e.titulo}</strong>
                    <div className="dica">Você vai · {dataLonga(e.data)}</div>
                  </div>
                </div>
              </Cartao>
            ))}
            {ideias.map((i) => (
              <Cartao key={i.id} onClick={() => ir("/agenda")}>
                <div className="linha-icone">
                  <Lightbulb size={18} aria-hidden />
                  <div>
                    <span>{i.texto}</span>
                    <div className="dica">
                      Sua ideia · {i.votos.length} {i.votos.length === 1 ? "voto" : "votos"}
                    </div>
                  </div>
                </div>
              </Cartao>
            ))}
          </div>
        </Secao>
      )}

      {!quem.lider && p.cargo !== "lider" && p.cargo !== "lt" && (
        <Secao titulo="Meu cadastro">
          <Cartao onClick={() => ir("/cadastro")}>
            <div className="linha-item">
              <div className="linha-icone">
                <IdCard size={20} aria-hidden />
                <div>
                  <strong>{cadastroFeitoAqui(m.celula.id, eu) ? "Dados enviados" : "Mandar meus dados"}</strong>
                  <div className="dica">Celular, e-mail e nascimento, só para os líderes (célula.in).</div>
                </div>
              </div>
              {cadastroFeitoAqui(m.celula.id, eu) ? <Tag cor="verde">Enviado</Tag> : <Tag cor="amarela">Falta</Tag>}
            </div>
          </Cartao>
        </Secao>
      )}

      <Secao titulo="Como entrar em outro aparelho">
        <Cartao>
          <div className="cab-info">
            <span>
              Célula: <strong>{nomeDeEntrada(m)}</strong>
            </span>
            <span>
              Seu nome: <strong>{(quem.lider ? registroDe(m, eu)?.nome : null) ?? p.nome}</strong>
            </span>
            <span>
              Senha: <strong>{comSenha ? "a sua senha" : "a senha da sala"}</strong>
            </span>
          </div>
          {quem.lider && (
            <>
              {senha === null ? (
                <Botao pequeno icone={KeyRound} onClick={() => setSenha("")}>
                  {minhaSenha ? "Trocar a minha senha" : "Criar a minha senha"}
                </Botao>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void acao(async () => {
                      await definirSenhaDaPessoa(m, eu, senha);
                      setSenha(null);
                    }, "Senha salva");
                  }}
                >
                  <Campo rotulo="Nova senha (mínimo 6 caracteres)" tipo="password" valor={senha} mudar={setSenha} autoComplete="new-password" />
                  <div className="botoes">
                    <Botao tipo="primario" submit desativado={senha.replace(/\s+/g, "").length < 6}>
                      Salvar
                    </Botao>
                    <Botao tipo="fantasma" onClick={() => setSenha(null)}>
                      Cancelar
                    </Botao>
                  </div>
                </form>
              )}
            </>
          )}
          {!quem.lider && comSenha && <p className="dica">Para trocar a sua senha, fale com um líder.</p>}
        </Cartao>
      </Secao>

      {rodape}

      {editando && <EditarPerfil fechar={() => setEditando(false)} />}
    </Tela>
  );
}

function EditarPerfil({ fechar }: { fechar: () => void }) {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const pf = v.perfis.get(quem.eu as string) ?? {};
  const anivLider = quem.pessoa?.aniv && !pf.aniv ? quem.pessoa.aniv : "";
  const [frase, setFrase] = useState(pf.frase ?? "");
  const [sobre, setSobre] = useState(pf.sobre ?? "");
  const [aniv, setAniv] = useState(anivParaTela(pf.aniv ?? ""));
  const anivOk = !aniv.trim() || !!anivDaTela(aniv);
  return (
    <Folha
      titulo="Editar perfil"
      fechar={fechar}
      rodape={
        <div className="botoes">
          {pf.foto && (
            <Botao tipo="fantasma" onClick={() => acao(() => salvarPerfil(m, { foto: null }), "Foto tirada")}>
              Tirar a foto
            </Botao>
          )}
          <Botao
            tipo="primario"
            desativado={!anivOk}
            onClick={() =>
              acao(() => {
                salvarPerfil(m, { frase, sobre, ...(anivLider ? {} : { aniv: anivDaTela(aniv) }) });
                fechar();
              }, "Perfil salvo")
            }
          >
            Salvar
          </Botao>
        </div>
      }
    >
      <Campo rotulo="Versículo ou frase favorita" valor={frase} mudar={setFrase} multilinha linhas={2} max={300} placeholder="Ex.: Tudo posso naquele que me fortalece (Fp 4:13)" />
      <Campo rotulo="Sobre mim" valor={sobre} mudar={setSobre} multilinha linhas={3} max={600} placeholder="Do que você gosta, o que faz…" />
      {anivLider ? (
        <p className="dica">Aniversário: {anivParaTela(anivLider)} (cadastrado pelo líder)</p>
      ) : (
        <Campo rotulo="Aniversário (dia/mês)" valor={aniv} mudar={setAniv} placeholder="25/03" inputMode="numeric" dica={anivOk ? undefined : "Use dia/mês, ex.: 25/03"} max={5} />
      )}
    </Folha>
  );
}
