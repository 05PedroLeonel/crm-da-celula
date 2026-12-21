// A caminhada de uma pessoa, na ficha dela (só líderes): etapa (ganhar, consolidar, servir, enviar), batismo,
// cursos da igreja, potencial e o que ela faz na multiplicação. Quem altera é a liderança do lado dela.
import { salvarCaminhada, salvarPotencial } from "../lib/acoes.ts";
import { BATISMOS, batizado, ETAPAS, hojeISO, primeiroNome, TRILHA, type Avaliacao, type Caminhada, type StatusCurso } from "../lib/modelo.ts";
import { etapaDe, grupoDaPessoa, ladoDe, liderancaDo, lideresDoLado, podeNoLado } from "../lib/multiplicacao.ts";
import { Botao, Cartao, Opcoes, Secao, Trancado } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { COR_ETAPA, TagEtapa } from "./Multiplicacao.tsx";

const CURSO: ReadonlyArray<{ valor: StatusCurso; nome: string; cor?: "verde" | "amarela" | "neutra" }> = [
  { valor: "", nome: "Não fez", cor: "neutra" },
  { valor: "fazendo", nome: "Fazendo", cor: "amarela" },
  { valor: "feito", nome: "Feito", cor: "verde" },
];
const POTENCIAL: ReadonlyArray<{ valor: Avaliacao["potencial"]; nome: string; cor?: "azul" | "verde" | "neutra" }> = [
  { valor: "", nome: "Ainda não", cor: "neutra" },
  { valor: "lt", nome: "Futuro LT", cor: "azul" },
  { valor: "anfitriao", nome: "Futuro anfitrião", cor: "verde" },
];

export function CaminhadaDaPessoa({ id }: { id: string }) {
  const { m, v, quem, avisar } = useCelula();
  const acao = useAcao();
  if (!quem.lider || !v.pessoas.has(id)) return null;
  const hoje = hojeISO();
  const lado = ladoDe(v, id);
  const pode = podeNoLado(v, quem.lider, grupoDaPessoa(quem.pessoa), lado);
  const trancado = () => avisar(`Só ${liderancaDo(lado)} altera.`, "erro");
  const c = v.caminhada(id);
  const e = etapaDe(v, id, hoje);
  const salvar = (d: Partial<Caminhada>) => void acao(() => salvarCaminhada(m, id, d));
  const def = ETAPAS.find((x) => x.id === e.etapa);
  const cadeado = !pode && <Trancado texto={`Só ${liderancaDo(lado)} altera`} />;
  const faltaBatismo = !batizado(c.batismo);
  // Na multiplicação: fica com o líder de hoje ou vai com o LT (que lidera a célula nova)
  const lid = lideresDoLado(v, lado);
  const nomeDe = (ids: string[]) => (ids.length ? primeiroNome(v.pessoas.get(ids[0])?.nome ?? "") : "");
  const destinos: ReadonlyArray<{ valor: Caminhada["destino"]; nome: string; cor?: "azul" | "verde" | "neutra" }> = [
    { valor: "", nome: "A definir", cor: "neutra" },
    { valor: "fica", nome: lid.hoje.length ? `Fica com ${nomeDe(lid.hoje)}` : "Fica", cor: "azul" },
    { valor: "vai", nome: lid.nova.length ? `Vai com ${nomeDe(lid.nova)}` : "Vai com a nova", cor: "verde" },
  ];
  const ehLider = lid.hoje.includes(id) || lid.nova.includes(id);
  return (
    <>
      <Secao titulo="Caminhada" acao={cadeado} dica={!pode ? `Você vê, mas só ${liderancaDo(lado)} altera.` : undefined}>
        <Cartao>
          <div className="campo">
            <span className="campo-rotulo">
              Etapa <TagEtapa etapa={e.etapa} sugerida={e.sugerida} />
            </span>
            <Opcoes
              rotulo="Etapa"
              valor={c.etapa}
              mudar={(etapa) => salvar({ etapa })}
              opcoes={ETAPAS.map((x) => ({ valor: x.id, nome: x.nome, cor: COR_ETAPA[x.id] }))}
              trancado={!pode}
              aoTrancado={trancado}
              largo
            />
            <span className="dica pequena">
              {e.sugerida ? `O site sugere ${def?.nome} (${e.motivo.toLowerCase()}). Toque numa etapa para confirmar.` : def?.texto}
            </span>
            {e.sugerida && pode && (
              <Botao pequeno onClick={() => salvar({ etapa: e.etapa })}>
                Confirmar {def?.nome}
              </Botao>
            )}
          </div>
          <div className="campo">
            <span className="campo-rotulo">Batismo nas águas</span>
            <Opcoes rotulo="Batismo" valor={c.batismo} mudar={(batismo) => salvar({ batismo })} opcoes={BATISMOS.map((b) => ({ valor: b.id, nome: b.opcao }))} trancado={!pode} aoTrancado={trancado} largo />
            {faltaBatismo && (
              <span className="dica pequena">
                Para batizar: Grande Corrida {c.cursos.gc === "feito" ? "✓" : "(falta)"} e Encontro com Deus {c.cursos.encontro === "feito" ? "✓" : "(falta)"}.
              </span>
            )}
          </div>
          <div className="campo">
            <span className="campo-rotulo">Cursos</span>
            <div className="cursos-trilha">
              {TRILHA.map((t) => (
                <div key={t.id} className="linha-curso">
                  <div className="cresce">
                    <strong>{t.nome}</strong>
                    <span className="dica">{t.texto}</span>
                  </div>
                  <Opcoes
                    rotulo={t.nome}
                    valor={c.cursos[t.id] ?? ""}
                    mudar={(st) => salvar({ cursos: { [t.id]: st } })}
                    opcoes={CURSO}
                    trancado={!pode}
                    aoTrancado={trancado}
                  />
                </div>
              ))}
            </div>
          </div>
        </Cartao>
      </Secao>
      <Secao titulo="Na multiplicação" acao={cadeado}>
        <Cartao>
          <div className="campo">
            <span className="campo-rotulo">Potencial</span>
            <Opcoes
              rotulo="Potencial"
              valor={v.avaliacao(id).potencial}
              mudar={(p) => void acao(() => salvarPotencial(m, id, p))}
              opcoes={POTENCIAL}
              trancado={!pode}
              aoTrancado={trancado}
              largo
            />
          </div>
          <div className="campo">
            <span className="campo-rotulo">Quando multiplicar</span>
            {ehLider ? (
              <span className="dica">
                {lid.hoje.includes(id) ? "Lidera a célula de hoje." : `Vai liderar a célula nova${lid.novaFutura ? " (quando virar LT)" : ""}.`}
              </span>
            ) : (
              <>
                <Opcoes rotulo="Quando multiplicar" valor={c.destino} mudar={(destino) => salvar({ destino })} opcoes={destinos} trancado={!pode} aoTrancado={trancado} largo />
                {!lid.nova.length && <span className="dica pequena">Ainda não tem LT neste lado para liderar a célula nova.</span>}
              </>
            )}
          </div>
        </Cartao>
      </Secao>
    </>
  );
}
