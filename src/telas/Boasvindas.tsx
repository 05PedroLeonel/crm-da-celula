import { Link } from "lucide-react";
import { useState } from "react";
import { tokenDoEndereco } from "../lib/celula.ts";
import { Botao, Campo } from "../ui/comum.tsx";

export function Boasvindas({ erro }: { erro?: string }) {
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState(erro ?? "");
  const abrir = () => {
    const i = link.indexOf("#");
    const hash = i >= 0 ? link.slice(i) : "";
    if (!tokenDoEndereco(hash)) {
      setMsg("Esse não parece o link da célula. Copie o link inteiro que chegou no WhatsApp.");
      return;
    }
    location.hash = hash.slice(1);
    location.reload();
  };
  return (
    <main className="boasvindas">
      <div className="marca-grande">CRM da Célula</div>
      <p className="boasvindas-texto">
        Aqui a célula se organiza: as funções da semana, a agenda, as palavras e os cursos.
      </p>
      <div className="cartao">
        <h2>Como entrar</h2>
        <p className="dica">
          Abra pelo link que o líder te mandou no WhatsApp. Ele é só seu e já entra com o seu nome. Se o link não
          abriu direto, cole ele aqui:
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            abrir();
          }}
        >
          <Campo rotulo="Link da célula" valor={link} mudar={setLink} placeholder="https://…#c=…" inputMode="url" />
          {msg && <p className="erro">{msg}</p>}
          <Botao tipo="primario" icone={Link} submit largo>
            Abrir
          </Botao>
        </form>
      </div>
      <p className="dica centro">Líder: abra o link da célula e toque em “Sou líder” no menu Mais.</p>
    </main>
  );
}
