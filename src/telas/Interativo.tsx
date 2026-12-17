// Reuniões interativas: os projetos para o líder fazer junto com a célula, em cartões 3D.
// No celular, os cartões giram enquanto desliza; no computador, inclinam seguindo o mouse.
import { ArrowUpRight, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { PROJETOS, type Projeto } from "../lib/projetos.ts";

// ------------------------------------------------------------------ artes (três camadas cada: fundo, meio e frente)

interface Arte {
  fundo: ReactNode;
  meio: ReactNode;
  frente: ReactNode;
}

const VB = "0 0 300 420";

function estrelas(lista: Array<[number, number, number]>, cor = "#fff", opacidade = 0.75) {
  return (
    <g fill={cor} opacity={opacidade}>
      {lista.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
}

/** Estrelinha de 4 pontas (brilho). */
function brilho(x: number, y: number, t: number, cor = "#fff") {
  return <path key={`b${x}-${y}`} d={`M${x} ${y - t}Q${x} ${y} ${x + t * 0.32} ${y}Q${x} ${y} ${x} ${y + t}Q${x} ${y} ${x - t * 0.32} ${y}Q${x} ${y} ${x} ${y - t}Z`} fill={cor} />;
}

function pontosDaEstrela(cx: number, cy: number, r1: number, r2: number): string {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? r2 : r1;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return p.join(" ");
}

function arteEtapas(id: string): Arte {
  return {
    fundo: (
      <>
        <defs>
          <linearGradient id={`${id}ceu`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0a1a42" />
            <stop offset="0.2" stopColor="#2c2f7a" />
            <stop offset="0.31" stopColor="#6b3f8f" />
            <stop offset="0.39" stopColor="#e0794a" />
            <stop offset="0.47" stopColor="#ffb648" />
            <stop offset="1" stopColor="#ffcf7d" />
          </linearGradient>
          <radialGradient id={`${id}sol`}>
            <stop offset="0" stopColor="#fff7d6" />
            <stop offset="0.3" stopColor="#ffd98a" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ffb648" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="-60" y="-40" width="420" height="500" fill={`url(#${id}ceu)`} />
        {estrelas([
          [30, 40, 1.3],
          [62, 22, 0.8],
          [95, 58, 1],
          [128, 30, 0.7],
          [172, 16, 1.1],
          [206, 48, 0.8],
          [241, 26, 1.3],
          [272, 60, 0.9],
          [48, 84, 0.7],
          [258, 92, 0.7],
        ])}
        <g fill="#fff4d0" opacity="0.13">
          {[-62, -38, -14, 14, 38, 62].map((g) => (
            <polygon key={g} points="150,150 143,-40 157,-40" transform={`rotate(${g} 150 150)`} />
          ))}
        </g>
        <circle cx="150" cy="150" r="118" fill={`url(#${id}sol)`} />
        <circle cx="150" cy="150" r="27" fill="#fff4cf" />
      </>
    ),
    meio: (
      <>
        <path d="M-60 190 L0 183 L28 167 L60 175 L96 150 L124 159 L150 141 L176 159 L206 145 L240 171 L272 159 L300 173 L360 180 L360 460 L-60 460Z" fill="#3a2f6e" />
        <rect x="148" y="112" width="4" height="30" rx="1" fill="#1c1846" />
        <rect x="140.5" y="120" width="19" height="4" rx="1" fill="#1c1846" />
        <path d="M-60 212 L0 207 C40 193 70 201 100 195 C130 189 150 183 150 183 C150 183 175 189 205 195 C235 201 262 193 300 203 L360 208 L360 460 L-60 460Z" fill="#241f55" />
      </>
    ),
    frente: (
      <>
        <defs>
          <linearGradient id={`${id}cam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe3a3" stopOpacity="0.95" />
            <stop offset="1" stopColor="#ff9a3d" stopOpacity="0.5" />
          </linearGradient>
          <radialGradient id={`${id}pedra`}>
            <stop offset="0" stopColor="#fffbe8" />
            <stop offset="0.55" stopColor="#ffd27a" />
            <stop offset="1" stopColor="#ffb648" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M84 420 C108 360 192 330 170 280 C156 246 136 214 146 185 L154 185 C148 214 168 244 184 278 C208 330 142 362 216 420 Z"
          fill={`url(#${id}cam)`}
        />
        {(
          [
            [150, 192, 5],
            [156, 207, 7],
            [163, 227, 9],
            [169, 253, 11],
            [171, 285, 13.5],
            [160, 323, 16],
          ] as const
        ).map(([x, y, r]) => (
          <circle key={y} cx={x} cy={y} r={r} fill={`url(#${id}pedra)`} />
        ))}
      </>
    ),
  };
}

/** Bambinela da cortina: ondas da direita para a esquerda, de 360 até -60. */
const ondas = Array.from({ length: 14 }, (_, i) => `Q${352 - i * 30 - 7} 34 ${330 - i * 30} 22`).join(" ");

function arteOscar(id: string): Arte {
  const confete: Array<[number, number, number, string]> = [
    [40, 60, 20, "#ffd24a"],
    [72, 118, -30, "#ff5a6a"],
    [96, 40, 50, "#fff"],
    [212, 52, -15, "#ffd24a"],
    [238, 104, 35, "#fff"],
    [262, 70, -45, "#ff5a6a"],
    [58, 170, 10, "#fff"],
    [236, 168, 60, "#ffd24a"],
    [118, 24, -20, "#ffd24a"],
    [186, 26, 25, "#ff5a6a"],
    [30, 128, 70, "#ffd24a"],
    [272, 138, -60, "#fff"],
  ];
  return {
    fundo: (
      <>
        <defs>
          <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1c0408" />
            <stop offset="0.45" stopColor="#4d0b16" />
            <stop offset="1" stopColor="#13030a" />
          </linearGradient>
          <linearGradient id={`${id}cort`} x1="0" y1="0" x2="13" y2="0" gradientUnits="userSpaceOnUse" spreadMethod="reflect">
            <stop offset="0" stopColor="#4a0812" />
            <stop offset="0.6" stopColor="#b3172b" />
            <stop offset="1" stopColor="#d8364a" />
          </linearGradient>
          <linearGradient id={`${id}luz`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff6dc" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="-60" y="-40" width="420" height="500" fill={`url(#${id}bg)`} />
        <polygon points="58,24 80,24 196,222 112,222" fill={`url(#${id}luz)`} />
        <polygon points="242,24 220,24 104,222 188,222" fill={`url(#${id}luz)`} />
        <path d="M-60 -40 H72 V0 C58 120 66 260 40 420 V460 H-60 Z" fill={`url(#${id}cort)`} />
        <path d="M360 -40 H228 V0 C242 120 234 260 260 420 V460 H360 Z" fill={`url(#${id}cort)`} />
        <path d={`M-60 -40 H360 V22 ${ondas}Z`} fill="#8a0f1f" />
        <path d={`M360 22 ${ondas}`} fill="none" stroke="#e8b33a" strokeWidth="1.6" />
      </>
    ),
    meio: (
      <>
        <defs>
          <radialGradient id={`${id}palco`}>
            <stop offset="0" stopColor="#ffd24a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffd24a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="150" cy="222" rx="110" ry="22" fill={`url(#${id}palco)`} />
        {confete.map(([x, y, r, c]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="7" height="3.5" rx="1" fill={c} opacity="0.9" transform={`rotate(${r} ${x + 3.5} ${y + 1.75})`} />
        ))}
      </>
    ),
    frente: (
      <>
        <defs>
          <linearGradient id={`${id}ouro`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3b8" />
            <stop offset="0.45" stopColor="#ffd24a" />
            <stop offset="1" stopColor="#c27f00" />
          </linearGradient>
        </defs>
        <polygon points="130,222 170,222 252,460 48,460" fill="#a8132a" />
        <path d="M130 222 L48 460 M170 222 L252 460" stroke="#e8b33a" strokeWidth="1.5" />
        <polygon points={pontosDaEstrela(150, 104, 36, 15)} fill={`url(#${id}ouro)`} stroke="#8a5a00" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="145" y="137" width="10" height="14" fill="#d99a10" />
        <path d="M117 150 H183 C181 176 167 190 150 192 C133 190 119 176 117 150 Z" fill={`url(#${id}ouro)`} stroke="#8a5a00" strokeWidth="1.2" />
        <rect x="140" y="191" width="20" height="10" fill="#c98a00" />
        <rect x="121" y="200" width="58" height="16" rx="3" fill="#b07a00" />
        <rect x="133" y="204" width="34" height="8" rx="1.5" fill="#3a2205" />
        <path d="M128 156 C130 170 138 180 146 184" stroke="#fff6d0" strokeWidth="2.4" fill="none" opacity="0.7" strokeLinecap="round" />
        {[brilho(103, 78, 9), brilho(198, 70, 7), brilho(208, 128, 8), brilho(94, 132, 6), brilho(150, 52, 6, "#fff3b8")]}
      </>
    ),
  };
}

function arteVisao(id: string): Arte {
  return {
    fundo: (
      <>
        <defs>
          <linearGradient id={`${id}ceu`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#06122b" />
            <stop offset="0.28" stopColor="#0e2a52" />
            <stop offset="0.4" stopColor="#13586f" />
            <stop offset="0.45" stopColor="#3cc7bd" />
            <stop offset="0.52" stopColor="#0d3b4f" />
            <stop offset="1" stopColor="#061726" />
          </linearGradient>
          <radialGradient id={`${id}astro`}>
            <stop offset="0" stopColor="#d9fffa" stopOpacity="0.9" />
            <stop offset="0.35" stopColor="#7fe9de" stopOpacity="0.35" />
            <stop offset="1" stopColor="#7fe9de" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="-60" y="-40" width="420" height="500" fill={`url(#${id}ceu)`} />
        {estrelas([
          [22, 30, 1],
          [48, 64, 0.8],
          [80, 20, 1.2],
          [104, 120, 0.7],
          [214, 22, 0.9],
          [236, 60, 1.3],
          [266, 34, 0.8],
          [282, 96, 1],
          [30, 118, 0.9],
          [200, 128, 0.7],
          [262, 140, 0.7],
          [66, 150, 0.6],
        ])}
        <path d="M236 60 L266 34 L282 96 L262 140" fill="none" stroke="#9ff3ea" strokeWidth="0.7" opacity="0.45" />
        <circle cx="150" cy="86" r="62" fill={`url(#${id}astro)`} />
        <circle cx="150" cy="86" r="46" fill="none" stroke="#9ff3ea" strokeWidth="1.2" opacity="0.55" />
        <circle cx="150" cy="86" r="37" fill="none" stroke="#9ff3ea" strokeWidth="0.8" strokeDasharray="2 4" opacity="0.5" />
        <g stroke="#9ff3ea" strokeWidth="1.4" opacity="0.7">
          <line x1="150" y1="34" x2="150" y2="42" />
          <line x1="150" y1="130" x2="150" y2="138" />
          <line x1="98" y1="86" x2="106" y2="86" />
          <line x1="194" y1="86" x2="202" y2="86" />
        </g>
        <path d="M150 30 L152.5 83.5 L150 142 L147.5 83.5 Z" fill="#e8fffc" opacity="0.85" />
        <path d="M96 86 L147.5 88.5 L204 86 L147.5 83.5 Z" fill="#e8fffc" opacity="0.7" />
        <circle cx="150" cy="86" r="5" fill="#fff" />
      </>
    ),
    meio: (
      <>
        <path d="M-60 206 L0 200 L40 176 L78 192 L120 164 L150 180 L186 158 L226 186 L262 170 L300 190 L360 196 L360 460 L-60 460Z" fill="#0b2a40" />
        <path d="M-60 228 L0 222 C60 206 110 214 150 208 C190 214 240 206 300 220 L360 226 L360 460 L-60 460Z" fill="#082030" />
      </>
    ),
    frente: (
      <>
        <defs>
          <linearGradient id={`${id}estr`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d5a73" />
            <stop offset="1" stopColor="#0b2536" />
          </linearGradient>
        </defs>
        <polygon points="147,200 153,200 282,460 18,460" fill={`url(#${id}estr)`} />
        <path d="M147 200 L18 460 M153 200 L282 460" stroke="#5fe0d3" strokeWidth="1.4" opacity="0.55" />
        <g fill="#ffd27a">
          <polygon points="149.6,206 150.4,206 150.8,213 149.2,213" />
          <polygon points="149.1,222 150.9,222 151.5,234 148.5,234" />
          <polygon points="148.3,248 151.7,248 152.6,266 147.4,266" />
          <polygon points="147.2,284 152.8,284 154.2,310 145.8,310" />
          <polygon points="145.6,334 154.4,334 156.4,370 143.6,370" />
          <polygon points="143.4,398 156.6,398 158,420 142,420" />
        </g>
        <circle cx="150" cy="199" r="3" fill="#d9fffa" />
      </>
    ),
  };
}

const ARTES: Record<string, (id: string) => Arte> = { etapas: arteEtapas, oscar: arteOscar, visao: arteVisao };

/** Arte para um projeto novo que ainda não tem desenho próprio. */
function arteGenerica(id: string, cor: string): Arte {
  return {
    fundo: (
      <>
        <defs>
          <radialGradient id={`${id}g`} cx="0.5" cy="0.3">
            <stop offset="0" stopColor={cor} stopOpacity="0.55" />
            <stop offset="1" stopColor="#0b1230" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect x="-60" y="-40" width="420" height="500" fill={`url(#${id}g)`} />
      </>
    ),
    meio: <circle cx="150" cy="120" r="60" fill="none" stroke={cor} strokeWidth="2" opacity="0.6" />,
    frente: brilho(150, 120, 30, cor),
  };
}

// ------------------------------------------------------------------ cartão

function Poster({ p, ativo }: { p: Projeto; ativo: boolean }) {
  const id = useId().replace(/:/g, "");
  const arte = (ARTES[p.id] ?? ((x: string) => arteGenerica(x, p.cor)))(id);
  const inclinar = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--tx", (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    e.currentTarget.style.setProperty("--ty", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };
  const soltar = (e: PointerEvent<HTMLAnchorElement>) => {
    e.currentTarget.style.setProperty("--tx", "0");
    e.currentTarget.style.setProperty("--ty", "0");
  };
  return (
    <a
      className={`poster${ativo ? " poster-ativo" : ""}`}
      href={p.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{ "--cor": p.cor } as CSSProperties}
      aria-label={`${p.titulo}: ${p.resumo} Abre o projeto em outra aba.`}
      onPointerMove={inclinar}
      onPointerLeave={soltar}
    >
      <span className="poster-giro">
        <span className="poster-corpo">
          <svg className="poster-camada camada-fundo" viewBox={VB} preserveAspectRatio="xMidYMid slice" aria-hidden>
            {arte.fundo}
          </svg>
          <svg className="poster-camada camada-meio" viewBox={VB} preserveAspectRatio="xMidYMid slice" aria-hidden>
            {arte.meio}
          </svg>
          <svg className="poster-camada camada-frente" viewBox={VB} preserveAspectRatio="xMidYMid slice" aria-hidden>
            {arte.frente}
          </svg>
          <span className="poster-sombra" aria-hidden />
          <span className="poster-lingueta" aria-hidden />
          <span className="poster-categoria">{p.categoria}</span>
          <span className="poster-texto">
            <strong className="poster-titulo">{p.titulo}</strong>
            <span className="poster-chamada">{p.chamada}</span>
            <span className="poster-resumo">{p.resumo}</span>
            <span className="poster-rodape">
              <span className="poster-tags">
                {p.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </span>
              <span className="poster-abrir" aria-hidden>
                <ArrowUpRight size={18} strokeWidth={2.4} />
              </span>
            </span>
          </span>
          <span className="poster-brilho" aria-hidden />
        </span>
      </span>
    </a>
  );
}

function PosterEmBreve({ ativo }: { ativo: boolean }) {
  return (
    <div className={`poster poster-breve${ativo ? " poster-ativo" : ""}`}>
      <span className="poster-giro">
        <span className="poster-corpo">
          <span className="breve-mais" aria-hidden>
            <Plus size={30} strokeWidth={2} />
          </span>
          <strong className="poster-titulo">Novos projetos</strong>
          <span className="breve-texto">Os próximos projetos para fazer com a célula vão aparecer aqui.</span>
        </span>
      </span>
    </div>
  );
}

// ------------------------------------------------------------------ tela

export function Interativo() {
  const trilho = useRef<HTMLDivElement>(null);
  const [ativo, setAtivo] = useState(0);
  const total = PROJETOS.length + 1;

  // Cada cartão sabe a que distância está do centro (--d): é isso que gira e mexe as camadas.
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    let quadro = 0;
    const atualizar = () => {
      quadro = 0;
      const centro = el.scrollLeft + el.clientWidth / 2;
      let melhor = 0;
      let menor = Infinity;
      el.querySelectorAll<HTMLElement>(".poster").forEach((c, i) => {
        const d = Math.max(-1.6, Math.min(1.6, (c.offsetLeft + c.offsetWidth / 2 - centro) / c.offsetWidth));
        c.style.setProperty("--d", d.toFixed(3));
        c.style.setProperty("--ad", Math.abs(d).toFixed(3));
        if (Math.abs(d) < menor) {
          menor = Math.abs(d);
          melhor = i;
        }
      });
      setAtivo(melhor);
    };
    const agendar = () => {
      if (!quadro) quadro = requestAnimationFrame(atualizar);
    };
    atualizar();
    el.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    return () => {
      el.removeEventListener("scroll", agendar);
      window.removeEventListener("resize", agendar);
      cancelAnimationFrame(quadro);
    };
  }, []);

  const irPara = (i: number) => {
    const el = trilho.current;
    const c = el?.querySelectorAll<HTMLElement>(".poster")[Math.max(0, Math.min(total - 1, i))];
    if (el && c) el.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - el.clientWidth / 2, behavior: "smooth" });
  };

  return (
    <main className="tela interativo">
      <header className="int-topo">
        <span className="int-selo">Para os líderes</span>
        <h1>Reuniões interativas</h1>
        <p>Projetos para fazer junto com a célula. O líder conduz e cada um participa pelo próprio celular.</p>
      </header>

      <section className="int-secao" aria-label="Projetos">
        <div className="int-secao-topo">
          <h2>Projetos da célula</h2>
          <div className="int-setas">
            <button type="button" onClick={() => irPara(ativo - 1)} disabled={ativo === 0} aria-label="Projeto anterior">
              <ChevronLeft size={20} aria-hidden />
            </button>
            <button type="button" onClick={() => irPara(ativo + 1)} disabled={ativo === total - 1} aria-label="Próximo projeto">
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
        </div>
        <div className="int-trilho" ref={trilho}>
          {PROJETOS.map((p, i) => (
            <Poster key={p.id} p={p} ativo={ativo === i} />
          ))}
          <PosterEmBreve ativo={ativo === PROJETOS.length} />
        </div>
        <div className="int-pontos" role="tablist" aria-label="Escolher projeto">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={ativo === i}
              aria-label={i < PROJETOS.length ? PROJETOS[i].titulo : "Novos projetos"}
              className={ativo === i ? "int-ponto int-ponto-ativo" : "int-ponto"}
              onClick={() => irPara(i)}
            />
          ))}
        </div>
      </section>

      <section className="int-como" aria-label="Como usar">
        <h2>Como levar para a sua célula</h2>
        <ol>
          <li>
            <strong>Escolha o projeto</strong>
            <span>Toque no cartão: ele abre o site do projeto.</span>
          </li>
          <li>
            <strong>Entre como líder</strong>
            <span>Use a sala da sua célula ou crie uma nova lá dentro.</span>
          </li>
          <li>
            <strong>Mostre o QR Code</strong>
            <span>Cada um entra pelo próprio celular e participa ao vivo.</span>
          </li>
        </ol>
      </section>
    </main>
  );
}
