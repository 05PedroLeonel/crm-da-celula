import { Cake, CalendarDays, CircleAlert, CircleCheck, Clock, MapPin, Plus } from "lucide-react";
import { abrirSemana } from "../lib/acoes.ts";
import { linkWhats, mensagemDeAniversario, pendencias } from "../lib/mensagem.ts";
import {
  aniversariantes,
  dataCurta,
  dataLonga,
  diaDaSemana,
  funcaoPreenchida,
  hojeISO,
  horaCurta,
  proximoDia,
  quemNaSemana,
} from "../lib/modelo.ts";
import { Botao, BotaoWhats, Cartao, Secao, Tag, Tela, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

export function Inicio() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const hoje = hojeISO();
  const proxima = [...v.semanas].filter((s) => s.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))[0];
  const sem = proxima ? v.semana(proxima.id) : null;
  const dataPadrao = proximoDia(v.padrao.dia, hoje);
  const podeAbrir = quem.organiza && !v.semanas.some((s) => s.data === dataPadrao);
  const aniv = aniversariantes(v, hoje, 8);
  const eventos = v.eventos.filter((e) => e.data >= hoje).slice(0, 3);
  const minhas = quem.funcoes.map((fid) => v.funcoes.find((f) => f.id === fid)).filter((f) => !!f);
  const faltam = sem ? [...new Set(pendencias(v, sem).map((f) => f.nome))] : [];
  const resumoFalta = faltam.length > 3 ? `${faltam.slice(0, 3).join(", ")} e mais ${faltam.length - 3}` : faltam.join(", ");
  const parabens = quem.lider || quem.veCadastro || v.funcoes.some((f) => f.tipo === "aniversarios" && quem.eu && f.resp.includes(quem.eu));

  return (
    <Tela titulo={quem.pessoa ? `Oi, ${quem.pessoa.nome.split(" ")[0]}!` : "Início"}>
      {!quem.eu && !quem.lider && (
        <Cartao>
          <p className="dica">
            Você está só olhando. Para preencher a sua função, abra pelo seu link pessoal (peça para o líder).
          </p>
        </Cartao>
      )}

      <Secao titulo="Próxima célula">
        {sem ? (
          <Cartao destaque onClick={() => ir(`/semana/${sem.id}`)}>
            <div className="proxima">
              <div className="proxima-data">
                <span className="proxima-dia">{diaDaSemana(sem.cab.data)}</span>
                <span className="proxima-num">{dataCurta(sem.cab.data)}</span>
              </div>
              <div className="proxima-info">
                <span>
                  <Clock size={15} aria-hidden /> {horaCurta(sem.cab.inicio)} às {horaCurta(sem.cab.fim)}
                </span>
                {sem.cab.local && (
                  <span>
                    <MapPin size={15} aria-hidden /> {sem.cab.local}
                  </span>
                )}
                {faltam.length ? (
                  <span className="texto-alerta">
                    <CircleAlert size={15} aria-hidden /> Falta: {resumoFalta}
                  </span>
                ) : (
                  <span className="texto-ok">
                    <CircleCheck size={15} aria-hidden /> Tudo preenchido
                  </span>
                )}
              </div>
            </div>
          </Cartao>
        ) : (
          <Vazio>Nenhuma semana aberta ainda.</Vazio>
        )}
        {podeAbrir && (
          <Botao
            icone={Plus}
            tipo={sem ? "secundario" : "primario"}
            largo
            onClick={() =>
              acao(() => {
                const id = abrirSemana(m, dataPadrao);
                ir(`/semana/${id}`);
              }, "Semana aberta")
            }
          >
            Abrir a semana de {dataLonga(dataPadrao).toLowerCase()}
          </Botao>
        )}
      </Secao>

      {sem && minhas.length > 0 && (
        <Secao titulo="Sua parte nesta semana">
          <div className="lista">
            {minhas.map((f) => {
              const ok = funcaoPreenchida(sem, f.id);
              return (
                <Cartao key={f.id} onClick={() => ir(`/semana/${sem.id}`)}>
                  <div className="linha-item">
                    <div>
                      <strong>{f.nome}</strong>
                      <div className="dica">{ok ? quemNaSemana(v, sem, f.id) : "Toque para preencher quem vai ficar"}</div>
                    </div>
                    {ok ? <Tag cor="verde">Preenchida</Tag> : <Tag cor="amarela">Falta</Tag>}
                  </div>
                </Cartao>
              );
            })}
          </div>
        </Secao>
      )}

      {aniv.length > 0 && (
        <Secao titulo="Aniversários">
          <div className="lista">
            {aniv.map((a) => (
              <Cartao key={a.id}>
                <div className="linha-item">
                  <div className="linha-icone">
                    <Cake size={18} aria-hidden />
                    <div>
                      <strong>{a.pessoa.nome}</strong>
                      <div className="dica">{a.data === hoje ? "Hoje!" : dataLonga(a.data)}</div>
                    </div>
                  </div>
                  {parabens && a.pessoa.whats && (
                    <BotaoWhats pequeno href={linkWhats(a.pessoa.whats, mensagemDeAniversario(a.pessoa.nome))}>
                      Parabéns
                    </BotaoWhats>
                  )}
                </div>
              </Cartao>
            ))}
          </div>
        </Secao>
      )}

      <Secao
        titulo="Agenda"
        acao={
          <Botao pequeno tipo="fantasma" icone={CalendarDays} onClick={() => ir("/agenda")}>
            Ver tudo
          </Botao>
        }
      >
        {eventos.length ? (
          <div className="lista">
            {eventos.map((e) => (
              <Cartao key={e.id} onClick={() => ir("/agenda")}>
                <div className="linha-item">
                  <div>
                    <strong>{e.titulo}</strong>
                    <div className="dica">
                      {dataLonga(e.data)}
                      {e.hora ? ` · ${horaCurta(e.hora)}` : ""}
                      {e.local ? ` · ${e.local}` : ""}
                    </div>
                  </div>
                  {e.tipo === "extra" && <Tag cor="roxa">Extracélula</Tag>}
                </div>
              </Cartao>
            ))}
          </div>
        ) : (
          <Vazio>Nada marcado por enquanto.</Vazio>
        )}
      </Secao>
    </Tela>
  );
}
