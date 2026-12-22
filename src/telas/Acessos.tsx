// Painel de acesso (só Líder e LT): três listas (Cargos, Funções e Tabelas) e, em cada cargo ou
// função, o que ele pode ver e fazer em cada tabela: Não, Só o dele ou Sim. O LT muda o acesso de
// todos, menos o do Líder. As tabelas só de líderes aparecem com os campos que têm, com cadeado.
import { ChevronRight, Lock, RotateCcw, Save, ShieldCheck, UserSearch } from "lucide-react";
import { useMemo, useState } from "react";
import {
  configuravel,
  GRUPOS,
  NOME_NIVEL,
  nivelEm,
  regrasParaGravar,
  TABELAS,
  tabelaDef,
  type AcaoDef,
  type CampoFixo,
  type Nivel,
  type Papel,
  type Regras,
  type TabelaDef,
  type TabelaId,
} from "../lib/acessos.ts";
import { mudadoEm, salvarRegras, voltarAoPadrao } from "../lib/acoes.ts";
import { CARGOS, nomeCargo, type Cargo, type Visao } from "../lib/modelo.ts";
import { Botao, Cartao, FotoPessoa, Responsaveis, Secao, SemAcesso, Seletor, Tag, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

const TOTAIS: ReadonlySet<Cargo> = new Set(["lider", "lt"]);
const NOME_TIPO: Record<string, string> = { "lider-funcoes": "Líder de Funções", midia: "Mídia", aniversarios: "Aniversários" };

/** "cargo:nucleo" <-> "cargo-nucleo" (na rota) */
const papelDaRota = (r: string): Papel | null => {
  const i = r.indexOf("-");
  if (i <= 0) return null;
  const tipo = r.slice(0, i);
  return tipo === "cargo" || tipo === "funcao" ? (`${tipo}:${r.slice(i + 1)}` as Papel) : null;
};
const rotaDoPapel = (p: Papel) => p.replace(":", "-");

function nomeDoPapel(v: Visao, p: Papel): string {
  if (p.startsWith("cargo:")) return nomeCargo(p.slice(6) as Cargo);
  return v.funcoes.find((f) => f.id === p.slice(7))?.nome ?? "Função apagada";
}

const EDITAVEIS = TABELAS.filter((t) => !t.fixa);

/** "Só Líder e LT · 4 campos" */
function resumoFixa(t: TabelaDef): string {
  const n = t.campos?.length ?? 0;
  return `Só Líder e LT${n ? ` · ${n} ${n === 1 ? "campo" : "campos"}` : ""}`;
}

/** Os campos de uma tabela que não se configuram: cada um com quem faz e o cadeado. */
function CamposFixos({ campos, compacto }: { campos: CampoFixo[]; compacto?: boolean }) {
  if (compacto)
    return (
      <div className="acesso-chips">
        {campos.map((c) => (
          <span key={c.nome} className="acesso-chip acesso-chip-campo">
            {c.nome}
          </span>
        ))}
      </div>
    );
  return (
    <>
      {campos.map((c) => (
        <div key={c.nome} className="acesso-linha">
          <div className="acesso-acao">
            <span>{c.nome}</span>
            {c.nota && <span className="dica pequena">{c.nota}</span>}
          </div>
          <span className={`acesso-so-lider${c.quem === "Todos" ? " acesso-todos" : ""}`}>
            <Lock size={13} aria-hidden /> {c.quem ?? "Líder e LT"}
          </span>
        </div>
      ))}
    </>
  );
}

/** Cargo: "Vê 9 de 13 tabelas · mexe em 4". Função: o que ela soma ao cargo. */
function resumo(regras: Regras, funcao = false): string {
  const ve = EDITAVEIS.filter((t) => nivelEm(regras, t, t.acoes[0]) !== "nao").length;
  const mexe = EDITAVEIS.filter((t) => t.acoes.slice(1).some((a) => configuravel(t, a) && nivelEm(regras, t, a) !== "nao")).length;
  if (funcao) return mexe ? `Soma ao cargo: mexe em ${mexe} ${mexe === 1 ? "tabela" : "tabelas"}` : "Não soma nada ao cargo";
  return `Vê ${ve} de ${EDITAVEIS.length} tabelas${mexe ? ` · mexe em ${mexe}` : ""}`;
}

export function Acessos({ param }: { param?: string }) {
  const { quem, ir } = useCelula();
  if (!quem.lider)
    return (
      <Tela titulo="Painel de acesso" voltar={() => ir("/mais")}>
        <SemAcesso tabela="painel" />
      </Tela>
    );
  if (param?.startsWith("tabela-")) return <VerTabela id={param.slice(7) as TabelaId} />;
  if (param?.startsWith("pessoa-")) return <VerPessoa id={param.slice(7)} />;
  const papel = param ? papelDaRota(param) : null;
  if (papel) return <EditarPapel key={papel} papel={papel} />;
  return <Painel />;
}

// ------------------------------------------------------------------ as três listas

function Painel() {
  const { v, ir } = useCelula();
  const [pessoa, setPessoa] = useState("");
  const ativos = [...v.pessoas.entries()].filter(([, p]) => p.ativo);
  return (
    <Tela titulo="Painel de acesso" subtitulo="Quem pode ver e mexer em cada tabela" voltar={() => ir("/mais")}>
      <p className="dica">
        Cada parte do site é uma <strong>tabela</strong>. O acesso de uma pessoa é a soma do <strong>cargo</strong> dela com as{" "}
        <strong>funções</strong> de que é responsável: em cada ação vale o maior. Toque num cargo ou numa função para mudar o que ele
        pode. Líder e LT mexem aqui; só os acessos do cargo Líder não mudam.
      </p>

      <Secao titulo="Cargos">
        <div className="lista">
          {CARGOS.map((c) => {
            const papel: Papel = `cargo:${c.id}`;
            const n = ativos.filter(([, p]) => p.cargo === c.id).length;
            const total = TOTAIS.has(c.id);
            return (
              <Cartao key={c.id} onClick={total ? undefined : () => ir(`/acessos/${rotaDoPapel(papel)}`)}>
                <div className="linha-item">
                  <div>
                    <strong>{c.nome}</strong> <span className="dica">· {n === 1 ? "1 pessoa" : `${n} pessoas`}</span>
                    <div className="dica pequena">
                      {c.id === "lider"
                        ? "Acesso total. Os acessos deste cargo ninguém muda."
                        : c.id === "lt"
                          ? "Acesso total, igual ao Líder. Só não muda os acessos do cargo Líder."
                          : `${resumo(v.regras(papel))}${c.id === "visitante" ? " · vale também para quem abre o link sem entrar" : ""}`}
                    </div>
                  </div>
                  {total ? (
                    <Tag cor="azul">
                      <Lock size={12} aria-hidden /> Total
                    </Tag>
                  ) : (
                    <ChevronRight size={18} aria-hidden className="menu-seta" />
                  )}
                </div>
              </Cartao>
            );
          })}
        </div>
      </Secao>

      <Secao titulo="Funções" dica="O responsável pela função ganha estes acessos, além dos do cargo dele.">
        {v.funcoes.length ? (
          <div className="lista">
            {v.funcoes.map((f) => {
              const papel: Papel = `funcao:${f.id}`;
              return (
                <Cartao key={f.id} onClick={() => ir(`/acessos/${rotaDoPapel(papel)}`)}>
                  <div className="linha-item">
                    <div>
                      <strong>Responsável {f.nome}</strong> {NOME_TIPO[f.tipo] && NOME_TIPO[f.tipo] !== f.nome && <Tag cor="roxa">{NOME_TIPO[f.tipo]}</Tag>}
                      <div className="dica pequena">{resumo(v.regras(papel), true)}</div>
                      <div className="dica pequena">
                        <Responsaveis ids={f.resp} />
                      </div>
                    </div>
                    <ChevronRight size={18} aria-hidden className="menu-seta" />
                  </div>
                </Cartao>
              );
            })}
          </div>
        ) : (
          <Vazio>Nenhuma função ainda.</Vazio>
        )}
      </Secao>

      <Secao titulo="Tabelas" dica="Toque numa tabela para ver quem acessa.">
        {GRUPOS.map((g) => (
          <div key={g} className="acesso-grupo">
            <div className="acesso-grupo-titulo">{g}</div>
            <div className="lista">
              {TABELAS.filter((t) => t.grupo === g).map((t) => (
                <Cartao key={t.id} onClick={() => ir(`/acessos/tabela-${t.id}`)}>
                  <div className="linha-item">
                    <div>
                      <strong>{t.nome}</strong>
                      <div className="dica pequena">{t.fixa ? resumoFixa(t) : quemVe(v, t)}</div>
                    </div>
                    {t.fixa ? <Trancado texto={t.fixa} /> : <ChevronRight size={18} aria-hidden className="menu-seta" />}
                  </div>
                </Cartao>
              ))}
            </div>
          </div>
        ))}
      </Secao>

      <Secao titulo="Testar" dica="Veja tudo o que uma pessoa pode, somando o cargo e as funções dela.">
        <Cartao>
          <Seletor
            rotulo="Pessoa"
            valor={pessoa}
            mudar={setPessoa}
            opcoes={[{ valor: "", nome: "Escolha uma pessoa" }, ...ativos.sort((a, b) => a[1].nome.localeCompare(b[1].nome)).map(([id, p]) => ({ valor: id, nome: p.nome }))]}
          />
          <Botao icone={UserSearch} largo desativado={!pessoa} onClick={() => ir(`/acessos/pessoa-${pessoa}`)}>
            Ver o acesso
          </Botao>
        </Cartao>
      </Secao>
    </Tela>
  );
}

/** Todos os papéis da célula: cargos (menos os totais) e funções. */
function papeis(v: Visao): Papel[] {
  return [
    ...CARGOS.filter((c) => !TOTAIS.has(c.id)).map((c) => `cargo:${c.id}` as Papel),
    ...v.funcoes.map((f) => `funcao:${f.id}` as Papel),
  ];
}

function quemVe(v: Visao, t: TabelaDef): string {
  const ve = papeis(v).filter((p) => nivelEm(v.regras(p), t, t.acoes[0]) !== "nao");
  const cargos = ve.filter((p) => p.startsWith("cargo:"));
  const funcoes = ve.length - cargos.length;
  const partes = ["Líder e LT", ...cargos.map((p) => nomeDoPapel(v, p))];
  return `Veem: ${partes.join(", ")}${funcoes ? ` e ${funcoes === 1 ? "1 função" : `${funcoes} funções`}` : ""}`;
}

// ------------------------------------------------------------------ editor de um cargo ou função

/** Não / Só o dele / Sim. Liberar uma ação liga o "Ver" da tabela; tirar o "Ver" tira o resto. */
function Niveis({ acao, valor, mudar }: { acao: AcaoDef; valor: Nivel; mudar: (n: Nivel) => void }) {
  return (
    <div className="niveis" role="radiogroup" aria-label={acao.nome}>
      {acao.niveis.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={valor === n}
          className={`nivel nivel-${n}${valor === n ? " nivel-on" : ""}`}
          onClick={() => mudar(n)}
        >
          {NOME_NIVEL[n]}
        </button>
      ))}
    </div>
  );
}

function EditarPapel({ papel }: { papel: Papel }) {
  const { m, v, ir } = useCelula();
  const acao = useAcao();
  const salvas = v.regras(papel);
  const [regras, setRegras] = useState<Regras>(salvas);
  const [copiarDe, setCopiarDe] = useState("");
  const ehFuncao = papel.startsWith("funcao:");
  const funcao = ehFuncao ? v.funcoes.find((f) => f.id === papel.slice(7)) : undefined;
  const cargo = ehFuncao ? null : (papel.slice(6) as Cargo);
  const mudou = JSON.stringify(regrasParaGravar(regras)) !== JSON.stringify(regrasParaGravar(salvas));
  const quando = mudadoEm(m, papel);
  const pessoas = ehFuncao ? (funcao?.resp ?? []) : [...v.pessoas.entries()].filter(([, p]) => p.ativo && p.cargo === cargo).map(([id]) => id);

  if ((ehFuncao && !funcao) || (cargo && TOTAIS.has(cargo)))
    return (
      <Tela titulo="Painel de acesso" voltar={() => ir("/acessos")}>
        <Vazio>{cargo ? "Líder e LT têm acesso total." : "Essa função não existe mais."}</Vazio>
      </Tela>
    );

  const mudar = (t: TabelaDef, a: AcaoDef, n: Nivel) =>
    setRegras((r) => {
      const tab = { ...(r[t.id] ?? {}), [a.id]: n };
      // sem ver a tabela, nada mais vale; ao liberar algo, a tabela passa a ser vista
      if (a.id === "ler" && n === "nao") for (const x of t.acoes) if (x.id !== "ler" && configuravel(t, x)) tab[x.id] = x.niveis.includes("nao") ? "nao" : x.niveis[0];
      if (a.id !== "ler" && n !== "nao") tab.ler = "sim";
      return { ...r, [t.id]: tab };
    });

  return (
    <Tela
      titulo={ehFuncao ? `Responsável ${funcao?.nome}` : nomeCargo(cargo as Cargo)}
      subtitulo={ehFuncao ? "Função" : "Cargo"}
      voltar={() => (mudou && !confirm("Sair sem salvar as mudanças?") ? undefined : ir("/acessos"))}
    >
      <Cartao>
        <div className="dica pequena">{ehFuncao ? "Responsáveis" : "Pessoas neste cargo"}</div>
        {pessoas.length ? (
          <div className="acesso-pessoas">
            {pessoas.map((id) => (
              <span key={id} className="resp-pessoa">
                <FotoPessoa id={id} nome={v.pessoas.get(id)?.nome ?? ""} />
                {v.pessoas.get(id)?.nome.split(" ")[0]}
              </span>
            ))}
          </div>
        ) : (
          <div className="dica">Ninguém ainda.</div>
        )}
        <p className="dica pequena">
          {quando
            ? `Mudado em ${new Date(quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.`
            : "Usando o padrão do site."}{" "}
          “Só o dele” = {ehFuncao ? `só o que é da função ${funcao?.nome}` : "só as funções de que a pessoa é responsável, ou o que ela mesma criou"}.
        </p>
        {ehFuncao && (
          <p className="dica pequena">
            A função <strong>soma</strong> com o cargo da pessoa: aqui marque só o que a função dá <strong>a mais</strong>. O que já vem
            do cargo (como ver a semana) não precisa marcar.
          </p>
        )}
        <div className="acesso-copiar">
          <Seletor
            rotulo="Copiar de outro cargo ou função"
            valor={copiarDe}
            mudar={setCopiarDe}
            opcoes={[
              { valor: "", nome: "Escolha" },
              ...papeis(v)
                .filter((p) => p !== papel)
                .map((p) => ({ valor: p, nome: p.startsWith("funcao:") ? `Responsável ${nomeDoPapel(v, p)}` : nomeDoPapel(v, p) })),
            ]}
          />
          <Botao desativado={!copiarDe} onClick={() => (setRegras(v.regras(copiarDe as Papel)), setCopiarDe(""))}>
            Copiar
          </Botao>
        </div>
      </Cartao>

      {GRUPOS.map((g) => (
        <Secao key={g} titulo={g}>
          <div className="lista">
            {TABELAS.filter((t) => t.grupo === g).map((t) => (
              <Cartao key={t.id} className="acesso-tabela">
                <div className="linha-item">
                  <div>
                    <strong>{t.nome}</strong>
                    <div className="dica pequena">{t.descricao}</div>
                  </div>
                  {t.fixa && <Trancado texto={t.fixa} />}
                </div>
                {t.fixa ? (
                  <>
                    <p className="dica pequena acesso-fixo">
                      <Lock size={13} aria-hidden /> {t.fixa}
                    </p>
                    {t.campos && <CamposFixos campos={t.campos} compacto />}
                  </>
                ) : (
                  t.acoes.map((a) => {
                    const n = nivelEm(regras, t, a);
                    const semVer = a.id !== "ler" && nivelEm(regras, t, t.acoes[0]) === "nao";
                    return (
                      <div key={a.id} className={`acesso-linha${semVer ? " acesso-linha-off" : ""}`}>
                        <div className="acesso-acao">
                          <span>{a.nome}</span>
                          {n === "dele" && a.dele && <span className="dica pequena">{a.dele}</span>}
                          {a.nota && <span className="dica pequena">{a.nota}</span>}
                        </div>
                        {configuravel(t, a) ? (
                          <Niveis acao={a} valor={n} mudar={(x) => mudar(t, a, x)} />
                        ) : (
                          <span className="acesso-so-lider">
                            <Lock size={13} aria-hidden /> Só Líder e LT
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
                {!t.fixa && t.campos && <CamposFixos campos={t.campos} />}
              </Cartao>
            ))}
          </div>
        </Secao>
      ))}

      <div className="acesso-rodape">
        <Botao
          tipo="fantasma"
          icone={RotateCcw}
          desativado={!quando}
          onClick={() =>
            confirm("Voltar este acesso para o padrão do site?") &&
            acao(() => {
              voltarAoPadrao(m, papel);
              ir("/acessos");
            }, "Voltou ao padrão")
          }
        >
          Padrão
        </Botao>
        <Botao tipo="primario" icone={Save} desativado={!mudou} onClick={() => acao(() => salvarRegras(m, papel, regras), "Acesso salvo")}>
          {mudou ? "Salvar" : "Salvo"}
        </Botao>
      </div>
    </Tela>
  );
}

// ------------------------------------------------------------------ quem acessa uma tabela

function VerTabela({ id }: { id: TabelaId }) {
  const { v, ir } = useCelula();
  const t = tabelaDef(id);
  if (!t)
    return (
      <Tela titulo="Tabela" voltar={() => ir("/acessos")}>
        <Vazio>Tabela não encontrada.</Vazio>
      </Tela>
    );
  return (
    <Tela titulo={t.nome} subtitulo={t.grupo} voltar={() => ir("/acessos")}>
      <p className="dica">{t.descricao}</p>
      {t.fixa ? (
        <Cartao>
          <p className="acesso-fixo">
            <Lock size={15} aria-hidden /> {t.fixa}
          </p>
          {t.campos && <CamposFixos campos={t.campos} />}
        </Cartao>
      ) : (
        <div className="lista">
          <Cartao>
            <div className="linha-item">
              <strong>Líder e LT</strong>
              <Tag cor="azul">Tudo</Tag>
            </div>
          </Cartao>
          {t.campos && (
            <Cartao>
              <CamposFixos campos={t.campos} />
            </Cartao>
          )}
          {papeis(v).map((p) => {
            const r = v.regras(p);
            const lib = t.acoes.filter((a) => nivelEm(r, t, a) !== "nao");
            return (
              <Cartao key={p} onClick={() => ir(`/acessos/${rotaDoPapel(p)}`)}>
                <div className="linha-item">
                  <div>
                    <strong>{p.startsWith("funcao:") ? `Responsável ${nomeDoPapel(v, p)}` : nomeDoPapel(v, p)}</strong>
                    <div className="acesso-chips">
                      {lib.length ? (
                        lib.map((a) => (
                          <span key={a.id} className={`acesso-chip nivel-${nivelEm(r, t, a)}`}>
                            {a.nome}
                            {nivelEm(r, t, a) === "dele" ? " (só o dele)" : ""}
                          </span>
                        ))
                      ) : (
                        <span className="acesso-chip nivel-nao">
                          {p.startsWith("funcao:") ? (
                            "Nada a mais"
                          ) : (
                            <>
                              <Lock size={11} aria-hidden /> Sem acesso
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight size={18} aria-hidden className="menu-seta" />
                </div>
              </Cartao>
            );
          })}
        </div>
      )}
    </Tela>
  );
}

// ------------------------------------------------------------------ testar: o acesso de uma pessoa

function VerPessoa({ id }: { id: string }) {
  const { v, ir } = useCelula();
  const p = v.pessoas.get(id);
  const ac = useMemo(() => v.acesso(id), [v, id]);
  if (!p)
    return (
      <Tela titulo="Acesso" voltar={() => ir("/acessos")}>
        <Vazio>Pessoa não encontrada.</Vazio>
      </Tela>
    );
  const funcoes = v.funcoes.filter((f) => f.resp.includes(id));
  const total = ac.total;
  const fonte = (papel: Papel) => (papel.startsWith("cargo:") ? `pelo cargo ${nomeDoPapel(v, papel)}` : `pela função ${nomeDoPapel(v, papel)}`);
  return (
    <Tela titulo={`Acesso de ${p.nome.split(" ")[0]}`} subtitulo="Cargo + funções, somados" voltar={() => ir("/acessos")}>
      <Cartao>
        <div className="linha-icone">
          <FotoPessoa id={id} nome={p.nome} />
          <div>
            <strong>{p.nome}</strong>
            <div className="dica">
              {nomeCargo(p.cargo)}
              {funcoes.length ? ` · responsável: ${funcoes.map((f) => f.nome).join(", ")}` : " · sem função fixa"}
              {!p.ativo ? " · saiu da célula (sem acesso)" : ""}
            </div>
          </div>
        </div>
      </Cartao>
      {total ? (
        <Cartao>
          <p className="acesso-fixo">
            <ShieldCheck size={16} aria-hidden /> {nomeCargo(p.cargo)} tem acesso total, inclusive a este painel.
          </p>
        </Cartao>
      ) : (
        <>
        {GRUPOS.filter((g) => g !== "Só líderes").map((g) => (
          <Secao key={g} titulo={g}>
            <div className="lista">
              {TABELAS.filter((t) => t.grupo === g).map((t) => (
                <Cartao key={t.id}>
                  <strong>{t.nome}</strong>
                  {t.acoes.map((a) => {
                    const n = ac.nivel(t.id, a.id);
                    const por = ac.quemLibera(t.id, a.id);
                    return (
                      <div key={a.id} className="acesso-linha">
                        <div className="acesso-acao">
                          <span>{a.nome}</span>
                          {n !== "nao" && por.length > 0 && <span className="dica pequena">{por.map((x) => fonte(x.papel)).join(" e ")}</span>}
                        </div>
                        <span className={`acesso-chip nivel-${n}`}>
                          {n === "nao" && <Lock size={11} aria-hidden />} {configuravel(t, a) ? NOME_NIVEL[n] : "Só Líder e LT"}
                        </span>
                      </div>
                    );
                  })}
                  {t.campos
                    ?.filter((c) => c.quem === "Todos")
                    .map((c) => (
                      <div key={c.nome} className="acesso-linha">
                        <div className="acesso-acao">
                          <span>{c.nome}</span>
                        </div>
                        <span className="acesso-chip nivel-sim">Sim (todos)</span>
                      </div>
                    ))}
                </Cartao>
              ))}
            </div>
          </Secao>
        ))}
        <Secao titulo="Só líderes">
          <Cartao>
            <p className="acesso-fixo">
              <Lock size={15} aria-hidden /> Sem acesso: {TABELAS.filter((t) => t.fixa).map((t) => t.nome).join(", ")}. Só Líder e LT.
            </p>
          </Cartao>
        </Secao>
        </>
      )}
    </Tela>
  );
}
