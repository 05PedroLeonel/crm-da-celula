import { CircleCheck, Circle, GraduationCap, Pencil, Play, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { aulasAssistidas, favoritar, favoritas, marcarAssistida, novoId, salvarAula, salvarCurso, salvarPalavra } from "../lib/acoes.ts";
import { dataLonga, dataValida, hojeISO, type Aula, type Curso, type Palavra } from "../lib/modelo.ts";
import { Botao, Campo, Cartao, Folha, Secao, SemAcesso, semAcesso, Seletor, Tela, Trancado, Vazio } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

/** Só links https (YouTube, Drive, Spotify...): nada de "javascript:". */
const linkSeguro = (l: string) => (/^https:\/\/[^\s]+$/i.test(l.trim()) ? l.trim() : null);

function Assistir({ link }: { link: string }) {
  const seguro = linkSeguro(link);
  if (!seguro) return null;
  return (
    <a className="botao botao-secundario botao-pequeno" href={seguro} target="_blank" rel="noopener noreferrer">
      <Play size={16} aria-hidden />
      <span>Assistir</span>
    </a>
  );
}

export function Biblioteca() {
  const { quem } = useCelula();
  const [aba, setAba] = useState<"palavras" | "cursos">("palavras");
  if (!quem.pode("palavras", "ler") && !quem.pode("cursos", "ler"))
    return (
      <Tela titulo="Palavras">
        <SemAcesso tabela="palavras" />
      </Tela>
    );
  return (
    <Tela titulo={aba === "palavras" ? "Palavras" : "Cursos"}>
      <div className="segmentos" role="tablist">
        <button type="button" role="tab" aria-selected={aba === "palavras"} className={aba === "palavras" ? "seg-ativo" : ""} onClick={() => setAba("palavras")}>
          Palavras
        </button>
        <button type="button" role="tab" aria-selected={aba === "cursos"} className={aba === "cursos" ? "seg-ativo" : ""} onClick={() => setAba("cursos")}>
          Cursos
        </button>
      </div>
      {aba === "palavras" ? (
        quem.pode("palavras", "ler") ? <Palavras /> : <SemAcesso tabela="palavras" />
      ) : quem.pode("cursos", "ler") ? (
        <Cursos />
      ) : (
        <SemAcesso tabela="cursos" />
      )}
    </Tela>
  );
}

function Palavras() {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const [editando, setEditando] = useState<{ id: string; p: Palavra; criador: string | null } | null>(null);
  const favs = favoritas(m);
  return (
    <>
      <Secao
        titulo="Palavras da célula"
        dica="Grave no YouTube como “não listado” e cole o link aqui. Fica de graça e quem faltou assiste depois."
        acao={
          quem.pode("palavras", "criar") && (
            <Botao
              pequeno
              tipo="primario"
              icone={Plus}
              onClick={() => setEditando({ id: novoId(), p: { titulo: "", data: hojeISO(), quem: "", link: "", resumo: "" }, criador: quem.eu })}
            >
              Palavra
            </Botao>
          )
        }
      >
        {v.palavras.length ? (
          <div className="lista">
            {v.palavras.map((p) => (
              <Cartao key={p.id}>
                <div className="linha-item">
                  <div>
                    <strong>{p.titulo}</strong>
                    <div className="dica">
                      {dataLonga(p.data)}
                      {p.quem ? ` · ${p.quem}` : ""}
                    </div>
                  </div>
                  <div className="botoes-mini">
                    {p.link && <Assistir link={p.link} />}
                    {quem.eu && (
                      <button
                        type="button"
                        className={`estrela${favs.has(p.id) ? " estrela-on" : ""}`}
                        aria-pressed={favs.has(p.id)}
                        aria-label={favs.has(p.id) ? "Tirar das favoritas" : "Guardar nas favoritas"}
                        title={favs.has(p.id) ? "Tirar das favoritas" : "Guardar nas favoritas"}
                        onClick={() => acao(() => favoritar(m, p.id, !favs.has(p.id)), favs.has(p.id) ? undefined : "Guardada no seu perfil")}
                      >
                        <Star size={20} aria-hidden />
                      </button>
                    )}
                    {quem.pode("palavras", "editar", { autor: p.criador }) || quem.pode("palavras", "remover", { autor: p.criador }) ? (
                      <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar" onClick={() => setEditando({ id: p.id, p, criador: p.criador })} />
                    ) : (
                      <Trancado texto={semAcesso("palavras", "editar")} />
                    )}
                  </div>
                </div>
                {p.resumo && <p className="texto-quebra resumo">{p.resumo}</p>}
              </Cartao>
            ))}
          </div>
        ) : (
          <Vazio>Nenhuma palavra salva ainda.</Vazio>
        )}
      </Secao>
      {editando && (
        <EditarPalavra
          id={editando.id}
          inicial={editando.p}
          existe={v.palavras.some((p) => p.id === editando.id)}
          podeEditar={quem.pode("palavras", v.palavras.some((p) => p.id === editando.id) ? "editar" : "criar", { autor: editando.criador })}
          podeApagar={quem.pode("palavras", "remover", { autor: editando.criador })}
          fechar={() => setEditando(null)}
        />
      )}
    </>
  );
}

type Permite = { podeEditar: boolean; podeApagar: boolean };

function AvisoSoApagar({ podeEditar, tabela }: { podeEditar: boolean; tabela: "palavras" | "cursos" }) {
  if (podeEditar) return null;
  return (
    <p className="dica">
      <Trancado texto={semAcesso(tabela, "editar")} /> Você pode apagar, mas não tem acesso para editar.
    </p>
  );
}

function EditarPalavra({ id, inicial, existe, fechar, podeEditar, podeApagar }: { id: string; inicial: Palavra; existe: boolean; fechar: () => void } & Permite) {
  const { m } = useCelula();
  const acao = useAcao();
  const [p, setP] = useState(inicial);
  const linkOk = !p.link.trim() || !!linkSeguro(p.link);
  const valido = p.titulo.trim() && dataValida(p.data) && linkOk;
  return (
    <Folha
      titulo={existe ? "Editar palavra" : "Nova palavra"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {existe && podeApagar && (
            <Botao tipo="perigo" icone={Trash2} onClick={() => confirm("Apagar esta palavra?") && acao(() => (salvarPalavra(m, id, null), fechar()), "Apagada")}>
              Apagar
            </Botao>
          )}
          <Botao tipo="primario" desativado={!valido || !podeEditar} onClick={() => acao(() => (salvarPalavra(m, id, { ...p, titulo: p.titulo.trim(), link: p.link.trim() }), fechar()), "Salvo")}>
            Salvar
          </Botao>
        </div>
      }
    >
      <AvisoSoApagar podeEditar={podeEditar} tabela="palavras" />
      <Campo rotulo="Título" valor={p.titulo} mudar={(x) => setP({ ...p, titulo: x })} placeholder="Ex.: O bom samaritano" autoFocus />
      <div className="duas-colunas">
        <Campo rotulo="Data" tipo="date" valor={p.data} mudar={(x) => setP({ ...p, data: x })} />
        <Campo rotulo="Quem ministrou" valor={p.quem} mudar={(x) => setP({ ...p, quem: x })} />
      </div>
      <Campo rotulo="Link do vídeo ou áudio" valor={p.link} mudar={(x) => setP({ ...p, link: x })} placeholder="https://youtu.be/…" inputMode="url" dica={linkOk ? undefined : "O link precisa começar com https://"} max={500} />
      <Campo rotulo="Resumo" valor={p.resumo} mudar={(x) => setP({ ...p, resumo: x })} multilinha linhas={5} placeholder="Os pontos principais, versículos…" />
    </Folha>
  );
}

function Cursos() {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const [curso, setCurso] = useState<{ id: string; c: Curso; criador: string | null } | null>(null);
  const [aula, setAula] = useState<{ id: string; a: Aula; criador: string | null } | null>(null);
  const mexe = (criador: string | null) => quem.pode("cursos", "editar", { autor: criador }) || quem.pode("cursos", "remover", { autor: criador });
  const vistas = aulasAssistidas(m);
  return (
    <>
      <Secao
        titulo="Cursos"
        acao={
          quem.pode("cursos", "criar") && (
            <Botao pequeno tipo="primario" icone={Plus} onClick={() => setCurso({ id: novoId(), c: { titulo: "", descricao: "", ordem: v.cursos.length }, criador: quem.eu })}>
              Curso
            </Botao>
          )
        }
      >
        {v.cursos.length ? (
          <div className="lista">
            {v.cursos.map((c) => {
              const aulas = v.aulas.filter((a) => a.curso === c.id);
              const feitas = aulas.filter((a) => vistas.has(a.id)).length;
              return (
                <Cartao key={c.id}>
                  <div className="linha-item">
                    <div className="linha-icone">
                      <GraduationCap size={20} aria-hidden />
                      <div>
                        <strong>{c.titulo}</strong>
                        <div className="dica">
                          {aulas.length} {aulas.length === 1 ? "aula" : "aulas"}
                          {quem.eu && aulas.length ? ` · você viu ${feitas}` : ""}
                        </div>
                      </div>
                    </div>
                    {mexe(c.criador) ? (
                      <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar curso" onClick={() => setCurso({ id: c.id, c, criador: c.criador })} />
                    ) : (
                      <Trancado texto={semAcesso("cursos", "editar")} />
                    )}
                  </div>
                  {c.descricao && <p className="texto-quebra resumo">{c.descricao}</p>}
                  {aulas.length > 0 && (
                    <ol className="aulas">
                      {aulas.map((a) => {
                        const vi = vistas.has(a.id);
                        return (
                          <li key={a.id} className="aula">
                            {quem.eu ? (
                              <button type="button" className="marcar" aria-pressed={vi} title={vi ? "Assistida" : "Marcar como assistida"} onClick={() => acao(() => marcarAssistida(m, a.id, !vi))}>
                                {vi ? <CircleCheck size={20} aria-hidden /> : <Circle size={20} aria-hidden />}
                              </button>
                            ) : null}
                            <div className="aula-corpo">
                              <span>{a.titulo}</span>
                              {a.resumo && <span className="dica">{a.resumo}</span>}
                            </div>
                            <div className="botoes-mini">
                              {a.link && <Assistir link={a.link} />}
                              {mexe(a.criador) && (
                                <Botao pequeno tipo="fantasma" icone={Pencil} titulo="Editar aula" onClick={() => setAula({ id: a.id, a, criador: a.criador })} />
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  {quem.pode("cursos", "criar") && (
                    <Botao
                      pequeno
                      tipo="fantasma"
                      icone={Plus}
                      onClick={() => setAula({ id: novoId(), a: { curso: c.id, titulo: "", link: "", resumo: "", ordem: aulas.length }, criador: quem.eu })}
                    >
                      Aula
                    </Botao>
                  )}
                </Cartao>
              );
            })}
          </div>
        ) : (
          <Vazio>Nenhum curso ainda.</Vazio>
        )}
      </Secao>
      {curso && (
        <EditarCurso
          id={curso.id}
          inicial={curso.c}
          existe={v.cursos.some((c) => c.id === curso.id)}
          podeEditar={quem.pode("cursos", v.cursos.some((c) => c.id === curso.id) ? "editar" : "criar", { autor: curso.criador })}
          podeApagar={quem.pode("cursos", "remover", { autor: curso.criador })}
          fechar={() => setCurso(null)}
        />
      )}
      {aula && (
        <EditarAula
          id={aula.id}
          inicial={aula.a}
          existe={v.aulas.some((a) => a.id === aula.id)}
          podeEditar={quem.pode("cursos", v.aulas.some((a) => a.id === aula.id) ? "editar" : "criar", { autor: aula.criador })}
          podeApagar={quem.pode("cursos", "remover", { autor: aula.criador })}
          fechar={() => setAula(null)}
        />
      )}
    </>
  );
}

function EditarCurso({ id, inicial, existe, fechar, podeEditar, podeApagar }: { id: string; inicial: Curso; existe: boolean; fechar: () => void } & Permite) {
  const { m } = useCelula();
  const acao = useAcao();
  const [c, setC] = useState(inicial);
  return (
    <Folha
      titulo={existe ? "Editar curso" : "Novo curso"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {existe && podeApagar && (
            <Botao tipo="perigo" icone={Trash2} onClick={() => confirm("Apagar este curso?") && acao(() => (salvarCurso(m, id, null), fechar()), "Apagado")}>
              Apagar
            </Botao>
          )}
          <Botao tipo="primario" desativado={!c.titulo.trim() || !podeEditar} onClick={() => acao(() => (salvarCurso(m, id, { ...c, titulo: c.titulo.trim() }), fechar()), "Salvo")}>
            Salvar
          </Botao>
        </div>
      }
    >
      <AvisoSoApagar podeEditar={podeEditar} tabela="cursos" />
      <Campo rotulo="Nome do curso" valor={c.titulo} mudar={(x) => setC({ ...c, titulo: x })} autoFocus placeholder="Ex.: Fundamentos da fé" />
      <Campo rotulo="Sobre o curso" valor={c.descricao} mudar={(x) => setC({ ...c, descricao: x })} multilinha />
    </Folha>
  );
}

function EditarAula({ id, inicial, existe, fechar, podeEditar, podeApagar }: { id: string; inicial: Aula; existe: boolean; fechar: () => void } & Permite) {
  const { m, v } = useCelula();
  const acao = useAcao();
  const [a, setA] = useState(inicial);
  const linkOk = !a.link.trim() || !!linkSeguro(a.link);
  return (
    <Folha
      titulo={existe ? "Editar aula" : "Nova aula"}
      fechar={fechar}
      rodape={
        <div className="botoes">
          {existe && podeApagar && (
            <Botao tipo="perigo" icone={Trash2} onClick={() => confirm("Apagar esta aula?") && acao(() => (salvarAula(m, id, null), fechar()), "Apagada")}>
              Apagar
            </Botao>
          )}
          <Botao tipo="primario" desativado={!a.titulo.trim() || !linkOk || !podeEditar} onClick={() => acao(() => (salvarAula(m, id, { ...a, titulo: a.titulo.trim(), link: a.link.trim() }), fechar()), "Salvo")}>
            Salvar
          </Botao>
        </div>
      }
    >
      <AvisoSoApagar podeEditar={podeEditar} tabela="cursos" />
      <Seletor rotulo="Curso" valor={a.curso} mudar={(x) => setA({ ...a, curso: x })} opcoes={v.cursos.map((c) => ({ valor: c.id, nome: c.titulo }))} />
      <Campo rotulo="Título da aula" valor={a.titulo} mudar={(x) => setA({ ...a, titulo: x })} autoFocus />
      <Campo rotulo="Link do vídeo" valor={a.link} mudar={(x) => setA({ ...a, link: x })} placeholder="https://youtu.be/…" inputMode="url" dica={linkOk ? undefined : "O link precisa começar com https://"} max={500} />
      <Campo rotulo="Resumo" valor={a.resumo} mudar={(x) => setA({ ...a, resumo: x })} multilinha />
      <Campo rotulo="Ordem" tipo="number" valor={String(a.ordem)} mudar={(x) => setA({ ...a, ordem: Number(x) || 0 })} inputMode="numeric" />
    </Folha>
  );
}
