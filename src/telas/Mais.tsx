import { BookOpen, ChevronLeft, ChevronRight, Crown, HeartHandshake, IdCard, KeyRound, Link, ListChecks, LogOut, QrCode, Settings, ShieldCheck, Sprout, UserRound, Users } from "lucide-react";
import { esquecerCelula } from "../lib/acesso.ts";
import { nomeCargo } from "../lib/modelo.ts";
import { Avatar, Botao, Cartao, Secao, Tela } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";
import { FotoDaCelula } from "./FotoDaCelula.tsx";

export function Mais({ sair }: { sair: () => void }) {
  const { m, v, quem, ir } = useCelula();
  const acao = useAcao();
  const itens = [
    { rota: "/perfil", nome: "Meu perfil", icone: UserRound, mostrar: true },
    { rota: "/multiplicacao", nome: "Multiplicação", icone: Sprout, mostrar: quem.pode("multiplicacao", "ler") },
    { rota: "/palavras", nome: "Palavras e cursos", icone: BookOpen, mostrar: quem.pode("multiplicacao", "ler") },
    { rota: "/pessoas", nome: "Pessoas", icone: Users, mostrar: true },
    { rota: "/funcoes", nome: "Funções", icone: ListChecks, mostrar: true },
    { rota: "/discipulado", nome: "Discipulado", icone: HeartHandshake, mostrar: true },
    { rota: "/cadastros", nome: "QR Code e cadastros", icone: QrCode, mostrar: quem.lider },
    { rota: "/cadastro", nome: "Meu cadastro", icone: IdCard, mostrar: !quem.lider },
    { rota: "/convites", nome: "Links pessoais", icone: Link, mostrar: quem.lider },
    { rota: "/lideranca", nome: "Liderança", icone: Crown, mostrar: quem.lider },
    { rota: "/acessos", nome: "Painel de acesso", icone: ShieldCheck, mostrar: quem.lider },
    { rota: "/config", nome: "Configurações e senhas", icone: Settings, mostrar: quem.lider },
    { rota: "/lider", nome: "Sou líder", icone: KeyRound, mostrar: !quem.lider },
  ].filter((i) => i.mostrar);
  return (
    <Tela titulo="Mais">
      <Cartao className="mais-celula">
        <div className="linha-icone">
          <FotoDaCelula tamanho={52} />
          <div>
            <strong>{v.nome}</strong>
            <div className="dica">
              {[...v.pessoas.values()].filter((p) => p.ativo).length} pessoas{quem.lider ? (v.foto ? " · toque na foto para trocar" : " · toque para pôr uma foto") : ""}
            </div>
          </div>
        </div>
      </Cartao>
      {quem.pessoa && quem.eu && (
        <Cartao onClick={() => ir("/perfil")}>
          <div className="linha-icone">
            <Avatar nome={quem.pessoa.nome} foto={v.perfis.get(quem.eu)?.foto} grande />
            <div>
              <strong>{quem.pessoa.nome}</strong>
              <div className="dica">
                {nomeCargo(quem.pessoa.cargo)} · {v.nome}
              </div>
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
          <Botao icone={ChevronLeft} onClick={sair}>
            Página inicial
          </Botao>
          {quem.lider && (
            <Botao
              tipo="fantasma"
              icone={LogOut}
              onClick={() => confirm("Sair do modo líder neste aparelho?") && acao(() => m.sairDoModoLider(), "Você saiu do modo líder")}
            >
              Sair do modo líder
            </Botao>
          )}
          <Botao
            tipo="fantasma"
            icone={LogOut}
            onClick={() => {
              if (!confirm("Sair desta célula neste aparelho? Para voltar, entre de novo com o nome e a senha.")) return;
              esquecerCelula(m.celula.id);
              sair();
            }}
          >
            Sair desta célula
          </Botao>
        </div>
      </Secao>
      <p className="dica centro rodape-tela">Sem servidor e sem custo: os dados viajam criptografados entre os celulares da célula.</p>
    </Tela>
  );
}
