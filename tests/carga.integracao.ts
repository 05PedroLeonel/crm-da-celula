// Teste de carga: uma Gestão da Célula com 200 pessoas (200 aparelhos), pelos relays.
// Cada "aparelho" é um motor de verdade (o mesmo do site). Todo mundo entra como no site: nome da célula,
// o próprio nome e a senha (da sala, ou a pessoal para núcleo e braço direito). Depois confirmam presença,
// mandam ideias e votam; o líder acompanha tudo. No fim, mede tempos, tamanhos e o que um celular novo baixa.
//
// Rode com brokers locais (não use os relays públicos para isto):
//   RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/carga.integracao.ts
// CARGA_N muda a quantidade de pessoas (padrão 200).
import assert from "node:assert/strict";
import mqtt from "mqtt";
import { entrar } from "../src/lib/acesso.ts";
import * as Acoes from "../src/lib/acoes.ts";
import { abrirToken } from "../src/lib/celula.ts";
import { LIMITE_ENVELOPE } from "../src/lib/envelope.ts";
import { criarGestao, definirSenhaDaPessoa, definirSenhaDaSala, manterAcessos } from "../src/lib/gestao.ts";
import type { Cargo } from "../src/lib/modelo.ts";
import { Motor } from "../src/lib/motor.ts";
import { Relay } from "../src/lib/relay.ts";

const N = Number(process.env.CARGA_N ?? 200);
const LOTE = 20;
const IT = 3_000; // PBKDF2 mais leve no teste (no site são 300 mil)
const URLS = (process.env.RELAYS ?? "").split(",").filter(Boolean);
if (!URLS.length || URLS.some((u) => !/^ws:\/\/(127\.0\.0\.1|localhost)/.test(u))) {
  console.error("Use brokers locais: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt");
  process.exit(2);
}

const inicio = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - inicio) / 1000).toFixed(1)}s]`, ...a);
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function esperar(desc: string, cond: () => boolean, ms = 180_000): Promise<number> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`Tempo esgotado esperando: ${desc}`);
    await dormir(250);
  }
  const dt = Date.now() - t0;
  log("ok:", desc, `(${(dt / 1000).toFixed(1)} s)`);
  return dt;
}

// ------------------------------------------------------------------ medidas (sem mudar o site)
const pub = { n: 0, bytes: 0, maior: 0, maiorTopico: "" };
const recebido = new WeakMap<object, { msgs: number; bytes: number }>();
const publicarOriginal = Relay.prototype.publicar;
Relay.prototype.publicar = function (this: Relay, topico: string, carga: string, opcoes?: Parameters<Relay["publicar"]>[2]) {
  pub.n++;
  pub.bytes += carga.length;
  if (carga.length > pub.maior) {
    pub.maior = carga.length;
    pub.maiorTopico = topico;
  }
  return publicarOriginal.call(this, topico, carga, opcoes);
};
const proto = Relay.prototype as unknown as { conectar(url: string, idx: number): mqtt.MqttClient };
const conectarOriginal = proto.conectar;
proto.conectar = function (this: object, url: string, idx: number) {
  const c = conectarOriginal.call(this, url, idx);
  c.on("message", (_t: string, carga: Uint8Array) => {
    let r = recebido.get(this);
    if (!r) recebido.set(this, (r = { msgs: 0, bytes: 0 }));
    r.msgs++;
    r.bytes += carga.length;
  });
  return c;
};
const relayDe = (m: Motor) => (m as unknown as { relay: object | null }).relay;
const recebidoPor = (m: Motor) => recebido.get(relayDe(m) ?? {}) ?? { msgs: 0, bytes: 0 };
const brutosKB = (m: Motor) => {
  const b = (m as unknown as { brutos: Map<string, unknown> }).brutos;
  return JSON.stringify(Object.fromEntries(b)).length / 1024;
};
const maiorBruto = (m: Motor) => {
  let maior = 0;
  let qual = "";
  for (const [t, b] of (m as unknown as { brutos: Map<string, { env: unknown }> }).brutos) {
    const n = JSON.stringify(b.env).length;
    if (n > maior) [maior, qual] = [n, t.slice(m.t.base.length + 1)];
  }
  return { maior, qual };
};
const erros: string[] = [];
const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

// nomes variados: primeiros nomes se repetem (o nome completo não)
const PRIMEIROS = ["Ana", "Bruno", "Carla", "Daniel", "Elisa", "Felipe", "Gabriela", "Hugo", "Isabela", "João", "Karen", "Lucas", "Marina", "Nathan", "Olivia", "Paulo", "Queila", "Rafael", "Sofia", "Tiago"];
const SOBRENOMES = ["Silva", "Souza", "Costa", "Santos", "Oliveira", "Pereira", "Lima", "Carvalho", "Ferreira", "Rocha", "Almeida", "Nunes", "Gomes", "Martins", "Araújo"];
const nomeDe = (i: number) => `${PRIMEIROS[i % PRIMEIROS.length]} ${SOBRENOMES[Math.floor(i / PRIMEIROS.length) % SOBRENOMES.length]}`;
const cargoDe = (i: number): Cargo => (i < 10 ? "nucleo" : i < 20 ? "braco" : i < N - 10 ? "membro" : "visitante");
const SENHA_SALA = "sala da carga";
const senhaDe = (i: number) => `senha pessoal ${i}`;

const celula = `Carga ${Date.now().toString(36)}`;
const motores: Motor[] = [];
const resumo: Array<[string, string]> = [];
const cpu0 = process.cpuUsage();
const topicosAvulsos = new Set<string>();
try {
  const { motor: lider } = await criarGestao({ celula, lideres: ["Lider Um", "Lider Dois"], senha: "senha do lider", quem: 0 }, URLS, {
    iteracoes: IT,
    iteracoesCofre: IT,
  });
  motores.push(lider);
  lider.aoEvento((e) => e.tipo === "erro" && erros.push(`líder: ${e.mensagem}`));
  lider.conectar();
  await esperar("líder conectado", () => lider.conexao.conectados === URLS.length);

  // 1) o líder cadastra as 200 pessoas e cria as senhas (sala + pessoais de núcleo e braço direito)
  let t0 = Date.now();
  const ids: string[] = [];
  for (let i = 0; i < N; i++) {
    const id = Acoes.novoId();
    ids.push(id);
    Acoes.salvarPessoa(lider, id, { nome: nomeDe(i), cargo: cargoDe(i), whats: "(31) 99999-0000", aniv: "05-10" });
  }
  await definirSenhaDaSala(lider, SENHA_SALA, IT);
  for (let i = 0; i < N; i++) if (cargoDe(i) === "nucleo" || cargoDe(i) === "braco") await definirSenhaDaPessoa(lider, ids[i], senhaDe(i), IT);
  assert.equal(await manterAcessos(lider, IT), 0, "acessos já em dia");
  await lider.publicarPendentes();
  resumo.push([`Líder cadastra ${N} pessoas e cria as senhas`, `${((Date.now() - t0) / 1000).toFixed(1)} s (PBKDF2 leve no teste)`]);
  const tamLider = maiorBruto(lider);
  log(`maior documento do líder: ${kb(tamLider.maior)} (${tamLider.qual})`);

  // um evento e uma ideia do líder para todo mundo votar
  const evento = Acoes.novoId();
  Acoes.salvarEvento(lider, evento, { titulo: "Culto da virada", data: "2026-12-31", hora: "20:00", local: "Igreja", descricao: "", tipo: "evento" });
  await lider.publicarPendentes();
  await dormir(1_000);

  // 2) 200 pessoas entram em lotes de 20 (nome da célula + nome + senha), como no site
  const membros: Motor[] = [];
  const entrada: number[] = [];
  const tChegada = Date.now();
  for (let l = 0; l < N; l += LOTE) {
    await Promise.all(
      Array.from({ length: Math.min(LOTE, N - l) }, async (_, k) => {
        const i = l + k;
        const tE = Date.now();
        const pessoal = cargoDe(i) === "nucleo" || cargoDe(i) === "braco";
        const r = await entrar(celula, nomeDe(i), pessoal ? senhaDe(i) : SENHA_SALA, URLS, IT);
        if (r.status === "membro") {
          assert.equal(r.pessoa, ids[i], `nome ${nomeDe(i)} achou a pessoa certa`);
          assert.equal(Object.keys(r.dados.membros).length, 1, "o acesso leva só a chave da própria pessoa");
        } else if (r.status !== "pessoa") throw new Error(`${nomeDe(i)} não entrou: ${r.status}`);
        const token = r.dados.token;
        const eu = r.status === "membro" ? { id: r.pessoa, priv: r.priv } : { id: r.dados.pessoa, priv: r.dados.priv as JsonWebKey };
        const m = await Motor.abrir(await abrirToken(token), URLS);
        motores.push(m);
        membros[i] = m;
        m.aoEvento((e) => e.tipo === "erro" && erros.push(`pessoa ${i}: ${e.mensagem}`));
        await m.definirPessoa(eu);
        m.conectar();
        while (!(m.temConfiguracao() && m.conviteValido() === true)) await dormir(150);
        entrada.push(Date.now() - tE);
      }),
    );
    await dormir(1_000);
  }
  entrada.sort((a, b) => a - b);
  log(`chegada: ${N} aparelhos entraram em ${((Date.now() - tChegada) / 1000).toFixed(1)} s`);
  resumo.push(["Entrar (nome + senha até abrir a célula)", `mediana ${(entrada[N >> 1] / 1000).toFixed(1)} s · pior ${(entrada[N - 1] / 1000).toFixed(1)} s`]);

  // 3) todo mundo vê as 202 pessoas da célula
  const totalPessoas = N + 2;
  let dt = await esperar(`as ${N} pessoas veem a lista inteira (${totalPessoas})`, () =>
    membros.every((m) => Acoes.visaoDe(m).pessoas.size === totalPessoas),
  );
  resumo.push([`Lista de ${totalPessoas} pessoas em todos os celulares`, `${(dt / 1000).toFixed(1)} s depois do último entrar`]);

  // 4) cada um confirma presença no evento e manda uma ideia
  const tAcao = Date.now();
  membros.forEach((m, i) => {
    Acoes.confirmar(m, evento, true);
    Acoes.novaIdeia(m, `Ideia ${i + 1}: ${nomeDe(i)}`);
  });
  await Promise.all(membros.map((m) => m.publicarPendentes()));
  await esperar(`líder vê as ${N} confirmações`, () => (Acoes.visaoDe(lider).confirmados.get(evento)?.length ?? 0) === N);
  await esperar(`líder vê as ${N} ideias`, () => Acoes.visaoDe(lider).ideias.length === N);
  resumo.push([`Líder recebe ${N} confirmações e ${N} ideias`, `${((Date.now() - tAcao) / 1000).toFixed(1)} s`]);

  // 5) todo mundo vota na ideia da 1ª pessoa
  const ideia = Acoes.visaoDe(lider).ideias.find((x) => x.autor === ids[0]);
  assert.ok(ideia, "ideia da 1ª pessoa");
  await esperar("todos veem as ideias", () => membros.every((m) => Acoes.visaoDe(m).ideias.length === N), 240_000);
  const tVoto = Date.now();
  for (const m of membros) Acoes.votar(m, ideia.id, true);
  await Promise.all(membros.map((m) => m.publicarPendentes()));
  await esperar(`líder vê os ${N} votos`, () => Acoes.visaoDe(lider).ideias.find((x) => x.id === ideia.id)?.votos.length === N);
  dt = await esperar(`as ${N} pessoas veem os ${N} votos`, () =>
    membros.every((m) => Acoes.visaoDe(m).ideias.find((x) => x.id === ideia.id)?.votos.length === N),
  );
  resumo.push([`${N} votos chegam em todos os celulares`, `${((Date.now() - tVoto) / 1000).toFixed(1)} s`]);

  // 6) o líder muda uma pessoa: chega a todos
  const tMuda = Date.now();
  Acoes.salvarPessoa(lider, ids[N - 1], { nome: "Nome Trocado Agora" });
  await lider.publicarPendentes();
  dt = await esperar("mudança do líder chega a todos", () => membros.every((m) => Acoes.visaoDe(m).pessoas.get(ids[N - 1])?.nome === "Nome Trocado Agora"));
  resumo.push([`Mudança do líder chega aos ${N}`, `${((Date.now() - tMuda) / 1000).toFixed(1)} s`]);
  // a sala é refeita só para quem mudou de nome (e o nome novo entra)
  assert.equal(await manterAcessos(lider, IT), 1);
  await lider.publicarPendentes();
  await dormir(800);
  const rNovo = await entrar(celula, "Nome Trocado Agora", SENHA_SALA, URLS, IT);
  assert.ok(rNovo.status === "membro" && rNovo.pessoa === ids[N - 1], "nome novo entra pela sala");
  log("ok: nome novo entra pela senha da sala");

  // 7) um celular novo chega agora: quanto tempo e quantos dados até ver todo mundo
  const r0 = Date.now();
  const novo = await Motor.abrir(await abrirToken(lider.celula.token), URLS);
  motores.push(novo);
  await novo.definirPessoa({ id: ids[25], priv: Acoes.chaveDoConvite(lider, ids[25]) as JsonWebKey });
  novo.conectar();
  await esperar(`celular novo vê as ${totalPessoas} pessoas e as ${N} ideias`, () => {
    const v = novo.temConfiguracao() ? Acoes.visaoDe(novo) : null;
    return !!v && v.pessoas.size === totalPessoas && v.ideias.length === N;
  });
  await dormir(3_000);
  resumo.push(["Celular que chega depois", `${((Date.now() - r0 - 3_000) / 1000).toFixed(1)} s · baixa ${mb(recebidoPor(novo).bytes)} (2 relays)`]);

  // 8) quanto custa montar a tela (visão) com 200 pessoas
  const t8 = performance.now();
  for (let k = 0; k < 5; k++) Acoes.visaoDe(lider);
  resumo.push([`Montar a visão com ${totalPessoas} pessoas`, `${((performance.now() - t8) / 5).toFixed(0)} ms por vez neste computador`]);

  // 9) tamanhos
  const amostra = membros[N >> 1];
  resumo.push(["Maior mensagem publicada", `${kb(pub.maior)} (${pub.maiorTopico.includes("/acesso/") ? "acesso" : pub.maiorTopico.slice(lider.t.base.length + 1)}) · limite ${kb(LIMITE_ENVELOPE)}`]);
  resumo.push(["Maior documento do líder", `${kb(maiorBruto(lider).maior)} (${maiorBruto(lider).qual})`]);
  resumo.push(["Guardado no celular do líder", `${brutosKB(lider).toFixed(0)} KB (limite do navegador ~5 MB)`]);
  resumo.push(["Guardado no celular de um membro", `${brutosKB(amostra).toFixed(0)} KB`]);
  const cpu = process.cpuUsage(cpu0);
  resumo.push([`CPU deste computador simulando os ${N + 2} aparelhos`, `${((cpu.user + cpu.system) / 1e6).toFixed(0)} s`]);
  for (const a of lider.acessos()) topicosAvulsos.add(a.topico);
  assert.ok(pub.maior <= LIMITE_ENVELOPE, "nenhuma mensagem passou do limite");
  assert.deepEqual(erros, [], "nenhum aparelho deu erro");
  log("TUDO CERTO ✔");
} finally {
  console.log("\nResumo (" + N + " pessoas):");
  for (const [k, v] of resumo) console.log(`  - ${k}: ${v}`);
  if (erros.length) console.log("  - Erros:", erros.slice(0, 5));
  const topicos = new Set<string>(topicosAvulsos);
  for (const m of motores) {
    for (const t of m.docs.keys()) topicos.add(t);
    for (const a of m.acessos()) topicos.add(a.topico);
    m.fechar();
  }
  await apagarRetidos([...topicos]);
  log(`limpeza: ${topicos.size} tópicos apagados`);
  setTimeout(() => process.exit(process.exitCode ?? 0), 300);
}

/** Apaga mensagens retidas nos relays (publica carga vazia com retain). */
async function apagarRetidos(topicos: string[]) {
  await Promise.all(
    URLS.map(
      (url) =>
        new Promise<void>((res) => {
          const c = mqtt.connect(url, { connectTimeout: 15_000, reconnectPeriod: 0 });
          const fim = setTimeout(() => {
            c.end(true);
            res();
          }, 30_000);
          c.on("connect", () => {
            let n = topicos.length;
            if (!n) return res();
            for (const t of topicos)
              c.publish(t, "", { qos: 1, retain: true }, () => {
                if (--n === 0) {
                  clearTimeout(fim);
                  c.end();
                  res();
                }
              });
          });
        }),
    ),
  );
}
