// Teste de ponta a ponta do cadastro pelo QR Code.
// Rode com: RELAYS=ws://127.0.0.1:18831/mqtt,ws://127.0.0.1:18832/mqtt node tests/cadastro.integracao.ts
import assert from "node:assert/strict";
import mqtt from "mqtt";
import { entrar } from "../src/lib/acesso.ts";
import * as Acoes from "../src/lib/acoes.ts";
import {
  aceitarCadastros,
  cadastrarAMao,
  cadastroDe,
  cadastrosGuardados,
  enviarCadastro,
  marcarNoCelulaIn,
  textoDoCadastro,
  salvarCadastroDoLider,
} from "../src/lib/cadastro.ts";
import { abrirToken } from "../src/lib/celula.ts";
import * as C from "../src/lib/crypto.ts";
import { valor } from "../src/lib/doc.ts";
import { criarGestao, definirSenhaDaSala, manterAcessos } from "../src/lib/gestao.ts";
import type { Pessoa } from "../src/lib/modelo.ts";
import { Motor } from "../src/lib/motor.ts";
import { RELAYS_PADRAO } from "../src/lib/relay.ts";

const inicio = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - inicio) / 1000).toFixed(1)}s]`, ...a);
async function esperar(desc: string, cond: () => boolean | Promise<boolean>, ms = 25_000) {
  const t0 = Date.now();
  while (!(await cond())) {
    if (Date.now() - t0 > ms) throw new Error(`Tempo esgotado esperando: ${desc}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  log("ok:", desc, `(${Date.now() - t0} ms)`);
}
const URLS = process.env.RELAYS ? process.env.RELAYS.split(",").filter(Boolean) : RELAYS_PADRAO;
const IT = 3_000;
const nomeCelula = `Célula QR ${Math.random().toString(36).slice(2, 7)}`;
const motores: Motor[] = [];
const topicos = new Set<string>();
const pessoa = (m: Motor, id: string) => valor<Pessoa>(m.doc(m.t.org), `p:${id}`);

/** Aparelho de líder com o site aberto: aceita o que chegar. */
async function liderAceita(lider: Motor, quantos = 1): Promise<string[]> {
  await esperar(`chegou cadastro no líder (${quantos})`, () => lider.cadastrosRecebidos().length >= quantos);
  return (await aceitarCadastros(lider)).map((a) => a.nome);
}

async function aparelhoNovo(token: string): Promise<Motor> {
  const m = await Motor.abrir(await abrirToken(token), URLS);
  motores.push(m);
  m.conectar();
  await esperar("aparelho novo recebe a célula", () => m.temConfiguracao() && !!m.chavesPublicasLider() && !!m.doc(m.t.org));
  return m;
}

try {
  const { motor: lider, eu } = await criarGestao({ celula: nomeCelula, lideres: ["Pedro Alves", "Catarina"], senha: "senha da celula", quem: 0 }, URLS, {
    iteracoes: IT,
    iteracoesCofre: IT,
  });
  motores.push(lider);
  lider.conectar();
  await esperar("líder conectado", () => lider.conexao.conectados === URLS.length);
  const karine = Acoes.novoId();
  Acoes.salvarPessoa(lider, karine, { nome: "Karine", cargo: "membro" });
  const chaveAntigaKarine = await Acoes.gerarConvite(lider, karine);
  await definirSenhaDaSala(lider, "sala do qr", IT);
  await lider.publicarPendentes();
  const token = lider.celula.token;

  // 1) Pessoa nova, primeira vez: entra como visitante, com foto.
  const jp = await aparelhoNovo(token);
  const idJp = await enviarCadastro(
    jp,
    { nome: "  João   Pedro Lima ", apelido: "JP", celular: "31 99876-5432", email: "JP@Email.com ", nascimento: "2008-05-10", convidou: "Karine", grupo: "meninos", batismo: "nao" },
    { tipo: "novo", primeiraVez: true },
  );
  Acoes.salvarPerfil(jp, { foto: "data:image/jpeg;base64,/9j/AAAA" });
  assert.ok(jp.meuCadastro(), "fica esperando o líder");
  assert.equal(jp.conviteValido(), false);
  assert.deepEqual(await liderAceita(lider), ["JP"]);
  const pJp = pessoa(lider, idJp);
  assert.equal(pJp?.nome, "JP");
  assert.equal(pJp?.cargo, "visitante");
  assert.equal(pJp?.whats, "(31) 99876-5432");
  assert.equal(pJp?.aniv, "05-10");
  assert.match(pJp?.obs ?? "", /Karine/);
  assert.equal(pJp?.grupo, "meninos", "o lado que ele escolheu");
  assert.equal(Acoes.visaoDe(lider).caminhada(idJp).batismo, "nao", "o batismo vai para a caminhada (só líderes)");
  const cadJp = cadastroDe(lider, idJp);
  assert.equal(cadJp?.batismo, "nao");
  assert.equal(cadJp?.nome, "João Pedro Lima");
  assert.equal(cadJp?.email, "jp@email.com");
  assert.equal(cadJp?.tipo, "novo");
  assert.equal(cadJp?.celulaIn, false);
  assert.equal(Acoes.chaveDoConvite(lider, idJp)?.x, jp.eu?.priv.x, "líder guarda a chave (sala e link pessoal)");
  await lider.publicarPendentes();
  await esperar("JP passa a valer no aparelho dele", () => jp.conviteValido() === true);
  await esperar("o aparelho do JP para de reenviar", () => jp.meuCadastro() === null);
  await esperar("a foto do JP chega no líder", () => Acoes.visaoDe(lider).perfis.get(idJp)?.foto === "data:image/jpeg;base64,/9j/AAAA");
  Acoes.novaIdeia(jp, "Noite de louvor");
  await jp.publicarPendentes();
  await esperar("o que o JP escreve chega no líder", () => Acoes.visaoDe(lider).ideias.some((i) => i.texto === "Noite de louvor" && i.autor === idJp));
  assert.equal(lider.cadastrosRecebidos().length, 0, "nada pendente no líder");

  // 2) Já estava na lista (Karine): entra pelo QR e fica com a chave nova; a sala é refeita.
  const ka = await aparelhoNovo(token);
  await enviarCadastro(
    ka,
    { nome: "Karine Souza Alves", apelido: "", celular: "(31) 98888-7777", email: "karine@ex.com", nascimento: "2005-12-01", convidou: "", grupo: "meninas", batismo: "central" },
    { tipo: "reivindica", id: karine },
  );
  assert.equal(ka.eu?.id, karine);
  assert.deepEqual(await liderAceita(lider), ["Karine Souza Alves"]);
  const pKa = pessoa(lider, karine);
  assert.equal(pKa?.nome, "Karine", "o nome da lista continua");
  assert.equal(pKa?.whats, "(31) 98888-7777");
  assert.equal(pKa?.chave?.x, ka.eu?.priv.x, "chave nova");
  assert.notEqual(pKa?.chave?.x, chaveAntigaKarine.x);
  assert.equal(cadastroDe(lider, karine)?.tipo, "reivindica");
  await lider.publicarPendentes();
  await esperar("Karine vale no aparelho novo", () => ka.conviteValido() === true);
  assert.equal(await manterAcessos(lider, IT), 1, "sala refeita com a chave nova");
  await lider.publicarPendentes();
  await new Promise((r) => setTimeout(r, 600));
  const rk = await entrar(nomeCelula, "karine", "sala do qr", URLS, IT);
  assert.ok(rk.status === "membro" && rk.priv.x === ka.eu?.priv.x, "pela sala vem a chave nova");

  // 3) Karine (já na lista com este aparelho) manda os dados de novo, corrigindo o e-mail.
  await enviarCadastro(
    ka,
    { nome: "Karine Souza Alves", apelido: "", celular: "(31) 98888-7777", email: "karine.alves@ex.com", nascimento: "2005-12-01", convidou: "", grupo: "meninas", batismo: "central" },
    { tipo: "atualiza" },
  );
  await liderAceita(lider);
  assert.equal(cadastroDe(lider, karine)?.email, "karine.alves@ex.com");
  assert.equal(cadastroDe(lider, karine)?.tipo, "reivindica", "continua marcada como quem já era da célula");
  await lider.publicarPendentes();
  await esperar("o aparelho da Karine vê que o líder aceitou", () => ka.meuCadastro() === null);

  // 3b) Corrigir antes do líder aceitar: o mesmo cadastro é substituído (não vira duas pessoas).
  const lu = await aparelhoNovo(token);
  const idLu1 = await enviarCadastro(
    lu,
    { nome: "Luana Prado", apelido: "", celular: "31 97777-1111", email: "luana@errado", nascimento: "2007-03-03", convidou: "", grupo: "meninas", batismo: "outra" },
    { tipo: "novo", primeiraVez: true },
  );
  await esperar("primeiro cadastro da Luana chega", () => lider.cadastrosRecebidos().length === 1);
  const idLu2 = await enviarCadastro(
    lu,
    { nome: "Luana Prado", apelido: "Lu", celular: "31 97777-1111", email: "luana@ex.com", nascimento: "2007-03-03", convidou: "", grupo: "meninas", batismo: "outra" },
    { tipo: "novo", primeiraVez: true },
  );
  assert.equal(idLu2, idLu1, "mesma pessoa");
  await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual(await liderAceita(lider), ["Lu"]);
  assert.equal(cadastroDe(lider, idLu1)?.email, "luana@ex.com", "vale o corrigido");
  // E se a pessoa troca de ideia (era da lista): o cadastro antigo sai dos relays.
  Acoes.salvarPessoa(lider, (await (async () => "mari")()), { nome: "Mari", cargo: "membro" });
  await Acoes.gerarConvite(lider, "mari");
  await lider.publicarPendentes();
  const ma = await aparelhoNovo(token);
  await esperar("Mari aparece na lista do aparelho novo", () => !!pessoa(ma, "mari"));
  const idMa1 = await enviarCadastro(
    ma,
    { nome: "Mariana Costa", apelido: "", celular: "31 96666-2222", email: "mari@ex.com", nascimento: "2006-06-06", convidou: "", grupo: "meninas", batismo: "nao" },
    { tipo: "novo", primeiraVez: false },
  );
  await esperar("cadastro novo da Mariana chega", () => lider.cadastrosRecebidos().some(([t]) => t.endsWith(`/cad/${idMa1}`)));
  await enviarCadastro(
    ma,
    { nome: "Mariana Costa", apelido: "", celular: "31 96666-2222", email: "mari@ex.com", nascimento: "2006-06-06", convidou: "", grupo: "meninas", batismo: "nao" },
    { tipo: "reivindica", id: "mari" },
  );
  await esperar("o cadastro antigo some do líder", () => !lider.cadastrosRecebidos().some(([t]) => t.endsWith(`/cad/${idMa1}`)));
  assert.deepEqual(await liderAceita(lider), ["Mariana Costa"]);
  assert.equal(pessoa(lider, idMa1), undefined, "não criou uma pessoa a mais");
  assert.equal(pessoa(lider, "mari")?.chave?.x, ma.eu?.priv.x);

  // 4) Ninguém toma o lugar de um líder pelo QR Code.
  const intruso = await aparelhoNovo(token);
  await enviarCadastro(
    intruso,
    { nome: "Pedro Alves", apelido: "", celular: "31 90000-0000", email: "x@x.com", nascimento: "2000-01-01", convidou: "", grupo: "meninos", batismo: "central" },
    { tipo: "reivindica", id: eu.id },
  );
  assert.deepEqual(await liderAceita(lider), []);
  assert.notEqual(pessoa(lider, eu.id)?.chave?.x, intruso.eu?.priv.x, "a chave do líder não muda");
  assert.equal(cadastroDe(lider, eu.id), null);

  // 5) Lixo no tópico de cadastro: o líder ignora e limpa.
  const lixo = mqtt.connect(URLS[0], { reconnectPeriod: 0 });
  await new Promise<void>((r) => lixo.on("connect", () => r()));
  const tLixo = lider.t.cad("lixo123");
  lixo.publish(tLixo, JSON.stringify({ epk: (await C.gerarParDh()).pub, iv: "AAAA", ct: "BBBB" }), { retain: true, qos: 1 });
  assert.deepEqual(await liderAceita(lider), []);
  lixo.end(true);

  // 6) Cadastro à mão (pessoa sem celular na hora).
  const idMao = await cadastrarAMao(
    lider,
    { nome: "Ana Clara", apelido: "Aninha", celular: "31987654321", email: "ana@ex.com", nascimento: "2010-02-20", convidou: "", grupo: "meninas", batismo: "" },
    false,
  );
  assert.equal(pessoa(lider, idMao)?.cargo, "membro");
  assert.equal(pessoa(lider, idMao)?.nome, "Aninha");

  // 7) Lista dos líderes e o célula.in.
  const lista = cadastrosGuardados(lider);
  assert.deepEqual(
    lista.map((c) => c.nome),
    ["Ana Clara", "Mariana Costa", "Luana Prado", "Karine Souza Alves", "João Pedro Lima"],
  );
  marcarNoCelulaIn(lider, idJp, true);
  assert.equal(cadastrosGuardados(lider).filter((c) => !c.celulaIn).length, 4);
  const texto = textoDoCadastro(cadastroDe(lider, idJp) as NonNullable<ReturnType<typeof cadastroDe>>);
  assert.match(texto, /Nome: João Pedro Lima/);
  assert.match(texto, /Nascimento: 10\/05\/2008 \(\d+ anos\)/);
  assert.match(texto, /Convidado\(a\) por: Karine/);

  // 8) Outro aparelho de líder (Catarina) vê os mesmos cadastros.
  const rc = await entrar(nomeCelula, "Catarina", "senha da celula", URLS, IT);
  if (rc.status !== "pessoa" || !rc.dados.lider) throw new Error("catarina");
  const mc = await Motor.abrir(await abrirToken(rc.dados.token), URLS);
  motores.push(mc);
  await mc.assumirLideranca(rc.dados.lider);
  mc.conectar();
  await lider.publicarPendentes();
  await esperar("Catarina vê os 5 cadastros", () => cadastrosGuardados(mc).length === 5);
  assert.equal(cadastroDe(mc, idJp)?.celulaIn, true);

  // 9) Membro não consegue abrir os cadastros (o e-mail não vaza).
  assert.equal(cadastrosGuardados(jp).length, 0);

  // 10) O líder também faz o cadastro: grava direto, o lado e o batismo de líder já vêm marcados.
  const formLider = { nome: "Pedro Alves de Souza", apelido: "", celular: "31977776666", email: "Pedro@Ex.com", nascimento: "2006-03-25", convidou: "", grupo: "" as const, batismo: "" as const };
  assert.throws(() => salvarCadastroDoLider(jp, eu.id, formLider), /Só líderes/);
  assert.throws(() => salvarCadastroDoLider(lider, eu.id, formLider), /grupo/, "sem lado ainda: precisa dizer");
  Acoes.definirGrupo(lider, eu.id, "meninos");
  assert.throws(() => salvarCadastroDoLider(lider, eu.id, { ...formLider, email: "" }), /email/);
  salvarCadastroDoLider(lider, eu.id, { ...formLider, grupo: "meninas" });
  assert.equal(pessoa(lider, eu.id)?.grupo, "meninos", "o lado do líder não muda pelo cadastro");
  const pLider = pessoa(lider, eu.id);
  assert.ok(pLider);
  assert.equal(pLider.whats, "(31) 97777-6666");
  assert.equal(pLider.aniv, "03-25");
  assert.equal(pLider.cargo, "lider");
  const cadLider = cadastroDe(lider, eu.id);
  assert.equal(cadLider?.email, "pedro@ex.com");
  assert.equal(cadLider?.celulaIn, true, "líder já está no célula.in");
  assert.equal(Acoes.visaoDe(lider).caminhada(eu.id).etapa, "enviar");
  assert.ok(Acoes.visaoDe(lider).caminhada(eu.id).cursos.mova2 === "feito");
  await lider.publicarPendentes();
  await esperar("Catarina vê o cadastro do Pedro", () => cadastroDe(mc, eu.id)?.email === "pedro@ex.com");
  for (const m of motores) for (const t of m.docs.keys()) topicos.add(t);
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
