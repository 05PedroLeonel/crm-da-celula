// Semana sem célula (Natal, Ano Novo, feriado…): marcar, desfazer, avisar o grupo e mostrar no resto do site.
import { CalendarX, ChevronRight, Megaphone } from "lucide-react";
import { useState } from "react";
import { desfazerSemCelula, marcarSemCelula } from "../lib/acoes.ts";
import { linkCompartilhar, mensagemSemCelula } from "../lib/mensagem.ts";
import {
  MOTIVOS_SEM_CELULA,
  dataLonga,
  hojeISO,
  motivoSugerido,
  proximaDataLivre,
  somarDias,
  type IndiceSemana,
  type SemanaVista,
} from "../lib/modelo.ts";
import { Botao, BotaoCopiar, BotaoWhats, Campo, Cartao, Folha, Secao, SemAcesso, Trancado, semAcesso } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const hm = (h: string) => h.trim().padStart(5, "0");

/** A célula desse dia já passou (ou já começou, se é hoje)? Muda o texto: "não teve" ou "não vai ter". */
export function jaPassou(cab: { data: string; inicio: string }, hoje = hojeISO()): boolean {
  if (cab.data !== hoje) return cab.data < hoje;
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` >= hm(cab.inicio);
}

export const textoSemCelula = (passou: boolean) => (passou ? "Não teve célula" : "Não vai ter célula");

/** Escolher o motivo e marcar a semana (ou uma data que ainda não foi aberta) como sem célula. */
export function FolhaSemCelula({ sid, data, inicio, fechar, depois }: { sid: string; data: string; inicio: string; fechar: () => void; depois?: () => void }) {
  const { m } = useCelula();
  const acao = useAcao();
  const [motivo, setMotivo] = useState(motivoSugerido(data));
  const passou = jaPassou({ data, inicio });
  return (
    <Folha
      titulo={textoSemCelula(passou)}
      fechar={fechar}
      rodape={
        <Botao
          tipo="primario"
          largo
          icone={CalendarX}
          onClick={() =>
            acao(() => {
              marcarSemCelula(m, sid, motivo);
              fechar();
              depois?.();
            }, `${dataLonga(data)}: ${textoSemCelula(passou).toLowerCase()}`)
          }
        >
          Marcar: {textoSemCelula(passou).toLowerCase()}
        </Botao>
      }
    >
      <p className="dica">
        {dataLonga(data)}. A semana continua na lista, mas não conta na presença, na frequência nem nas submetas da multiplicação. Dá para desfazer
        depois.
      </p>
      <Campo rotulo="Motivo (opcional)" valor={motivo} mudar={setMotivo} placeholder="Ex.: Natal" max={60} />
      <div className="chips">
        {MOTIVOS_SEM_CELULA.map((x) => (
          <button key={x} type="button" className={`chip${motivo === x ? " chip-sel" : ""}`} aria-pressed={motivo === x} onClick={() => setMotivo(x)}>
            {x}
          </button>
        ))}
      </div>
    </Folha>
  );
}

/** Botão no cabeçalho da semana: "Não vai ter célula" (ou "Não teve célula", depois do horário). */
export function BotaoSemCelula({ s, claro }: { s: SemanaVista; claro?: boolean }) {
  const { quem } = useCelula();
  const [aberta, setAberta] = useState(false);
  if (!quem.pode("semana", "cancelar")) return null;
  const passou = jaPassou(s.cab);
  return (
    <>
      <button type="button" className={`botao-sem-celula${claro ? " botao-sem-celula-claro" : ""}`} onClick={() => setAberta(true)}>
        <CalendarX size={16} aria-hidden /> {textoSemCelula(passou)}
      </button>
      {aberta && <FolhaSemCelula sid={s.id} data={s.cab.data} inicio={s.cab.inicio} fechar={() => setAberta(false)} />}
    </>
  );
}

/** A semana marcada sem célula: o motivo, desfazer, a próxima célula e o aviso para o grupo. */
export function SemanaSemCelula({ s }: { s: SemanaVista }) {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const passou = jaPassou(s.cab);
  const motivo = s.semCelula?.motivo ?? "";
  // próxima célula: a semana aberta depois desta que vai ter célula, ou o próximo dia do padrão livre
  const aberta = [...v.semanas].filter((x) => x.data > s.cab.data && !x.semCelula).sort((a, b) => a.data.localeCompare(b.data))[0];
  const livre = proximaDataLivre(v, somarDias(s.cab.data, 1));
  const proxData = aberta && aberta.data <= livre ? aberta.data : livre;
  const proxSem = aberta && aberta.data === proxData ? v.semana(aberta.id) : null;
  const proxima = proxSem
    ? { data: proxSem.cab.data, inicio: proxSem.cab.inicio, local: proxSem.cab.local }
    : { data: proxData, inicio: v.padrao.inicio, local: v.padrao.local };
  const msg = mensagemSemCelula(s, proxima);
  const podeEnviar = quem.pode("mensagens", "enviar");
  return (
    <>
      <Cartao className="sem-celula">
        <div className="sem-celula-topo">
          <span className="sem-celula-icone" aria-hidden>
            <CalendarX size={24} />
          </span>
          <div>
            <strong>{textoSemCelula(passou)}</strong>
            <span>{motivo || "Sem motivo anotado"}</span>
          </div>
        </div>
        <p className="dica">Esta semana não conta na presença, na frequência nem nas submetas da multiplicação.</p>
        <div className="botoes">
          {aberta && (
            <Botao pequeno onClick={() => ir(`/semana/${aberta.id}`)}>
              Próxima célula: {dataLonga(aberta.data).toLowerCase()} <ChevronRight size={16} aria-hidden />
            </Botao>
          )}
          {quem.pode("semana", "cancelar") ? (
            <Botao pequeno tipo="fantasma" onClick={() => acao(() => desfazerSemCelula(m, s.id), passou ? "Marcado: teve célula" : "Marcado: vai ter célula")}>
              {passou ? "Teve célula sim" : "Vai ter célula sim"}
            </Botao>
          ) : (
            <span className="trancado-rotulo">
              <Trancado texto={semAcesso("semana", "cancelar")} /> Só quem marca semana sem célula desfaz
            </span>
          )}
        </div>
      </Cartao>
      {!passou &&
        (quem.pode("mensagens", "ler") ? (
          <Secao titulo="WhatsApp" dica="O site monta o aviso e abre o WhatsApp. É você quem envia.">
            <Cartao>
              <h3 className="cartao-titulo">
                <Megaphone size={17} aria-hidden /> Avisar o grupo
              </h3>
              <pre className="previa">{msg}</pre>
              <div className="botoes">
                {podeEnviar ? (
                  <>
                    <BotaoWhats href={linkCompartilhar(msg)}>Mandar no grupo</BotaoWhats>
                    <BotaoCopiar texto={msg} />
                  </>
                ) : (
                  <span className="trancado-rotulo">
                    <Trancado texto={semAcesso("mensagens", "enviar")} /> Mandar no grupo
                  </span>
                )}
              </div>
            </Cartao>
          </Secao>
        ) : (
          <Secao titulo="WhatsApp">
            <SemAcesso tabela="mensagens" compacto />
          </Secao>
        ))}
    </>
  );
}

/** Início: as semanas sem célula que vêm antes da próxima célula. */
export function AvisoSemCelula({ semanas }: { semanas: Array<{ id: string } & IndiceSemana> }) {
  const { ir } = useCelula();
  if (!semanas.length) return null;
  return (
    <Cartao className="aviso-sem-celula">
      {semanas.map((x) => (
        <button key={x.id} type="button" className="linha-sem-celula" onClick={() => ir(`/semana/${x.id}`)}>
          <CalendarX size={18} aria-hidden />
          <span>
            <strong>{dataLonga(x.data)}: não vai ter célula</strong>
            {x.semCelula?.motivo && <span className="dica">{x.semCelula.motivo}</span>}
          </span>
          <ChevronRight size={16} aria-hidden className="menu-seta" />
        </button>
      ))}
    </Cartao>
  );
}
