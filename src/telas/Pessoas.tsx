import { Cake, KeyRound, Link, Lock, Pencil, Phone, QrCode, RefreshCw, Search, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { apagarPessoa, gerarConvite, linkConvite, naoMexeNoLider, novoId, salvarPessoa } from "../lib/acoes.ts";
import { cadastroDe, cadastrosGuardados } from "../lib/cadastro.ts";
import { CARGOS_COM_SENHA, nomeDeEntrada, registroDe } from "../lib/gestao.ts";
import { linkWhats, mensagemDeConvite } from "../lib/mensagem.ts";
import { CARGOS, dataCurta, GRUPOS, hojeISO, nomeCargo, type Cargo, type Grupo, type Pessoa } from "../lib/modelo.ts";
import { etapaDe, frequencia, ladoDe } from "../lib/multiplicacao.ts";
import { Botao, BotaoCopiar, BotaoWhats, Campo, Cartao, Folha, FotoPessoa, Opcoes, Secao, Seletor, SemAcesso, semAcesso, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { CadastroNaFicha } from "./Cadastro.tsx";
import { CaminhadaDaPessoa } from "./Caminhada.tsx";
import { TagEtapa } from "./Multiplicacao.tsx";

const ORDEM_CARGO: Record<Cargo, number> = { lider: 0, lt: 1, nucleo: 2, braco: 3, membro: 4, visitante: 5 };
const COR_CARGO: Record<Cargo, "azul" | "roxa" | "verde" | "amarela" | "neutra"> = {
  lider: "azul",
  lt: "azul",
  nucleo: "roxa",
  braco: "verde",
  membro: "neutra",
  visitante: "amarela",
};

/** "MM-DD" -> "DD/MM" */
const anivParaTela = (a: string) => (/^\d{2}-\d{2}$/.test(a) ? `${a.slice(3)}/${a.slice(0, 2)}` : "");
/** "DD/MM" -> "MM-DD" (ou "" se inválido) */
function anivDaTela(t: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(t.trim());
  if (!m) return "";
  const d = Number(m[1]);
  const mes = Number(m[2]);
  if (d < 1 || d > 31 || mes < 1 || mes > 12) return "";
  return `${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function Pessoas() {
  const { m, v, quem, ir } = useCelula();
  const guardados = quem.lider ? cadastrosGuardados(m) : [];
  const faltaCelulaIn = guardados.filter((c) => !c.celulaIn).length;
  // Todo mundo faz o cadastro, inclusive os líderes: quem ainda não fez aparece marcado.
  const comCadastro = new Set(guardados.map((c) => c.id));
  const semCadastro = quem.lider ? [...v.pessoas.entries()].filter(([id, p]) => p.ativo && !comCadastro.has(id)).length : 0;
  // Sem cadastro já diz tudo (o cadastro pede o celular): "sem WhatsApp" só aparece para quem já fez.
  const marcas = (id: string, p: Pessoa) => {
    const semCad = !comCadastro.has(id);
    return { semCadastro: semCad, semWhats: !semCad && p.cargo !== "visitante" && !p.whats, semLink: p.cargo !== "visitante" && !p.chave };
  };
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState(false);
  const [verInativos, setVerInativos] = useState(false);
  const termo = busca.trim().toLowerCase();
  const lista = [...v.pessoas.entries()]
    .filter(([, p]) => (verInativos ? !p.ativo : p.ativo))
    .filter(([, p]) => !termo || p.nome.toLowerCase().includes(termo))
    .sort((a, b) => ORDEM_CARGO[a[1].cargo] - ORDEM_CARGO[b[1].cargo] || a[1].nome.localeCompare(b[1].nome));
  const inativos = [...v.pessoas.values()].filter((p) => !p.ativo).length;
  const funcoesDe = (id: string) => v.funcoes.filter((f) => f.resp.includes(id)).map((f) => f.nome);
  const ativosLista = [...v.pessoas.values()].filter((p) => p.ativo && p.cargo !== "visitante");
  const totalAtivos = ativosLista.length;
  const comLink = ativosLista.filter((p) => !!p.chave).length;
  if (!quem.pode("pessoas", "ler"))
    return (
      <Tela titulo="Pessoas" voltar={() => ir("/mais")}>
        <SemAcesso tabela="pessoas" />
      </Tela>
    );
  return (
    <Tela
      titulo="Pessoas"
      subtitulo={`${[...v.pessoas.values()].filter((p) => p.ativo).length} na célula`}
      voltar={() => ir("/mais")}
      acoes={
        quem.lider && (
          <Botao pequeno tipo="primario" icone={UserPlus} onClick={() => setNova(true)}>
            Pessoa
          </Botao>
        )
      }
    >
      {quem.lider && (
        <Cartao onClick={() => ir("/cadastros")}>
          <div className="linha-item">
            <div className="linha-icone">
              <QrCode size={20} aria-hidden />
              <div>
                <strong>QR Code e cadastros</strong>
                <div className="dica">
                  {[
                    semCadastro ? `${semCadastro} ${semCadastro === 1 ? "pessoa ainda sem cadastro" : "pessoas ainda sem cadastro"}` : "",
                    faltaCelulaIn ? `${faltaCelulaIn} ${faltaCelulaIn === 1 ? "cadastro" : "cadastros"} para passar para o célula.in` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Quem chega escaneia, preenche os dados e já entra"}
                </div>
              </div>
            </div>
            {faltaCelulaIn > 0 && <Tag cor="amarela">{faltaCelulaIn}</Tag>}
          </div>
        </Cartao>
      )}
      {quem.lider && (
        <Cartao onClick={() => ir("/convites")}>
          <div className="linha-item">
            <div className="linha-icone">
              <Link size={20} aria-hidden />
              <div>
                <strong>Links pessoais</strong>
                <div className="dica">
                  {comLink} de {totalAtivos} com link · é por ele que cada um entra e edita a sua função
                </div>
              </div>
            </div>
          </div>
        </Cartao>
      )}
      <label className="busca">
        <Search size={18} aria-hidden />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" />
      </label>
      {lista.length ? (
        <div className="lista">
          {lista.map(([id, p]) => {
            const fs = funcoesDe(id);
            const podeAbrir = quem.pode("contatos", "ler") || quem.eu === id;
            return (
              <Cartao key={id} onClick={podeAbrir ? () => ir(`/pessoa/${id}`) : undefined}>
                <div className="linha-icone">
                  <FotoPessoa id={id} nome={p.nome} />
                  <div className="cresce">
                    <div className="linha-item">
                      <strong>{p.nome}</strong>
                      <Tag cor={COR_CARGO[p.cargo]}>{nomeCargo(p.cargo)}</Tag>
                    </div>
                    <div className="dica">
                      {fs.length ? fs.join(", ") : "Sem função fixa"}
                      {p.aniv ? ` · 🎂 ${anivParaTela(p.aniv)}` : ""}
                    </div>
                    {quem.lider && (marcas(id, p).semCadastro || marcas(id, p).semWhats || marcas(id, p).semLink) && (
                      <div className="marcas">
                        {marcas(id, p).semCadastro && <Tag cor="amarela">sem cadastro</Tag>}
                        {marcas(id, p).semWhats && <Tag cor="amarela">sem WhatsApp</Tag>}
                        {marcas(id, p).semLink && <Tag cor="vermelha">sem link</Tag>}
                      </div>
                    )}
                  </div>
                  {!podeAbrir && <Trancado texto={semAcesso("contatos", "ler")} />}
                </div>
              </Cartao>
            );
          })}
        </div>
      ) : (
        <Vazio>{termo ? "Ninguém com esse nome." : "Ninguém cadastrado ainda."}</Vazio>
      )}
      {quem.lider && inativos > 0 && (
        <div className="rodape-tela">
          <Botao tipo="fantasma" onClick={() => setVerInativos(!verInativos)}>
            {verInativos ? "Ver quem está ativo" : `Ver ${inativos} que saíram`}
          </Botao>
        </div>
      )}
      {nova && <EditarPessoa id={novoId()} fechar={() => setNova(false)} aoCriar={(id) => ir(`/pessoa/${id}`)} />}
    </Tela>
  );
}

function EditarPessoa({ id, inicial, fechar, aoCriar }: { id: string; inicial?: Pessoa; fechar: () => void; aoCriar?: (id: string) => void }) {
  const { m, v, quem, avisar } = useCelula();
  const cargoTravado = naoMexeNoLider(quem, v, inicial ? id : null);
  const cargos = quem.lt && !cargoTravado ? CARGOS.filter((c) => c.id !== "lider") : CARGOS;
  const [grupo, setGrupo] = useState<Grupo | "">(inicial?.grupo ?? "");
  const acao = useAcao();
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [whats, setWhats] = useState(inicial?.whats ?? "");
  const [aniv, setAniv] = useState(anivParaTela(inicial?.aniv ?? ""));
  const [cargo, setCargo] = useState<Cargo>(inicial?.cargo ?? "membro");
  const [obs, setObs] = useState(inicial?.obs ?? "");
  const anivOk = !aniv.trim() || !!anivDaTela(aniv);
  return (
    <Folha
      titulo={inicial ? "Editar pessoa" : "Nova pessoa"}
      fechar={fechar}
      rodape={
        <Botao
          tipo="primario"
          largo
          desativado={!nome.trim() || !anivOk}
          onClick={() =>
            acao(() => {
              salvarPessoa(m, id, { nome: nome.trim(), whats: whats.trim(), aniv: anivDaTela(aniv), cargo, obs: obs.trim(), grupo });
              // Toda pessoa nova já ganha a chave dela (entra pela senha da sala ou pelo link pessoal).
              if (!inicial) void gerarConvite(m, id);
              fechar();
              if (!inicial) aoCriar?.(id);
            }, "Salvo")
          }
        >
          Salvar
        </Botao>
      }
    >
      <Campo rotulo="Nome" valor={nome} mudar={setNome} autoFocus />
      <Campo rotulo="WhatsApp" valor={whats} mudar={setWhats} inputMode="tel" placeholder="(31) 99999-9999" />
      <Campo rotulo="Aniversário (dia/mês)" valor={aniv} mudar={setAniv} placeholder="25/03" inputMode="numeric" dica={anivOk ? undefined : "Use dia/mês, ex.: 25/03"} max={5} />
      {cargoTravado ? (
        <div className="campo">
          <span className="campo-rotulo">Cargo</span>
          <button type="button" className="valor-travado" onClick={() => avisar("Só o Líder mexe no acesso do Líder.")}>
            <Lock size={14} aria-hidden /> Líder. Só o próprio Líder muda o cargo dele.
          </button>
        </div>
      ) : (
        <Seletor rotulo="Cargo" valor={cargo} mudar={setCargo} opcoes={cargos.map((c) => ({ valor: c.id, nome: `${c.nome} — ${c.descricao}` }))} />
      )}
      {v.separarGrupos && (
        <div className="campo">
          <span className="campo-rotulo">Lado (quem marca a presença e planeja)</span>
          <Opcoes rotulo="Lado" valor={grupo} mudar={setGrupo} opcoes={[...GRUPOS.map((g) => ({ valor: g.id as Grupo | "", nome: g.um })), { valor: "", nome: "Sem lado" }]} largo />
        </div>
      )}
      <Campo rotulo="Observações (só quem vê o cadastro)" valor={obs} mudar={setObs} multilinha linhas={2} />
    </Folha>
  );
}

export function PessoaDetalhe({ id }: { id: string }) {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const [editando, setEditando] = useState(false);
  const p = v.pessoas.get(id);
  if (!p || !(quem.pode("contatos", "ler") || quem.eu === id))
    return (
      <Tela titulo="Pessoa" voltar={() => ir("/pessoas")}>
        <Vazio>Pessoa não encontrada.</Vazio>
      </Tela>
    );
  const funcoes = v.funcoes.filter((f) => f.resp.includes(id));
  const discipulador = p.discipulador ? v.pessoas.get(p.discipulador)?.nome : null;
  const link = quem.lider ? linkConvite(m, id) : null;
  const fr = quem.lider ? frequencia(v, id, 8, hojeISO()) : null;
  const etapa = quem.lider ? etapaDe(v, id) : null;
  const lado = ladoDe(v, id);
  const cad = quem.lider ? cadastroDe(m, id) : null;
  // o LT mexe no acesso de todos, menos no do Líder
  const doLider = naoMexeNoLider(quem, v, id);

  return (
    <Tela
      titulo={p.nome}
      subtitulo={`${nomeCargo(p.cargo)}${cad && cad.nome !== p.nome ? ` · ${cad.nome}` : ""}`}
      antes={<FotoPessoa id={id} nome={p.nome} grande />}
      voltar={() => ir("/pessoas")}
      acoes={quem.lider && <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar" onClick={() => setEditando(true)} />}
    >
      <Cartao>
        <div className="cab-info">
          {p.whats && (
            <span>
              <Phone size={15} aria-hidden /> {p.whats}
            </span>
          )}
          {p.aniv && (
            <span>
              <Cake size={15} aria-hidden /> {anivParaTela(p.aniv)}
            </span>
          )}
          <span>Funções: {funcoes.length ? funcoes.map((f) => f.nome).join(", ") : "nenhuma fixa"}</span>
          <span>Discipulador: {discipulador ?? "ninguém ainda"}</span>
          {etapa && (
            <span className="botoes-mini">
              <TagEtapa etapa={etapa.etapa} sugerida={etapa.sugerida} />
              {v.separarGrupos && <Tag cor={lado === "todos" ? "amarela" : "neutra"}>{lado === "todos" ? "Sem lado" : GRUPOS.find((g) => g.id === lado)?.um}</Tag>}
            </span>
          )}
          {p.obs && <span className="texto-quebra dica">{p.obs}</span>}
          {!p.ativo && <Tag cor="amarela">Saiu da célula</Tag>}
        </div>
        {p.whats && (
          <div className="botoes">
            <BotaoWhats pequeno href={linkWhats(p.whats, "")}>
              Conversar
            </BotaoWhats>
          </div>
        )}
      </Cartao>

      <CadastroNaFicha id={id} />

      {fr && fr.de > 0 && (
        <Secao titulo="Presença">
          <Cartao>
            <p>
              Veio em <strong>{fr.veio}</strong> {fr.de === 1 ? "de 1 célula marcada" : `das últimas ${fr.de} células marcadas`}.
            </p>
            <div className="bolinhas" aria-hidden>
              {fr.semanas.map((s) => (
                <span key={s.id} title={dataCurta(s.data)} className={`bolinha${s.veio ? " bolinha-sim" : ""}`} />
              ))}
            </div>
          </Cartao>
        </Secao>
      )}

      <CaminhadaDaPessoa id={id} />

      {quem.lider && (
        <Secao titulo="Como entra">
          <Cartao onClick={doLider ? undefined : () => ir("/config")}>
            <div className="linha-icone">
              <KeyRound size={20} aria-hidden />
              <div>
                {CARGOS_COM_SENHA.has(p.cargo) ? (
                  registroDe(m, id) ? (
                    <>
                      <strong>Com a senha dela</strong>
                      <div className="dica">
                        Célula “{nomeDeEntrada(m)}”, nome “{registroDe(m, id)?.nome}”. {doLider ? "Só o Líder vê e troca a senha dele." : "Ver ou trocar em Configurações."}
                      </div>
                    </>
                  ) : (
                    <>
                      <strong>Ainda sem senha</strong>
                      <div className="dica">{nomeCargo(p.cargo)} entra com senha própria. Crie em Configurações → Senhas por pessoa.</div>
                    </>
                  )
                ) : registroDe(m, "sala") ? (
                  <>
                    <strong>Com a senha da sala</strong>
                    <div className="dica">Célula “{nomeDeEntrada(m)}”, nome “{p.nome}” e a senha da sala.</div>
                  </>
                ) : (
                  <>
                    <strong>Falta a senha da sala</strong>
                    <div className="dica">Crie a senha da sala em Configurações para os membros entrarem pelo nome.</div>
                  </>
                )}
              </div>
            </div>
          </Cartao>
        </Secao>
      )}

      {quem.lider && doLider && (
        <Secao titulo="Link pessoal">
          <Cartao>
            <p className="acesso-fixo">
              <Lock size={15} aria-hidden /> Só o Líder mexe no acesso do Líder: link, senha e cargo.
            </p>
          </Cartao>
        </Secao>
      )}

      {quem.lider && !doLider && (
        <Secao titulo="Link pessoal" dica="Outro jeito de entrar: o link já abre o site com o nome da pessoa, sem precisar de senha.">
          <Cartao>
            {link ? (
              <>
                <div className="botoes">
                  <BotaoWhats href={p.whats ? linkWhats(p.whats, mensagemDeConvite(v, id, link)) : null}>{p.whats ? "Mandar pelo WhatsApp" : "Sem WhatsApp"}</BotaoWhats>
                  <BotaoCopiar texto={link} rotulo="Copiar link" />
                </div>
                <Botao
                  pequeno
                  tipo="fantasma"
                  icone={RefreshCw}
                  onClick={() =>
                    confirm("Trocar o link? O link antigo para de funcionar e o que foi preenchido por ele some.") &&
                    acao(() => gerarConvite(m, id), "Link novo criado")
                  }
                >
                  Trocar link (cancela o antigo)
                </Botao>
              </>
            ) : (
              <Botao tipo="primario" icone={Link} onClick={() => acao(() => gerarConvite(m, id), "Link criado")}>
                Criar link pessoal
              </Botao>
            )}
          </Cartao>
        </Secao>
      )}

      {quem.lider && !doLider && (
        <div className="rodape-tela botoes">
          <Botao
            tipo="fantasma"
            onClick={() => acao(() => salvarPessoa(m, id, { ativo: !p.ativo }), p.ativo ? "Marcada como fora da célula" : "De volta à célula")}
          >
            {p.ativo ? "Saiu da célula" : "Voltou para a célula"}
          </Botao>
          <Botao
            tipo="perigo"
            icone={Trash2}
            onClick={() =>
              confirm(`Apagar ${p.nome} de vez? Some da lista, junto com o link e a avaliação. O cadastro do QR Code (se tiver) continua em Cadastros.`) &&
              acao(() => {
                apagarPessoa(m, id);
                ir("/pessoas");
              }, "Apagada")
            }
          >
            Apagar
          </Botao>
        </div>
      )}
      {editando && <EditarPessoa id={id} inicial={p} fechar={() => setEditando(false)} />}
    </Tela>
  );
}

