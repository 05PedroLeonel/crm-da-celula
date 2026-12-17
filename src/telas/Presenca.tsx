import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { salvarPresenca } from "../lib/acoes.ts";
import { dataLonga, somarDias, type Presenca as TipoPresenca } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, FotoPessoa, Secao, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

/** Presença e faltas: só líderes (cifrado com a chave dos líderes). */
export function Presenca({ sid }: { sid?: string }) {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const semana = v.semanas.find((s) => s.id === sid);
  const salva = sid ? v.presenca(sid) : null;
  const [p, setP] = useState<TipoPresenca>(salva ?? { presentes: [], visitantes: "", obs: "" });
  const [mexeu, setMexeu] = useState(false);
  const chave = JSON.stringify(salva);
  useEffect(() => {
    if (!mexeu && salva) setP(salva);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  if (!quem.lider)
    return (
      <Tela titulo="Presença" voltar={() => history.back()}>
        <Vazio>Só os líderes marcam e veem a presença.</Vazio>
      </Tela>
    );
  if (!semana || !sid)
    return (
      <Tela titulo="Presença" voltar={() => ir("/semana")}>
        <Vazio>Semana não encontrada.</Vazio>
      </Tela>
    );

  const pessoas = [...v.pessoas.entries()].filter(([, x]) => x.ativo && x.cargo !== "visitante").sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  // Visitantes cadastrados (pelo QR Code ou à mão): os mais novos primeiro.
  const visitantes = [...v.pessoas.entries()].filter(([, x]) => x.ativo && x.cargo === "visitante").sort((a, b) => b[1].criadoEm - a[1].criadoEm);
  const membrosQueVieram = p.presentes.filter((id) => pessoas.some(([x]) => x === id)).length;
  const alternar = (id: string) => {
    setMexeu(true);
    setP({ ...p, presentes: p.presentes.includes(id) ? p.presentes.filter((x) => x !== id) : [...p.presentes, id] });
  };
  // Quem faltou nas duas últimas células (das semanas anteriores com presença marcada).
  const anteriores = v.semanas.filter((s) => s.data < semana.data && s.data >= somarDias(semana.data, -60)).slice(0, 2);
  const faltouSeguido = (id: string) =>
    anteriores.length === 2 && anteriores.every((s) => {
      const pr = v.presenca(s.id);
      return pr.presentes.length > 0 && !pr.presentes.includes(id);
    });

  return (
    <Tela titulo="Presença" subtitulo={dataLonga(semana.data)} voltar={() => ir(`/semana/${sid}`)}>
      <p className="dica">
        Só os líderes veem esta tela. {membrosQueVieram} de {pessoas.length} vieram
        {visitantes.length ? ` · ${p.presentes.length - membrosQueVieram} visitante(s)` : ""}.
      </p>
      <Secao titulo="Quem veio">
        {pessoas.length ? (
          <div className="lista-presenca">
            {pessoas.map(([id, x]) => {
              const veio = p.presentes.includes(id);
              return (
                <button key={id} type="button" className={`presenca${veio ? " presenca-sim" : ""}`} aria-pressed={veio} onClick={() => alternar(id)}>
                  <FotoPessoa id={id} nome={x.nome} />
                  <span className="presenca-nome">{x.nome}</span>
                  {!veio && faltouSeguido(id) && <span className="tag tag-amarela">faltou as 2 últimas</span>}
                  <span className="presenca-marca">{veio && <Check size={18} aria-hidden />}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <Vazio>Cadastre as pessoas primeiro.</Vazio>
        )}
      </Secao>
      {visitantes.length > 0 && (
        <Secao titulo="Visitantes cadastrados">
          <div className="lista-presenca">
            {visitantes.map(([id, x]) => {
              const veio = p.presentes.includes(id);
              return (
                <button key={id} type="button" className={`presenca${veio ? " presenca-sim" : ""}`} aria-pressed={veio} onClick={() => alternar(id)}>
                  <FotoPessoa id={id} nome={x.nome} />
                  <span className="presenca-nome">{x.nome}</span>
                  <span className="presenca-marca">{veio && <Check size={18} aria-hidden />}</span>
                </button>
              );
            })}
          </div>
        </Secao>
      )}
      <Cartao>
        <Campo rotulo={visitantes.length ? "Outros visitantes" : "Visitantes"} valor={p.visitantes} mudar={(x) => (setMexeu(true), setP({ ...p, visitantes: x }))} placeholder="Nomes de quem visitou" multilinha linhas={2} />
        <Campo rotulo="Observações" valor={p.obs} mudar={(x) => (setMexeu(true), setP({ ...p, obs: x }))} multilinha linhas={2} />
      </Cartao>
      <div className="rodape-fixo">
        <Botao
          tipo="primario"
          largo
          onClick={() =>
            acao(() => {
              salvarPresenca(m, sid, p);
              setMexeu(false);
            }, "Presença salva")
          }
        >
          Salvar presença
        </Botao>
      </div>
    </Tela>
  );
}
