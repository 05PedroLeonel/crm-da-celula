// Contexto do site: o motor da célula, a visão (pessoas, funções, semanas...) e quem é este aparelho.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { quemSou, visaoDe, type Quem } from "../lib/acoes.ts";
import type { Visao } from "../lib/modelo.ts";
import type { Motor } from "../lib/motor.ts";

export interface Aviso {
  id: number;
  texto: string;
  tipo: "ok" | "erro";
}

interface Ctx {
  m: Motor;
  ir: (rota: string) => void;
  avisar: (texto: string, tipo?: "ok" | "erro") => void;
}

const Contexto = createContext<Ctx | null>(null);

export function ProvedorCelula({ m, ir, children }: { m: Motor; ir: (rota: string) => void; children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, tipo: "ok" | "erro" = "ok") => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === "erro" ? 6_000 : 3_000);
  }, []);
  useEffect(() => m.aoEvento((e) => (e.tipo === "erro" ? avisar(e.mensagem, "erro") : undefined)), [m, avisar]);
  const valor = useMemo(() => ({ m, ir, avisar }), [m, ir, avisar]);
  return (
    <Contexto.Provider value={valor}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`}>
            {a.texto}
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}

/** Motor + visão + quem sou, redesenhando quando qualquer documento muda. */
export function useCelula(): Ctx & { v: Visao; quem: Quem } {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useCelula fora do provedor");
  const { m } = ctx;
  useSyncExternalStore(m.assinar, () => m.versao);
  const v = visaoDe(m);
  const quem = quemSou(m, v);
  return { ...ctx, v, quem };
}

/** Roda uma ação e mostra o erro (sem permissão, sem convite...) como aviso. */
export function useAcao() {
  const { avisar } = useContext(Contexto) as Ctx;
  return useCallback(
    async (f: () => unknown | Promise<unknown>, ok?: string): Promise<boolean> => {
      try {
        await f();
        if (ok) avisar(ok);
        return true;
      } catch (e) {
        avisar(e instanceof Error ? e.message : "Não deu certo. Tente de novo.", "erro");
        return false;
      }
    },
    [avisar],
  );
}
