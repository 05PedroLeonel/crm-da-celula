// Reuniões interativas: os projetos que o líder faz junto com a célula (cada um é um site à parte).
// Projeto novo: é só pôr mais um item aqui (e, se quiser, uma arte em telas/Interativo.tsx).

export interface Projeto {
  id: string;
  titulo: string;
  /** frase curta embaixo do título */
  chamada: string;
  /** mini resumo do que é o site (cabe no cartão) */
  resumo: string;
  categoria: string;
  /** cor de destaque do cartão */
  cor: string;
  url: string;
  tags: string[];
}

export const PROJETOS: Projeto[] = [
  {
    id: "etapas",
    titulo: "Discipulado Interativo",
    chamada: "Perguntas ao vivo, do jeito da célula",
    resumo: "O líder monta as etapas e as perguntas. Cada um responde no celular e o líder acompanha todos ao vivo.",
    categoria: "Discipulado",
    cor: "#ffb648",
    url: "https://05pedroleonel.github.io/etapas-de-um-cristao/",
    tags: ["Etapas do seu jeito", "Perguntas com pontos"],
  },
  {
    id: "oscar",
    titulo: "Oscar da Célula",
    chamada: "A noite de premiação da célula",
    resumo: "Cada um põe a foto e vota pelo celular. O telão revela os vencedores com tapete vermelho e confete.",
    categoria: "Celebração",
    cor: "#ffd24a",
    url: "https://05pedroleonel.github.io/oscar-da-celula/",
    tags: ["Votação ao vivo", "Telão"],
  },
  {
    id: "visao",
    titulo: "Célula da Visão",
    chamada: "Quem somos e para onde vamos",
    resumo: "O encontro de planejamento como um workshop: temas, inscrições, grupos e perguntas valendo pontos.",
    categoria: "Planejamento",
    cor: "#5fe0d3",
    url: "https://05pedroleonel.github.io/celula-da-visao/",
    tags: ["Workshop", "Grupos e placar"],
  },
];
