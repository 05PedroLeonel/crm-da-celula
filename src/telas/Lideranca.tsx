import { Plus, X } from "lucide-react";
import { useState } from "react";
import { salvarAvaliacao } from "../lib/acoes.ts";
import { nomeCargo, type Avaliacao } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, Folha, FotoPessoa, Seletor, Tag, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const POTENCIAL = [
  { valor: "", nome: "Ainda não" },
  { valor: "lt", nome: "Futuro líder em treinamento" },
  { valor: "anfitriao", nome: "Futuro anfitrião" },
] as const;

/** Pontos fortes e fracos e formação de líderes: só líderes (cifrado com a chave dos líderes). */
export function Lideranca() {
  const { v, quem, ir } = useCelula();
  const [aberta, setAberta] = useState<string | null>(null);
  if (!quem.lider)
    return (
      <Tela titulo="Liderança" voltar={() => ir("/mais")}>
        <Vazio>Só os líderes veem esta tela.</Vazio>
      </Tela>
    );
  const pessoas = [...v.pessoas.entries()].filter(([, p]) => p.ativo && p.cargo !== "visitante").sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const futuros = pessoas.filter(([id]) => v.avaliacao(id).potencial);
  return (
    <Tela titulo="Liderança" subtitulo="Formar discípulos e novos líderes" voltar={() => ir("/mais")}>
      <p className="dica">Só os líderes veem. {futuros.length ? `${futuros.length} com potencial marcado.` : ""}</p>
      {pessoas.length ? (
        <div className="lista">
          {pessoas.map(([id, p]) => {
            const a = v.avaliacao(id);
            const feitos = a.desenvolver.filter((d) => d.feito).length;
            return (
              <Cartao key={id} onClick={() => setAberta(id)}>
                <div className="linha-icone">
                  <FotoPessoa id={id} nome={p.nome} />
                  <div className="cresce">
                    <div className="linha-item">
                      <strong>{p.nome}</strong>
                      {a.potencial === "lt" && <Tag cor="azul">Futuro LT</Tag>}
                      {a.potencial === "anfitriao" && <Tag cor="verde">Futuro anfitrião</Tag>}
                    </div>
                    <div className="dica">
                      {nomeCargo(p.cargo)}
                      {a.desenvolver.length ? ` · desenvolver: ${feitos}/${a.desenvolver.length}` : ""}
                      {!a.fortes && !a.fracos ? " · sem avaliação" : ""}
                    </div>
                  </div>
                </div>
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>Cadastre as pessoas primeiro.</Vazio>
      )}
      {aberta && <EditarAvaliacao id={aberta} fechar={() => setAberta(null)} />}
    </Tela>
  );
}

function EditarAvaliacao({ id, fechar }: { id: string; fechar: () => void }) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [a, setA] = useState<Avaliacao>(() => structuredClone(v.avaliacao(id)));
  const [item, setItem] = useState("");
  const nome = v.pessoas.get(id)?.nome ?? "";
  return (
    <Folha
      titulo={nome}
      fechar={fechar}
      rodape={
        <Botao tipo="primario" largo onClick={() => acao(() => (salvarAvaliacao(m, id, a), fechar()), "Salvo")}>
          Salvar
        </Botao>
      }
    >
      <Campo rotulo="Pontos fortes" valor={a.fortes} mudar={(x) => setA({ ...a, fortes: x })} multilinha />
      <Campo rotulo="Pontos a desenvolver" valor={a.fracos} mudar={(x) => setA({ ...a, fracos: x })} multilinha />
      <Seletor rotulo="Potencial" valor={a.potencial} mudar={(x) => setA({ ...a, potencial: x })} opcoes={POTENCIAL.map((p) => ({ valor: p.valor, nome: p.nome }))} />
      <div className="campo-rotulo">O que ainda precisa desenvolver</div>
      <ul className="checklist">
        {a.desenvolver.map((d, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={d.feito}
                onChange={() => setA({ ...a, desenvolver: a.desenvolver.map((x, j) => (j === i ? { ...x, feito: !x.feito } : x)) })}
              />
              <span className={d.feito ? "feito" : ""}>{d.texto}</span>
            </label>
            <Botao pequeno tipo="fantasma" icone={X} titulo="Tirar" onClick={() => setA({ ...a, desenvolver: a.desenvolver.filter((_, j) => j !== i) })} />
          </li>
        ))}
      </ul>
      <form
        className="linha-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!item.trim()) return;
          setA({ ...a, desenvolver: [...a.desenvolver, { texto: item.trim(), feito: false }] });
          setItem("");
        }}
      >
        <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Ex.: conduzir um louvor" maxLength={160} aria-label="Novo item" />
        <Botao submit icone={Plus} desativado={!item.trim()}>
          Pôr
        </Botao>
      </form>
    </Folha>
  );
}
