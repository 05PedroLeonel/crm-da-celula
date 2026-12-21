// Testes sem rede do cadastro pelo QR Code (validação, idade, texto para o célula.in) e do QR Code.
import assert from "node:assert/strict";
import { test } from "node:test";
import { celularBonito, celularValido, dataBR, emailValido, errosDoFormulario, idade, nascimentoValido, textoDoCadastro } from "../src/lib/cadastro.ts";
import { caminhoQR, matrizQR } from "../src/lib/qr.ts";

test("idade em anos completos", () => {
  assert.equal(idade("2008-05-10", "2026-12-16"), 18);
  assert.equal(idade("2008-12-17", "2026-12-16"), 17, "faz aniversário amanhã");
  assert.equal(idade("2008-12-16", "2026-12-16"), 18, "faz aniversário hoje");
  assert.equal(idade("2008-02-29", "2027-02-28"), 18);
  assert.equal(idade("lixo"), null);
});

test("validação do formulário", () => {
  assert.ok(emailValido("ju@gmail.com"));
  assert.ok(!emailValido("ju@gmail"));
  assert.ok(!emailValido("ju gmail.com"));
  assert.ok(celularValido("(31) 99876-5432"));
  assert.ok(celularValido("+55 31 99876-5432"));
  assert.ok(!celularValido("99876-5432"), "sem DDD");
  assert.ok(nascimentoValido("2008-05-10", "2026-12-16"));
  assert.ok(!nascimentoValido("2027-01-01", "2026-12-16"), "no futuro");
  assert.ok(!nascimentoValido("1900-01-01", "2026-12-16"), "velho demais");
  assert.deepEqual(errosDoFormulario({ nome: "Jo", apelido: "", celular: "123", email: "x", nascimento: "", convidou: "", grupo: "", batismo: "" }), ["nome", "celular", "email", "nascimento", "grupo", "batismo"]);
  assert.deepEqual(errosDoFormulario({ nome: "João Lima", apelido: "", celular: "31998765432", email: "j@ex.com", nascimento: "2008-05-10", convidou: "", grupo: "meninos", batismo: "central" }), []);
});

test("celular e data no formato de sempre", () => {
  assert.equal(celularBonito("31998765432"), "(31) 99876-5432");
  assert.equal(celularBonito("+55 (31) 3333-4444"), "(31) 3333-4444");
  assert.equal(celularBonito("12345"), "12345");
  assert.equal(dataBR("2008-05-10"), "10/05/2008");
});

test("texto para colar no célula.in", () => {
  const t = textoDoCadastro({ nome: "Ana Clara", apelido: "Aninha", celular: "(31) 98765-4321", email: "ana@ex.com", nascimento: "2010-02-20", convidou: "Karine", grupo: "meninas", batismo: "" });
  assert.match(t, /^Nome: Ana Clara\nComo chamam: Aninha\nCelular: \(31\) 98765-4321\nE-mail: ana@ex.com\nNascimento: 20\/02\/2010 \(\d+ anos\)\nConvidado\(a\) por: Karine$/);
  const b = textoDoCadastro({ nome: "Ana Clara", apelido: "", celular: "(31) 98765-4321", email: "ana@ex.com", nascimento: "2010-02-20", convidou: "", grupo: "meninas", batismo: "central" });
  assert.match(b, /\nBatizado\(a\): Sim, na Central$/);
});

test("QR Code do link de cadastro", () => {
  const link = "https://05pedroleonel.github.io/crm-da-celula/#c=R-mH6_gwkrcKzz2YnXRVv_y_9AQcY1U071NXwF-UQ0s.yyCvATNFudJ9XVIVdMFNLQ&cad=1";
  const q = matrizQR(link, "M");
  assert.equal(q.n, 45, "versão 7 (45 módulos) cabe o link inteiro");
  // Os três quadrados de canto (localizadores) estão no lugar.
  for (const [l, c] of [
    [0, 0],
    [0, q.n - 7],
    [q.n - 7, 0],
  ]) {
    for (let i = 0; i < 7; i++) {
      assert.ok(q.escuro(l, c + i) && q.escuro(l + 6, c + i) && q.escuro(l + i, c) && q.escuro(l + i, c + 6));
      assert.ok(q.escuro(l + 3, c + 3));
    }
  }
  const d = caminhoQR(q);
  assert.ok(d.startsWith("M4 4h7v1h-7z"), "linha de cima do localizador (com margem de 4)");
});
