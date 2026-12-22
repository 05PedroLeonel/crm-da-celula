# Todo mundo faz o cadastro (inclusive o líder) e o que todo líder já tem vem marcado e travado.
from comum import Teste, criar_gestao, ir as _ir, nome_unico

CEL = nome_unico("Lider")
T = Teste("cadastro-do-lider")
L = T.pagina("2026-12-21T16:00:00-03:00")
criar_gestao(L, CEL, "Pedro Teste", "Cata Teste")


def ir(r, espera=1100):
    _ir(L, r, espera)


def foto(nome, inteira=True):
    T.foto(L, nome, inteira)


def corpo():
    return L.inner_text("body")


# 1) Início pede o cadastro do líder também
t = corpo()
T.ok("Início pede o cadastro do líder", "Complete seu cadastro" in t and "Batismo, etapa e cursos de líder já vêm marcados" in t)
foto("01-inicio", False)
L.locator("button", has_text="Completar agora").click(); L.wait_for_timeout(1200)
t = corpo()
T.ok("abre o Meu cadastro do líder", "Meu cadastro" in t and "Todo mundo faz o cadastro, inclusive os líderes" in t)
T.ok("batismo já vem marcado e travado", "Todo líder já é batizado" in t and L.locator("[role=radiogroup][aria-label='Batismo']").count() == 0)
T.ok("lado já vem: Homem marcado e travado",
   L.locator("[role=radiogroup][aria-label='Homem ou mulher'] [aria-checked=true]", has_text="Homem").count() == 1
   and L.locator("[role=radiogroup][aria-label='Homem ou mulher'] [aria-disabled=true]").count() >= 1)
T.ok("não pergunta quem convidou", "Quem te convidou" not in t)
foto("02-form-lider")
# tentar trocar o lado avisa e não muda
L.locator("[role=radiogroup][aria-label='Homem ou mulher'] button", has_text="Mulher").dispatch_event("click"); L.wait_for_timeout(500)
T.ok("trocar o lado avisa", "Quem muda é o líder, em Configurações" in corpo())
L.get_by_label("Nome completo").fill("Pedro Teste da Silva")
L.get_by_label("Celular (WhatsApp)").fill("31 98888-7777")
L.get_by_label("E-mail").fill("pedro@ex.com")
L.get_by_label("Data de nascimento").fill("2006-03-25")
L.locator("form button[type=submit]").click(); L.wait_for_timeout(1500)
T.ok("salvou: pronto", "Pronto, Pedro!" in corpo() and "Seus dados estão no seu perfil" in corpo())
foto("03-pronto", False)

# 2) Perfil mostra os dados
ir("/perfil", 1200)
t = corpo()
T.ok("perfil mostra os dados do cadastro",
   ("meu cadastro" in t.lower() and all(x in t for x in ["Pedro Teste da Silva", "(31) 98888-7777", "pedro@ex.com", "25/03/2006 · 20 anos", "Homem", "Batizado(a) · todo líder"])))
foto("04-perfil")
ir("/", 1200)
T.ok("Início não pede mais", "Complete seu cadastro" not in corpo())

# 3) Pessoas: quem falta aparece; a ficha do líder vem travada
ir("/pessoas", 1200)
t = corpo()
T.ok("lista marca quem falta (só a Cata)", L.locator(".cartao:has-text('Cata Teste') .marcas", has_text="sem cadastro").count() == 1
   and L.locator(".cartao:has-text('Pedro Teste') .marcas", has_text="sem cadastro").count() == 0
   and "1 pessoa ainda sem cadastro" in t)
foto("05-pessoas", False)
L.locator(".cartao", has_text="Pedro Teste").first.click(); L.wait_for_timeout(1200)
t = corpo()
T.ok("ficha do Pedro: cadastro com os dados", "pedro@ex.com" in t and "Sexo" in t)
T.ok("caminhada do líder travada", "Enviar: já lidera a célula" in t and L.locator(".curso-de-lider").count() == 4
   and L.locator("[role=radiogroup][aria-label='Etapa']").count() == 0)
T.ok("Mova 3 continua livre", L.locator("[role=radiogroup][aria-label='Mova nível 3']").count() == 1)
T.ok("líder sem 'Potencial'", L.locator("[role=radiogroup][aria-label='Potencial']").count() == 0 and "Lidera a célula de hoje" in t)
foto("06-ficha-lider")
ir("/pessoas", 900)
L.locator(".cartao", has_text="Cata Teste").first.click(); L.wait_for_timeout(1200)
T.ok("ficha da Cata: ainda não fez o cadastro", "Ainda não fez o cadastro" in corpo())

# 4) um membro continua com a caminhada normal
ir("/pessoas", 900)
L.click("button:has-text('Pessoa')"); L.wait_for_timeout(400)
L.get_by_label("Nome", exact=True).fill("Lucas Lima")
L.locator(".folha [role=radiogroup][aria-label='Lado'] button", has_text="Homem").click()
L.locator(".folha-rodape button").last.click(); L.wait_for_timeout(1500)
t = corpo()
T.ok("membro: etapa e batismo para preencher", L.locator("[role=radiogroup][aria-label='Etapa']").count() == 1 and L.locator("[role=radiogroup][aria-label='Batismo']").count() == 1 and "Ainda não fez o cadastro" in t)

T.fim()
