// A caminhada de uma pessoa, na ficha dela (líderes e quem eles liberarem no Painel): etapa (ganhar, consolidar, servir, enviar), batismo,
// cursos da igreja, potencial e o que ela faz na multiplicação. Quem altera é a liderança do lado dela.
import { salvarCaminhada, salvarPotencial } from "../lib/acoes.ts";
import {
  BATISMOS,
  batizado,
  CURSOS_DE_LIDER,
  ETAPAS,
  hojeISO,
  lideraACelula,
  primeiroNome,
  TRILHA,
  type Avaliacao,
  type Caminhada,
  type StatusCurso,
} from "../lib/modelo.ts";
import { etapaDe, grupoDaPessoa, ladoDe, liderancaDo, liberadoNoLado, lideresDoLado } from "../lib/multiplicacao.ts";
import { partesAbertas } from "../lib/partes.ts";
import { Botao, Cartao, Opcoes, Secao, semAcesso, Trancado } from "../ui/comum.tsx";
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
  const abertas = partesAbertas(m);
  const verCaminhada = quem.pode("caminhada", "ler") && abertas.has("caminhada");
  const verMult = quem.pode("multiplicacao", "ler") && abertas.has("multiplicacao");
  if ((!verCaminhada && !verMult) || !v.pessoas.has(id)) return null;
  const hoje = hojeISO();
  const lado = ladoDe(v, id);
  const meu = grupoDaPessoa(quem.pessoa);
  // cada parte tem o seu acesso no Painel; separando, cada um altera só o seu lado
  const conferir = (t: "caminhada" | "multiplicacao", a: "editar" | "potencial" | "dividir") => {
    const tem = quem.pode(t, a);
    const texto = tem ? `Só ${liderancaDo(lado)} altera.` : semAcesso(t, a);
    return { pode: liberadoNoLado(v, quem.lider, tem, meu, lado), tem, texto, avisar: () => avisar(texto, "erro") };
  };
  const cam = conferir("caminhada", "editar");
  const pot = conferir("multiplicacao", "potencial");
  const dest = conferir("multiplicacao", "dividir");
  const pode = cam.pode;
  const trancado = cam.avisar;
  const c = v.caminhada(id);
  const e = etapaDe(v, id, hoje);
  const salvar = (d: Partial<Caminhada>) => void acao(() => salvarCaminhada(m, id, d));
  const def = ETAPAS.find((x) => x.id === e.etapa);
  const cadeado = !pode && <Trancado texto={cam.texto} />;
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
  // Quem lidera a célula já tem o básico: vem marcado e travado (só o Mova 3 continua livre).
  const lidera = lideraACelula(v.pessoas.get(id));
  const travadoLider = <Trancado texto="Todo líder já tem: vem marcado" />;
  const ondeBatizou = BATISMOS.find((b) => b.id === c.batismo && b.id !== "nao");
  return (
    <>
      {verCaminhada && (
      <Secao
        titulo="Caminhada"
        acao={cadeado}
        dica={
          lidera
            ? "Todo líder já é batizado, fez a Grande Corrida, o Encontro com Deus e os Mova 1 e 2. Isso já vem marcado."
            : !pode
              ? cam.tem
                ? `Você vê, mas só ${liderancaDo(lado)} altera.`
                : "Você só vê esta parte."
              : undefined
        }
      >
        <Cartao>
          {lidera ? (
            <>
              <div className="campo">
                <span className="campo-rotulo">
                  Etapa <TagEtapa etapa="enviar" sugerida={false} />
                </span>
                <span className="valor-travado">{travadoLider} Enviar: já lidera a célula.</span>
              </div>
              <div className="campo">
                <span className="campo-rotulo">Batismo nas águas</span>
                <span className="valor-travado">
                  {travadoLider} Batizado(a){ondeBatizou ? ` · ${ondeBatizou.opcao.toLowerCase()}` : ""}
                </span>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
          <div className="campo">
            <span className="campo-rotulo">Cursos</span>
            <div className="cursos-trilha">
              {TRILHA.map((t) => (
                <div key={t.id} className="linha-curso">
                  <div className="cresce">
                    <strong>{t.nome}</strong>
                    <span className="dica">{t.texto}</span>
                  </div>
                  {lidera && CURSOS_DE_LIDER.includes(t.id) ? (
                    <span className="chip chip-sel chip-trancado curso-de-lider">
                      {travadoLider} Feito
                    </span>
                  ) : (
                    <Opcoes
                      rotulo={t.nome}
                      valor={c.cursos[t.id] ?? ""}
                      mudar={(st) => salvar({ cursos: { [t.id]: st } })}
                      opcoes={CURSO}
                      trancado={!pode}
                      aoTrancado={trancado}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </Cartao>
      </Secao>
      )}
      {verMult && (
      <Secao titulo="Na multiplicação" acao={!pot.pode && !dest.pode && <Trancado texto={pot.texto} />}>
        <Cartao>
          {!lidera && (
            <div className="campo">
              <span className="campo-rotulo">Potencial</span>
              <Opcoes
                rotulo="Potencial"
                valor={v.avaliacao(id).potencial}
                mudar={(p) => void acao(() => salvarPotencial(m, id, p))}
                opcoes={POTENCIAL}
                trancado={!pot.pode}
                aoTrancado={pot.avisar}
                largo
              />
            </div>
          )}
          <div className="campo">
            <span className="campo-rotulo">Quando multiplicar</span>
            {ehLider ? (
              <span className="dica">
                {lid.hoje.includes(id) ? "Lidera a célula de hoje." : `Vai liderar a célula nova${lid.novaFutura ? " (quando virar LT)" : ""}.`}
              </span>
            ) : (
              <>
                <Opcoes rotulo="Quando multiplicar" valor={c.destino} mudar={(destino) => salvar({ destino })} opcoes={destinos} trancado={!dest.pode} aoTrancado={dest.avisar} largo />
                {!lid.nova.length && <span className="dica pequena">Ainda não tem LT neste lado para liderar a célula nova.</span>}
              </>
            )}
          </div>
        </Cartao>
      </Secao>
      )}
    </>
  );
}
