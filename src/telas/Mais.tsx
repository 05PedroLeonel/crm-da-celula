import { ChevronRight, Crown, HeartHandshake, KeyRound, Link, ListChecks, LogOut, Settings, Users } from "lucide-react";
import { nomeCargo } from "../lib/modelo.ts";
import { Botao, Cartao, Iniciais, Secao, Tela } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

export function Mais() {
  const { m, quem, ir } = useCelula();
  const acao = useAcao();
  const itens = [
    { rota: "/pessoas", nome: "Pessoas", icone: Users, mostrar: true },
    { rota: "/convites", nome: "Links pessoais", icone: Link, mostrar: quem.lider },
    { rota: "/funcoes", nome: "Funções", icone: ListChecks, mostrar: true },
    { rota: "/discipulado", nome: "Discipulado", icone: HeartHandshake, mostrar: true },
    { rota: "/lideranca", nome: "Liderança", icone: Crown, mostrar: quem.lider },
    { rota: "/config", nome: "Configurações", icone: Settings, mostrar: quem.lider },
    { rota: "/lider", nome: "Sou líder", icone: KeyRound, mostrar: !quem.lider },
  ].filter((i) => i.mostrar);
  return (
    <Tela titulo="Mais">
      {quem.pessoa && (
        <Cartao>
          <div className="linha-icone">
            <Iniciais nome={quem.pessoa.nome} grande />
            <div>
              <strong>{quem.pessoa.nome}</strong>
              <div className="dica">{nomeCargo(quem.pessoa.cargo)}</div>
            </div>
          </div>
        </Cartao>
      )}
      <nav className="menu">
        {itens.map((i) => (
          <button key={i.rota} type="button" className="menu-item" onClick={() => ir(i.rota)}>
            <i.icone size={20} aria-hidden />
            <span>{i.nome}</span>
            <ChevronRight size={18} aria-hidden className="menu-seta" />
          </button>
        ))}
      </nav>
      <Secao titulo="Este aparelho">
        <div className="botoes">
          {quem.lider && (
            <Botao
              icone={LogOut}
              onClick={() => confirm("Sair do modo líder neste aparelho? Para voltar, use a senha de líder.") && acao(() => m.sairDoModoLider(), "Você saiu do modo líder")}
            >
              Sair do modo líder
            </Botao>
          )}
          {m.eu && (
            <Botao
              tipo="fantasma"
              icone={LogOut}
              onClick={() =>
                confirm("Desligar este aparelho da sua pessoa? Para voltar, abra de novo o seu link.") && acao(() => m.definirPessoa(null), "Pronto")
              }
            >
              {quem.pessoa ? `Não sou ${quem.pessoa.nome.split(" ")[0]}` : "Desligar meu link"}
            </Botao>
          )}
        </div>
      </Secao>
      <p className="dica centro rodape-tela">
        Sem servidor e sem custo: os dados viajam criptografados entre os celulares da célula.
      </p>
    </Tela>
  );
}
