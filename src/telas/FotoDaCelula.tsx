// Foto da célula: os líderes trocam tocando nela (no início, em Mais e nas configurações).
import { Camera } from "lucide-react";
import { useRef } from "react";
import { reduzirFoto, salvarConfig } from "../lib/acoes.ts";
import { FotoCelula } from "../ui/comum.tsx";
import { useAcao, useCelula } from "../ui/contexto.tsx";

export function FotoDaCelula({ tamanho = 56, editavel = true }: { tamanho?: number; editavel?: boolean }) {
  const { m, v, quem } = useCelula();
  const acao = useAcao();
  const ref = useRef<HTMLInputElement>(null);
  if (!quem.lider || !editavel) return <FotoCelula foto={v.foto} nome={v.nome} tamanho={tamanho} />;
  return (
    <>
      <button
        type="button"
        className="foto-celula-botao"
        onClick={() => ref.current?.click()}
        aria-label={v.foto ? "Trocar a foto da célula" : "Pôr uma foto da célula"}
        title={v.foto ? "Trocar a foto da célula" : "Pôr uma foto da célula"}
      >
        <FotoCelula foto={v.foto} nome={v.nome} tamanho={tamanho} />
        <span className="perfil-camera foto-celula-camera">
          <Camera size={Math.max(12, Math.round(tamanho / 5.5))} aria-hidden />
        </span>
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) await acao(async () => salvarConfig(m, { foto: await reduzirFoto(f, 320, 36_000) }), "Foto da célula trocada");
        }}
      />
    </>
  );
}
