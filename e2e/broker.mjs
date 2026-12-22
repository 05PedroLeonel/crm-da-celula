// Dois relays MQTT locais (por WebSocket) para os testes: o site e os testes usam
// ?relay=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt e nunca os relays públicos.
// Retêm as mensagens como os públicos. Uso: node e2e/broker.mjs
import { Aedes } from "aedes";
import { createWebSocketStream, WebSocketServer } from "ws";

const PORTAS = (process.env.E2E_PORTAS_RELAY ?? "18831,18832").split(",").map(Number);
for (const porta of PORTAS) {
  const broker = await Aedes.createBroker();
  const wss = new WebSocketServer({ port: porta, path: "/mqtt" });
  wss.on("connection", (ws, req) => broker.handle(createWebSocketStream(ws), req));
  console.log(`relay local em ws://127.0.0.1:${porta}/mqtt`);
}
