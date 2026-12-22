# O LT muda o acesso de todos, menos o do Líder: no aparelho do LT, a senha, o cargo e o link do
# Líder vêm trancados; o resto ele mexe (inclusive o Painel de acesso). No aparelho do Líder, nada trancado.
from comum import Teste, criar_gestao, entrar, ir, nome_unico, nova_pessoa, salvar_folha

CEL = nome_unico("LT")
T = Teste("lt-e-lider")

# 1) Pedro (líder) cria a gestão, põe o Lucas como LT e cria a senha dele
L = T.pagina()
criar_gestao(L, CEL, "Pedro Teste")
nova_pessoa(L, "Lucas Lima", "Homem", cargo="lt")
nova_pessoa(L, "Maria Membro", "Mulher")
ir(L, "/config", 1200)
cartao_lucas = L.locator(".cartao:has-text('Lucas Lima'):has-text('Líder em treinamento')")
cartao_lucas.locator("button", has_text="Criar senha").click()
L.wait_for_timeout(500)
L.get_by_label("Senha (mínimo 6 caracteres)").fill("senha-lucas-1")
salvar_folha(L, 4000)
senha_pedro = L.locator(".cartao:has-text('Pedro Teste')").filter(has=L.locator("button:has-text('Trocar'), button:has-text('Criar senha')"))
T.ok("Líder vê e mexe na própria senha", senha_pedro.count() >= 1 and senha_pedro.locator(".trancado").count() == 0)

# 2) Lucas entra pelo nome e senha (com a chave dos líderes)
LT = T.pagina()
entrar(LT, CEL, "Lucas Lima", "senha-lucas-1", 5000)
T.ok("Lucas entra como líder (LT)", LT.locator(".topo-selo", has_text="Líder").count() == 1)

# 3) senhas: a do Líder trancada; a dele e a dos outros, liberadas
ir(LT, "/config", 2000)
pedro = LT.locator(".cartao:has-text('Pedro Teste'):has-text('só o Líder vê e troca a senha dele')")
T.ok("senha do Líder trancada para o LT (sem Trocar, Ver ou Tirar)", pedro.count() == 1 and pedro.locator("button").count() == 0 and pedro.locator(".trancado").count() == 1)
T.ok("LT mexe na própria senha", LT.locator(".cartao:has-text('Lucas Lima'):has-text('Líder em treinamento') button", has_text="Trocar").count() == 1)
T.ok("'Eu sou' do LT não oferece o Líder", "Pedro Teste" not in LT.get_by_label("Neste aparelho, eu sou").inner_text())
T.foto(LT, "01-senhas-no-lt")

# 4) ficha do Líder: link, sair e apagar trancados; cargo travado na edição
ir(LT, "/pessoas", 1200)
LT.locator(".cartao", has_text="Pedro Teste").first.click()
LT.wait_for_timeout(1200)
t = LT.inner_text("body")
T.ok("ficha do Líder: link trancado", "Só o Líder mexe no acesso do Líder" in t and LT.locator("button", has_text="Trocar link").count() == 0)
T.ok("ficha do Líder: sem 'Saiu da célula' e sem 'Apagar'", LT.locator("button", has_text="Saiu da célula").count() == 0 and LT.locator("button", has_text="Apagar").count() == 0)
LT.locator("button[title='Editar']").click()
LT.wait_for_timeout(500)
T.ok("cargo do Líder travado na edição", LT.locator(".folha .valor-travado", has_text="Só o próprio Líder muda o cargo dele").count() == 1 and LT.locator(".folha select").count() == 0)
T.foto(LT, "02-editar-lider-no-lt", False)
LT.locator(".folha .valor-travado").click()
LT.wait_for_timeout(400)
T.ok("tocar no cargo travado explica", "Só o Líder mexe no acesso do Líder" in LT.inner_text("body"))
LT.keyboard.press("Escape")
LT.wait_for_timeout(300)

# 5) a ficha de outra pessoa o LT mexe; e não põe ninguém como Líder
ir(LT, "/pessoas", 1200)
LT.locator(".cartao", has_text="Maria Membro").first.click()
LT.wait_for_timeout(1200)
T.ok("ficha de outra pessoa: link e sair liberados", LT.locator("button", has_text="Trocar link").count() == 1 and LT.locator("button", has_text="Saiu da célula").count() == 1)
LT.locator("button[title='Editar']").click()
LT.wait_for_timeout(500)
opcoes = LT.locator(".folha select").first.inner_text()
T.ok("LT não põe ninguém como Líder (sem a opção no cargo)", "Líder —" not in opcoes and "Núcleo" in opcoes)
LT.keyboard.press("Escape")

# 6) Painel de acesso: o LT mexe nos cargos (menos o do Líder)
ir(LT, "/acessos", 1200)
T.ok("LT abre o Painel e vê a regra", "Muda o acesso de todos, menos o do Líder." in LT.inner_text("body"))
LT.locator(".cartao-clicavel:has-text('Núcleo')").first.click()
LT.wait_for_timeout(800)
T.ok("LT edita o acesso do Núcleo", LT.locator(".acesso-tabela .niveis").count() > 5)

# 7) no aparelho do Líder, a ficha dele continua toda liberada
ir(L, "/pessoas", 1200)
L.locator(".cartao", has_text="Pedro Teste").first.click()
L.wait_for_timeout(1200)
T.ok("no aparelho do Líder nada fica trancado", "Só o Líder mexe no acesso do Líder" not in L.inner_text("body"))

T.fim()
