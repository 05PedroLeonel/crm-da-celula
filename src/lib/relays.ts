// A lista dos relays fica num arquivo só, sem dependências: o transporte (relay.ts) usa para conectar e a
// configuração do Vite usa para liberar exatamente esses endereços na política de segurança do site (CSP).
// Relay novo: é só pôr aqui (os dois lados mudam juntos).
//
// Testado num navegador de verdade (dez/2026): os três entregam ao vivo mensagens de até 85 KB; Mosquitto e
// HiveMQ guardam as mensagens retidas (é delas que um aparelho novo lê os dados), o EMQX não guardou nenhuma.
// Por isso o HiveMQ entrou: com ele, os dados ficam guardados em dois relays e não só no Mosquitto.
export const RELAYS_PADRAO = ["wss://broker.emqx.io:8084/mqtt", "wss://test.mosquitto.org:8081/mqtt", "wss://broker.hivemq.com:8884/mqtt"];

/** "wss://broker.emqx.io:8084/mqtt" -> "wss://broker.emqx.io:8084" (o que vai no connect-src da CSP). */
export const ORIGENS_DOS_RELAYS = RELAYS_PADRAO.map((u) => new URL(u).origin);
