// Os sites da "Área interativa" (o menu de três linhas de todos os sites). Todos estão ligados entre si:
// site novo = um item a mais aqui, em cada um dos sites.
export type IdSite = "gestao" | "discipulado" | "visao" | "oscar";

export interface Site {
  id: IdSite;
  nome: string;
  resumo: string;
  url: string;
}

export const SITES: Site[] = [
  {
    id: "gestao",
    nome: "Gestão da Célula",
    resumo: "Funções da semana, pessoas, agenda e cadastro pelo QR Code.",
    url: "https://05pedroleonel.github.io/crm-da-celula/",
  },
  {
    id: "discipulado",
    nome: "Discipulado Interativo",
    resumo: "Perguntas no celular e o líder acompanhando cada um ao vivo.",
    url: "https://05pedroleonel.github.io/etapas-de-um-cristao/",
  },
  {
    id: "visao",
    nome: "Célula da Visão",
    resumo: "O encontro em temas, como um workshop, com grupos e placar.",
    url: "https://05pedroleonel.github.io/celula-da-visao/",
  },
  {
    id: "oscar",
    nome: "Oscar da Célula",
    resumo: "Votação ao vivo pelo celular e os vencedores no telão.",
    url: "https://05pedroleonel.github.io/oscar-da-celula/",
  },
];
