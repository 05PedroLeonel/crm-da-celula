// Reuniões interativas: os projetos para o líder fazer junto com a célula, no jeito de um app de filmes
// (cartaz em destaque no topo e fileiras que deslizam para o lado), com as cores da Gestão (azul-marinho
// e amarelo). Tocar num cartaz abre os detalhes; o botão Abrir leva ao site do projeto.
import { Info, KeyRound, MousePointerClick, Play, Plus, QrCode, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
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

// ------------------------------------------------------------------ arte de um projeto (as três camadas num desenho só)

/** Recortes da arte (em pé, 300×420) para os cartazes deitados: a parte de cima, onde ficam a cruz, o troféu e a bússola. */
const DEITADO: [number, number] = [35, 169];
const CAPA: [number, number] = [30, 188];

function ArteProjeto({ p, className, recorte }: { p: Projeto; className?: string; recorte?: [number, number] }) {
  const id = useId().replace(/:/g, "");
  const arte = (ARTES[p.id] ?? ((x: string) => arteGenerica(x, p.cor)))(id);
  return (
    <svg className={className} viewBox={recorte ? `0 ${recorte[0]} 300 ${recorte[1]}` : VB} preserveAspectRatio="xMidYMid slice" aria-hidden>
      {arte.fundo}
      {arte.meio}
      {arte.frente}
    </svg>
  );
}

const reduzMovimento = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ------------------------------------------------------------------ destaque (o cartaz grande do topo)

function Destaque({ projetos, abrir }: { projetos: Projeto[]; abrir: (p: Projeto) => void }) {
  const [i, setI] = useState(0);
  const [pausado, setPausado] = useState(false);
  const inicio = useRef<number | null>(null);
  const total = projetos.length;

  // passa sozinho a cada 7 segundos, até a pessoa mexer
  useEffect(() => {
    if (pausado || total < 2 || reduzMovimento()) return;
    const t = setInterval(() => setI((x) => (x + 1) % total), 7_000);
    return () => clearInterval(t);
  }, [pausado, total]);

  const irPara = (k: number) => {
    setPausado(true);
    setI(((k % total) + total) % total);
  };
  const soltar = (x: number) => {
    if (inicio.current === null) return;
    const dx = x - inicio.current;
    inicio.current = null;
    if (Math.abs(dx) > 45) irPara(i + (dx < 0 ? 1 : -1));
  };
  const p = projetos[i];
  return (
    <section className="nf-destaque" aria-label="Em destaque" aria-roledescription="carrossel">
      <div
        className="nf-destaque-cartao"
        style={{ "--cor": p.cor } as CSSProperties}
        onPointerDown={(e) => (inicio.current = e.clientX)}
        onPointerUp={(e) => soltar(e.clientX)}
        onPointerCancel={() => (inicio.current = null)}
      >
        {projetos.map((x, k) => (
          <ArteProjeto key={x.id} p={x} className={`nf-destaque-arte${k === i ? " nf-ligado" : ""}`} />
        ))}
        <span className="nf-destaque-sombra" aria-hidden />
        <div className="nf-destaque-info" aria-live="polite">
          <span className="nf-selo">
            <span aria-hidden /> Projeto da célula
          </span>
          <h2 className="nf-destaque-titulo">{p.titulo}</h2>
          <p className="nf-generos">{[p.categoria, ...p.tags].join(" • ")}</p>
          <div className="nf-botoes">
            <a className="nf-botao nf-botao-abrir" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${p.titulo} em outra aba`}>
              <Play size={19} fill="currentColor" aria-hidden /> Abrir
            </a>
            <button type="button" className="nf-botao nf-botao-info" onClick={() => abrir(p)}>
              <Info size={19} aria-hidden /> Saiba mais
            </button>
          </div>
        </div>
      </div>
      {total > 1 && (
        <div className="nf-pontos" role="tablist" aria-label="Escolher o destaque">
          {projetos.map((x, k) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={k === i}
              aria-label={x.titulo}
              className={k === i ? `nf-ponto nf-ponto-ligado${pausado ? "" : " nf-ponto-andando"}` : "nf-ponto"}
              onClick={() => irPara(k)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ fileiras

function Fileira({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section className="nf-fileira" id={id} aria-label={titulo}>
      <h2 className="nf-fileira-titulo">{titulo}</h2>
      <ul className="nf-trilho">{children}</ul>
    </section>
  );
}

function Poster({ p, abrir }: { p: Projeto; abrir: (p: Projeto) => void }) {
  return (
    <li>
      <button type="button" className="nf-poster" style={{ "--cor": p.cor } as CSSProperties} onClick={() => abrir(p)} aria-label={`${p.titulo}: ${p.chamada}`}>
        <ArteProjeto p={p} className="nf-poster-arte" />
        <span className="nf-poster-sombra" aria-hidden />
        <span className="nf-poster-titulo">{p.titulo}</span>
      </button>
    </li>
  );
}

function PosterEmBreve() {
  return (
    <li>
      <div className="nf-poster nf-poster-breve">
        <span className="nf-breve-faixa">Em breve</span>
        <Plus size={30} strokeWidth={2} aria-hidden />
        <strong>Novos projetos</strong>
        <span>Os próximos vão aparecer aqui.</span>
      </div>
    </li>
  );
}

function Paisagem({ p, abrir }: { p: Projeto; abrir: (p: Projeto) => void }) {
  return (
    <li>
      <button type="button" className="nf-paisagem" style={{ "--cor": p.cor } as CSSProperties} onClick={() => abrir(p)} aria-label={`${p.categoria}: ${p.titulo}`}>
        <ArteProjeto p={p} className="nf-paisagem-arte" recorte={DEITADO} />
        <span className="nf-paisagem-sombra" aria-hidden />
        <span className="nf-paisagem-info">
          <span className="nf-paisagem-cat">{p.categoria}</span>
          <strong>{p.chamada}</strong>
          <span className="nf-paisagem-nome">{p.titulo}</span>
        </span>
      </button>
    </li>
  );
}

const PASSOS = [
  { icone: MousePointerClick, titulo: "Escolha o projeto", texto: "Toque no cartaz e abra o site do projeto." },
  { icone: KeyRound, titulo: "Entre como líder", texto: "Use a sala da sua célula ou crie uma nova lá dentro." },
  { icone: QrCode, titulo: "Mostre o QR Code", texto: "Cada um entra pelo próprio celular e participa ao vivo." },
];

// ------------------------------------------------------------------ detalhes de um projeto

function Detalhes({ p, fechar }: { p: Projeto; fechar: () => void }) {
  const botaoFechar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    botaoFechar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [fechar]);
  return (
    <div className="nf-modal" role="dialog" aria-modal="true" aria-label={p.titulo} onClick={fechar}>
      <div className="nf-modal-caixa" style={{ "--cor": p.cor } as CSSProperties} onClick={(e) => e.stopPropagation()}>
        <div className="nf-modal-capa">
          <ArteProjeto p={p} className="nf-modal-arte" recorte={CAPA} />
          <span className="nf-modal-sombra" aria-hidden />
          <button ref={botaoFechar} type="button" className="nf-fechar" onClick={fechar} aria-label="Fechar">
            <X size={20} aria-hidden />
          </button>
          <h2 className="nf-modal-titulo">{p.titulo}</h2>
        </div>
        <div className="nf-modal-corpo">
          <p className="nf-modal-meta">
            <span className="nf-modal-cat">{p.categoria}</span> · Ao vivo, cada um no celular
          </p>
          <a className="nf-botao nf-botao-abrir nf-botao-largo" href={p.url} target="_blank" rel="noopener noreferrer">
            <Play size={19} fill="currentColor" aria-hidden /> Abrir o projeto
          </a>
          <p className="nf-modal-chamada">{p.chamada}</p>
          <p className="nf-modal-resumo">{p.resumo}</p>
          <p className="nf-modal-tags">
            <span>Destaques:</span> {p.tags.join(", ")}
          </p>
          <ol className="nf-modal-passos">
            {PASSOS.map((x) => (
              <li key={x.titulo}>
                <strong>{x.titulo}</strong> {x.texto}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ tela

export function Interativo() {
  const [aberto, setAberto] = useState<Projeto | null>(null);
  const fechar = useCallback(() => setAberto(null), []);
  const irPara = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduzMovimento() ? "auto" : "smooth", block: "start" });
  return (
    <main className="tela interativo">
      <header className="nf-topo">
        <div className="nf-marca">
          <span className="nf-logo">Interativo</span>
          <span className="nf-para">Para os líderes</span>
        </div>
        <p>Reuniões para fazer junto com a célula: o líder conduz e cada um participa pelo próprio celular.</p>
        <nav className="nf-chips" aria-label="Ir para">
          <button type="button" onClick={() => irPara("nf-projetos")}>
            Projetos
          </button>
          <button type="button" onClick={() => irPara("nf-momentos")}>
            Para cada momento
          </button>
          <button type="button" onClick={() => irPara("nf-como")}>
            Como usar
          </button>
        </nav>
      </header>

      <Destaque projetos={PROJETOS} abrir={setAberto} />

      <Fileira id="nf-projetos" titulo="Projetos da célula">
        {PROJETOS.map((p) => (
          <Poster key={p.id} p={p} abrir={setAberto} />
        ))}
        <PosterEmBreve />
      </Fileira>

      <Fileira id="nf-momentos" titulo="Para cada momento">
        {PROJETOS.map((p) => (
          <Paisagem key={p.id} p={p} abrir={setAberto} />
        ))}
      </Fileira>

      <Fileira id="nf-como" titulo="Como levar para a sua célula">
        {PASSOS.map((x, k) => (
          <li key={x.titulo} className="nf-top">
            <span className="nf-top-num" aria-hidden>
              {k + 1}
            </span>
            <div className="nf-top-cartao">
              <x.icone size={22} aria-hidden />
              <strong>
                <span className="sr-only">Passo {k + 1}: </span>
                {x.titulo}
              </strong>
              <span>{x.texto}</span>
            </div>
          </li>
        ))}
      </Fileira>

      {aberto && <Detalhes p={aberto} fechar={fechar} />}
    </main>
  );
}
