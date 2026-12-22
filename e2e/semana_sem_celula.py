# Semana sem célula (Natal e Ano Novo), do jeito que o líder usa no celular.
from comum import Teste, criar_gestao, ir as _ir, nome_unico, salvar_folha as _salvar

CEL = nome_unico("Natal")
T = Teste("semana-sem-celula")
L = T.pagina("2026-12-21T09:50:00-03:00")
criar_gestao(L, CEL, "Pedro Teste")


def ir(r, espera=1100):
    _ir(L, r, espera)


def foto(nome, inteira=True):
    T.foto(L, nome, inteira)


def salvar_folha():
    _salvar(L, 1200)


# 1) abre a semana do Natal pelo Início e marca: não vai ter célula
L.locator("button:has-text('Abrir a semana de')").first.click(); L.wait_for_timeout(1500)
T.ok("abriu a semana de 25/12", "Sexta, 25/12" in L.inner_text("body"))
T.ok("cabeçalho tem o botão Não vai ter célula", L.locator("button.botao-sem-celula", has_text="Não vai ter célula").count() == 1)
foto("01-semana-natal", False)
L.locator("button.botao-sem-celula").click(); L.wait_for_timeout(600)
T.ok("motivo já vem Natal", L.get_by_label("Motivo (opcional)").input_value() == "Natal")
foto("02-folha-natal", False)
salvar_folha()
t = L.inner_text("body")
T.ok("semana mostra: não vai ter célula, Natal", "Não vai ter célula" in t and "Natal" in t)
T.ok("momentos e funções somem", "momentos da noite" not in t.lower() and "Falta preencher" not in t)
aviso = L.locator("pre.previa").inner_text() if L.locator("pre.previa").count() else ""
T.ok("aviso pronto para o grupo (próxima: 01/01)", "na sexta (25/12) não vai ter célula por causa do Natal" in aviso and "(01/01)" in aviso)
foto("03-semana-sem-celula")

# 2) o Ano Novo direto pela próxima semana, sem abrir
L.locator("button", has_text="Não vai ter célula nesse dia").click(); L.wait_for_timeout(600)
T.ok("motivo já vem Ano Novo", L.get_by_label("Motivo (opcional)").input_value() == "Ano Novo")
salvar_folha()
t = L.inner_text("body")
T.ok("foi para 01/01, marcada", "Sexta, 01/01" in t and "Ano Novo" in t and "Não vai ter célula" in t)
T.ok("aviso do Ano Novo aponta 08/01", "(08/01)" in L.locator("pre.previa").inner_text())
foto("04-ano-novo", False)
ir("/semana/2026-12-25")
T.ok("aviso do Natal agora aponta 08/01", "(08/01)" in L.locator("pre.previa").inner_text())

# 3) Início: aviso das duas e a próxima célula é 08/01
ir("/", 1300)
t = L.inner_text("body")
T.ok("Início avisa Natal e Ano Novo", L.locator(".linha-sem-celula").count() == 2 and "Natal" in t and "Ano Novo" in t)
T.ok("Início oferece abrir 08/01", L.locator("button", has_text="Abrir a semana de sexta, 08/01").count() >= 1)
foto("05-inicio")
L.locator("button", has_text="Abrir a semana de sexta, 08/01").first.click(); L.wait_for_timeout(1500)
T.ok("08/01 aberta normal", "Sexta, 08/01" in L.inner_text("body") and L.locator("button.botao-sem-celula").count() == 1)

# 4) desfaz o Ano Novo: a semana volta com os momentos do padrão
ir("/semana/2027-01-01")
L.locator("button", has_text="Vai ter célula sim").click(); L.wait_for_timeout(1500)
t = L.inner_text("body")
T.ok("Ano Novo desfeito: volta a semana com momentos", "momentos da noite" in t.lower() and "Lanche" in t)
L.locator("button.botao-sem-celula").click(); L.wait_for_timeout(500); salvar_folha()
T.ok("marcado de novo", "Não vai ter célula" in L.inner_text("body"))

# 5) depois do Natal: não pede a presença do Natal; a presença dele avisa que não precisa
L.context.clock.set_fixed_time("2026-12-26T10:00:00-03:00"); L.reload(); L.wait_for_selector("nav.abas", timeout=60000); L.wait_for_timeout(2000)
ir("/multiplicacao", 1500)
t = L.inner_text("body")
T.ok("Multiplicação não pede a presença de 25/12", "Marque a presença" not in t and "25/12" not in t)
ir("/presenca/2026-12-25", 1200)
t = L.inner_text("body")
T.ok("presença do Natal: não precisa marcar", "Não precisa marcar a presença" in t and "Não teve célula" in t and "Teve célula sim" in t)
foto("06-presenca-natal", False)

# 6) semana que já passou e não teve célula: marca pela presença
ir("/semana/2027-01-08", 1000)
L.get_by_label("Data").fill("2026-12-18"); L.wait_for_timeout(300)
L.locator("button", has_text="Abrir semana de sexta, 18/12").click(); L.wait_for_timeout(1500)
ir("/presenca/2026-12-18", 1200)
T.ok("presença normal tem o botão Não teve célula", L.locator("button.botao-sem-celula", has_text="Não teve célula").count() == 1)
L.locator("button.botao-sem-celula").click(); L.wait_for_timeout(500)
T.ok("sem sugestão fora do fim de ano", L.get_by_label("Motivo (opcional)").input_value() == "")
L.locator(".folha .chip", has_text="Feriado").click(); L.wait_for_timeout(200)
salvar_folha()
t = L.inner_text("body")
T.ok("presença de 18/12 vira: não teve célula, Feriado", "Não precisa marcar a presença" in t and "Feriado" in t and "Teve célula sim" in t)
ir("/semana/2026-12-18", 1000)
t = L.inner_text("body")
T.ok("semana passada sem célula não mostra aviso pro grupo", "Avisar o grupo" not in t and "Não teve célula" in t)
foto("07-semana-passada", False)

T.fim()
