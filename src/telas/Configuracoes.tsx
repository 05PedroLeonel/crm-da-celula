import { Download, KeyRound, Plus, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { baixarJson, gerarConvite, linkDaCelula, novoId, salvarConfig, serEstaPessoa } from "../lib/acoes.ts";
import { linkCompartilhar } from "../lib/mensagem.ts";
import { DIAS, hojeISO, horaValida, type Padrao } from "../lib/modelo.ts";
import { Botao, BotaoCopiar, BotaoWhats, Campo, Cartao, Secao, Seletor, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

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
      <EuSou />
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
  const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo).sort((a, b) => a[1].nome.localeCompare(b[1].nome));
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
      </Cartao>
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

function Senhas() {
  const { m } = useCelula();
  const acao = useAcao();
  const [nova, setNova] = useState("");
  const [outra, setOutra] = useState("");
  const curta = (s: string) => s.replace(/\s+/g, "").length < 8;
  return (
    <Secao titulo="Senhas de líder" dica={`A célula tem ${m.quantidadeSenhas()} senha(s) de líder. Cada líder pode ter a sua. Use 8 letras ou mais; maiúsculas, acentos e espaços não contam.`}>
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
  const { m } = useCelula();
  const acao = useAcao();
  const arquivo = useRef<HTMLInputElement>(null);
  return (
    <Secao
      titulo="Cópia de segurança"
      dica="Os dados ficam nos celulares e nos relays. Baixe uma cópia de vez em quando (uma vez por mês) e guarde no Drive. Ela é criptografada."
    >
      <Cartao>
        <div className="botoes">
          <Botao icone={Download} onClick={() => baixarJson(`crm-celula-${hojeISO()}.json`, m.exportarBackup())}>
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
