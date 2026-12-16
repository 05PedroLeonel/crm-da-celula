import { KeyRound } from "lucide-react";
import { useState } from "react";
import { Botao, Campo, Cartao, Tela } from "../ui/comum.tsx";
import { useCelula } from "../ui/contexto.tsx";

export function SouLider() {
  const { m, ir, avisar, quem } = useCelula();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  if (quem.lider)
    return (
      <Tela titulo="Sou líder" voltar={() => ir("/mais")}>
        <Cartao>Você já está como líder neste aparelho.</Cartao>
      </Tela>
    );
  return (
    <Tela titulo="Sou líder" voltar={() => ir("/mais")}>
      <Cartao>
        <p className="dica">
          Líderes e LTs entram com a senha de líder. Ela abre tudo: pessoas, presença, liderança e configurações.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErro("");
            setAbrindo(true);
            const r = await m.entrarComoLider(senha);
            setAbrindo(false);
            if (r === "ok") {
              avisar("Bem-vindo, líder!");
              ir("/inicio");
            } else if (r === "senha") setErro("Senha errada.");
            else setErro("Ainda não chegaram os dados da célula. Espere uns segundos e tente de novo.");
          }}
        >
          <Campo rotulo="Senha de líder" tipo="password" valor={senha} mudar={setSenha} autoComplete="current-password" autoFocus />
          {erro && <p className="erro">{erro}</p>}
          <Botao tipo="primario" submit icone={KeyRound} largo desativado={!senha || abrindo}>
            {abrindo ? "Conferindo…" : "Entrar"}
          </Botao>
        </form>
      </Cartao>
    </Tela>
  );
}
