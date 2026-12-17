import { Lock, NotebookPen, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  abrirNotas,
  apagarNota,
  criarSenhaDasNotas,
  definirDiscipulador,
  lerNota,
  novoId,
  salvarNota,
  temSenhaDasNotas,
  ultimosEncontros,
} from "../lib/acoes.ts";
import { dataCurta, dataLonga, dataValida, hojeISO, type NotaCifrada } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, Folha, FotoPessoa, Secao, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

/** Chave das anotações aberta nesta aba (some ao recarregar). */
let chaveDaSessao: { pessoa: string; chave: CryptoKey } | null = null;

export function Discipulado() {
  const { v, quem, ir } = useCelula();
  const meus = quem.eu ? [...v.pessoas.entries()].filter(([, p]) => p.discipulador === quem.eu && p.ativo) : [];
  return (
    <Tela titulo="Discipulado" voltar={() => ir("/mais")}>
      {quem.lider && <QuemDiscipulaQuem />}
      {quem.eu ? (
        meus.length ? (
          <MeusDiscipulos ids={meus.map(([id]) => id)} />
        ) : (
          !quem.lider && <Vazio>Você ainda não discipula ninguém por aqui. O líder define quem discipula quem.</Vazio>
        )
      ) : (
        !quem.lider && <Vazio>Abra pelo seu link pessoal para ver o seu discipulado.</Vazio>
      )}
      {quem.lider && !quem.eu && (
        <p className="dica">
          Para registrar os seus próprios encontros, ligue este aparelho à sua pessoa em Configurações → “Eu sou”.
        </p>
      )}
    </Tela>
  );
}

function QuemDiscipulaQuem() {
  const { m, v } = useCelula();
  const acao = useAcao();
  const ultimos = ultimosEncontros(v);
  const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo && p.cargo !== "visitante").sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const sem = pessoas.filter(([, p]) => !p.discipulador).length;
  return (
    <Secao titulo="Quem discipula quem" dica={`Só os líderes veem esta lista. ${sem ? `${sem} sem discipulador.` : "Todos têm discipulador."} O conteúdo dos encontros é só de quem escreveu.`}>
      <div className="lista-disc">
        {pessoas.map(([id, p]) => (
          <div key={id} className="linha-disc">
            <FotoPessoa id={id} nome={p.nome} />
            <div className="cresce">
              <strong>{p.nome}</strong>
              <div className="dica pequena">{ultimos.get(id) ? `Último encontro ${dataCurta(ultimos.get(id) as string)}` : "Sem encontro registrado"}</div>
            </div>
            <select
              aria-label={`Discipulador de ${p.nome}`}
              value={p.discipulador ?? ""}
              onChange={(e) => acao(() => definirDiscipulador(m, id, e.target.value || null))}
            >
              <option value="">Ninguém ainda</option>
              {pessoas
                .filter(([o]) => o !== id)
                .map(([o, x]) => (
                  <option key={o} value={o}>
                    {x.nome}
                  </option>
                ))}
            </select>
          </div>
        ))}
      </div>
    </Secao>
  );
}

function MeusDiscipulos({ ids }: { ids: string[] }) {
  const { m, v, quem } = useCelula();
  const [chave, setChave] = useState<CryptoKey | null>(chaveDaSessao?.pessoa === quem.eu ? chaveDaSessao.chave : null);
  const guardar = (k: CryptoKey) => {
    chaveDaSessao = { pessoa: quem.eu as string, chave: k };
    setChave(k);
  };
  if (!chave) return <Destrancar tem={temSenhaDasNotas(m)} aoAbrir={guardar} />;
  return (
    <Secao titulo="Meus discípulos" dica="Suas anotações são criptografadas com a sua senha: nem os líderes leem.">
      <div className="lista">
        {ids.map((id) => (
          <Discipulo key={id} id={id} nome={v.pessoas.get(id)?.nome ?? ""} chave={chave} />
        ))}
      </div>
    </Secao>
  );
}

function Destrancar({ tem, aoAbrir }: { tem: boolean; aoAbrir: (k: CryptoKey) => void }) {
  const { m } = useCelula();
  const acao = useAcao();
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <Secao titulo="Meus discípulos">
      <Cartao>
        <p className="dica">
          {tem
            ? "Digite a sua senha das anotações."
            : "Crie uma senha para as suas anotações de discipulado. Só você vai saber: nem os líderes conseguem ler. Se esquecer, as anotações antigas não abrem mais."}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErro("");
            setOcupado(true);
            if (tem) {
              const k = await abrirNotas(m, senha);
              setOcupado(false);
              if (k) aoAbrir(k);
              else setErro("Senha errada.");
            } else {
              if (senha.length < 4) {
                setOcupado(false);
                setErro("Use pelo menos 4 caracteres.");
                return;
              }
              if (senha !== senha2) {
                setOcupado(false);
                setErro("As duas senhas não são iguais.");
                return;
              }
              await acao(async () => aoAbrir(await criarSenhaDasNotas(m, senha)), "Senha criada");
              setOcupado(false);
            }
          }}
        >
          <Campo rotulo="Senha das anotações" tipo="password" valor={senha} mudar={setSenha} autoComplete={tem ? "current-password" : "new-password"} />
          {!tem && <Campo rotulo="Repita a senha" tipo="password" valor={senha2} mudar={setSenha2} autoComplete="new-password" />}
          {erro && <p className="erro">{erro}</p>}
          <Botao tipo="primario" submit icone={Lock} largo desativado={!senha || ocupado}>
            {ocupado ? "Abrindo…" : tem ? "Abrir" : "Criar senha"}
          </Botao>
        </form>
      </Cartao>
    </Secao>
  );
}

function Discipulo({ id, nome, chave }: { id: string; nome: string; chave: CryptoKey }) {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const [novo, setNovo] = useState(false);
  const [data, setData] = useState(hojeISO());
  const [texto, setTexto] = useState("");
  const notas = [...v.notas(quem.eu as string).values()].filter((n) => n.discipulo === id).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Cartao>
      <div className="linha-item">
        <div className="linha-icone">
          <FotoPessoa id={id} nome={nome} />
          <div>
            <strong>{nome}</strong>
            <div className="dica">{notas.length ? `${notas.length} encontro(s) · último ${dataLonga(notas[0].data)}` : "Nenhum encontro registrado"}</div>
          </div>
        </div>
        <Botao pequeno icone={Plus} onClick={() => setNovo(true)}>
          Encontro
        </Botao>
      </div>
      {notas.length > 0 && (
        <ul className="notas">
          {notas.map((n) => (
            <Nota key={n.id} n={n} chave={chave} />
          ))}
        </ul>
      )}
      {novo && (
        <Folha
          titulo={`Encontro com ${nome.split(" ")[0]}`}
          fechar={() => setNovo(false)}
          rodape={
            <Botao
              tipo="primario"
              largo
              icone={NotebookPen}
              desativado={!dataValida(data) || !texto.trim()}
              onClick={() =>
                acao(async () => {
                  await salvarNota(m, chave, id, novoId(), data, texto.trim());
                  setTexto("");
                  setNovo(false);
                }, "Encontro registrado")
              }
            >
              Salvar
            </Botao>
          }
        >
          <Campo rotulo="Data" tipo="date" valor={data} mudar={setData} />
          <Campo rotulo="Anotações (só você lê)" valor={texto} mudar={setTexto} multilinha linhas={6} placeholder="Assunto, pontos fortes, o que orar, próximos passos…" autoFocus max={3000} />
        </Folha>
      )}
    </Cartao>
  );
}

function Nota({ n, chave }: { n: NotaCifrada & { discipulo: string; id: string }; chave: CryptoKey }) {
  const { m } = useCelula();
  const acao = useAcao();
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void lerNota(chave, n).then((t) => vivo && setTexto(t));
    return () => {
      vivo = false;
    };
  }, [chave, n]);
  return (
    <li className="nota">
      <div className="linha-item">
        <span className="dica">{dataLonga(n.data)}</span>
        <Botao pequeno tipo="fantasma" icone={Trash2} titulo="Apagar" onClick={() => confirm("Apagar este registro?") && acao(() => apagarNota(m, n.discipulo, n.id))} />
      </div>
      <p className="texto-quebra">{texto === null ? "…" : texto || "(não abriu com esta senha)"}</p>
    </li>
  );
}
