// Teste de ponta a ponta do "entrar por nome e senha" e da criação de uma célula pela página inicial.
// Rode com: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/acesso.integracao.ts
import assert from "node:assert/strict";
import mqtt from "mqtt";
import { entrar } from "../src/lib/acesso.ts";
import * as Acoes from "../src/lib/acoes.ts";
import { abrirToken } from "../src/lib/celula.ts";
import { criarGestao, definirSenhaDaPessoa, definirSenhaDaSala, manterAcessos, tirarSenhaDaPessoa } from "../src/lib/gestao.ts";
import { Motor } from "../src/lib/motor.ts";
import { RELAYS_PADRAO } from "../src/lib/relay.ts";

const inicio = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - inicio) / 1000).toFixed(1)}s]`, ...a);
async function esperar(desc: string, cond: () => boolean | Promise<boolean>, ms = 25_000) {
  const t0 = Date.now();
  while (!(await cond())) {
    if (Date.now() - t0 > ms) throw new Error(`Tempo esgotado esperando: ${desc}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  log("ok:", desc, `(${Date.now() - t0} ms)`);
}
const URLS = process.env.RELAYS ? process.env.RELAYS.split(",").filter(Boolean) : RELAYS_PADRAO;
const IT = 3_000;
const nomeCelula = `Célula Teste ${Math.random().toString(36).slice(2, 7)}`;
const motores: Motor[] = [];
const topicos = new Set<string>();
try {
  const { motor: lider, eu } = await criarGestao({ celula: nomeCelula, lideres: ["Pedro Alves", "Catarina"], senha: "senha da celula", quem: 0 }, URLS, {
    iteracoes: IT,
    iteracoesCofre: IT,
  });
  motores.push(lider);
  lider.conectar();
  await esperar("líder conectado", () => lider.conexao.conectados === URLS.length);
  const v0 = Acoes.visaoAgora(lider);
  assert.equal(v0.pessoas.get(eu.id)?.nome, "Pedro Alves");
  assert.equal([...v0.pessoas.values()].filter((p) => p.cargo === "lider").length, 2);
  assert.equal(v0.funcoes.length, 7);
  await new Promise((r) => setTimeout(r, 800));

  // Os dois líderes entram pelo nome (sem acento, maiúsculas e espaços não importam).
  const r1 = await entrar(nomeCelula, "Pedro Alves", "senha da celula", URLS, IT);
  assert.equal(r1.status, "pessoa");
  assert.ok(r1.status === "pessoa" && r1.dados.lider && r1.dados.priv, "líder recebe as chaves");
  const r2 = await entrar(nomeCelula.toUpperCase(), "CATARINA", "Senha da Célula", URLS, IT);
  assert.equal(r2.status, "pessoa");
  assert.equal((await entrar(nomeCelula, "Pedro Alves", "senha errada", URLS, IT)).status, "nao-achou");
  log("ok: líderes entram pelo nome e senha");

  // Pessoas novas: Karine (membro) e Bia (núcleo). Senha da sala para os membros.
  const karine = Acoes.novoId();
  const bia = Acoes.novoId();
  Acoes.salvarPessoa(lider, karine, { nome: "Karine Souza", cargo: "membro" });
  Acoes.salvarPessoa(lider, bia, { nome: "Bia", cargo: "nucleo" });
  await definirSenhaDaSala(lider, "sala da soma", IT);
  await lider.publicarPendentes();
  const rk = await entrar(nomeCelula, "karine", "sala da soma", URLS, IT);
  assert.equal(rk.status, "membro");
  assert.ok(rk.status === "membro" && rk.pessoa === karine, "o primeiro nome acha a Karine");
  assert.equal((await entrar(nomeCelula, "Bia", "sala da soma", URLS, IT)).status, "sala-sem-nome", "núcleo não entra pela sala");
  log("ok: membro entra pela senha da sala");

  // Dois membros com o mesmo primeiro nome: o primeiro nome não basta, o nome completo entra.
  const ana1 = Acoes.novoId();
  const ana2 = Acoes.novoId();
  Acoes.salvarPessoa(lider, ana1, { nome: "Ana Lima", cargo: "membro" });
  Acoes.salvarPessoa(lider, ana2, { nome: "Ana Rocha", cargo: "visitante" });
  await manterAcessos(lider, IT);
  await lider.publicarPendentes();
  await new Promise((r) => setTimeout(r, 600));
  assert.equal((await entrar(nomeCelula, "ana", "sala da soma", URLS, IT)).status, "sala-varios");
  const ra = await entrar(nomeCelula, "Ana Rocha", "sala da soma", URLS, IT);
  assert.ok(ra.status === "membro" && ra.pessoa === ana2 && Object.keys(ra.dados.membros).length === 1, "só a chave da própria pessoa");
  assert.equal((await entrar(nomeCelula, "Karine Souza", "sala da soma", URLS, IT)).status, "membro");
  log("ok: cada nome tem o seu acesso (nomes repetidos pedem o nome completo)");

  // Sala de antes (uma mensagem só com todos os membros) continua entrando.
  {
    const { chaveDeAcesso, selarAcesso } = await import("../src/lib/acesso.ts");
    const velha = await chaveDeAcesso("Celula Antiga Teste", null, "senha antiga", IT);
    const env = await selarAcesso(velha.chave, velha.topico, {
      tipo: "sala",
      token: lider.celula.token,
      celula: "Celula Antiga Teste",
      membros: { [karine]: { nome: "Karine Souza", priv: Acoes.chaveDoConvite(lider, karine) as JsonWebKey } },
      t: Date.now(),
    });
    lider.publicarRetido(velha.topico, JSON.stringify(env));
    topicos.add(velha.topico);
    await new Promise((r) => setTimeout(r, 500));
    const rv = await entrar("Celula Antiga Teste", "Karine", "senha antiga", URLS, IT);
    assert.ok(rv.status === "membro" && rv.pessoa === karine, "sala antiga");
  }
  log("ok: sala no formato antigo ainda funciona");

  // Bia ganha senha própria (sem as chaves dos líderes).
  await definirSenhaDaPessoa(lider, bia, "senha da bia", IT);
  const rb = await entrar(nomeCelula, "bia", "senha da bia", URLS, IT);
  assert.ok(rb.status === "pessoa" && !rb.dados.lider && rb.dados.priv, "núcleo entra sem as chaves dos líderes");

  // Karine abre a célula num aparelho novo, com o que veio da sala, e preenche.
  if (rk.status !== "membro") throw new Error("karine");
  const mk = await Motor.abrir(await abrirToken(rk.dados.token), URLS);
  motores.push(mk);
  await mk.definirPessoa({ id: rk.pessoa, priv: rk.priv });
  mk.conectar();
  await esperar("Karine recebe a célula e o convite vale", () => mk.temConfiguracao() && mk.conviteValido() === true);
  Acoes.novaIdeia(mk, "Pizza depois da célula");
  await mk.publicarPendentes();
  await esperar("ideia da Karine chega no líder", () => Acoes.visaoDe(lider).ideias.some((i) => i.texto === "Pizza depois da célula"));

  // Tirar a senha da Bia: some dos relays e a chave dela muda.
  await tirarSenhaDaPessoa(lider, bia);
  await lider.publicarPendentes();
  await new Promise((r) => setTimeout(r, 800));
  assert.equal((await entrar(nomeCelula, "bia", "senha da bia", URLS, IT)).status, "nao-achou");
  log("ok: senha tirada");

  // Karine vira núcleo: sai da sala (precisa de senha própria).
  Acoes.salvarPessoa(lider, karine, { cargo: "nucleo" });
  assert.equal(await manterAcessos(lider, IT), 1);
  await new Promise((r) => setTimeout(r, 800));
  assert.equal((await entrar(nomeCelula, "karine", "sala da soma", URLS, IT)).status, "sala-sem-nome");
  log("ok: sala refeita quando o cargo muda");

  // Um aparelho de líder novo, sem nada guardado, entra pelo nome e já é líder (abre o doc dos líderes).
  const r3 = await entrar(nomeCelula, "Catarina", "senha da celula", URLS, IT);
  if (r3.status !== "pessoa" || !r3.dados.lider) throw new Error("catarina");
  const mc = await Motor.abrir(await abrirToken(r3.dados.token), URLS);
  motores.push(mc);
  await mc.assumirLideranca(r3.dados.lider);
  await mc.definirPessoa({ id: r3.dados.pessoa, priv: r3.dados.priv as JsonWebKey });
  mc.conectar();
  await esperar("Catarina vê a senha da sala no doc dos líderes", () => mc.acessos().some((a) => a.chave === "acesso:sala"));

  // O LT muda o acesso de todos, menos o do Líder (senha, cargo, link e tirar da célula).
  const lucas = Acoes.novoId();
  Acoes.salvarPessoa(lider, lucas, { nome: "Lucas Lima", cargo: "lt" });
  await definirSenhaDaPessoa(lider, lucas, "senha do lucas", IT);
  await lider.publicarPendentes();
  const rl = await entrar(nomeCelula, "Lucas Lima", "senha do lucas", URLS, IT);
  if (rl.status !== "pessoa" || !rl.dados.lider) throw new Error("lucas");
  const ml = await Motor.abrir(await abrirToken(rl.dados.token), URLS);
  motores.push(ml);
  await ml.assumirLideranca(rl.dados.lider);
  await ml.definirPessoa({ id: rl.dados.pessoa, priv: rl.dados.priv as JsonWebKey });
  ml.conectar();
  await esperar("Lucas (LT) recebe as pessoas e o doc dos líderes", () => {
    const v = Acoes.visaoAgora(ml);
    return v.pessoas.get(eu.id)?.cargo === "lider" && v.pessoas.get(lucas)?.cargo === "lt" && ml.acessos().some((a) => a.chave === `acesso:${eu.id}`);
  });
  assert.ok(Acoes.souLT(ml) && !Acoes.souLT(lider), "o aparelho do Lucas é de LT; o do Pedro, não");
  assert.ok(Acoes.ltNaoMexe(ml, eu.id) && !Acoes.ltNaoMexe(ml, bia) && !Acoes.ltNaoMexe(lider, eu.id));
  assert.throws(() => Acoes.salvarPessoa(ml, eu.id, { cargo: "membro" }), /Só o Líder mexe/);
  assert.throws(() => Acoes.salvarPessoa(ml, eu.id, { ativo: false }), /Só o Líder mexe/);
  assert.throws(() => Acoes.apagarPessoa(ml, eu.id), /Só o Líder mexe/);
  assert.throws(() => Acoes.salvarPessoa(ml, bia, { cargo: "lider" }), /Só o Líder põe/);
  await assert.rejects(definirSenhaDaPessoa(ml, eu.id, "outra senha qualquer", IT), /Só o Líder mexe/);
  await assert.rejects(tirarSenhaDaPessoa(ml, eu.id), /Só o Líder mexe/);
  if (Acoes.chaveDoConvite(ml, eu.id)) await assert.rejects(Acoes.gerarConvite(ml, eu.id), /Só o Líder mexe/);
  // o resto o LT mexe: os dados do Líder (sem o cargo), o cargo dos outros, e refazer a senha do Líder com a mesma senha
  Acoes.salvarPessoa(ml, eu.id, { whats: "31 99999-0000", cargo: "lider" });
  Acoes.salvarPessoa(ml, bia, { cargo: "braco" });
  await definirSenhaDaPessoa(ml, eu.id, "senha da celula", IT);
  await ml.publicarPendentes();
  await esperar("o Pedro vê o que o Lucas mudou", () => {
    const v = Acoes.visaoAgora(lider);
    return v.pessoas.get(bia)?.cargo === "braco" && v.pessoas.get(eu.id)?.whats === "31 99999-0000" && v.pessoas.get(eu.id)?.cargo === "lider";
  });
  assert.equal((await entrar(nomeCelula, "Pedro Alves", "senha da celula", URLS, IT)).status, "pessoa", "a senha do Pedro continua a mesma");
  // e o Líder muda o próprio acesso normalmente
  await definirSenhaDaPessoa(lider, eu.id, "senha nova do pedro", IT);
  await lider.publicarPendentes();
  await new Promise((r) => setTimeout(r, 800));
  assert.equal((await entrar(nomeCelula, "Pedro Alves", "senha nova do pedro", URLS, IT)).status, "pessoa");
  log("ok: o LT mexe no acesso de todos, menos no do Líder");

  for (const m of motores) for (const a of m.acessos()) topicos.add(a.topico);
  log("TUDO CERTO");
} finally {
  for (const m of motores) for (const t of m.docs.keys()) topicos.add(t);
  for (const m of motores) m.fechar();
  await Promise.all(
    URLS.map(
      (url) =>
        new Promise<void>((resolve) => {
          const c = mqtt.connect(url, { connectTimeout: 8_000, reconnectPeriod: 0 });
          const fim = () => {
            c.end(true);
            resolve();
          };
          c.on("connect", () => {
            let falta = topicos.size;
            if (!falta) return fim();
            for (const t of topicos) c.publish(t, "", { retain: true, qos: 1 }, () => --falta === 0 && fim());
          });
          c.on("error", fim);
          setTimeout(fim, 10_000);
        }),
    ),
  );
  log("relays limpos");
}
process.exit(0);
