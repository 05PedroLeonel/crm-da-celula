import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { definirResponsaveis, novoId, salvarFuncao } from "../lib/acoes.ts";
import { type Funcao, type TipoFuncao } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, EscolherPessoas, Folha, Responsaveis, SemAcesso, semAcesso, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const TIPOS: Array<{ valor: TipoFuncao; nome: string }> = [
  { valor: "comum", nome: "Comum" },
  { valor: "lider-funcoes", nome: "Líder de Funções (organiza a semana)" },
  { valor: "midia", nome: "Mídia (publica palavras e cursos)" },
  { valor: "aniversarios", nome: "Aniversários (manda os parabéns)" },
];

const rotuloTipo = (t: TipoFuncao) => TIPOS.find((x) => x.valor === t)?.nome.split(" (")[0] ?? "";

export function Funcoes() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const [resp, setResp] = useState<{ id: string; ids: string[] } | null>(null);
  const [editando, setEditando] = useState<{ id: string; f: Funcao } | null>(null);
  const mover = (i: number, d: -1 | 1) => {
    const lista = [...v.funcoes];
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    void acao(() => lista.forEach((f, ordem) => f.ordem !== ordem && salvarFuncao(m, f.id, { ordem })));
  };
  if (!quem.pode("funcoes", "ler"))
    return (
      <Tela titulo="Funções" voltar={() => ir("/mais")}>
        <SemAcesso tabela="funcoes" />
      </Tela>
    );
  const verResp = quem.pode("responsaveis", "ler");
  const trocaAlguma = v.funcoes.some((f) => quem.pode("responsaveis", "editar", { funcao: f.id }));
  return (
    <Tela
      titulo="Funções"
      subtitulo="Responsáveis fixos de cada função"
      voltar={() => ir("/mais")}
      acoes={
        quem.lider && (
          <Botao pequeno tipo="primario" icone={Plus} onClick={() => setEditando({ id: novoId(), f: { nome: "", ordem: v.funcoes.length, tipo: "comum", resp: [] } })}>
            Função
          </Botao>
        )
      }
    >
      <p className="dica">
        O responsável de cada função é quem preenche a parte dela na semana (só a dele). Quem pode trocar os responsáveis é
        definido no Painel de acesso. {quem.lider ? "Use o botão de pessoas para trocar os responsáveis." : trocaAlguma ? "Toque numa função para trocar os responsáveis." : ""}
      </p>
      {v.funcoes.length ? (
        <div className="lista">
          {v.funcoes.map((f, i) => (
            // No aparelho de líder o cartão tem botões dentro; aí trocar os responsáveis é pelo botão próprio.
            <Cartao
              key={f.id}
              onClick={!quem.lider && quem.pode("responsaveis", "editar", { funcao: f.id }) ? () => setResp({ id: f.id, ids: f.resp }) : undefined}
            >
              <div className="linha-item">
                <div>
                  <strong>{f.nome}</strong> {f.tipo !== "comum" && rotuloTipo(f.tipo) !== f.nome && <Tag cor="roxa">{rotuloTipo(f.tipo)}</Tag>}
                  <div className="dica pequena">
                    {verResp ? <Responsaveis ids={f.resp} eu={quem.eu} /> : <span className="resp-vazio">Responsáveis: sem acesso</span>}
                  </div>
                </div>
                {!quem.pode("responsaveis", "editar", { funcao: f.id }) && <Trancado texto={semAcesso("responsaveis", "editar")} />}
                {quem.lider && (
                  <div className="botoes-mini">
                    <Botao pequeno tipo="fantasma" icone={Users} titulo="Trocar os responsáveis" onClick={() => setResp({ id: f.id, ids: f.resp })} />
                    <Botao pequeno tipo="fantasma" icone={ArrowUp} titulo="Subir" desativado={i === 0} onClick={() => mover(i, -1)} />
                    <Botao pequeno tipo="fantasma" icone={ArrowDown} titulo="Descer" desativado={i === v.funcoes.length - 1} onClick={() => mover(i, 1)} />
                    <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar função" onClick={() => setEditando({ id: f.id, f })} />
                  </div>
                )}
              </div>
            </Cartao>
          ))}
        </div>
      ) : (
        <Vazio>Nenhuma função ainda.</Vazio>
      )}
      {resp && (
        <Folha
          titulo={`Responsáveis: ${v.funcoes.find((f) => f.id === resp.id)?.nome ?? ""}`}
          fechar={() => setResp(null)}
          rodape={
            <Botao tipo="primario" largo onClick={() => acao(() => (definirResponsaveis(m, resp.id, resp.ids), setResp(null)), "Salvo")}>
              Salvar
            </Botao>
          }
        >
          <EscolherPessoas v={v} selecionadas={resp.ids} mudar={(ids) => setResp({ ...resp, ids })} />
        </Folha>
      )}
      {editando && <EditarFuncao id={editando.id} inicial={editando.f} existe={v.funcoes.some((f) => f.id === editando.id)} fechar={() => setEditando(null)} />}
    </Tela>
  );
}

function EditarFuncao({ id, inicial, existe, fechar }: { id: string; inicial: Funcao; existe: boolean; fechar: () => void }) {
  const { m } = useCelula();
  const acao = useAcao();
  const [nome, setNome] = useState(inicial.nome);
  const [tipo, setTipo] = useState<TipoFuncao>(inicial.tipo);
  return (
    <Folha
      titulo={existe ? "Editar função" : "Nova função"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {existe && (
            <Botao tipo="perigo" icone={Trash2} onClick={() => confirm(`Apagar a função ${inicial.nome}?`) && acao(() => (salvarFuncao(m, id, null), fechar()), "Apagada")}>
              Apagar
            </Botao>
          )}
          <Botao tipo="primario" desativado={!nome.trim()} onClick={() => acao(() => (salvarFuncao(m, id, { nome: nome.trim(), tipo, ordem: inicial.ordem }), fechar()), "Salvo")}>
            Salvar
          </Botao>
        </div>
      }
    >
      <Campo rotulo="Nome" valor={nome} mudar={setNome} autoFocus placeholder="Ex.: Quebra-gelo" />
      <Seletor rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={TIPOS} />
    </Folha>
  );
}
