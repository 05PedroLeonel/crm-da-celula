import { Link, Pencil } from "lucide-react";
import { useState } from "react";
import { chaveDoConvite, gerarConvite, linkConvite, naoMexeNoLider } from "../lib/acoes.ts";
import { linkWhats, mensagemDeConvite } from "../lib/mensagem.ts";
import { nomeCargo } from "../lib/modelo.ts";
import { Botao, BotaoCopiar, BotaoWhats, Cartao, FotoPessoa, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

/** Links pessoais: é por eles que cada pessoa entra com o próprio nome (sem senha e sem cadastro). */
export function Convites() {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const [criando, setCriando] = useState(false);
  if (!quem.lider)
    return (
      <Tela titulo="Links pessoais" voltar={() => ir("/mais")}>
        <Vazio>Só os líderes mandam os links pessoais.</Vazio>
      </Tela>
    );
  const pessoas = [...v.pessoas.entries()]
    .filter(([, p]) => p.ativo && p.cargo !== "visitante")
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome));
  const semLink = pessoas.filter(([, p]) => !p.chave);
  const comLink = pessoas.length - semLink.length;
  return (
    <Tela titulo="Links pessoais" subtitulo={`${comLink} de ${pessoas.length} com link`} voltar={() => ir("/pessoas")}>
      <Cartao>
        <p className="dica">
          Cada pessoa entra pelo <strong>próprio link</strong>: ele abre o site já com o nome dela e libera só o que o
          cargo e as funções dela permitem. Não precisa de senha nem de cadastro. Mande no privado, nunca no grupo.
        </p>
        {semLink.length > 0 && (
          <Botao
            tipo="primario"
            icone={Link}
            largo
            desativado={criando}
            onClick={async () => {
              setCriando(true);
              await acao(async () => {
                for (const [id] of semLink) await gerarConvite(m, id);
              }, "Links criados");
              setCriando(false);
            }}
          >
            {criando ? "Criando…" : `Criar os links que faltam (${semLink.length})`}
          </Botao>
        )}
      </Cartao>
      {pessoas.length ? (
        <div className="lista">
          {pessoas.map(([id, p]) => {
            const link = linkConvite(m, id);
            const guardadoEmOutro = !!p.chave && !chaveDoConvite(m, id);
            return (
              <Cartao key={id}>
                <div className="linha-icone">
                  <FotoPessoa id={id} nome={p.nome} />
                  <div className="cresce">
                    <strong>{p.nome}</strong>
                    <div className="dica">
                      {nomeCargo(p.cargo)}
                      {p.whats ? ` · ${p.whats}` : ""}
                    </div>
                  </div>
                  {!p.whats && <Tag cor="amarela">sem WhatsApp</Tag>}
                </div>
                <div className="botoes">
                  {naoMexeNoLider(quem, v, id) ? (
                    <span className="trancado-rotulo">
                      <Trancado texto="Só o Líder mexe no acesso do Líder" /> O link do Líder, só ele mexe
                    </span>
                  ) : link ? (
                    <>
                      {p.whats ? (
                        <BotaoWhats pequeno href={linkWhats(p.whats, mensagemDeConvite(v, id, link))}>
                          Mandar link
                        </BotaoWhats>
                      ) : (
                        <Botao pequeno icone={Pencil} onClick={() => ir(`/pessoa/${id}`)}>
                          Pôr WhatsApp
                        </Botao>
                      )}
                      <BotaoCopiar pequeno texto={link} rotulo="Copiar link" />
                    </>
                  ) : guardadoEmOutro ? (
                    <span className="dica">Esperando o link chegar do outro aparelho de líder…</span>
                  ) : (
                    <Botao pequeno icone={Link} onClick={() => acao(() => gerarConvite(m, id), "Link criado")}>
                      Criar link
                    </Botao>
                  )}
                </div>
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>Cadastre as pessoas primeiro.</Vazio>
      )}
    </Tela>
  );
}
